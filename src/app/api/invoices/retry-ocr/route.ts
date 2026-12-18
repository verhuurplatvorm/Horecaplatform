import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentGroupId } from "@/lib/supabase/current-group";
import { retryWaitingOcr } from "@/lib/invoice-import/ocr-retry";

// Handmatig "Nu opnieuw proberen" voor facturen die op Claude wachten.
export const maxDuration = 300;

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Niet ingelogd." }, { status: 401 });
  const groupId = await getCurrentGroupId(supabase);
  if (!groupId) return NextResponse.json({ error: "Kan groep niet bepalen." }, { status: 400 });
  const summary = await retryWaitingOcr(createAdminClient(), { groupId, force: true, limit: 25 });
  return NextResponse.json(summary);
}
