"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function CreateBackupButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/backups/create", { method: "POST" });
      const body = await res.json();
      if (!res.ok) setMessage(body.error ?? "Back-up mislukt.");
      else {
        const driveText = body.driveUploaded
          ? " Ook in Google Drive gezet."
          : body.driveErrors?.length
            ? ` Google Drive mislukt: ${body.driveErrors[0]}`
            : "";
        setMessage(`Back-up gemaakt: ${body.tables} tabellen, ${body.rows.toLocaleString("nl-NL")} regels.${driveText}`);
        router.refresh();
      }
    } catch {
      setMessage("Back-up mislukt.");
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="button" onClick={run} disabled={busy}>
        {busy ? "Back-up maken…" : "Nu back-up maken"}
      </Button>
      {message && <span className="text-sm text-muted">{message}</span>}
    </div>
  );
}
