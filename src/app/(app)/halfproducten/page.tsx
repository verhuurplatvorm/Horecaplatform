"use client";

import { formatUnitPrice, formatAmount } from "@/lib/units/format";
import Link from "next/link";
import { withReturnTo } from "@/lib/use-return-navigation";
import { useEffect, useState } from "react";
import {
  Plus,
  Search,
  Star,
  Archive,
  Copy,
  Download,
  Trash2,
  Upload,
  FolderPlus,
  Pencil,
  GripVertical,
  ClipboardList,
} from "lucide-react";
import { Topbar } from "@/components/layout/topbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useCompanyScope } from "@/components/company-context";
import { usePermissions } from "@/components/permissions/permissions-context";
import { createClient } from "@/lib/supabase/client";
import { fetchRecipeCostStatus } from "@/lib/recipes/costs";
import type { CostStatus } from "@/lib/costing/status";
import { CostAmount, CostIncompleteBadge } from "@/components/costing/cost-status";
import { getCurrentGroupId } from "@/lib/supabase/current-group";
import { cn } from "@/lib/utils";
import { ReplaceItemDialog } from "@/components/replace-item-dialog";

interface HalfproductFolder {
  id: string;
  name: string;
  sort_order: number;
}

interface HalfproductRow {
  id: string;
  name: string;
  category: string | null;
  halfproduct_folder_id: string | null;
  yield_quantity: number | null;
  base_unit_id: string | null;
  status: string;
  updated_at: string;
  unitName: string | null;
  costPrice: number | null;
  costPerBaseUnit: number | null;
  costStatus: CostStatus | null;
  usageCount: number;
  isFavorite: boolean;
  isCurrent: boolean;
  /** Automatisch actueel: zit in een gerecht op een actieve menukaart. */
  viaMenu: boolean;
}

type SortKey = "name" | "updated_at" | "costPerBaseUnit" | "usageCount";
type View = "actueel" | "alle";

const VIEW_STORAGE_KEY = "halfproducten:view";

const DRAG_TYPE = "text/halfproduct-id";

