import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { isGroupAdmin } from "@/lib/backup/create-backup";
import { buildAuthUrl, isDriveConfigured } from "@/lib/google-drive/drive";

/** Start de Google-aanmelding om Google Drive te koppelen (alleen beheerders). */
export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const supabase = await createClient();
  if (!(await isGroupAdmin(supabase))) {
    return NextResponse.redirect(`${origin}/beheer/backups?drive=geen_rechten`);
  }
  if (!isDriveConfigured()) {
    return NextResponse.redirect(`${origin}/beheer/backups?drive=niet_ingesteld`);
  }
  const state = randomBytes(24).toString("hex");
  const res = NextResponse.redirect(buildAuthUrl(origin, state));
  res.cookies.set("gdrive_oauth_state", state, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/api/google-drive",
    maxAge: 600,
  });
  return res;
}
