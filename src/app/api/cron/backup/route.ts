import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAuthorizedCron } from "@/lib/cron/auth";
import { createBackup } from "@/lib/backup/create-backup";

// Wekelijks (vercel.json): volledige back-up van alle data.
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "Niet toegestaan." }, { status: 401 });
  }
  try {
    return NextResponse.json(await createBackup(createAdminClient()));
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Back-up mislukt." }, { status: 500 });
  }
}
