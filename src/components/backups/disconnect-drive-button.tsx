"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function DisconnectDriveButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function run() {
    if (!confirm("Koppeling met Google Drive verbreken? De back-ups die al in Drive staan blijven bewaard.")) return;
    setBusy(true);
    await fetch("/api/google-drive/disconnect", { method: "POST" }).catch(() => null);
    setBusy(false);
    router.refresh();
  }

  return (
    <Button type="button" variant="secondary" size="sm" onClick={run} disabled={busy}>
      {busy ? "Bezig…" : "Ontkoppelen"}
    </Button>
  );
}
