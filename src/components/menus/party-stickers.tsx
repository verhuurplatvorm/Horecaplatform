"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Minus, Plus, Printer, Tag, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { formatDateNL } from "@/lib/stickers/stickers";
import { STICKER_FORMATS, findFormat, readStickerFormat, writeStickerFormat } from "@/components/stickers/sticker-label";

/** Een menu (of onderdeel van een partij) waarvoor stickers gemaakt worden. */
export interface StickerMenu {
  id: string;
  /** Naam van de partij/klant op de sticker, bv. "Katwijk Chemie". */
  partyName: string;
  date: string | null;
}

interface Row {
  key: string;
  menuId: string;
  name: string;
  section: string;
  count: number;
  selected: boolean;
}

/**
 * Partijstickers: per product een aantal stickers met productnaam, datum en
 * partij — bv. 8 × "Carpaccio schaal · 16-11-2026 · Katwijk Chemie".
 * Het aantal staat standaard op het aantal schalen (partijgerechten) of 1.
 */
export function PartyStickersButton({
  menus,
  companyId,
  size = "md",
}: {
  menus: StickerMenu[];
  companyId: string | null;
  size?: "sm" | "md";
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" size={size === "sm" ? "sm" : undefined} onClick={() => setOpen(true)}>
        <Tag className="h-4 w-4" />
        Stickers
      </Button>
      {open && <PartyStickersDialog menus={menus} companyId={companyId} onClose={() => setOpen(false)} />}
    </>
  );
}

function PartyStickersDialog({
  menus,
  companyId,
  onClose,
}: {
  menus: StickerMenu[];
  companyId: string | null;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [partyName, setPartyName] = useState(menus[0]?.partyName ?? "");
  const [date, setDate] = useState(menus[0]?.date ?? "");
  const [numbered, setNumbered] = useState(true);
  const [format, setFormat] = useState(() => (typeof window === "undefined" ? STICKER_FORMATS[0].value : readStickerFormat()));
  const [job, setJob] = useState<{ labels: Label[]; nonce: number } | null>(null);

  const menuKey = menus.map((m) => m.id).join(",");
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!companyId) return;
      const supabase = createClient();
      const out: Row[] = [];
      for (const m of menus) {
        const [{ data: breakdown }, { data: plan }] = await Promise.all([
          supabase.rpc("get_event_menu_breakdown", { p_menu_id: m.id, p_company_id: companyId }),
          supabase.rpc("get_event_menu_party_plan", { p_menu_id: m.id, p_company_id: companyId }),
        ]);
        const containers = new Map<string, number>();
        for (const p of (plan ?? []) as { line_id: string; containers: number }[]) {
          containers.set(p.line_id, Number(p.containers) || 0);
        }
        for (const l of (breakdown ?? []) as { line_id: string; display_name: string; section_name: string }[]) {
          const c = containers.get(l.line_id);
          out.push({
            key: `${m.id}:${l.line_id}`,
            menuId: m.id,
            name: l.display_name,
            section: l.section_name,
            count: c && c > 0 ? c : 1,
            // Partijgerechten (met schalen) staan standaard aan.
            selected: Boolean(c && c > 0),
          });
        }
      }
      if (!cancelled) {
        setRows(out);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menuKey, companyId]);

  // Afdrukken zodra de stickers in de pagina staan.
  useEffect(() => {
    if (!job) return;
    const t = setTimeout(() => window.print(), 80);
    return () => clearTimeout(t);
  }, [job]);

  const update = (key: string, patch: Partial<Row>) =>
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const chosen = rows.filter((r) => r.selected && r.count > 0);
  const total = chosen.reduce((t, r) => t + r.count, 0);

  function print() {
    const labels: Label[] = [];
    for (const r of chosen) {
      for (let i = 1; i <= r.count; i++) {
        labels.push({
          product: r.name,
          date,
          party: partyName,
          index: numbered && r.count > 1 ? `${i}/${r.count}` : null,
        });
      }
    }
    setJob({ labels, nonce: Date.now() });
  }

  const allOn = rows.length > 0 && rows.every((r) => r.selected);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 print:hidden">
      <div className="mt-8 w-full max-w-3xl rounded-lg bg-surface shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <p className="font-semibold">Stickers voor de partij</p>
          <button type="button" onClick={onClose} className="text-muted hover:text-foreground">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-4 p-5">
          <div className="grid gap-3 sm:grid-cols-[1fr_10rem_10rem]">
            <label className="flex flex-col text-xs text-muted">
              Partij / klant op de sticker
              <input value={partyName} onChange={(e) => setPartyName(e.target.value)} className="input mt-1" />
            </label>
            <label className="flex flex-col text-xs text-muted">
              Datum
              <input type="date" value={date ?? ""} onChange={(e) => setDate(e.target.value)} className="input mt-1" />
            </label>
            <label className="flex flex-col text-xs text-muted">
              Formaat
              <select
                value={format}
                onChange={(e) => {
                  setFormat(e.target.value);
                  writeStickerFormat(e.target.value);
                }}
                className="input mt-1"
              >
                {STICKER_FORMATS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="max-h-[50vh] overflow-y-auto rounded-md border border-border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-surface">
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted">
                  <th className="w-10 px-3 py-2">
                    <input
                      type="checkbox"
                      checked={allOn}
                      onChange={() => setRows((prev) => prev.map((r) => ({ ...r, selected: !allOn })))}
                    />
                  </th>
                  <th className="px-2 py-2 font-medium">Product</th>
                  <th className="px-2 py-2 font-medium">Onderdeel</th>
                  <th className="px-3 py-2 text-right font-medium">Aantal stickers</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} className={r.selected ? "border-b border-border" : "border-b border-border text-muted"}>
                    <td className="px-3 py-1.5">
                      <input type="checkbox" checked={r.selected} onChange={() => update(r.key, { selected: !r.selected })} />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        value={r.name}
                        onChange={(e) => update(r.key, { name: e.target.value })}
                        className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 hover:border-border focus:border-teal"
                      />
                    </td>
                    <td className="px-2 py-1.5 text-xs text-muted">{r.section}</td>
                    <td className="px-3 py-1.5">
                      <span className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => update(r.key, { count: Math.max(0, r.count - 1), selected: true })}
                          className="rounded border border-border p-1 hover:border-teal"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          value={r.count}
                          onChange={(e) =>
                            update(r.key, { count: Math.max(0, Math.round(Number(e.target.value) || 0)), selected: true })
                          }
                          className="w-14 rounded border border-border bg-surface px-1.5 py-0.5 text-right tabular"
                        />
                        <button
                          type="button"
                          onClick={() => update(r.key, { count: r.count + 1, selected: true })}
                          className="rounded border border-border p-1 hover:border-teal"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-3 py-6 text-center text-muted">
                      {loading ? "Laden…" : "Geen regels in dit menu."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={numbered} onChange={(e) => setNumbered(e.target.checked)} />
              Nummeren (1/8, 2/8 …)
            </label>
            <div className="flex items-center gap-3">
              {chosen[0] && (
                <div className="origin-right scale-75 rounded border border-border">
                  <PartyLabel
                    label={{ product: chosen[0].name, date, party: partyName, index: numbered && chosen[0].count > 1 ? `1/${chosen[0].count}` : null }}
                    format={format}
                  />
                </div>
              )}
              <Button disabled={total === 0 || !partyName.trim()} onClick={print}>
                <Printer className="h-4 w-4" />
                {total} sticker{total === 1 ? "" : "s"} printen
              </Button>
            </div>
          </div>
        </div>
      </div>
      {job && <LabelPrintArea key={job.nonce} labels={job.labels} format={format} />}
    </div>
  );
}

