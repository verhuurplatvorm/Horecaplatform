import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentGroupId } from "@/lib/supabase/current-group";
import { isGroupAdmin } from "@/lib/backup/create-backup";

/** Koppeling verbreken: token intrekken bij Google en verwijderen. De back-ups in Drive blijven staan. */
export async function POST() {
  const supabase = await createClient();
  if (!(await isGroupAdmin(supabase))) {
    return NextResponse.json({ error: "Alleen beheerders." }, { status: 403 });
  }
  const groupId = await getCurrentGroupId(supabase);
  if (!groupId) return NextResponse.json({ error: "Kan groep niet bepalen." }, { status: 400 });
  const admin = createAdminClient();
  const { data } = await admin
    .from("google_drive_connections")
    .select("refresh_token")
    .eq("group_id", groupId)
    .maybeSingle();
  if (data?.refresh_token) {
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(data.refresh_token)}`, {
      method: "POST",
    }).catch(() => null);
  }
  await admin.from("google_drive_connections").delete().eq("group_id", groupId);
  return NextResponse.json({ ok: true });
}
