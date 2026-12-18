"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

/** Facturen die op Claude wachten nu meteen opnieuw laten uitlezen. */
export function RetryOcrButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/invoices/retry-ocr", { method: "POST" });
      const body = await res.json();
      if (!res.ok) setMessage(body.error ?? "Opnieuw proberen mislukt.");
      else if (body.claudeDown)
        setMessage(
          `Claude is nog niet bereikbaar${body.processed ? ` (${body.processed} wel verwerkt)` : ""}. Het wordt automatisch opnieuw geprobeerd.`
        );
      else setMessage(`${body.processed} uitgelezen en verder verwerkt${body.failed ? `, ${body.failed} mislukt` : ""}.`);
      router.refresh();
    } catch {
      setMessage("Opnieuw proberen mislukt.");
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="button" variant="secondary" size="sm" onClick={run} disabled={busy}>
        {busy ? "Bezig…" : "Nu opnieuw uitlezen"}
      </Button>
      {message && <span className="text-xs text-muted">{message}</span>}
    </div>
  );
}
