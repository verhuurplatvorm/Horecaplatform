import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import type { ParsedInvoice } from "@/lib/invoice-import/parse-ubl";
import { extractInvoiceWithClaude, ClaudeUnavailableError } from "@/lib/invoice-import/claude-ocr";
import { processInboundAttachment } from "@/lib/invoice-import/process-inbound";

/** Na zoveel mislukte pogingen (~3 dagen) gaat de factuur naar "Fout". */
export const MAX_OCR_ATTEMPTS = 20;

/** Oplopende wachttijd: 15 min, 30 min, 1 uur, 2 uur, … met een maximum van 6 uur. */
export function nextRetryAt(attempt: number): Date {
  const minutes = Math.min(15 * 2 ** Math.max(0, attempt - 1), 360);
  return new Date(Date.now() + minutes * 60_000);
}

export interface RetrySummary {
  checked: number;
  processed: number;
  stillWaiting: number;
  failed: number;
  claudeDown: boolean;
}

/**
 * Probeert facturen opnieuw die niet gelezen konden worden omdat Claude
 * tijdelijk niet bereikbaar was (status 'wacht_op_claude'), plus PDF's die
 * zijn blijven hangen op 'wordt_verwerkt' (time-out halverwege).
 * Stopt meteen zodra Claude nog steeds plat blijkt, om niet de hele
 * wachtrij onnodig af te lopen.
 */
export async function retryWaitingOcr(
  admin: SupabaseClient<Database>,
  opts: { groupId?: string | null; force?: boolean; limit?: number } = {}
): Promise<RetrySummary> {
  const nowIso = new Date().toISOString();
  const stuckBefore = new Date(Date.now() - 30 * 60_000).toISOString();

  let waitingQ = admin
    .from("inbound_invoice_queue")
    .select("*")
    .eq("status", "wacht_op_claude")
    .order("received_at", { ascending: true })
    .limit(opts.limit ?? 10);
  if (!opts.force) waitingQ = waitingQ.lte("next_retry_at", nowIso);
  if (opts.groupId) waitingQ = waitingQ.eq("group_id", opts.groupId);

  let stuckQ = admin
    .from("inbound_invoice_queue")
    .select("*")
    .eq("status", "wordt_verwerkt")
    .neq("storage_path", "")
    .lt("received_at", stuckBefore)
    .ilike("original_filename", "%.pdf")
    .limit(5);
  if (opts.groupId) stuckQ = stuckQ.eq("group_id", opts.groupId);

  const [{ data: waiting }, { data: stuck }] = await Promise.all([waitingQ, stuckQ]);
  const items = [...(waiting ?? []), ...(stuck ?? [])];

  const summary: RetrySummary = { checked: 0, processed: 0, stillWaiting: 0, failed: 0, claudeDown: false };

  for (const item of items) {
    summary.checked++;
    const attempts = (item.ocr_attempts ?? 0) + 1;

    const { data: file, error: dlError } = await admin.storage.from("facturen").download(item.storage_path);
    if (dlError || !file) {
      await admin
        .from("inbound_invoice_queue")
        .update({
          status: "fout",
          error_message: "Het opgeslagen PDF-bestand is niet meer te vinden; upload de factuur handmatig.",
          processed_at: new Date().toISOString(),
        })
        .eq("id", item.id);
      summary.failed++;
      continue;
    }
    const buffer = Buffer.from(await file.arrayBuffer());

    let parsed: ParsedInvoice | null = null;
    let parseError: string | null = null;
    try {
      const result = await extractInvoiceWithClaude(buffer, "application/pdf");
      if (result.lines.length > 0) parsed = result;
    } catch (err) {
      if (err instanceof ClaudeUnavailableError) {
        const giveUp = attempts >= MAX_OCR_ATTEMPTS;
        await admin
          .from("inbound_invoice_queue")
          .update(
            giveUp
              ? {
                  status: "fout",
                  ocr_attempts: attempts,
                  next_retry_at: null,
                  error_message: `Claude was na ${attempts} pogingen nog steeds niet bereikbaar. Upload de factuur handmatig of probeer later opnieuw.`,
                  processed_at: new Date().toISOString(),
                }
              : {
                  status: "wacht_op_claude",
                  file_kind: "pdf",
                  ocr_attempts: attempts,
                  next_retry_at: nextRetryAt(attempts).toISOString(),
                  error_message: err.message,
                }
          )
          .eq("id", item.id);
        if (giveUp) summary.failed++;
        else summary.stillWaiting++;
        summary.claudeDown = true;
        break; // Claude ligt er nog uit: de rest later opnieuw.
      }
      parseError = err instanceof Error ? err.message : "PDF kon niet automatisch gelezen worden.";
    }

    const mailbox = { id: item.mailbox_id ?? "", group_id: item.group_id, company_id: item.company_id };
    await admin
      .from("inbound_invoice_queue")
      .update({ status: "wordt_verwerkt", ocr_attempts: attempts, next_retry_at: null, error_message: null })
      .eq("id", item.id);

    const outcome = await processInboundAttachment({
      admin,
      mailbox,
      sender: item.sender_email,
      fromHeader: item.sender_email,
      filename: item.original_filename,
      attachmentHash: item.attachment_hash,
      logId: item.id,
      storagePath: item.storage_path,
      fileKind: "pdf",
      parsed,
      parseError,
    });
    if (outcome === "fout") summary.failed++;
    else summary.processed++;
  }

  return summary;
}
