import { gzipSync } from "zlib";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";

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
}

/**
 * Maakt een volledige back-up van alle tabellen (JSON, gzip) en zet die in
 * de privé bucket "backups". Het bestand is ook te downloaden via
 * Beheer → Back-ups, om een kopie buiten Supabase te bewaren.
 */
export async function createBackup(admin: SupabaseClient<Database>): Promise<BackupResult> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = admin as SupabaseClient<any>;
  const { data: names, error } = await db.rpc("backup_table_names");
  if (error) throw new Error(`Tabellen ophalen mislukt: ${error.message}`);

  const tables: Record<string, unknown[]> = {};
  let rows = 0;
  for (const name of (names as string[]).filter((n) => !skipTable(n))) {
    const all: unknown[] = [];
    // Op id sorteren geeft stabiele pagina's; tabellen zonder id-kolom
    // vallen terug op ongesorteerd.
    let ordered = true;
    for (let from = 0; ; from += 1000) {
      let q = db.from(name).select("*").range(from, from + 999);
      if (ordered) q = q.order("id", { ascending: true });
      let { data, error: e } = await q;
      if (e && ordered && from === 0) {
        ordered = false;
        ({ data, error: e } = await db.from(name).select("*").range(from, from + 999));
      }
      if (e) throw new Error(`Tabel ${name} lezen mislukt: ${e.message}`);
      all.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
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
  const path = `culilogic-backup-${stamp}.json.gz`;

  const { error: upErr } = await admin.storage
    .from(BACKUP_BUCKET)
    .upload(path, gz, { contentType: "application/gzip", upsert: true });
  if (upErr) throw new Error(`Back-up opslaan mislukt: ${upErr.message}`);

  // Opruimen: alleen de laatste BACKUP_KEEP bewaren.
  const { data: files } = await admin.storage
    .from(BACKUP_BUCKET)
    .list("", { limit: 1000, sortBy: { column: "name", order: "desc" } });
  const old = (files ?? []).filter((f) => f.name.endsWith(".json.gz")).slice(BACKUP_KEEP);
  if (old.length) await admin.storage.from(BACKUP_BUCKET).remove(old.map((f) => f.name));

  return { path, bytes: gz.length, tables: Object.keys(tables).length, rows };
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