interface Label {
  product: string;
  date: string | null;
  party: string;
  index: string | null;
}

/** Eén partijsticker: product groot, datum vet, partij eronder. */
function PartyLabel({ label, format }: { label: Label; format: string }) {
  const f = findFormat(format);
  const boxRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  // Tekst zo groot mogelijk laten passen (zelfde aanpak als de HACCP-sticker).
  useLayoutEffect(() => {
    const box = boxRef.current;
    const inner = innerRef.current;
    if (!box || !inner) return;
    const cs = getComputedStyle(box);
    const w = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const h = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    if (w <= 0 || h <= 0) return;
    let lo = 4;
    let hi = 40;
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2;
      box.style.fontSize = `${mid}pt`;
      if (inner.scrollWidth <= w + 0.5 && inner.offsetHeight <= h + 0.5) lo = mid;
      else hi = mid;
    }
    box.style.fontSize = `${lo}pt`;
  });
  return (
    <div
      ref={boxRef}
      className="flex flex-col justify-center overflow-hidden bg-white text-black"
      style={{
        width: `${f.widthMm}mm`,
        height: `${f.heightMm}mm`,
        padding: "1.5mm 2mm",
        fontSize: "8pt",
        lineHeight: 1.1,
        fontFamily: "Arial, Helvetica, sans-serif",
        boxSizing: "border-box",
      }}
    >
      <div ref={innerRef} className="flex flex-col" style={{ gap: "0.2em" }}>
        <p className="font-extrabold uppercase" style={{ fontSize: "1.6em", lineHeight: 1.0, overflowWrap: "anywhere" }}>
          {label.product}
        </p>
        <p className="whitespace-nowrap font-extrabold" style={{ fontSize: "1.4em" }}>
          {label.date ? formatDateNL(label.date) : ""}
          {label.index && <span className="ml-2 font-normal" style={{ fontSize: "0.7em" }}>{label.index}</span>}
        </p>
        <p className="whitespace-nowrap font-bold" style={{ fontSize: "1.2em" }}>
          {label.party}
        </p>
      </div>
    </div>
  );
}

/** Wat er geprint wordt: één sticker per pagina, paginaformaat = stickerformaat. */
function LabelPrintArea({ labels, format }: { labels: Label[]; format: string }) {
  const f = findFormat(format);
  if (typeof document === "undefined") return null;
  return createPortal(
    <>
      <div className="party-sticker-print-area">
        {labels.map((l, i) => (
          <div key={i} className="party-sticker-page">
            <PartyLabel label={l} format={format} />
          </div>
        ))}
      </div>
      <style>{`
        .party-sticker-print-area { position: fixed; left: -10000px; top: 0; pointer-events: none; }
        @media print {
          @page { size: ${f.widthMm}mm ${f.heightMm}mm; margin: 0; }
          html, body {
            background: #fff !important; margin: 0 !important; padding: 0 !important;
            height: auto !important; min-height: 0 !important; overflow: visible !important;
          }
          body > *:not(.party-sticker-print-area) { display: none !important; }
          .party-sticker-print-area { position: static !important; left: auto !important; top: auto !important; }
          .party-sticker-page {
            width: ${f.widthMm}mm; height: ${f.heightMm}mm; overflow: hidden;
            break-after: page; page-break-after: always; break-inside: avoid;
          }
          .party-sticker-page:last-child { break-after: auto; page-break-after: auto; }
        }
      `}</style>
    </>,
    document.body,
  );
}
