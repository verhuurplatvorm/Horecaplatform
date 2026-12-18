import { gunzipSync } from "zlib";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BACKUP_BUCKET } from "@/lib/backup/create-backup";

export const BACKUP_NAME_RE = /^culilogic-backup-[\w-]+\.json\.gz$/;

/** Tabellen die nooit teruggezet worden (zelfde regel als de databasefunctie). */
export function isRestorable(table: string): boolean {
  return table !== "audit_log" && !table.startsWith("backup_");
}

export interface BackupPayload {
  created_at: string;
  tables: Record<string, unknown[]>;
}

export async function loadBackup(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: SupabaseClient<any>,
  name: string
): Promise<BackupPayload> {
  if (!BACKUP_NAME_RE.test(name)) throw new Error("Ongeldig back-upbestand.");
  const { data, error } = await admin.storage.from(BACKUP_BUCKET).download(name);
  if (error || !data) throw new Error("Back-up niet gevonden.");
  const json = gunzipSync(Buffer.from(await data.arrayBuffer())).toString("utf-8");
  const payload = JSON.parse(json) as BackupPayload;
  if (!payload?.tables || typeof payload.tables !== "object") throw new Error("Back-upbestand is onleesbaar.");
  return payload;
}

/** Huidig aantal regels per tabel. */
export async function currentCounts(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: SupabaseClient<any>
): Promise<Map<string, number>> {
  const { data } = await admin.rpc("backup_table_counts");
  return new Map(((data ?? []) as { table_name: string; row_count: number }[]).map((r) => [r.table_name, Number(r.row_count)]));
}
