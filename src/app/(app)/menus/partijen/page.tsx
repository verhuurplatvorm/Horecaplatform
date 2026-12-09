"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Archive, PartyPopper, Plus, Search } from "lucide-react";
import { Topbar } from "@/components/layout/topbar";
import { MenusTabs } from "@/components/menus/menus-tabs";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useCompanyScope } from "@/components/company-context";
import { usePermissions } from "@/components/permissions/permissions-context";
import { createClient } from "@/lib/supabase/client";
import { getCurrentGroupId } from "@/lib/supabase/current-group";
import { loadPartyParts, type PartyPart } from "@/lib/menus/party-data";
import { foodcostPct } from "@/lib/menus/sales";
import { cn } from "@/lib/utils";
import type { EventParty } from "@/lib/types/database";

/**
 * Samengestelde partijen: één evenement met meerdere onderdelen, elk met een
 * eigen aantal personen (bv. 40 man lunch, 50 man barbecue, 30 man dessert).
 */
export default function PartiesPage() {
  const router = useRouter();
  const { activeCompanyIds } = useCompanyScope();
  const referenceCompanyId = activeCompanyIds[0] ?? null;
  const { can } = usePermissions();
  const canViewFinancial = can("menukaarten").canViewFinancial;

  const [parties, setParties] = useState<EventParty[]>([]);
  const [parts, setParts] = useState<PartyPart[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [showArchive, setShowArchive] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDate, setNewDate] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supabase = createClient();
      const { data } = await supabase
        .from("event_parties")
        .select("*")
        .order("service_date", { ascending: false, nullsFirst: true })
        .order("created_at", { ascending: false });
      const list = (data as EventParty[]) ?? [];
      if (cancelled) return;
      setParties(list);
      setLoading(false);
      const p = await loadPartyParts(
        supabase,
        list.map((x) => x.id),
        referenceCompanyId,
        canViewFinancial,
      );
      if (!cancelled) setParts(p);
    })();
    return () => {
      cancelled = true;
    };
  }, [referenceCompanyId, canViewFinancial]);

  const partsBy = useMemo(() => {
    const m = new Map<string, PartyPart[]>();
    for (const p of parts) {
      if (!p.party_id) continue;
      m.set(p.party_id, [...(m.get(p.party_id) ?? []), p]);
    }
    return m;
  }, [parts]);

  const q = query.trim().toLowerCase();
  const visible = parties.filter((p) => {
    if (q) {
      const hay = [p.name, p.notes, ...(partsBy.get(p.id) ?? []).map((x) => x.name)].join(" ").toLowerCase();
      return hay.includes(q);
    }
    return showArchive ? Boolean(p.archived_at) : !p.archived_at;
  });
  const archivedCount = parties.filter((p) => p.archived_at).length;

  async function create() {
    if (!newName.trim()) return;
    const supabase = createClient();
    const groupId = await getCurrentGroupId(supabase);
    if (!groupId) return window.alert("Geen groep gevonden.");
    const { data, error } = await supabase
      .from("event_parties")
      .insert({
        group_id: groupId,
        company_id: activeCompanyIds.length === 1 ? activeCompanyIds[0] : null,
        name: newName.trim(),
        service_date: newDate || null,
      })
      .select("id")
      .single();
    if (error || !data) return window.alert("Aanmaken mislukt: " + (error?.message ?? ""));
    router.push(`/menus/partijen/${data.id}`);
  }

  const eur = (n: number) => `€ ${n.toLocaleString("nl-NL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <>
      <Topbar title="Menu's & buffetten" />
      <div className="px-4 pt-3 md:px-6">
        <MenusTabs />
      </div>
      <main className="space-y-4 p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">
            Stel een partij samen uit meerdere onderdelen met elk een eigen aantal personen — bv. 40 man
            lunch, 50 man barbecue en 30 man dessertbuffet.
          </p>
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" />
            Nieuwe partij
          </Button>
        </div>

        {creating && (
          <Card>
            <CardContent className="flex flex-wrap items-end gap-3 pt-5">
              <label className="flex min-w-64 flex-1 flex-col text-xs text-muted">
                Naam van de partij
                <input
                  autoFocus
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && void create()}
                  placeholder="bv. Bruiloft Jansen"
                  className="input mt-1"
                />
              </label>
              <label className="flex flex-col text-xs text-muted">
                Datum
                <input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} className="input mt-1" />
              </label>
              <Button disabled={!newName.trim()} onClick={() => void create()}>
                Aanmaken
              </Button>
              <Button variant="secondary" onClick={() => setCreating(false)}>
                Annuleren
              </Button>
            </CardContent>
          </Card>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-64 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Zoeken in partijen en onderdelen…"
              className="h-10 w-full rounded-md border border-border bg-surface pl-9 pr-3 text-sm"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowArchive((v) => !v)}
            className={cn(
              "flex items-center gap-1.5 rounded-md border px-3 py-2 text-sm",
              showArchive ? "border-teal bg-teal/10 text-teal" : "border-border text-muted hover:text-foreground",
            )}
          >
            <Archive className="h-4 w-4" />
            Archief ({archivedCount})
          </button>
        </div>

        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted">
                    <th className="px-4 py-2 font-medium">Partij</th>
                    <th className="px-3 py-2 font-medium">Datum</th>
                    <th className="px-3 py-2 font-medium">Onderdelen</th>
                    {canViewFinancial && (
                      <>
                        <th className="px-3 py-2 text-right font-medium">Kostprijs</th>
                        <th className="px-3 py-2 text-right font-medium">Omzet excl.</th>
                        <th className="px-3 py-2 text-right font-medium">Foodcost</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((p) => {
                    const list = partsBy.get(p.id) ?? [];
                    const incomplete = list.some((x) => x.costStatus?.isComplete === false);
                    const cost = list.reduce((t, x) => t + (x.totalCost ?? 0), 0);
                    const food = list.reduce((t, x) => t + x.foodExcl, 0);
                    const total = list.reduce((t, x) => t + x.totalExcl, 0);
                    const fc = incomplete ? null : foodcostPct(cost, food);
                    return (
                      <tr
                        key={p.id}
                        onClick={() => router.push(`/menus/partijen/${p.id}`)}
                        className="cursor-pointer border-b border-border last:border-0 hover:bg-background"
                      >
                        <td className="px-4 py-2.5 font-medium">
                          <Link href={`/menus/partijen/${p.id}`} className="hover:text-teal">
                            {p.name}
                          </Link>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-muted">
                          {p.service_date ? new Date(p.service_date).toLocaleDateString("nl-NL") : "—"}
                        </td>
                        <td className="px-3 py-2.5 text-muted">
                          {list.length === 0
                            ? "nog leeg"
                            : list.map((x) => `${x.person_count}× ${x.name}`).join(" · ")}
                        </td>
                        {canViewFinancial && (
                          <>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right tabular">
                              {list.length ? eur(cost) : "—"}
                              {incomplete && <span className="ml-1 text-xs text-copper">onvolledig</span>}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right tabular">
                              {total > 0 ? eur(total) : "—"}
                            </td>
                            <td
                              className={cn(
                                "whitespace-nowrap px-3 py-2.5 text-right tabular",
                                fc !== null && (fc > 33 ? "text-danger" : "text-success"),
                              )}
                            >
                              {fc !== null ? `${fc.toFixed(1)}%` : "—"}
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                  {visible.length === 0 && (
                    <tr>
                      <td colSpan={canViewFinancial ? 6 : 3} className="px-4 py-10 text-center text-muted">
                        {loading ? (
                          "Laden…"
                        ) : (
                          <span className="inline-flex items-center gap-2">
                            <PartyPopper className="h-4 w-4" />
                            {showArchive ? "Geen gearchiveerde partijen." : "Nog geen partijen. Klik op Nieuwe partij."}
                          </span>
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </main>
    </>
  );
}
