"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Plus,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { Topbar } from "@/components/layout/topbar";
import { MenusTabs } from "@/components/menus/menus-tabs";
import { PartyOrderList } from "@/components/menus/party-order-list";
import { PartyStickersButton } from "@/components/menus/party-stickers";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCompanyScope } from "@/components/company-context";
import { usePermissions } from "@/components/permissions/permissions-context";
import { createClient } from "@/lib/supabase/client";
import { getCurrentGroupId } from "@/lib/supabase/current-group";
import { loadPartyParts, type PartyPart } from "@/lib/menus/party-data";
import { foodcostPct } from "@/lib/menus/sales";
import { cn } from "@/lib/utils";
import type { EventMenu, EventParty } from "@/lib/types/database";

const TABS = [
  { key: "onderdelen", label: "Onderdelen" },
  { key: "bestellijst", label: "Bestellijst (alles samen)" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

type Source = Pick<EventMenu, "id" | "name" | "menu_type" | "is_template" | "person_count" | "archived_at">;

export default function PartyDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { activeCompanyIds } = useCompanyScope();
  const referenceCompanyId = activeCompanyIds[0] ?? null;
  const { can } = usePermissions();
  const canViewFinancial = can("menukaarten").canViewFinancial;

  const [party, setParty] = useState<EventParty | null>(null);
  const [parts, setParts] = useState<PartyPart[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabKey>("onderdelen");
  const [busy, setBusy] = useState(false);

  // Onderdeel toevoegen
  const [adding, setAdding] = useState(false);
  const [sources, setSources] = useState<Source[]>([]);
  const [sourceQuery, setSourceQuery] = useState("");
  const [source, setSource] = useState<Source | null>(null);
  const [partName, setPartName] = useState("");
  const [partPersons, setPartPersons] = useState("");

  const load = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase.from("event_parties").select("*").eq("id", id).maybeSingle();
    setParty((data as EventParty) ?? null);
    if (data) setParts(await loadPartyParts(supabase, [id], referenceCompanyId, canViewFinancial));
    setLoading(false);
  }, [id, referenceCompanyId, canViewFinancial]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function openAdd() {
    setAdding(true);
    if (sources.length) return;
    const { data } = await createClient()
      .from("event_menus")
      .select("id, name, menu_type, is_template, person_count, archived_at")
      .is("party_id", null)
      .order("is_template", { ascending: false })
      .order("name");
    setSources(((data as Source[]) ?? []).filter((s) => !s.archived_at));
  }

  async function saveParty(patch: Partial<EventParty>) {
    if (!party) return;
    setParty({ ...party, ...patch });
    const supabase = createClient();
    const { error } = await supabase
      .from("event_parties")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", party.id);
    if (error) return window.alert("Opslaan mislukt: " + error.message);
    // Datum van de partij geldt ook voor alle onderdelen (werklijst, keukenlijsten).
    if (patch.service_date !== undefined && parts.length) {
      await supabase.from("event_menus").update({ service_date: patch.service_date }).eq("party_id", party.id);
      setParts((prev) => prev.map((p) => ({ ...p, service_date: patch.service_date ?? null })));
    }
  }

  async function addPart() {
    if (!party) return;
    const persons = Number(partPersons);
    if (!(persons > 0)) return window.alert("Vul het aantal personen in.");
    setBusy(true);
    const supabase = createClient();
    const nextSort = parts.reduce((m, p) => Math.max(m, p.party_sort ?? 0), 0) + 1;
    let newId: string | null = null;
    if (source) {
      const { data, error } = await supabase.rpc("event_menu_copy", {
        p_source_id: source.id,
        p_name: partName.trim() || source.name,
        p_person_count: persons,
        p_service_date: party.service_date,
        p_company_id: party.company_id ?? referenceCompanyId,
        p_as_template: false,
      });
      if (error || !data) {
        setBusy(false);
        return window.alert("Toevoegen mislukt: " + (error?.message ?? ""));
      }
      newId = data as string;
      await supabase
        .from("event_menus")
        .update({ party_id: party.id, party_sort: nextSort, folder_id: null })
        .eq("id", newId);
    } else {
      if (!partName.trim()) {
        setBusy(false);
        return window.alert("Geef het onderdeel een naam of kies een menu.");
      }
      const groupId = await getCurrentGroupId(supabase);
      const { data, error } = await supabase
        .from("event_menus")
        .insert({
          group_id: groupId ?? party.group_id,
          company_id: party.company_id ?? (activeCompanyIds.length === 1 ? activeCompanyIds[0] : null),
          name: partName.trim(),
          person_count: persons,
          service_date: party.service_date,
          party_id: party.id,
          party_sort: nextSort,
        })
        .select("id")
        .single();
      if (error || !data) {
        setBusy(false);
        return window.alert("Toevoegen mislukt: " + (error?.message ?? ""));
      }
      newId = data.id as string;
    }
    setBusy(false);
    setAdding(false);
    setSource(null);
    setSourceQuery("");
    setPartName("");
    setPartPersons("");
    await load();
    // Leeg onderdeel: direct openen om het samen te stellen.
    if (!source && newId) router.push(`/menus/${newId}`);
  }

  async function setPersons(part: PartyPart, n: number) {
    if (!(n > 0) || n === part.person_count) return;
    const { error } = await createClient().from("event_menus").update({ person_count: n }).eq("id", part.id);
    if (error) return window.alert("Opslaan mislukt: " + error.message);
    await load();
  }

  async function renamePart(part: PartyPart, name: string) {
    const v = name.trim();
    if (!v || v === part.name) return;
    await createClient().from("event_menus").update({ name: v }).eq("id", part.id);
    setParts((prev) => prev.map((p) => (p.id === part.id ? { ...p, name: v } : p)));
  }

  async function movePart(index: number, dir: -1 | 1) {
    const j = index + dir;
    if (j < 0 || j >= parts.length) return;
    const next = [...parts];
    [next[index], next[j]] = [next[j], next[index]];
    setParts(next);
    const supabase = createClient();
    await Promise.all(next.map((p, i) => supabase.from("event_menus").update({ party_sort: i + 1 }).eq("id", p.id)));
  }

  async function removePart(part: PartyPart) {
    if (
      !window.confirm(
        `Onderdeel "${part.name}" uit deze partij verwijderen? Dit onderdeel (de kopie met ${part.person_count} personen) wordt verwijderd; het oorspronkelijke menu of sjabloon blijft bestaan.`,
      )
    )
      return;
    const { error } = await createClient().from("event_menus").delete().eq("id", part.id);
    if (error) return window.alert("Verwijderen mislukt: " + error.message);
    setParts((prev) => prev.filter((p) => p.id !== part.id));
  }

  async function deleteParty() {
    if (!party) return;
    if (
      !window.confirm(
        `Partij "${party.name}" definitief verwijderen? De ${parts.length} onderdelen van deze partij worden ook verwijderd. Sjablonen, gerechten en ingrediënten blijven bestaan.\n\nLiever bewaren? Kies dan Archiveren.`,
      )
    )
      return;
    const { error } = await createClient().from("event_parties").delete().eq("id", party.id);
    if (error) return window.alert("Verwijderen mislukt: " + error.message);
    router.push("/menus/partijen");
  }

  const filteredSources = useMemo(() => {
    const q = sourceQuery.trim().toLowerCase();
    return sources.filter((s) => !q || `${s.name} ${s.menu_type ?? ""}`.toLowerCase().includes(q)).slice(0, 40);
  }, [sources, sourceQuery]);

  if (loading)
    return (
      <>
        <Topbar title="Partij" />
        <main className="p-6 text-sm text-muted">Partij laden…</main>
      </>
    );
  if (!party)
    return (
      <>
        <Topbar title="Partij" />
        <main className="p-6 text-sm text-danger">Deze partij bestaat niet (meer).</main>
      </>
    );

  const eur = (n: number) => `€ ${n.toLocaleString("nl-NL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const incomplete = parts.some((p) => p.costStatus?.isComplete === false);
  const totalCost = parts.reduce((t, p) => t + (p.totalCost ?? 0), 0);
  const totalFood = parts.reduce((t, p) => t + p.foodExcl, 0);
  const totalExcl = parts.reduce((t, p) => t + p.totalExcl, 0);
  const totalIncl = parts.reduce((t, p) => t + p.totalIncl, 0);
  const fc = incomplete ? null : foodcostPct(totalCost, totalFood);
  const maxGuests = parts.reduce((m, p) => Math.max(m, p.person_count), 0);

  return (
    <>
      <Topbar title={party.name} />
      <div className="px-4 pt-3 md:px-6">
        <MenusTabs />
      </div>
      <main className="max-w-7xl space-y-4 p-4 md:p-6">
        <Card>
          <CardContent className="grid gap-3 pt-5 sm:grid-cols-[1fr_auto_auto]">
            <label className="flex flex-col text-xs text-muted">
              Naam van de partij
              <input
                value={party.name}
                onChange={(e) => setParty({ ...party, name: e.target.value })}
                onBlur={(e) => e.target.value.trim() && void saveParty({ name: e.target.value.trim() })}
                className="input mt-1 text-base font-semibold text-foreground"
              />
            </label>
            <label className="flex flex-col text-xs text-muted">
              Datum
              <input
                type="date"
                value={party.service_date ?? ""}
                onChange={(e) => void saveParty({ service_date: e.target.value || null })}
                className="input mt-1"
              />
            </label>
            <label className="flex flex-col text-xs text-muted">
              Status
              <select
                value={party.status}
                onChange={(e) => void saveParty({ status: e.target.value })}
                className="input mt-1"
              >
                <option value="concept">Concept</option>
                <option value="definitief">Definitief</option>
                <option value="uitgevoerd">Uitgevoerd</option>
                <option value="vervallen">Vervallen</option>
              </select>
            </label>
            <label className="flex flex-col text-xs text-muted sm:col-span-3">
              Opmerkingen
              <textarea
                rows={2}
                value={party.notes ?? ""}
                onChange={(e) => setParty({ ...party, notes: e.target.value })}
                onBlur={(e) => void saveParty({ notes: e.target.value || null })}
                className="input mt-1"
              />
            </label>
            {party.archived_at && (
              <p className="text-xs font-medium text-copper sm:col-span-3">Deze partij staat in het archief.</p>
            )}
          </CardContent>
        </Card>

        <nav className="flex gap-1 border-b border-border">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={cn(
                "whitespace-nowrap border-b-2 px-3 py-1.5 text-sm",
                tab === t.key ? "border-teal font-medium text-teal" : "border-transparent text-muted hover:text-foreground",
              )}
            >
              {t.label}
            </button>
          ))}
        </nav>

        {tab === "onderdelen" && (
          <>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Onderdelen</CardTitle>
                <span className="flex gap-2">
                {parts.length > 0 && (
                  <PartyStickersButton
                    size="sm"
                    companyId={referenceCompanyId}
                    menus={parts.map((p) => ({ id: p.id, partyName: party.name, date: party.service_date ?? p.service_date }))}
                  />
                )}
                <Button size="sm" onClick={() => void openAdd()}>
                  <Plus className="h-3.5 w-3.5" />
                  Onderdeel toevoegen
                </Button>
                </span>
              </CardHeader>
              <CardContent className="p-0">
                {adding && (
                  <div className="space-y-3 border-y border-teal/30 bg-teal/5 px-5 py-4">
                    <div className="grid gap-3 sm:grid-cols-[1fr_1fr_8rem]">
                      <div>
                        <p className="mb-1 text-xs text-muted">Kies een menu of sjabloon (of laat leeg voor een leeg onderdeel)</p>
                        {source ? (
                          <div className="flex items-center justify-between rounded-md border border-teal bg-surface px-3 py-2 text-sm">
                            <span className="truncate font-medium">{source.name}</span>
                            <button type="button" onClick={() => setSource(null)} className="text-xs text-muted hover:text-foreground">
                              Anders kiezen
                            </button>
                          </div>
                        ) : (
                          <div className="relative">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                            <input
                              autoFocus
                              value={sourceQuery}
                              onChange={(e) => setSourceQuery(e.target.value)}
                              placeholder="Zoek bv. lunch, barbecue, dessert…"
                              className="input pl-9"
                            />
                          </div>
                        )}
                      </div>
                      <label className="flex flex-col text-xs text-muted">
                        Naam onderdeel
                        <input
                          value={partName}
                          onChange={(e) => setPartName(e.target.value)}
                          placeholder={source ? source.name : "bv. Lunch"}
                          className="input mt-1"
                        />
                      </label>
                      <label className="flex flex-col text-xs text-muted">
                        Personen
                        <input
                          type="number"
                          min={1}
                          value={partPersons}
                          onChange={(e) => setPartPersons(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && void addPart()}
                          className="input mt-1 text-right"
                        />
                      </label>
                    </div>
                    {!source && (
                      <div className="max-h-64 overflow-y-auto rounded-md border border-border bg-surface">
                        {filteredSources.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              setSource(s);
                              if (!partPersons) setPartPersons(String(s.person_count || ""));
                            }}
                            className="flex w-full items-center justify-between border-b border-border px-3 py-2 text-left text-sm last:border-0 hover:bg-background"
                          >
                            <span className="truncate">{s.name}</span>
                            <span className="ml-2 shrink-0 text-xs text-muted">
                              {s.is_template ? "sjabloon" : (s.menu_type ?? "menu")}
                            </span>
                          </button>
                        ))}
                        {filteredSources.length === 0 && (
                          <p className="px-3 py-4 text-center text-sm text-muted">Niets gevonden.</p>
                        )}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <Button size="sm" disabled={busy} onClick={() => void addPart()}>
                        {busy ? "Toevoegen…" : source ? "Toevoegen" : "Leeg onderdeel maken"}
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => setAdding(false)}>
                        Annuleren
                      </Button>
                      <p className="text-xs text-muted">
                        {source
                          ? "Er wordt een kopie gemaakt met dit aantal personen; het sjabloon blijft ongewijzigd."
                          : "Zonder menu maak je een leeg onderdeel en vul je het daarna zelf."}
                      </p>
                    </div>
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted">
                        <th className="w-14 px-2 py-2"></th>
                        <th className="px-3 py-2 font-medium">Onderdeel</th>
                        <th className="px-3 py-2 text-right font-medium">Personen</th>
                        {canViewFinancial && (
                          <>
                            <th className="px-3 py-2 text-right font-medium">Kostprijs</th>
                            <th className="px-3 py-2 text-right font-medium">p.p.</th>
                            <th className="px-3 py-2 text-right font-medium">Omzet excl.</th>
                            <th className="px-3 py-2 text-right font-medium">Foodcost</th>
                          </>
                        )}
                        <th className="px-3 py-2"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {parts.map((p, i) => {
                        const pIncomplete = p.costStatus?.isComplete === false;
                        const pFc = pIncomplete ? null : foodcostPct(p.totalCost, p.foodExcl);
                        return (
                          <tr key={p.id} className="group border-b border-border hover:bg-background/60">
                            <td className="px-2 py-1.5">
                              <span className="flex text-muted">
                                <button
                                  type="button"
                                  disabled={i === 0}
                                  onClick={() => void movePart(i, -1)}
                                  className="rounded p-1 hover:text-teal disabled:opacity-30"
                                  title="Omhoog"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={i === parts.length - 1}
                                  onClick={() => void movePart(i, 1)}
                                  className="rounded p-1 hover:text-teal disabled:opacity-30"
                                  title="Omlaag"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                              </span>
                            </td>
                            <td className="px-3 py-1.5">
                              <input
                                key={`n-${p.id}-${p.name}`}
                                defaultValue={p.name}
                                onBlur={(e) => void renamePart(p, e.target.value)}
                                className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 font-medium hover:border-border focus:border-teal focus:bg-surface"
                              />
                              <Link href={`/menus/${p.id}`} className="ml-1 inline-flex items-center gap-1 text-xs text-teal hover:underline">
                                Samenstelling, werklijst & bestellijst <ExternalLink className="h-3 w-3" />
                              </Link>
                            </td>
                            <td className="px-3 py-1.5 text-right">
                              <span className="inline-flex items-center gap-1">
                                <Users className="h-3.5 w-3.5 text-muted" />
                                <input
                                  key={`p-${p.id}-${p.person_count}`}
                                  type="number"
                                  min={1}
                                  defaultValue={p.person_count}
                                  onBlur={(e) => void setPersons(p, Number(e.target.value))}
                                  className="w-16 rounded border border-border bg-surface px-1.5 py-0.5 text-right tabular"
                                />
                              </span>
                            </td>
                            {canViewFinancial && (
                              <>
                                <td className="whitespace-nowrap px-3 py-1.5 text-right tabular">
                                  {p.totalCost !== null ? eur(p.totalCost) : "—"}
                                  {pIncomplete && <div className="text-xs text-copper">onvolledig</div>}
                                </td>
                                <td className="whitespace-nowrap px-3 py-1.5 text-right tabular text-muted">
                                  {p.totalCost !== null && p.person_count > 0 ? eur(p.totalCost / p.person_count) : "—"}
                                </td>
                                <td className="whitespace-nowrap px-3 py-1.5 text-right tabular">
                                  {p.totalExcl > 0 ? eur(p.totalExcl) : <span className="text-xs text-muted">geen prijs</span>}
                                </td>
                                <td
                                  className={cn(
                                    "whitespace-nowrap px-3 py-1.5 text-right tabular",
                                    pFc !== null && (pFc > 33 ? "text-danger" : "text-success"),
                                  )}
                                >
                                  {pFc !== null ? `${pFc.toFixed(1)}%` : "—"}
                                </td>
                              </>
                            )}
                            <td className="px-3 py-1.5 text-right">
                              <button
                                type="button"
                                onClick={() => void removePart(p)}
                                title="Onderdeel verwijderen"
                                className="text-muted opacity-40 hover:text-danger group-hover:opacity-100"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                      {parts.length === 0 && (
                        <tr>
                          <td colSpan={canViewFinancial ? 8 : 4} className="px-4 py-8 text-center text-muted">
                            Nog geen onderdelen. Voeg bv. een lunch, een barbecue en een dessertbuffet toe, elk met
                            een eigen aantal personen.
                          </td>
                        </tr>
                      )}
                    </tbody>
                    {parts.length > 0 && (
                      <tfoot>
                        <tr className="bg-background font-semibold">
                          <td></td>
                          <td className="px-3 py-2">Totaal partij</td>
                          <td className="px-3 py-2 text-right text-xs font-normal text-muted">
                            max. {maxGuests} gasten
                          </td>
                          {canViewFinancial && (
                            <>
                              <td className="whitespace-nowrap px-3 py-2 text-right tabular">
                                {eur(totalCost)}
                                {incomplete && <div className="text-xs font-normal text-copper">onvolledig</div>}
                              </td>
                              <td></td>
                              <td className="whitespace-nowrap px-3 py-2 text-right tabular">
                                {totalExcl > 0 ? eur(totalExcl) : "—"}
                              </td>
                              <td
                                className={cn(
                                  "whitespace-nowrap px-3 py-2 text-right tabular",
                                  fc !== null && (fc > 33 ? "text-danger" : "text-success"),
                                )}
                              >
                                {fc !== null ? `${fc.toFixed(1)}%` : "—"}
                              </td>
                            </>
                          )}
                          <td></td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </CardContent>
            </Card>

            {canViewFinancial && parts.length > 0 && (
              <Card>
                <CardContent className="grid gap-3 pt-5 sm:grid-cols-4">
                  <Summary label={incomplete ? "Bekende kosten" : "Totale kostprijs"} value={eur(totalCost)} />
                  <Summary label="Omzet excl. btw" value={totalExcl > 0 ? eur(totalExcl) : "—"} />
                  <Summary label="Totaal voor de klant incl. btw" value={totalIncl > 0 ? eur(totalIncl) : "—"} />
                  <Summary
                    label="Brutomarge eten"
                    value={incomplete ? "Kostprijs onvolledig" : totalFood > 0 ? eur(totalFood - totalCost) : "—"}
                  />
                </CardContent>
              </Card>
            )}

            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void saveParty({ archived_at: party.archived_at ? null : new Date().toISOString() })}
              >
                {party.archived_at ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                {party.archived_at ? "Terugzetten uit archief" : "Archiveren"}
              </Button>
              <Button variant="danger" size="sm" onClick={() => void deleteParty()}>
                <Trash2 className="h-3.5 w-3.5" />
                Partij verwijderen
              </Button>
            </div>
          </>
        )}

        {tab === "bestellijst" && (
          <PartyOrderList
            menuIds={parts.map((p) => p.id)}
            title={`${party.name}${party.service_date ? ` · ${new Date(party.service_date).toLocaleDateString("nl-NL")}` : ""}`}
          />
        )}
      </main>
    </>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className="tabular text-base font-semibold">{value}</p>
    </div>
  );
}
