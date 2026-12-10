"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Topbar } from "@/components/layout/topbar";
import { Copy, FileSpreadsheet, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useCompanyScope } from "@/components/company-context";
import { createClient } from "@/lib/supabase/client";
import { getCurrentGroupId } from "@/lib/supabase/current-group";

export default function NieuwMenuPage() {
  const router = useRouter();
  const { activeCompanyIds } = useCompanyScope();
  const [name, setName] = useState("");
  const [menuType, setMenuType] = useState("buffet");
  const [personCount, setPersonCount] = useState("50");
  const [serviceDate, setServiceDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // "Kopiëren uit…": een bestaand menu/buffet als basis nemen.
  type Source = {
    id: string;
    name: string;
    menu_type: string | null;
    person_count: number;
    is_template: boolean;
    service_date: string | null;
    party_id: string | null;
    archived_at: string | null;
  };
  const [copyOpen, setCopyOpen] = useState(false);
  const [sources, setSources] = useState<Source[]>([]);
  const [sourceQuery, setSourceQuery] = useState("");
  const [source, setSource] = useState<Source | null>(null);

  useEffect(() => {
    // Direct openen via /menus/nieuw?kopie=1
    if (new URLSearchParams(window.location.search).get("kopie") === "1") void openCopy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function openCopy() {
    setCopyOpen(true);
    if (sources.length) return;
    const { data } = await createClient()
      .from("event_menus")
      .select("id, name, menu_type, person_count, is_template, service_date, party_id, archived_at")
      .order("updated_at", { ascending: false })
      .limit(1000);
    setSources((data as Source[]) ?? []);
  }

  const filteredSources = useMemo(() => {
    const q = sourceQuery.trim().toLowerCase();
    return sources
      .filter((x) => !q || `${x.name} ${x.menu_type ?? ""}`.toLowerCase().includes(q))
      .slice(0, 50);
  }, [sources, sourceQuery]);

  function pickSource(x: Source) {
    setSource(x);
    if (!name.trim()) setName(`${x.name} (kopie)`);
    if (x.menu_type) setMenuType(x.menu_type);
    setPersonCount(String(x.person_count || 50));
  }

  async function createCopy() {
    if (!source) return;
    setSaving(true);
    setError(null);
    const supabase = createClient();
    const { data, error: copyError } = await supabase.rpc("event_menu_copy", {
      p_source_id: source.id,
      p_name: name.trim() || `${source.name} (kopie)`,
      p_person_count: Math.max(1, Number(personCount) || 1),
      p_service_date: serviceDate || null,
      p_company_id: activeCompanyIds.length === 1 ? activeCompanyIds[0] : null,
      p_as_template: false,
    });
    if (copyError || !data) {
      setSaving(false);
      setError("Kopiëren mislukt: " + (copyError?.message ?? "onbekende fout"));
      return;
    }
    const newId = data as string;
    if ((menuType.trim() || null) !== (source.menu_type ?? null)) {
      await supabase.from("event_menus").update({ menu_type: menuType.trim() || null }).eq("id", newId);
    }
    setSaving(false);
    router.push(`/menus/${newId}`);
  }

  async function create(withSheet = false) {
    if (!name.trim()) {
      setError("Geef het menu een naam.");
      return;
    }
    setSaving(true);
    setError(null);
    const supabase = createClient();
    const groupId = await getCurrentGroupId(supabase);
    if (!groupId) {
      setSaving(false);
      setError("Kan de groep niet bepalen.");
      return;
    }
    const { data, error: insertError } = await supabase
      .from("event_menus")
      .insert({
        group_id: groupId,
        company_id: activeCompanyIds.length === 1 ? activeCompanyIds[0] : null,
        name: name.trim(),
        menu_type: menuType.trim() || null,
        person_count: Math.max(1, Number(personCount) || 1),
        service_date: serviceDate || null,
      })
      .select("id")
      .single();
    setSaving(false);
    if (insertError || !data) {
      setError("Aanmaken mislukt: " + (insertError?.message ?? "onbekende fout"));
      return;
    }
    // Via "Nieuw uit sheet" (?sheet=1) of de knop hieronder: direct door naar importeren.
    const fromSheet =
      withSheet || new URLSearchParams(window.location.search).get("sheet") === "1";
    router.push(fromSheet ? `/menus/${data.id}/importeren` : `/menus/${data.id}`);
  }

  return (
    <>
      <Topbar title="Nieuw menu of buffet" />
      <main className="max-w-xl space-y-4 p-6">
        <Card>
          <CardContent className="space-y-4 pt-5">
            {/* Kopiëren uit een bestaand menu of buffet */}
            {source ? (
              <div className="flex items-center justify-between gap-2 rounded-md border border-teal bg-teal/5 px-3 py-2 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <Copy className="h-4 w-4 shrink-0 text-teal" />
                  <span className="truncate">
                    Kopie van <span className="font-medium">{source.name}</span>
                    <span className="text-muted"> — alle onderdelen, regels, opties en toeslagen</span>
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setSource(null)}
                  className="shrink-0 text-muted hover:text-foreground"
                  title="Toch leeg beginnen"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : copyOpen ? (
              <div className="space-y-2 rounded-md border border-border p-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">Kopiëren uit…</p>
                  <button type="button" onClick={() => setCopyOpen(false)} className="text-muted hover:text-foreground">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input
                    autoFocus
                    value={sourceQuery}
                    onChange={(e) => setSourceQuery(e.target.value)}
                    placeholder="Zoek een menu of buffet…"
                    className="input pl-9"
                  />
                </div>
                <div className="max-h-72 overflow-y-auto rounded-md border border-border">
                  {filteredSources.map((x) => (
                    <button
                      key={x.id}
                      type="button"
                      onClick={() => pickSource(x)}
                      className="flex w-full items-center justify-between gap-2 border-b border-border px-3 py-2 text-left text-sm last:border-0 hover:bg-background"
                    >
                      <span className="truncate">{x.name}</span>
                      <span className="shrink-0 text-xs text-muted">
                        {[
                          x.is_template ? "sjabloon" : x.menu_type,
                          `${x.person_count} p.`,
                          x.service_date && new Date(x.service_date).toLocaleDateString("nl-NL"),
                          x.party_id && "in partij",
                          x.archived_at && "archief",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </button>
                  ))}
                  {filteredSources.length === 0 && (
                    <p className="px-3 py-4 text-center text-sm text-muted">Niets gevonden.</p>
                  )}
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void openCopy()}
                className="flex w-full items-center gap-2 rounded-md border border-dashed border-border px-3 py-2 text-sm text-muted hover:border-teal hover:text-teal"
              >
                <Copy className="h-4 w-4" />
                Kopiëren uit een bestaand menu of buffet…
              </button>
            )}
            <div>
              <label className="mb-1 block text-sm font-medium">Naam</label>
              <input
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="bv. BBQ Het Strand"
                className="input"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium">Type</label>
                <input
                  value={menuType}
                  onChange={(e) => setMenuType(e.target.value)}
                  placeholder="buffet, arrangement…"
                  className="input"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium">Aantal personen</label>
                <input
                  type="number"
                  min="1"
                  value={personCount}
                  onChange={(e) => setPersonCount(e.target.value)}
                  className="input"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium">Datum</label>
                <input
                  type="date"
                  value={serviceDate}
                  onChange={(e) => setServiceDate(e.target.value)}
                  className="input"
                />
              </div>
            </div>
            {error && <p className="text-sm text-danger">{error}</p>}
            <div className="flex gap-2">
              <Button onClick={() => void (source ? createCopy() : create())} disabled={saving}>
                {saving ? "Aanmaken…" : source ? "Kopie maken" : "Aanmaken"}
              </Button>
              {!source && (
                <Button variant="secondary" onClick={() => void create(true)} disabled={saving}>
                  <FileSpreadsheet className="h-4 w-4" />
                  Aanmaken en sheet importeren
                </Button>
              )}
              <Button variant="secondary" onClick={() => router.push("/menus")}>
                Annuleren
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
    </>
  );
}
