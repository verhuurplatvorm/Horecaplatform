import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isGroupAdmin } from "@/lib/backup/create-backup";
import { currentCounts, isRestorable, loadBackup } from "@/lib/backup/restore";

export const maxDuration = 60;

/** Inhoud van een back-up naast de huidige stand, voor het terugzet-scherm. */
export async function GET(request: Request) {
  const supabase = await createClient();
  if (!(await isGroupAdmin(supabase))) return NextResponse.json({ error: "Alleen beheerders." }, { status: 403 });
  const name = new URL(request.url).searchParams.get("bestand") ?? "";
  const admin = createAdminClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = admin as any;
  try {
    const [payload, counts, check] = await Promise.all([
      loadBackup(admin, name),
      currentCounts(admin),
      db.rpc("backup_restore_check") as Promise<{ data: boolean | null }>,
    ]);
    const tables = Object.entries(payload.tables)
      .filter(([t]) => isRestorable(t))
      .map(([t, rows]) => ({
        name: t,
        backupRows: rows.length,
        currentRows: counts.get(t) ?? null,
        exists: counts.has(t),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return NextResponse.json({ createdAt: payload.created_at, tables, canRestore: check.data === true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Mislukt." }, { status: 400 });
  }
}