export default function HalfproductenPage() {
  const { activeCompanyIds, loading: scopeLoading } = useCompanyScope();
  const { can } = usePermissions();
  const canViewFinancial = can("halfproducten").canViewFinancial;
  const referenceCompanyId = activeCompanyIds[0] ?? null;

  const [rows, setRows] = useState<HalfproductRow[]>([]);
  const [folders, setFolders] = useState<HalfproductFolder[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [activeFolder, setActiveFolder] = useState<string>("__alle__");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<1 | -1>(1);
  const [showArchived, setShowArchived] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [rematchBusy, setRematchBusy] = useState(false);
  const [rematchMessage, setRematchMessage] = useState<string | null>(null);
  // "Actuele halfproducten" laadt alleen de halfproducten van de huidige
  // kaart en is daardoor snel; "Alle halfproducten" is het volledige overzicht.
  const [view, setView] = useState<View>("actueel");
  // Actueel = handmatig aangevinkt óf gebruikt op een actieve menukaart.
  const [manualCurrentIds, setManualCurrentIds] = useState<Set<string> | null>(null);
  const [menuCurrentIds, setMenuCurrentIds] = useState<Set<string>>(new Set());
  const currentCount =
    manualCurrentIds === null ? null : new Set([...manualCurrentIds, ...menuCurrentIds]).size;

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(VIEW_STORAGE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved === "alle" || saved === "actueel") setView(saved);
    } catch {
      // geen opslag beschikbaar: standaard "actueel"
    }
  }, []);

  function switchView(next: View) {
    if (next === view) return;
    setView(next);
    setSelectedIds(new Set());
    setRows([]);
    setLoading(true);
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      // negeren
    }
  }

  useEffect(() => {
    if (scopeLoading) return;
    let cancelled = false;

    async function run() {
      const supabase = createClient();
      const groupId = await getCurrentGroupId(supabase);

      const [{ data: menuRows }, { data: manualRows }] = await Promise.all([
        supabase.rpc("current_menu_halfproduct_ids"),
        supabase
          .from("recipes")
          .select("id")
          .eq("recipe_kind", "halfproduct")
          .eq("is_current_menu", true)
          .neq("status", "vervallen"),
      ]);
      if (cancelled) return;
      const menuIds = new Set((menuRows ?? []).map((m) => m.recipe_id));
      setMenuCurrentIds(menuIds);
      setManualCurrentIds(new Set((manualRows ?? []).map((m) => m.id)));

      let recipeQuery = supabase
        .from("recipes")
        .select(
          "id, name, category, halfproduct_folder_id, yield_quantity, base_unit_id, status, updated_at, is_current_menu"
        )
        .eq("recipe_kind", "halfproduct");
      if (view === "actueel") {
        recipeQuery =
          menuIds.size > 0
            ? recipeQuery.or(`is_current_menu.eq.true,id.in.(${[...menuIds].join(",")})`)
            : recipeQuery.eq("is_current_menu", true);
      }

      const [
        { data: recipes },
        { data: units },
        { data: favorites },
        { data: folderRows },
      ] = await Promise.all([
          recipeQuery.order("name"),
          supabase.from("units").select("id, name"),
          groupId
            ? supabase.from("recipe_favorites").select("recipe_id")
            : Promise.resolve({ data: [] }),
          groupId
            ? supabase
                .from("halfproduct_folders")
                .select("id, name, sort_order")
                .eq("group_id", groupId)
                .order("sort_order")
            : Promise.resolve({ data: [] }),
        ]);
      if (cancelled || !recipes) {
        setLoading(false);
        return;
      }

      const unitNameById = new Map((units ?? []).map((u) => [u.id, u.name]));
      const favoriteIds = new Set((favorites ?? []).map((f) => f.recipe_id));

      // Kostprijs en gebruik voor alle halfproducten in één aanroep
      // (voorheen twee aanvragen per halfproduct).
      const { data: overview } = await supabase.rpc("get_halfproduct_overview", {
        p_company_id: referenceCompanyId,
        p_only_current: view === "actueel",
      });
      if (cancelled) return;
      const overviewById = new Map((overview ?? []).map((o) => [o.recipe_id, o]));
      // Kostprijs onvolledig (ook door onderliggende halfproducten).
      const statuses = referenceCompanyId
        ? await fetchRecipeCostStatus(supabase, referenceCompanyId, recipes.map((r) => r.id))
        : new Map<string, CostStatus>();
      if (cancelled) return;

      const withCost: HalfproductRow[] = recipes.map((r) => {
        const o = overviewById.get(r.id);
        const costPrice = o?.cost_price != null ? Number(o.cost_price) : null;
        return {
          id: r.id,
          name: r.name,
          category: r.category,
          halfproduct_folder_id: r.halfproduct_folder_id,
          yield_quantity: r.yield_quantity,
          base_unit_id: r.base_unit_id,
          status: r.status,
          updated_at: r.updated_at,
          unitName: r.base_unit_id ? unitNameById.get(r.base_unit_id) ?? null : null,
          costPrice,
          costPerBaseUnit:
            costPrice !== null && r.yield_quantity && statuses.get(r.id)?.isComplete !== false
              ? costPrice / r.yield_quantity
              : null,
          costStatus: statuses.get(r.id) ?? null,
          usageCount: Number(o?.usage_count ?? 0),
          isFavorite: favoriteIds.has(r.id),
          isCurrent: Boolean(r.is_current_menu),
          viaMenu: menuIds.has(r.id),
        };
      });

      if (!cancelled) {
        setRows(withCost);
        setFolders(folderRows ?? []);
        setLoading(false);
      }
    }

    run();
    return () => {
      cancelled = true;
    };
  }, [referenceCompanyId, scopeLoading, view]);

  /** Halfproducten op of van de actuele kaart zetten (gedeeld voor de hele groep). */
  async function setCurrent(ids: string[], value: boolean) {
    if (ids.length === 0) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("recipes")
      .update({ is_current_menu: value })
      .in("id", ids);
    if (error) {
      window.alert("Bijwerken mislukt: " + error.message);
      return;
    }
    const activeIds = rows
      .filter((r) => ids.includes(r.id) && r.status !== "vervallen")
      .map((r) => r.id);
    setManualCurrentIds((prev) => {
      const next = new Set(prev ?? []);
      for (const id of activeIds) {
        if (value) next.add(id);
        else next.delete(id);
      }
      return next;
    });
    setRows((prev) =>
      view === "actueel" && !value
        // Halfproducten van een actieve menukaart blijven staan (automatisch).
        ? prev
            .filter((r) => !ids.includes(r.id) || r.viaMenu)
            .map((r) => (ids.includes(r.id) ? { ...r, isCurrent: false } : r))
        : prev.map((r) => (ids.includes(r.id) ? { ...r, isCurrent: value } : r))
    );
  }

  async function toggleFavorite(recipeId: string, current: boolean) {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    if (current) {
      await supabase
        .from("recipe_favorites")
        .delete()
        .eq("user_id", user.id)
        .eq("recipe_id", recipeId);
    } else {
      await supabase.from("recipe_favorites").insert({ user_id: user.id, recipe_id: recipeId });
    }
    setRows((prev) =>
      prev.map((r) => (r.id === recipeId ? { ...r, isFavorite: !current } : r))
    );
  }

  // Archiveren gaat via het vervang-venster: eerst vragen naar een alternatief.
  const [replaceTarget, setReplaceTarget] = useState<{ id: string; name: string } | null>(null);
  function archive(recipeId: string) {
    const r = rows.find((x) => x.id === recipeId);
    if (r) setReplaceTarget({ id: r.id, name: r.name });
  }

  async function duplicate(recipeId: string) {
    const supabase = createClient();
    const groupId = await getCurrentGroupId(supabase);
    if (!groupId) return;

    const { data: original } = await supabase
      .from("recipes")
      .select("*")
      .eq("id", recipeId)
      .single();
    if (!original) return;

    const { data: ingredients } = await supabase
      .from("recipe_ingredients")
      .select("*")
      .eq("recipe_id", recipeId);

    const {
      id: _id,
      created_at: _createdAt,
      updated_at: _updatedAt,
      version: _version,
      ...rest
    } = original;
    void _id;
    void _createdAt;
    void _updatedAt;
    void _version;

    const { data: created } = await supabase
      .from("recipes")
      .insert({ ...rest, name: `${original.name} (kopie)`, status: "concept", is_current_menu: false })
      .select("id")
      .single();
    if (!created) return;

    if (ingredients && ingredients.length > 0) {
      await supabase.from("recipe_ingredients").insert(
        ingredients.map((ri) => {
          const { id: _riId, ...riRest } = ri;
          void _riId;
          return { ...riRest, recipe_id: created.id };
        })
      );
    }

    window.location.href = `/halfproducten/${created.id}/bewerken`;
  }

  function exportCsv() {
    const header = [
      "Naam",
      "Map",
      "Opbrengst",
      "Eenheid",
      ...(canViewFinancial ? ["Kostprijs per basiseenheid", "Totale productiekostprijs"] : []),
      "Status",
      "Laatst gewijzigd",
      "Aantal gekoppelde gerechten",
    ];
    const folderName = (id: string | null) =>
      folders.find((f) => f.id === id)?.name ?? "";
    const lines = filteredRows.map((r) => [
      r.name,
      folderName(r.halfproduct_folder_id),
      r.yield_quantity ?? "",
      r.unitName ?? "",
      ...(canViewFinancial
        ? r.costStatus?.isComplete === false
          ? ["Kostprijs onvolledig", `Bekende kosten ${r.costPrice?.toFixed(2) ?? ""}`]
          : [r.costPerBaseUnit?.toFixed(4) ?? "", r.costPrice?.toFixed(2) ?? ""]
        : []),
      r.status,
      new Date(r.updated_at).toLocaleDateString("nl-NL"),
      r.usageCount,
    ]);
    const csv = [header, ...lines]
      .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";"))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "halfproducten.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  // Map toevoegen, hernoemen, verwijderen — zelfde bediening als bij
  // Menukaarten. "Map verwijderen" verplaatst de halfproducten naar
  // "Zonder map"; verwijdert nooit de halfproducten zelf.
  async function handleAddFolder() {
    const name = window.prompt("Naam van de nieuwe map:");
    if (!name?.trim()) return;
    const supabase = createClient();
    const groupId = await getCurrentGroupId(supabase);
    if (!groupId) return;
    const { data, error } = await supabase
      .from("halfproduct_folders")
      .insert({ group_id: groupId, name: name.trim(), sort_order: folders.length })
      .select("id, name, sort_order")
      .single();
    if (error || !data) {
      window.alert("Map aanmaken mislukt: " + (error?.message ?? "onbekende fout"));
      return;
    }
    setFolders((prev) => [...prev, data]);
    setActiveFolder(data.id);
  }

  async function handleRenameFolder(folder: HalfproductFolder) {
    const name = window.prompt("Nieuwe naam:", folder.name);
    if (!name?.trim() || name === folder.name) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("halfproduct_folders")
      .update({ name: name.trim() })
      .eq("id", folder.id);
    if (error) {
      window.alert("Hernoemen mislukt: " + error.message);
      return;
    }
    setFolders((prev) =>
      prev.map((f) => (f.id === folder.id ? { ...f, name: name.trim() } : f))
    );
  }

  async function handleDeleteFolder(folder: HalfproductFolder) {
    const count = rows.filter((r) => r.halfproduct_folder_id === folder.id).length;
    const ok = window.confirm(
      `Map "${folder.name}" verwijderen?\n\n` +
        (count > 0
          ? `De ${count} halfproduct(en) in deze map worden NIET verwijderd — ze verhuizen naar "Zonder map".`
          : "Deze map is leeg.")
    );
    if (!ok) return;
    const supabase = createClient();
    const { error } = await supabase.from("halfproduct_folders").delete().eq("id", folder.id);
    if (error) {
      window.alert("Map verwijderen mislukt: " + error.message);
      return;
    }
    setFolders((prev) => prev.filter((f) => f.id !== folder.id));
    setRows((prev) =>
      prev.map((r) =>
        r.halfproduct_folder_id === folder.id ? { ...r, halfproduct_folder_id: null } : r
      )
    );
    if (activeFolder === folder.id) setActiveFolder("__alle__");
  }

  // Drag-and-drop: een halfproduct naar een (andere) map slepen. Alleen
  // halfproduct_folder_id verandert — kostprijs, koppelingen en overige
  // gegevens blijven exact zoals ze waren.
  async function moveToFolder(recipeId: string, targetFolderId: string | null) {
    const row = rows.find((r) => r.id === recipeId);
    if (!row || row.halfproduct_folder_id === targetFolderId) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("recipes")
      .update({ halfproduct_folder_id: targetFolderId })
      .eq("id", recipeId);
    if (error) {
      window.alert("Verplaatsen mislukt: " + error.message);
      return;
    }
    setRows((prev) =>
      prev.map((r) =>
        r.id === recipeId ? { ...r, halfproduct_folder_id: targetFolderId } : r
      )
    );
  }

  // Bulkacties: meerdere halfproducten tegelijk naar een map verplaatsen
  // of archiveren, zodat je niet elke rij apart hoeft te bewerken.
  async function bulkMoveToFolder(targetFolderId: string | null) {
    if (selectedIds.size === 0) return;
    setBulkBusy(true);
    const supabase = createClient();
    const ids = [...selectedIds];
    const { error } = await supabase
      .from("recipes")
      .update({ halfproduct_folder_id: targetFolderId })
      .in("id", ids);
    setBulkBusy(false);
    if (error) {
      window.alert("Verplaatsen mislukt: " + error.message);
      return;
    }
    setRows((prev) =>
      prev.map((r) =>
        ids.includes(r.id) ? { ...r, halfproduct_folder_id: targetFolderId } : r
      )
    );
    setSelectedIds(new Set());
  }

  async function bulkArchive() {
    if (selectedIds.size === 0) return;
    const ok = window.confirm(
      `${selectedIds.size} halfproduct(en) archiveren? Ze blijven bewaard en zichtbaar via "Toon gearchiveerd", maar verdwijnen uit het normale overzicht.`
    );
    if (!ok) return;
    setBulkBusy(true);
    const supabase = createClient();
    const ids = [...selectedIds];
    const { error } = await supabase
      .from("recipes")
      .update({ status: "vervallen" as const })
      .in("id", ids);
    setBulkBusy(false);
    if (error) {
      window.alert("Archiveren mislukt: " + error.message);
      return;
    }
    setRows((prev) =>
      prev.map((r) => (ids.includes(r.id) ? { ...r, status: "vervallen" } : r))
    );
    setSelectedIds(new Set());
  }

  /**
   * Meerdere halfproducten tegelijk verwijderen. Halfproducten die nog
   * in een recept, op een menukaart of als verkoopproduct gebruikt
   * worden, slaan we over — die zou je anders onder een gerecht vandaan
   * trekken.
   */
  async function bulkDelete() {
    if (selectedIds.size === 0) return;
    const ids = [...selectedIds];
    setBulkBusy(true);
    const supabase = createClient();

    const [{ data: onMenus }, { data: asIngredient }, { data: salesLinks }] =
      await Promise.all([
        supabase.from("menu_items").select("recipe_id").in("recipe_id", ids),
        supabase.from("recipe_ingredients").select("sub_recipe_id").in("sub_recipe_id", ids),
        supabase.from("sales_product_components").select("recipe_id").in("recipe_id", ids),
      ]);

    const blocked = new Map<string, string[]>();
    const note = (id: string, reason: string) => {
      if (!blocked.has(id)) blocked.set(id, []);
      const list = blocked.get(id)!;
      if (!list.includes(reason)) list.push(reason);
    };
    for (const r of onMenus ?? []) if (r.recipe_id) note(r.recipe_id, "staat op een menukaart");
    for (const r of asIngredient ?? [])
      if (r.sub_recipe_id) note(r.sub_recipe_id, "wordt in een recept gebruikt");
    for (const r of salesLinks ?? [])
      if (r.recipe_id) note(r.recipe_id, "heeft een verkoopproduct");

    const deletable = ids.filter((id) => !blocked.has(id));
    const nameById = new Map(rows.map((r) => [r.id, r.name]));

    if (deletable.length === 0) {
      setBulkBusy(false);
      window.alert(
        "Geen van de geselecteerde halfproducten kan verwijderd worden — ze worden " +
          "allemaal nog ergens gebruikt. Open het halfproduct en kies Verwijderen of " +
          "Overal vervangen door… om er een alternatief voor te kiezen."
      );
      return;
    }

    let message = `${deletable.length} halfproduct(en) definitief verwijderen?\n\n`;
    message +=
      "De ingrediëntregels en eventuele productiehistorie worden ook verwijderd. " +
      "Dit kan niet ongedaan gemaakt worden.";
    if (blocked.size > 0) {
      const preview = [...blocked.entries()]
        .slice(0, 8)
        .map(([id, reasons]) => `• ${nameById.get(id) ?? id} — ${reasons.join(", ")}`)
        .join("\n");
      message +=
        `\n\n${blocked.size} worden OVERGESLAGEN omdat ze nog in gebruik zijn:\n` +
        preview +
        (blocked.size > 8 ? `\n… en nog ${blocked.size - 8} andere` : "");
    }

    if (!window.confirm(message)) {
      setBulkBusy(false);
      return;
    }

    const { error: deleteError } = await supabase
      .from("recipes")
      .delete()
      .in("id", deletable);
    setBulkBusy(false);
    if (deleteError) {
      window.alert("Verwijderen mislukt: " + deleteError.message);
      return;
    }
    setRows((prev) => prev.filter((r) => !deletable.includes(r.id)));
    setSelectedIds(new Set());
    if (blocked.size > 0) {
      window.alert(
        `${deletable.length} verwijderd. ${blocked.size} overgeslagen omdat ze nog in gebruik zijn.`
      );
    }
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const filteredRows = (() => {
    const visible = rows.filter((r) =>
      showArchived ? true : r.status !== "vervallen"
    );
    const q = query.trim().toLowerCase();
    const folderName = (id: string | null) =>
      folders.find((f) => f.id === id)?.name ?? "";
    const searched = q
      ? visible.filter(
          (r) =>
            r.name.toLowerCase().includes(q) ||
            folderName(r.halfproduct_folder_id).toLowerCase().includes(q)
        )
      : visible;
    const matched =
      activeFolder === "__alle__"
        ? searched
        : activeFolder === "__zonder__"
          ? searched.filter((r) => !r.halfproduct_folder_id)
          : searched.filter((r) => r.halfproduct_folder_id === activeFolder);

    return [...matched].sort((a, b) => {
      const favCmp = Number(b.isFavorite) - Number(a.isFavorite);
      if (favCmp !== 0) return favCmp;

      let cmp = 0;
      if (sortKey === "name") cmp = a.name.localeCompare(b.name);
      else if (sortKey === "updated_at")
        cmp = new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime();
      else if (sortKey === "costPerBaseUnit")
        cmp = (a.costPerBaseUnit ?? 0) - (b.costPerBaseUnit ?? 0);
      else if (sortKey === "usageCount") cmp = a.usageCount - b.usageCount;
      return cmp * sortDir;
    });
  })();

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir((d) => (d === 1 ? -1 : 1));
    else {
      setSortKey(key);
      setSortDir(1);
    }
  }

  // Tellers tonen alleen wat in de lijst te zien is: gearchiveerde
  // halfproducten tellen pas mee als "Toon gearchiveerd" aan staat.
  const countedRows = showArchived ? rows : rows.filter((r) => r.status !== "vervallen");
  const unfiledCount = countedRows.filter((r) => !r.halfproduct_folder_id).length;

  return (
    <>
      <Topbar title="Halfproducten" />
      {replaceTarget && (
        <ReplaceItemDialog
          kind="halfproduct"
          item={replaceTarget}
          intent="archiveren"
          onClose={() => setReplaceTarget(null)}
          onDone={() => {
            const id = replaceTarget.id;
            setReplaceTarget(null);
            setRows((prev) => prev.map((r) => (r.id === id ? { ...r, status: "vervallen" } : r)));
          }}
        />
      )}
      <main className="grid grid-cols-1 gap-4 p-4 md:grid-cols-[240px_1fr] md:p-6">
        <div className="space-y-3">
          <Card>
            <CardContent className="p-2">
              <div className="mb-2 flex items-center justify-between px-2">
                <p className="text-xs font-medium uppercase tracking-wide text-muted">Mappen</p>
                <button onClick={handleAddFolder} title="Nieuwe map">
                  <FolderPlus className="h-4 w-4 text-muted hover:text-teal" />
                </button>
              </div>
              <FolderNavItem
                label={`Alle mappen (${countedRows.length})`}
                selected={activeFolder === "__alle__"}
                onSelect={() => setActiveFolder("__alle__")}
              />
              {folders.map((folder) => (
                <FolderRow
                  key={folder.id}
                  folder={folder}
                  count={countedRows.filter((r) => r.halfproduct_folder_id === folder.id).length}
                  selected={activeFolder === folder.id}
                  onSelect={() => setActiveFolder(folder.id)}
                  onRename={() => handleRenameFolder(folder)}
                  onDelete={() => handleDeleteFolder(folder)}
                  onDropItem={(recipeId) => moveToFolder(recipeId, folder.id)}
                />
              ))}
              {unfiledCount > 0 && (
                <FolderNavItem
                  label={`Zonder map (${unfiledCount})`}
                  selected={activeFolder === "__zonder__"}
                  onSelect={() => setActiveFolder("__zonder__")}
                  onDropItem={(recipeId) => moveToFolder(recipeId, null)}
                />
              )}
              {folders.length === 0 && (
                <p className="px-2 py-3 text-xs text-muted">
                  Nog geen mappen — maak er een aan met het map-icoon hierboven.
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <div className="flex gap-1 border-b border-border" role="tablist">
            {(
              [
                ["actueel", `Actuele halfproducten${currentCount !== null ? ` (${currentCount})` : ""}`],
                ["alle", "Alle halfproducten"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                role="tab"
                aria-selected={view === key}
                onClick={() => switchView(key)}
                className={cn(
                  "-mb-px border-b-2 px-4 py-2 text-sm font-medium",
                  view === key
                    ? "border-teal text-teal"
                    : "border-transparent text-muted hover:text-foreground"
                )}
              >
                {label}
              </button>
            ))}
          </div>
          {view === "actueel" && (
            <p className="text-xs text-muted">
              De halfproducten van de kaart die nu draait. Halfproducten die in een gerecht op
              een actieve menukaart zitten staan er automatisch in (&quot;via menukaart&quot;). Andere
              voeg je toe in &quot;Alle halfproducten&quot;: vink ze aan en kies &quot;Op actuele
              kaart&quot;, of klik op het lijst-icoon in de regel.
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-64 max-w-md flex-[1_1_20rem]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Zoek op naam of map…"
                className="h-10 w-full rounded-md border border-border bg-surface pl-9 pr-3 text-base"
              />
            </div>
            <label className="flex items-center gap-1.5 text-sm text-muted">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
              />
              Toon gearchiveerd
            </label>
            <Button
              variant="secondary"
              disabled={rematchBusy}
              onClick={async () => {
                setRematchBusy(true);
                setRematchMessage(null);
                try {
                  const res = await fetch("/api/recipe-import/rematch-all", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ recipeKind: "halfproduct" }),
                  });
                  const body = await res.json();
                  if (!res.ok) throw new Error(body.error ?? "Mislukt.");
                  setRematchMessage(
                    `${body.linked} ingrediënt(en) gekoppeld in ${body.recipesUpdated} halfproduct(en); ${body.stillOpen} nog zonder zekere match.`
                  );
                } catch (err) {
                  setRematchMessage(err instanceof Error ? err.message : "Opnieuw zoeken mislukt.");
                } finally {
                  setRematchBusy(false);
                }
              }}
            >
              {rematchBusy ? "Bezig…" : "Opnieuw zoeken in ingrediënten"}
            </Button>
            {rematchMessage && <span className="text-xs text-muted">{rematchMessage}</span>}
            <Button variant="secondary" onClick={exportCsv}>
              <Download className="h-4 w-4" />
              Exporteren
            </Button>
            <Link href="/recepten/importeren">
              <Button variant="secondary">
                <Upload className="h-4 w-4" />
                Importeren (Excel)
              </Button>
            </Link>
            <Link href="/halfproducten/nieuw">
              <Button>
                <Plus className="h-4 w-4" />
                Nieuw halfproduct
              </Button>
            </Link>
          </div>

          {selectedIds.size > 0 && (
            <div className="flex flex-wrap items-center gap-3 rounded-md border border-teal bg-teal/5 px-3 py-2 text-sm">
              <span className="font-medium text-foreground">
                {selectedIds.size} geselecteerd
              </span>
              <select
                disabled={bulkBusy}
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) bulkMoveToFolder(e.target.value === "__zonder__" ? null : e.target.value);
                  e.target.value = "";
                }}
                className="h-8 rounded-md border border-border bg-surface px-2 text-xs"
              >
                <option value="" disabled>
                  Verplaats naar map…
                </option>
                <option value="__zonder__">Zonder map</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
              {view === "alle" ? (
                <button
                  disabled={bulkBusy}
                  onClick={async () => {
                    await setCurrent([...selectedIds], true);
                    setSelectedIds(new Set());
                  }}
                  className="flex items-center gap-1 rounded-md border border-teal px-2 py-1 text-xs text-teal hover:bg-teal/10"
                >
                  <ClipboardList className="h-3 w-3" />
                  Op actuele kaart
                </button>
              ) : (
                <button
                  disabled={bulkBusy}
                  onClick={async () => {
                    await setCurrent([...selectedIds], false);
                    setSelectedIds(new Set());
                  }}
                  className="flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs text-muted hover:bg-background"
                >
                  <ClipboardList className="h-3 w-3" />
                  Van actuele kaart halen
                </button>
              )}
              <button
                disabled={bulkBusy}
                onClick={bulkArchive}
                className="rounded-md border border-border px-2 py-1 text-xs text-muted hover:bg-background"
              >
                Archiveren
              </button>
              <button
                disabled={bulkBusy}
                onClick={bulkDelete}
                title="Definitief verwijderen — halfproducten die nog gebruikt worden, worden overgeslagen"
                className="flex items-center gap-1 rounded-md border border-danger/40 px-2 py-1 text-xs text-danger hover:bg-danger/10"
              >
                <Trash2 className="h-3 w-3" />
                Verwijderen
              </button>
              <button
                disabled={bulkBusy}
                onClick={() => setSelectedIds(new Set())}
                className="ml-auto text-xs text-muted hover:text-foreground"
              >
                Selectie opheffen
              </button>
            </div>
          )}

          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
