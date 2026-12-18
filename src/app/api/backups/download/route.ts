import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { BACKUP_BUCKET, isGroupAdmin } from "@/lib/backup/create-backup";

/** Stuurt een beheerder door naar een tijdelijke downloadlink van een back-up. */
export async function GET(request: Request) {
  const supabase = await createClient();
  if (!(await isGroupAdmin(supabase))) {
    return NextResponse.json({ error: "Alleen beheerders." }, { status: 403 });
  }
  const name = new URL(request.url).searchParams.get("bestand") ?? "";
  if (!/^culilogic-backup-[\w-]+\.json\.gz$/.test(name)) {
    return NextResponse.json({ error: "Ongeldig bestand." }, { status: 400 });
  }
  const { data, error } = await createAdminClient()
    .storage.from(BACKUP_BUCKET)
    .createSignedUrl(name, 300, { download: name });
  if (error || !data) return NextResponse.json({ error: "Niet gevonden." }, { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}
