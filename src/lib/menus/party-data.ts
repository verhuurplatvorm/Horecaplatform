import type { SupabaseClient } from "@supabase/supabase-js";
import type { EventMenu, EventMenuCharge } from "@/lib/types/database";
import { menuSales } from "@/lib/menus/sales";
import { toCostStatus, type CostStatus } from "@/lib/costing/status";

/** Een onderdeel van een samengestelde partij, met kostprijs en omzet. */
export interface PartyPart extends EventMenu {
  totalCost: number | null;
  costStatus: CostStatus | null;
  /** Eten-omzet excl. btw (basis × max(gasten, minimum) + gekozen opties). */
  foodExcl: number;
  /** Totaal voor de klant excl. btw (eten + toeslagen). */
  totalExcl: number;
  totalIncl: number;
}

/**
 * Onderdelen (menu's) van één of meer partijen ophalen, met dezelfde
 * kostprijs- en verkoopberekening als in Menu's & buffetten.
 */
export async function loadPartyParts(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any>,
  partyIds: string[],
  companyId: string | null,
  withCosts: boolean,
): Promise<PartyPart[]> {
  if (partyIds.length === 0) return [];
  const { data: menus } = await supabase
    .from("event_menus")
    .select("*")
    .in("party_id", partyIds)
    .order("party_sort")
    .order("created_at");
  const list = (menus as EventMenu[]) ?? [];
  if (list.length === 0) return [];
  const ids = list.map((m) => m.id);
  const [{ data: secRows }, { data: chRows }, overview] = await Promise.all([
    supabase.from("event_menu_sections").select("menu_id, name, option_price_pp, is_selected").in("menu_id", ids),
    supabase.from("event_menu_charges").select("*").in("menu_id", ids),
    withCosts && companyId
      ? supabase.rpc("event_menus_overview", { p_company_id: companyId })
      : Promise.resolve({ data: null }),
  ]);
  const costById = new Map(
    (((overview as { data: unknown }).data ?? []) as {
      menu_id: string;
      total_cost: number | null;
      is_complete: boolean;
      issues: unknown;
    }[]).map((o) => [o.menu_id, o]),
  );
  return list.map((m) => {
    const sales = menuSales({
      personCount: m.person_count,
      minPersons: m.min_persons ?? null,
      pricePerPerson: m.sales_price_per_person,
      vatRate: m.vat_rate,
      sections: ((secRows ?? []) as { menu_id: string; name: string; option_price_pp: number | null; is_selected: boolean | null }[])
        .filter((x) => x.menu_id === m.id)
        .map((x) => ({ name: x.name, option_price_pp: x.option_price_pp ?? null, is_selected: x.is_selected ?? true })),
      charges: ((chRows as EventMenuCharge[]) ?? []).filter((c) => c.menu_id === m.id),
    });
    const o = costById.get(m.id);
    return {
      ...m,
      totalCost: o && o.total_cost !== null ? Number(o.total_cost) : null,
      costStatus: o ? toCostStatus({ is_complete: o.is_complete, issues: o.issues }) : null,
      foodExcl: sales.foodExcl,
      totalExcl: sales.totalExcl,
      totalIncl: sales.totalIncl,
    };
  });
}
