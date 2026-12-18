"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

interface TableInfo {
  name: string;
  backupRows: number;
  currentRows: number | null;
  exists: boolean;
}

/** Leesbare namen voor de belangrijkste tabellen. */
const LABELS: Record<string, string> = {
  products: "Ingrediënten",
  supplier_products: "Leveranciersprijzen",
  suppliers: "Leveranciers",
  recipes: "Recepten, halfproducten en gerechten",
  recipe_ingredients: "Receptregels (ingrediënten in recepten)",
  menu_cards: "Menukaarten",
  menu_items: "Gerechten op menukaarten",
  event_menus: "Menu's & buffetten",
  event_menu_lines: "Regels van menu's & buffetten",
  price_import_batches: "Prijsimports / facturen",
  price_import_rows: "Regels van prijsimports",
  inbound_invoice_queue: "Factuurmailbox",
  sticker_prints: "Geprinte stickers",
  haccp_occurrences: "HACCP-registraties",
  haccp_tasks: "HACCP-taken",
  companies: "Bedrijven",
  user_profiles: "Gebruikers",
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleString("nl-NL", { timeZone: "Europe/Amsterdam", dateStyle: "long", timeStyle: "short" });
}

export function RestoreBackupForm({ name }: { name: string }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createdAt, setCreatedAt] = useState<string | null>(null);
  const [tables, setTables] = useState<TableInfo[]>([]);
  const [canRestore, setCanRestore] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{
    ok: boolean;
    message: string;
    restored: { table: string; rows: number }[];
    safetyBackup?: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/backups/inspect?bestand=${encodeURIComponent(name)}`)
      .then(async (res) => {
        const body = await res.json();
        if (cancelled) return;
        if (!res.ok) setError(body.error ?? "Back-up kon niet gelezen worden.");
        else {
          setCreatedAt(body.createdAt);
          setTables(body.tables);
          setCanRestore(body.canRestore);
          setSelected(new Set((body.tables as TableInfo[]).filter((t) => t.exists).map((t) => t.name)));
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setError("Back-up kon niet gelezen worden.");
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [name]);

  const visible = useMemo(
    () => (onlyChanged ? tables.filter((t) => t.backupRows !== t.currentRows) : tables),
    [tables, onlyChanged]
  );

  function toggle(t: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });
  }

  async function restore() {
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch("/api/backups/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bestand: name, tables: [...selected], confirm: confirmText }),
      });
      const body = await res.json();
      setResult({
        ok: res.ok,
        message: res.ok ? "Terugzetten voltooid." : body.error ?? "Terugzetten mislukt.",
        restored: body.restored ?? [],
        safetyBackup: body.safetyBackup,
      });
      if (res.ok) setConfirmText("");
    } catch {
      setResult({ ok: false, message: "Terugzetten mislukt (geen verbinding).", restored: [] });
    }
    setBusy(false);
  }

  if (loading) return <p className="text-sm text-muted">Back-up wordt gelezen…</p>;
  if (error)
    return (
      <div className="space-y-3">
        <p className="text-sm text-danger">{error}</p>
        <Link href="/beheer/backups" className="text-sm text-teal underline">
          Terug naar back-ups
        </Link>
      </div>
    );

  const existing = tables.filter((t) => t.exists);
  const selectedCount = existing.filter((t) => selected.has(t.name)).length;

  return (
    <div className="space-y-4">
      <Link href="/beheer/backups" className="text-sm text-teal underline">
        ← Terug naar back-ups
      </Link>

      <div className="rounded-lg border border-danger/40 bg-danger/5 p-4 text-sm space-y-1">
        <p className="font-medium">Let op: terugzetten vervangt de huidige gegevens.</p>
        <p>
          De gekozen tabellen worden teruggezet naar de stand van{" "}
          <span className="font-medium">{createdAt ? formatDate(createdAt) : "de back-up"}</span>. Alles wat daarna in
          die tabellen is toegevoegd of gewijzigd, verdwijnt. Vlak vóór het terugzetten wordt automatisch een
          veiligheidsback-up van de huidige stand gemaakt, zodat je het altijd ongedaan kunt maken.
        </p>
        <p className="text-muted">
          Bestanden (factuur-PDF&apos;s, HACCP-foto&apos;s) en inlogaccounts zitten niet in de back-up en blijven
          ongewijzigd.
        </p>
      </div>

      {!canRestore && (
        <p className="text-sm text-danger">
          Terugzetten is op dit moment niet mogelijk (databaserechten). Er wordt niets gewijzigd.
        </p>
      )}

      <Card>
        <CardContent className="space-y-3 p-0">
          <div className="flex flex-wrap items-center gap-3 px-5 pt-4 text-sm">
            <button type="button" className="text-teal underline" onClick={() => setSelected(new Set(existing.map((t) => t.name)))}>
              Alles selecteren
            </button>
            <button type="button" className="text-teal underline" onClick={() => setSelected(new Set())}>
              Niets selecteren
            </button>
            <label className="ml-auto flex items-center gap-2">
              <input type="checkbox" checked={onlyChanged} onChange={(e) => setOnlyChanged(e.target.checked)} />
              Alleen tabellen met verschil tonen
            </label>
          </div>
          <div className="max-h-[50vh] overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-surface">
                <tr className="text-left text-xs uppercase tracking-wide text-muted">
                  <th className="px-5 py-2 font-medium"></th>
                  <th className="px-2 py-2 font-medium">Onderdeel</th>
                  <th className="px-2 py-2 font-medium text-right">Nu</th>
                  <th className="px-2 py-2 font-medium text-right">In back-up</th>
                  <th className="px-5 py-2 font-medium text-right">Verschil</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((t) => {
                  const diff = t.currentRows === null ? null : t.backupRows - t.currentRows;
                  return (
                    <tr key={t.name} className="border-t border-border">
                      <td className="px-5 py-2">
                        <input
                          type="checkbox"
                          disabled={!t.exists}
                          checked={t.exists && selected.has(t.name)}
                          onChange={() => toggle(t.name)}
                          aria-label={`${t.name} terugzetten`}
                        />
                      </td>
                      <td className="px-2 py-2">
                        {LABELS[t.name] ?? t.name}
                        {LABELS[t.name] && <span className="ml-2 text-xs text-muted">{t.name}</span>}
                        {!t.exists && <span className="ml-2 text-xs text-muted">(bestaat niet meer)</span>}
                      </td>
                      <td className="px-2 py-2 text-right tabular">{t.currentRows?.toLocaleString("nl-NL") ?? "—"}</td>
                      <td className="px-2 py-2 text-right tabular">{t.backupRows.toLocaleString("nl-NL")}</td>
                      <td
                        className={`px-5 py-2 text-right tabular ${
                          diff ? (diff < 0 ? "text-danger" : "text-copper") : "text-muted"
                        }`}
                      >
                        {diff === null ? "—" : diff === 0 ? "gelijk" : diff > 0 ? `+${diff}` : diff}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-2">
        <label className="block text-sm">
          Typ <span className="font-mono font-semibold">TERUGZETTEN</span> om {selectedCount} onderde
          {selectedCount === 1 ? "el" : "len"} terug te zetten:
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <input
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            className="rounded-md border border-border bg-surface px-3 py-2 text-sm"
            placeholder="TERUGZETTEN"
            autoComplete="off"
          />
          <Button
            type="button"
            onClick={restore}
            disabled={busy || !canRestore || confirmText !== "TERUGZETTEN" || selectedCount === 0}
            className="bg-danger text-white hover:bg-danger/90"
          >
            {busy ? "Bezig met terugzetten…" : "Terugzetten"}
          </Button>
        </div>
      </div>

      {result && (
        <div
          className={`space-y-1 rounded-lg border p-3 text-sm ${
            result.ok ? "border-teal/40 bg-teal/5" : "border-danger/40 bg-danger/5"
          }`}
        >
          <p className="font-medium">{result.message}</p>
          {result.restored.length > 0 && (
            <p>
              Teruggezet: {result.restored.length} onderde{result.restored.length === 1 ? "el" : "len"} (
              {result.restored.reduce((s, r) => s + r.rows, 0).toLocaleString("nl-NL")} regels).
            </p>
          )}
          {result.safetyBackup && (
            <p className="text-muted">
              Ongedaan maken? Zet de veiligheidsback-up terug:{" "}
              <Link
                href={`/beheer/backups/terugzetten?bestand=${encodeURIComponent(result.safetyBackup)}`}
                className="text-teal underline"
              >
                {result.safetyBackup}
              </Link>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
