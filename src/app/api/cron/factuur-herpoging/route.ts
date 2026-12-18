import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAuthorizedCron } from "@/lib/cron/auth";
import { retryWaitingOcr } from "@/lib/invoice-import/ocr-retry";

// Elke 15 minuten (vercel.json): facturen die niet gelezen konden worden
// omdat Claude tijdelijk plat was, automatisch opnieuw proberen.
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "Niet toegestaan." }, { status: 401 });
  }
  const summary = await retryWaitingOcr(createAdminClient());
  return NextResponse.json(summary);
}
