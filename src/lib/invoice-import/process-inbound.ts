import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { createImportBatch } from "@/lib/price-import/create-batch";
import type { ParsedInvoice } from "@/lib/invoice-import/parse-ubl";
import { hasNoPrices, NO_PRICES_MESSAGE } from "@/lib/invoice-import/no-prices";
import { linesToRows } from "@/lib/invoice-import/lines-to-rows";

export interface InboundContext {
  admin: SupabaseClient<Database>;
  mailbox: { id: string; group_id: string; company_id: string | null };
  sender: string | null;
  fromHeader: string | null;
  filename: string;
  attachmentHash: string | null;
  logId: string | undefined;
  storagePath: string;
  fileKind: "ubl" | "pdf" | "onbekend";
  parsed: ParsedInvoice | null;
  parseError: string | null;
}

/**
 * Verwerkt een (al uitgelezen) factuurbijlage uit de mailbox verder:
 * afwijzen, dubbel-check, leverancier koppelen en batch aanmaken. Gedeeld
 * door de inkomende-mail-webhook en de automatische herpoging nadat Claude
 * tijdelijk niet bereikbaar was. Geeft de uitkomst terug (voor logging).
 */
export async function processInboundAttachment(ctx: InboundContext): Promise<string> {
  const { admin, mailbox, sender, fromHeader, filename, attachmentHash, logId, storagePath, fileKind, parsed, parseError } = ctx;

  // Horecavo stuurt ook documenten zonder factuurnummer (orders, leverbonnen).
  // Die zijn geen factuur en worden direct afgewezen (zichtbaar onder
  // "Afgewezen"), zonder batch.
  if (/horecavo/i.test(`${sender ?? ""} ${fromHeader ?? ""}`) && !parsed?.header.invoiceNumber?.trim()) {
    if (logId) {
      await admin
        .from("inbound_invoice_queue")
        .update({
          status: "afgewezen",
          storage_path: storagePath,
          file_kind: fileKind,
          parsed_header: parsed?.header ?? null,
          error_message: "Horecavo-document zonder factuurnummer (geen factuur) en is niet verwerkt.",
          processed_at: new Date().toISOString(),
        })
        .eq("id", logId);
    }
    return "horecavo_zonder_factuurnummer";
  }

  // Vóór er iets aangemaakt wordt: is dit dezelfde factuur die al eens
  // via de mailbox is binnengekomen? Zelfde bijlage-inhoud, of zelfde
  // leverancier+factuurnummer+totaalbedrag. Dit voorkomt dat een per
  // ongeluk dubbel gemailde factuur twee keer verwerkt wordt.
  let matchedSupplierIdForDupeCheck: string | null = null;
  if (parsed) {
    const { data: candidatesForDupe } = await admin.rpc("match_supplier_from_invoice", {
      p_group_id: mailbox.group_id,
      p_vat_number: parsed.header.supplierVatNumber,
      p_kvk_number: parsed.header.supplierKvkNumber,
      p_iban: parsed.header.supplierIban,
      p_name: parsed.header.supplierName,
    });
    matchedSupplierIdForDupeCheck =
      candidatesForDupe?.find((c) => ["btw_nummer", "kvk_nummer", "iban", "bevestigde_naam"].includes(c.match_method))
        ?.supplier_id ?? null;
  }

  const { data: duplicateId } = await admin.rpc("find_duplicate_invoice_email", {
    p_group_id: mailbox.group_id,
    p_attachment_hash: attachmentHash,
    p_supplier_id: matchedSupplierIdForDupeCheck,
    p_invoice_number: parsed?.header.invoiceNumber ?? null,
    p_total_incl_vat: parsed?.header.totalInclVat ?? null,
  });

  if (duplicateId && duplicateId !== logId) {
    if (logId) {
      await admin
        .from("inbound_invoice_queue")
        .update({
          status: "dubbele_factuur",
          storage_path: storagePath,
          file_kind: fileKind,
          invoice_number: parsed?.header.invoiceNumber ?? null,
          total_incl_vat: parsed?.header.totalInclVat ?? null,
          matched_supplier_id: matchedSupplierIdForDupeCheck,
          duplicate_of_queue_id: duplicateId,
          processed_at: new Date().toISOString(),
        })
        .eq("id", logId);
    }
    return "dubbele_factuur";
  }

  if (!parsed) {
    if (logId) {
      await admin
        .from("inbound_invoice_queue")
        .update({
          status: parseError ? "fout" : "wacht_op_leverancier",
          storage_path: storagePath,
          file_kind: fileKind,
          error_message: parseError,
          processed_at: new Date().toISOString(),
        })
        .eq("id", logId);
    }
    return `postvak_in_${fileKind}`;
  }

  // Pakbon/orderbevestiging: regels maar geen enkele prijs. Wordt gelogd
  // als afgewezen (zichtbaar onder "Afgewezen"), zonder batch.
  if (hasNoPrices(parsed.lines)) {
    if (logId) {
      await admin
        .from("inbound_invoice_queue")
        .update({
          status: "afgewezen",
          storage_path: storagePath,
          file_kind: fileKind,
          parsed_header: parsed.header,
          invoice_number: parsed.header.invoiceNumber,
          error_message: NO_PRICES_MESSAGE,
          processed_at: new Date().toISOString(),
        })
        .eq("id", logId);
    }
    return "geen_prijzen";
  }

  const { data: candidates } = await admin.rpc("match_supplier_from_invoice", {
    p_group_id: mailbox.group_id,
    p_vat_number: parsed.header.supplierVatNumber,
    p_kvk_number: parsed.header.supplierKvkNumber,
    p_iban: parsed.header.supplierIban,
    p_name: parsed.header.supplierName,
  });

  const confidentMatch = candidates?.find((c) =>
    ["btw_nummer", "kvk_nummer", "iban", "bevestigde_naam"].includes(c.match_method)
  );

  if (!confidentMatch || confidentMatch.iban_mismatch) {
    if (logId) {
      await admin
        .from("inbound_invoice_queue")
        .update({
          status: "wacht_op_leverancier",
          storage_path: storagePath,
          file_kind: fileKind,
          parsed_header: parsed.header,
          parsed_lines: parsed.lines,
          supplier_candidates: candidates ?? [],
          invoice_number: parsed.header.invoiceNumber,
          total_incl_vat: parsed.header.totalInclVat,
          matched_supplier_id: confidentMatch?.supplier_id ?? null,
          processed_at: new Date().toISOString(),
        })
        .eq("id", logId);
    }
    return confidentMatch ? "postvak_in_iban_afwijking" : "postvak_in_onbekende_leverancier";
  }

  const parsedRows = linesToRows(parsed.lines);

  const result = await createImportBatch(admin, {
    groupId: mailbox.group_id,
    supplierId: confidentMatch.supplier_id,
    companyId: mailbox.company_id,
    originalFilename: filename,
    importedBy: null as unknown as string,
    parsedRows,
    invoice: {
      invoiceNumber: parsed.header.invoiceNumber,
      invoiceDate: parsed.header.invoiceDate,
      dueDate: parsed.header.dueDate,
      supplierVatNumber: parsed.header.supplierVatNumber,
      supplierKvkNumber: parsed.header.supplierKvkNumber,
      supplierIban: parsed.header.supplierIban,
      ibanMismatch: false,
      totalInclVat: parsed.header.totalInclVat,
      originalFilePath: storagePath,
    },
  });

  if (logId) {
    await admin
      .from("inbound_invoice_queue")
      .update({
        status: "error" in result ? "fout" : "verwerkt",
        storage_path: storagePath,
        file_kind: fileKind,
        invoice_number: parsed.header.invoiceNumber,
        total_incl_vat: parsed.header.totalInclVat,
        matched_supplier_id: confidentMatch.supplier_id,
        resulting_batch_id: "error" in result ? null : result.batchId,
        error_message: "error" in result ? result.error : null,
        processed_at: new Date().toISOString(),
      })
      .eq("id", logId);
  }

  return "error" in result ? "fout" : "batch_aangemaakt";
}
