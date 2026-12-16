"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, Replace, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export type ReplaceKind = "product" | "halfproduct";
export type ReplaceIntent = "verwijderen" | "archiveren" | "vervangen";
export type ReplaceOutcome = "verwijderd" | "gearchiveerd" | "vervangen";

interface Usage {
  place: "recept" | "menu" | "verkoopproduct";
  owner_id: string;
  owner_name: string;
  owner_kind: string;
  quantity: number | null;
  unit_name: string | null;
  unit_dimension: string | null;
}

interface Candidate {
  id: string;
  name: string;
  extra: string | null;
  /** Dimensies waarin dit item te gebruiken is (eigen eenheid + gewicht per stuk). */
  dims: string[];
}

const KIND_LABEL: Record<ReplaceKind, string> = { product: "ingrediënt", halfproduct: "halfproduct" };

/**
 * Een ingrediënt of halfproduct vervangen door een alternatief, overal waar
 * het gebruikt wordt (recepten, menu's & buffetten, verkoopproducten), en
 * daarna eventueel verwijderen of archiveren.
 */
export function ReplaceItemDialog({
  kind,
  item,
  intent,
  onClose,
  onDone,
}: {
  kind: ReplaceKind;
  item: { id: string; name: string };
  intent: ReplaceIntent;
  onClose: () => void;
  onDone: (outcome: ReplaceOutcome) => void;
}) {
  const [usage, setUsage] = useState<Usage[] | null>(null);
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [choice, setChoice] = useState<Candidate | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = KIND_LABEL[kind];

  useEffect(() => {
    void createClient()
      .rpc("item_usage", { p_kind: kind, p_id: item.id })
      .then(({ data }) => setUsage((data as Usage[]) ?? []));
  }, [kind, item.id]);

  // Alternatieven zoeken (vanaf 2 tekens).
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      const supabase = createClient();
      const like = `%${q.replace(/[%_]/g, "")}%`;
      if (kind === "product") {
        const [{ data: a }, { data: b }] = await Promise.all([
          supabase
            .from("products")
            .select(
              "id, name, custom_name, is_active, base_unit:units!products_base_unit_id_fkey(dimension), avg_unit:units!products_avg_unit_id_fkey(dimension), avg_unit_quantity, supplier_products(valid_to, suppliers(name))",
            )
            .ilike("name", like)
            .neq("id", item.id)
            .limit(30),
          supabase
            .from("products")
            .select(
              "id, name, custom_name, is_active, base_unit:units!products_base_unit_id_fkey(dimension), avg_unit:units!products_avg_unit_id_fkey(dimension), avg_unit_quantity, supplier_products(valid_to, suppliers(name))",
            )
            .ilike("custom_name", like)
            .neq("id", item.id)
            .limit(30),
        ]);
        const seen = new Set<string>();
        const out: Candidate[] = [];
        for (const p of [...(a ?? []), ...(b ?? [])] as unknown as {
          id: string;
          name: string;
          custom_name: string | null;
          is_active: boolean | null;
          base_unit: { dimension: string } | null;
          avg_unit: { dimension: string } | null;
          avg_unit_quantity: number | null;
          supplier_products: { valid_to: string | null; suppliers: { name: string } | { name: string }[] | null }[];
        }[]) {
          if (seen.has(p.id) || p.is_active === false) continue;
          seen.add(p.id);
          const sups = [
            ...new Set(
              (p.supplier_products ?? [])
                .filter((s) => !s.valid_to)
                .map((s) => (Array.isArray(s.suppliers) ? s.suppliers[0]?.name : s.suppliers?.name))
                .filter(Boolean) as string[],
            ),
          ];
          const dims = [p.base_unit?.dimension, p.avg_unit_quantity ? p.avg_unit?.dimension : null].filter(
            Boolean,
          ) as string[];
          out.push({ id: p.id, name: p.custom_name?.trim() || p.name, extra: sups.join(", ") || null, dims });
        }
        if (!cancelled) setCandidates(out);
      } else {
        const { data } = await supabase
          .from("recipes")
          .select("id, name, status, piece_quantity, base_unit:units!recipes_base_unit_id_fkey(dimension)")
          .eq("recipe_kind", "halfproduct")
          .neq("status", "vervallen")
          .neq("id", item.id)
          .ilike("name", like)
          .limit(40);
        const out = ((data ?? []) as unknown as {
          id: string;
          name: string;
          piece_quantity: number | null;
          base_unit: { dimension: string } | null;
        }[]).map((r) => ({
          id: r.id,
          name: r.name,
          extra: null,
          dims: [r.base_unit?.dimension, r.piece_quantity ? "gewicht" : null].filter(Boolean) as string[],
        }));
        if (!cancelled) setCandidates(out);
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, kind, item.id]);

  // Regels waarvan de eenheid niet past bij het alternatief (bv. stuks ↔ gram zonder gewicht per stuk).
  const mismatches = useMemo(() => {
    if (!choice || !usage) return [];
    const ok = new Set(choice.dims);
    // Gewicht en inhoud rekenen we 1:1 om (ml ≈ gram).
    if (ok.has("gewicht")) ok.add("inhoud");
    if (ok.has("inhoud")) ok.add("gewicht");
    return usage.filter((u) => u.unit_dimension && ok.size > 0 && !ok.has(u.unit_dimension));
  }, [choice, usage]);

  const count = usage?.length ?? 0;
  const shown = query.trim().length >= 2 ? candidates : [];

  async function archiveItem() {
    const supabase = createClient();
    const { error: e } =
      kind === "product"
        ? await supabase.from("products").update({ is_active: false }).eq("id", item.id)
        : await supabase.from("recipes").update({ status: "vervallen" as const }).eq("id", item.id);
    if (e) throw new Error("Archiveren mislukt: " + e.message);
  }

  async function deleteItem() {
    const supabase = createClient();
    if (kind === "halfproduct") {
      await supabase.from("sales_products").delete().eq("auto_generated_from_recipe_id", item.id);
      const { error: e } = await supabase.from("recipes").delete().eq("id", item.id);
      if (e) throw e;
    } else {
      const { error: e } = await supabase.from("products").delete().eq("id", item.id);
      if (e) throw e;
    }
  }

  async function run(replace: boolean, then: "verwijderen" | "archiveren" | null) {
    setBusy(true);
    setError(null);
    try {
      if (replace && choice && count > 0) {
        const { error: e } = await createClient().rpc("replace_item_usage", {
          p_kind: kind,
          p_old: item.id,
          p_new: choice.id,
        });
        if (e) throw new Error("Vervangen mislukt: " + e.message);
      }
      if (then === "archiveren") {
        await archiveItem();
        onDone("gearchiveerd");
      } else if (then === "verwijderen") {
        try {
          await deleteItem();
          onDone("verwijderd");
        } catch (e) {
          const code = (e as { code?: string }).code;
          if (code === "23503") {
            // Nog historie (nacalculatie, afval, …): dan archiveren.
            if (
              window.confirm(
                `"${item.name}" ${replace ? "is overal vervangen, maar " : ""}heeft nog historie (bv. nacalculatie of afvalregistratie) en kan daarom niet verwijderd worden. In plaats daarvan archiveren?`,
              )
            ) {
              await archiveItem();
              onDone("gearchiveerd");
            } else if (replace) {
              onDone("vervangen");
            }
          } else {
            throw new Error("Verwijderen mislukt: " + ((e as Error).message ?? ""));
          }
        }
      } else {
        onDone("vervangen");
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const title =
    intent === "verwijderen"
      ? `${cap(label)} verwijderen`
      : intent === "archiveren"
        ? `${cap(label)} archiveren`
        : `${cap(label)} overal vervangen`;

  const byPlace = (p: Usage["place"]) => (usage ?? []).filter((u) => u.place === p);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4">
      <div className="mt-10 w-full max-w-2xl rounded-lg bg-surface shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <p className="font-semibold">{title}</p>
          <button type="button" onClick={onClose} className="text-muted hover:text-foreground">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-sm">
          <p>
            <span className="font-semibold">{item.name}</span>{" "}
            {usage === null
              ? "— gebruik controleren…"
              : count === 0
                ? "wordt nergens gebruikt."
                : `wordt op ${count} plek${count === 1 ? "" : "ken"} gebruikt:`}
          </p>

          {count > 0 && (
            <div className="max-h-48 overflow-y-auto rounded-md border border-border">
              {(["recept", "menu", "verkoopproduct"] as const).map((p) =>
                byPlace(p).length ? (
                  <div key={p}>
                    <p className="bg-background px-3 py-1 text-xs font-medium uppercase tracking-wide text-muted">
                      {p === "recept" ? "Recepten" : p === "menu" ? "Menu's & buffetten" : "Verkoopproducten"}
                    </p>
                    {byPlace(p).map((u, i) => (
                      <div key={`${u.owner_id}-${i}`} className="flex justify-between gap-2 px-3 py-1">
                        <span className="truncate">
                          {u.owner_name}
                          <span className="ml-1 text-xs text-muted">{u.owner_kind}</span>
                        </span>
                        <span
                          className={cn(
                            "shrink-0 tabular text-muted",
                            mismatches.includes(u) && "font-medium text-copper",
                          )}
                        >
                          {u.quantity !== null ? Number(u.quantity).toLocaleString("nl-NL") : ""} {u.unit_name ?? ""}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null,
              )}
            </div>
          )}

          {(count > 0 || intent === "vervangen") && (
            <div className="space-y-2">
              <p className="font-medium">
                Is er een alternatief? {count > 0 && <span className="font-normal text-muted">Dan wordt het overal vervangen.</span>}
              </p>
              {choice ? (
                <div className="flex items-center justify-between gap-2 rounded-md border border-teal bg-teal/5 px-3 py-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-muted line-through">{item.name}</span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-teal" />
                    <span className="truncate font-medium">{choice.name}</span>
                    {choice.extra && <span className="shrink-0 text-xs text-copper">{choice.extra}</span>}
                  </span>
                  <button type="button" onClick={() => setChoice(null)} className="text-xs text-muted hover:text-foreground">
                    Anders kiezen
                  </button>
                </div>
              ) : (
                <>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input
                      autoFocus
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={`Zoek een ander ${label}…`}
                      className="input pl-9"
                    />
                  </div>
                  {shown.length > 0 && (
                    <div className="max-h-56 overflow-y-auto rounded-md border border-border">
                      {shown.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setChoice(c)}
                          className="flex w-full items-center justify-between gap-2 border-b border-border px-3 py-2 text-left last:border-0 hover:bg-background"
                        >
                          <span className="truncate">{c.name}</span>
                          {c.extra && <span className="shrink-0 text-xs font-medium text-copper">{c.extra}</span>}
                        </button>
                      ))}
                    </div>
                  )}
                  {query.trim().length >= 2 && shown.length === 0 && (
                    <p className="text-xs text-muted">Niets gevonden.</p>
                  )}
                </>
              )}
              {mismatches.length > 0 && (
                <p className="flex items-start gap-1.5 rounded-md bg-copper/10 px-3 py-2 text-xs text-copper">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {mismatches.length} regel{mismatches.length === 1 ? "" : "s"} gebruik{mismatches.length === 1 ? "t" : "en"} een
                  eenheid die niet past bij het alternatief (bv. stuks waar het alternatief in gram is). De hoeveelheden
                  blijven staan; controleer die regels na het vervangen.
                </p>
              )}
              {count > 0 && (
                <p className="text-xs text-muted">
                  Hoeveelheden en eenheden blijven gelijk. Historie (nacalculatie, afval, productie) blijft bij het oude {label}.
                </p>
              )}
            </div>
          )}

          {error && <p className="text-danger">{error}</p>}

          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
            <Button variant="secondary" onClick={onClose} disabled={busy}>
              Annuleren
            </Button>
            {intent === "vervangen" && (
              <Button disabled={busy || !choice || count === 0} onClick={() => void run(true, null)}>
                <Replace className="h-4 w-4" />
                Overal vervangen ({count})
              </Button>
            )}
            {intent === "archiveren" && (
              <>
                {count > 0 && (
                  <Button variant="secondary" disabled={busy || usage === null} onClick={() => void run(false, "archiveren")}>
                    Archiveren zonder vervangen
                  </Button>
                )}
                <Button
                  disabled={busy || usage === null || (count > 0 && !choice)}
                  onClick={() => void run(count > 0, "archiveren")}
                >
                  {count > 0 ? "Vervangen en archiveren" : "Archiveren"}
                </Button>
              </>
            )}
            {intent === "verwijderen" && (
              <>
                {count > 0 && (
                  <Button variant="secondary" disabled={busy || usage === null} onClick={() => void run(false, "archiveren")}>
                    Niet vervangen, alleen archiveren
                  </Button>
                )}
                <Button
                  variant="danger"
                  disabled={busy || usage === null || (count > 0 && !choice)}
                  onClick={() => void run(count > 0, "verwijderen")}
                >
                  {count > 0 ? "Vervangen en verwijderen" : "Definitief verwijderen"}
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
