import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createBackup, isGroupAdmin } from "@/lib/backup/create-backup";
import { isRestorable, loadBackup } from "@/lib/backup/restore";

export const maxDuration = 300;

/**
 * Zet geselecteerde tabellen terug uit een back-up. Maakt EERST een
 * veiligheidsback-up van de huidige stand, zodat dit altijd ongedaan te
 * maken is. Per tabel in één transactie; bij de eerste fout stopt het.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  if (!(await isGroupAdmin(supabase))) return NextResponse.json({ error: "Alleen beheerders." }, { status: 403 });

  const body = await request.json().catch(() => ({}));
  const name = String(body.bestand ?? "");
  const wanted: string[] = Array.isArray(body.tables) ? body.tables.map(String) : [];
  if (body.confirm !== "TERUGZETTEN") {
    return NextResponse.json({ error: "Typ TERUGZETTEN om te bevestigen." }, { status: 400 });
  }
  if (wanted.length === 0) return NextResponse.json({ error: "Geen tabellen gekozen." }, { status: 400 });

  const admin = createAdminClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = admin as any;

  const { data: ok } = await db.rpc("backup_restore_check");
  if (ok !== true) {
    return NextResponse.json(
      { error: "Terugzetten is in deze database niet mogelijk (rechten). Er is niets gewijzigd." },
      { status: 500 }
    );
  }

  let payload;
  try {
    payload = await loadBackup(admin, name);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Back-up niet leesbaar." }, { status: 400 });
  }

  let safety;
  try {
    safety = await createBackup(admin, { label: "voor-terugzetten" });
  } catch (err) {
    return NextResponse.json(
      {
        error: `Veiligheidsback-up mislukt, daarom is er niets teruggezet: ${err instanceof Error ? err.message : ""}`,
      },
      { status: 500 }
    );
  }

  const results: { table: string; rows: number }[] = [];
  for (const table of wanted.filter(isRestorable).sort()) {
    const rows = payload.tables[table];
    if (!rows) continue;
    const { data, error } = await db.rpc("backup_restore_table", { p_table: table, p_rows: rows });
    if (error) {
      return NextResponse.json(
        {
          error: `Terugzetten gestopt bij tabel "${table}": ${error.message}. Deze tabel is ongewijzigd gebleven.`,
          restored: results,
          safetyBackup: safety.path,
        },
        { status: 500 }
      );
    }
    results.push({ table, rows: Number(data) });
  }

  return NextResponse.json({ restored: results, safetyBackup: safety.path });
}
