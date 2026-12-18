import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentGroupId } from "@/lib/supabase/current-group";
import { isGroupAdmin } from "@/lib/backup/create-backup";
import { ensureFolder, exchangeCode } from "@/lib/google-drive/drive";

/** Google stuurt hier naartoe terug na de aanmelding. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = url.origin;
  const back = (status: string) => {
    const res = NextResponse.redirect(`${origin}/beheer/backups?drive=${status}`);
    res.cookies.delete({ name: "gdrive_oauth_state", path: "/api/google-drive" });
    return res;
  };

  const cookieStore = await cookies();
  const expected = cookieStore.get("gdrive_oauth_state")?.value;
  const state = url.searchParams.get("state");
  const code = url.searchParams.get("code");
  if (url.searchParams.get("error")) return back("geannuleerd");
  if (!expected || !state || state !== expected || !code) return back("ongeldig");

  const supabase = await createClient();
  if (!(await isGroupAdmin(supabase))) return back("geen_rechten");
  const groupId = await getCurrentGroupId(supabase);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!groupId || !user) return back("ongeldig");

  try {
    const tokens = await exchangeCode(code, origin);
    if (!tokens.refresh_token) return back("geen_token");
    const folderId = await ensureFolder(tokens.access_token, null);
    const { error } = await createAdminClient()
      .from("google_drive_connections")
      .upsert({
        group_id: groupId,
        refresh_token: tokens.refresh_token,
        google_email: tokens.email,
        folder_id: folderId,
        connected_by: user.id,
        connected_at: new Date().toISOString(),
        last_error: null,
      });
    if (error) return back("fout");
    return back("gekoppeld");
  } catch {
    return back("fout");
  }
}
