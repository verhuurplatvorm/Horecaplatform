import { gzipSync } from "zlib";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { uploadBackupToDrive } from "@/lib/google-drive/drive";

export const BACKUP_BUCKET = "backups";
/** Zoveel back-ups bewaren; oudere worden opgeruimd. */
export const BACKUP_KEEP = 12;

/**
 * Tabellen die niet in de back-up hoeven: het wijzigingslog is groot en
 * geen bedrijfsdata, en backup_*-tabellen zijn oude handmatige kopieën.
 */
function skipTable(name: string): boolean {
  return name === "audit_log" || name.startsWith("backup_");
}

export interface BackupResult {
  path: string;
  bytes: number;
  tables: number;
  rows: number;
  /** Aantal gekoppelde Google Drives waar de back-up ook in is gezet. */
  driveUploaded: number;
  driveErrors: string[];
}

/**
 * Maakt een volledige back-up van alle tabellen (JSON, gzip) en zet die in
 * de privé bucket "backups". Het bestand is ook te downloaden via
 * Beheer → Back-ups, om een kopie buiten Supabase te bewaren.
 */
export async function createBackup(
  admin: SupabaseClient<Database>,
  opts: { label?: string } = {}
): Promise<BackupResult> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = admin as SupabaseClient<any>;
  const { data: names, error } = await db.rpc("backup_table_names");
  if (error) throw new Error(`Tabellen ophalen mislukt: ${error.message}`);

  const tables: Record<string, unknown[]> = {};
  let rows = 0;
  for (const name of (names as string[]).filter((n) => !skipTable(n))) {
    const { data, error: e } = await db.rpc("backup_table_json", { p_table: name });
    if (e) throw new Error(`Tabel ${name} lezen mislukt: ${e.message}`);
    const all = (data as unknown[] | null) ?? [];
    tables[name] = all;
    rows += all.length;
  }

  const payload = {
    app: "Culilogic",
    created_at: new Date().toISOString(),
    tables,
  };
  const gz = gzipSync(Buffer.from(JSON.stringify(payload)));
  const stamp = new Date().toISOString().replace(/[:]/g, "-").slice(0, 16);
  const path = `culilogic-backup-${stamp}${opts.label ? `-${opts.label}` : ""}.json.gz`;

  const { error: upErr } = await admin.storage
    .from(BACKUP_BUCKET)
    .upload(path, gz, { contentType: "application/gzip", upsert: true });

  // Opruimen: alleen de laatste BACKUP_KEEP bewaren.
  if (!upErr) {
    const { data: files } = await admin.storage
      .from(BACKUP_BUCKET)
      .list("", { limit: 1000, sortBy: { column: "name", order: "desc" } });
    const old = (files ?? []).filter((f) => f.name.endsWith(".json.gz")).slice(BACKUP_KEEP);
    if (old.length) await admin.storage.from(BACKUP_BUCKET).remove(old.map((f) => f.name));
  }

  // Kopie buiten Supabase: naar de gekoppelde Google Drive (indien gekoppeld).
  const drive = await uploadBackupToDrive(admin, path, gz);

  // Opslaan in Supabase mislukt én nergens anders terechtgekomen: echte fout.
  if (upErr && drive.uploaded === 0) throw new Error(`Back-up opslaan mislukt: ${upErr.message}`);

  return {
    path,
    bytes: gz.length,
    tables: Object.keys(tables).length,
    rows,
    driveUploaded: drive.uploaded,
    driveErrors: drive.errors,
  };
}

/** Is de ingelogde gebruiker groepsbeheerder? */
export async function isGroupAdmin(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any>
): Promise<boolean> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;
  const { data } = await supabase.from("user_profiles").select("is_group_admin").eq("id", user.id).single();
  return Boolean(data?.is_group_admin);
}