<table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-muted">
                    <th className="w-8 px-3 py-3">
                      <input
                        type="checkbox"
                        checked={
                          filteredRows.length > 0 &&
                          filteredRows.every((r) => selectedIds.has(r.id))
                        }
                        onChange={(e) =>
                          setSelectedIds(
                            e.target.checked ? new Set(filteredRows.map((r) => r.id)) : new Set()
                          )
                        }
                      />
                    </th>
                    <th className="w-8 px-3 py-3"></th>
                    <th className="w-8 px-1 py-3" title="Op de actuele kaart"></th>
                    <th className="w-6 px-1 py-3"></th>
                    <th
                      className="cursor-pointer px-2 py-3 font-medium"
                      onClick={() => toggleSort("name")}
                    >
                      Naam
                    </th>
                    <th className="px-2 py-3 font-medium">Map</th>
                    <th className="px-2 py-3 font-medium">Opbrengst</th>
                    {canViewFinancial && (
                      <>
                        <th
                          className="cursor-pointer px-2 py-3 font-medium"
                          onClick={() => toggleSort("costPerBaseUnit")}
                        >
                          Kostprijs/basiseenheid
                        </th>
                        <th className="px-2 py-3 font-medium">Totale kostprijs</th>
                      </>
                    )}
                    <th
                      className="cursor-pointer px-2 py-3 font-medium"
                      onClick={() => toggleSort("usageCount")}
                    >
                      # Gerechten
                    </th>
                    <th className="px-2 py-3 font-medium">Status</th>
                    <th
                      className="cursor-pointer px-2 py-3 font-medium"
                      onClick={() => toggleSort("updated_at")}
                    >
                      Laatst gewijzigd
                    </th>
                    <th className="px-2 py-3 font-medium">Acties</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((r) => (
                    <tr
                      key={r.id}
                      className="border-t border-border hover:bg-background"
                    >
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(r.id)}
                          onChange={() => toggleSelect(r.id)}
                        />
                      </td>
                      <td className="px-3 py-3">
                        <button onClick={() => toggleFavorite(r.id, r.isFavorite)}>
                          <Star
                            className={cn(
                              "h-4 w-4",
                              r.isFavorite
                                ? "fill-copper text-copper"
                                : "text-muted"
                            )}
                          />
                        </button>
                      </td>
                      <td className="px-1 py-3">
                        <button
                          onClick={() => setCurrent([r.id], !r.isCurrent)}
                          title={
                            r.isCurrent
                              ? "Staat op de actuele kaart — klik om eraf te halen" +
                                (r.viaMenu ? " (blijft actueel via een actieve menukaart)" : "")
                              : r.viaMenu
                                ? "Automatisch actueel: gebruikt in een gerecht op een actieve menukaart"
                                : "Op de actuele kaart zetten"
                          }
                        >
                          <ClipboardList
                            className={cn(
                              "h-4 w-4",
                              r.isCurrent || r.viaMenu ? "text-teal" : "text-muted/50"
                            )}
                          />
                        </button>
                      </td>
                      <td className="px-1 py-3">
                        <span
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData(DRAG_TYPE, r.id);
                            e.dataTransfer.effectAllowed = "move";
                          }}
                          title="Sleep naar een map hiernaast om te verplaatsen"
                          className="flex cursor-grab items-center justify-center text-muted hover:text-teal active:cursor-grabbing"
                        >
                          <GripVertical className="h-4 w-4" />
                        </span>
                      </td>
                      <td className="px-2 py-3 font-medium">
                        <Link
                          href={withReturnTo(`/halfproducten/${r.id}/bewerken`)}
                          className="hover:text-teal hover:underline"
                        >
                          {r.name}
                        </Link>
                        {r.viaMenu && (
                          <span
                            className="ml-2 rounded bg-teal/10 px-1.5 text-xs font-normal text-teal"
                            title="Gebruikt in een gerecht op een actieve menukaart"
                          >
                            via menukaart
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-3">
                        <select
                          value={r.halfproduct_folder_id ?? ""}
                          onChange={(e) => moveToFolder(r.id, e.target.value || null)}
                          className="h-8 rounded-md border border-border bg-surface px-1.5 text-xs text-muted"
                          title="Verplaats naar map"
                        >
                          <option value="">Zonder map</option>
                          {folders.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-3 tabular text-muted">
                        {formatAmount(r.yield_quantity, r.unitName)}
                      </td>
                      {canViewFinancial && (
                        <>
                          <td className="px-2 py-3 tabular">
                            {r.costStatus?.isComplete === false ? (
                              <CostIncompleteBadge status={r.costStatus} />
                            ) : r.costPerBaseUnit !== null ? (
                              formatUnitPrice(r.costPerBaseUnit, r.unitName)
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="px-2 py-3 tabular">
                            <CostAmount amount={r.costPrice} status={r.costStatus} />
                          </td>
                        </>
                      )}
                      <td className="px-2 py-3 tabular">{r.usageCount}</td>
                      <td className="px-2 py-3">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="px-2 py-3 text-muted">
                        {new Date(r.updated_at).toLocaleDateString("nl-NL")}
                      </td>
                      <td className="px-2 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => duplicate(r.id)}
                            title="Dupliceren"
                            className="text-muted hover:text-teal"
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                          {r.status !== "vervallen" && (
                            <button
                              onClick={() => archive(r.id)}
                              title="Archiveren"
                              className="text-muted hover:text-copper"
                            >
                              <Archive className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredRows.length === 0 && !loading && (
                    <tr>
                      <td colSpan={canViewFinancial ? 12 : 10} className="px-5 py-6 text-center text-muted">
                        {view === "actueel" ? (
                          <>
                            Nog geen actuele halfproducten. Ga naar{" "}
                            <button
                              onClick={() => switchView("alle")}
                              className="text-teal hover:underline"
                            >
                              Alle halfproducten
                            </button>
                            , vink de halfproducten van de huidige kaart aan en kies
                            &quot;Op actuele kaart&quot;.
                          </>
                        ) : (
                          <>
                            Nog geen halfproducten. Maak het eerste aan, of voeg er
                            een toe via de zoekfunctie binnen een gerecht.
                          </>
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
</div>
            </CardContent>
          </Card>
        </div>
      </main>
    </>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    goedgekeurd: "bg-success/10 text-success",
    concept: "bg-copper/10 text-copper",
    vervallen: "bg-muted/10 text-muted",
  };
  const labels: Record<string, string> = {
    goedgekeurd: "actief",
    concept: "concept",
    vervallen: "gearchiveerd",
  };
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs ${styles[status] ?? styles.concept}`}>
      {labels[status] ?? status}
    </span>
  );
}

/** Simpele navigatie-regel zonder rename/delete-acties ("Alle mappen", "Zonder map"). */
function FolderNavItem({
  label,
  selected,
  onSelect,
  onDropItem,
}: {
  label: string;
  selected: boolean;
  onSelect: () => void;
  onDropItem?: (recipeId: string) => void;
}) {
  const [dragOver, setDragOver] = useState(false);
  return (
    <div
      className={cn(
        "flex items-center rounded-md px-2 py-2.5 text-sm hover:bg-background",
        selected && "bg-teal/10 text-teal",
        dragOver && "scale-[1.02] bg-teal/25 outline outline-2 outline-teal transition-transform"
      )}
      onDragOver={(e) => {
        if (!onDropItem) return;
        if (e.dataTransfer.types.includes(DRAG_TYPE)) {
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
        }
      }}
      onDragEnter={(e) => {
        if (onDropItem && e.dataTransfer.types.includes(DRAG_TYPE)) setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        if (!onDropItem) return;
        e.preventDefault();
        setDragOver(false);
        const id = e.dataTransfer.getData(DRAG_TYPE);
        if (id) onDropItem(id);
      }}
    >
      <button onClick={onSelect} className="flex-1 truncate text-left">
        {label}
      </button>
    </div>
  );
}

/** Map-rij met hernoemen/verwijderen-acties (bij hover) en drop-doel voor drag-and-drop. */
function FolderRow({
  folder,
  count,
  selected,
  onSelect,
  onRename,
  onDelete,
  onDropItem,
}: {
  folder: HalfproductFolder;
  count: number;
  selected: boolean;
  onSelect: () => void;
  onRename: () => void;
  onDelete: () => void;
  onDropItem: (recipeId: string) => void;
}) {
  const [dragOver, setDragOver] = useState(false);
  return (
    <div
      className={cn(
        "group flex items-center gap-1 rounded-md px-2 py-2.5 text-sm hover:bg-background",
        selected && "bg-teal/10 text-teal",
        dragOver && "scale-[1.02] bg-teal/25 outline outline-2 outline-teal transition-transform"
      )}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes(DRAG_TYPE)) {
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
        }
      }}
      onDragEnter={(e) => {
        if (e.dataTransfer.types.includes(DRAG_TYPE)) setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const id = e.dataTransfer.getData(DRAG_TYPE);
        if (id) onDropItem(id);
      }}
    >
      <button onClick={onSelect} className="flex-1 truncate text-left">
        {folder.name}
        {count > 0 && <span className="ml-1 text-xs text-muted">({count})</span>}
      </button>
      <div className="hidden shrink-0 items-center gap-1 group-hover:flex">
        <button onClick={onRename} title="Hernoemen">
          <Pencil className="h-3 w-3 text-muted hover:text-teal" />
        </button>
        <button onClick={onDelete} title="Verwijderen">
          <Trash2 className="h-3 w-3 text-muted hover:text-danger" />
        </button>
      </div>
    </div>
  );
}
