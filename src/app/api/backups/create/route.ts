import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createBackup, isGroupAdmin } from "@/lib/backup/create-backup";

export const maxDuration = 300;

export async function POST() {
  const supabase = await createClient();
  if (!(await isGroupAdmin(supabase))) {
    return NextResponse.json({ error: "Alleen beheerders kunnen back-ups maken." }, { status: 403 });
  }
  try {
    return NextResponse.json(await createBackup(createAdminClient()));
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Back-up mislukt." }, { status: 500 });
  }
}
