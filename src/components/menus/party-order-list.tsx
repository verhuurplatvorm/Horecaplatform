"use client";

import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";
import { formatAmount } from "@/lib/units/format";

interface Need {
  halfproduct_id: string | null;
  product_id: string | null;
  quantity_in_base: number;
}

interface ProductLine {
  id: string;
  name: string;
  unitName: string | null;
  needed: number;
  packSize: number | null;
  supplier: string;
  alwaysInStock: boolean;
}

/**
 * Bestellijst voor een hele partij: de behoefte van alle onderdelen bij elkaar
 * opgeteld, per leverancier. Halfproducten staan apart (meestal op voorraad);
 * per onderdeel blijft de gewone bestellijst met afvinken beschikbaar.
 */
export function PartyOrderList({ menuIds, title }: { menuIds: string[]; title: string }) {
  const [products, setProducts] = useState<ProductLine[]>([]);
  const [halves, setHalves] = useState<{ id: string; name: string; needed: number; unitName: string | null }[]>([]);
  const [loading, setLoading] = useState(true);
  const key = menuIds.join(",");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const supabase = createClient();
      const ids = key ? key.split(",") : [];
      const results = await Promise.all(
        ids.map((id) => supabase.rpc("get_event_menu_order_needs", { p_menu_id: id })),
      );
      const prodSum = new Map<string, number>();
      const halfSum = new Map<string, number>();
      for (const r of results) {
        for (const n of ((r.data ?? []) as Need[])) {
          const q = Number(n.quantity_in_base);
          if (!(q > 0)) continue;
          if (n.product_id) prodSum.set(n.product_id, (prodSum.get(n.product_id) ?? 0) + q);
          else if (n.halfproduct_id) halfSum.set(n.halfproduct_id, (halfSum.get(n.halfproduct_id) ?? 0) + q);
        }
      }
      const pIds = [...prodSum.keys()];
      const hIds = [...halfSum.keys()];
      const [{ data: prods }, { data: prices }, { data: recs }, { data: units }] = await Promise.all([
        pIds.length
          ? supabase
              .from("products")
              .select("id, name, custom_name, base_unit_id, always_in_stock, preferred_supplier_id")
              .in("id", pIds)
          : Promise.resolve({ data: [] }),
        pIds.length
          ? supabase
              .from("supplier_products")
              .select("product_id, supplier_id, packaging_unit_count, valid_from, suppliers(name)")
              .in("product_id", pIds)
              .is("valid_to", null)
              .order("valid_from", { ascending: false })
          : Promise.resolve({ data: [] }),
        hIds.length
          ? supabase.from("recipes").select("id, name, base_unit_id").in("id", hIds)
          : Promise.resolve({ data: [] }),
        supabase.from("units").select("id, name"),
      ]);
      if (cancelled) return;
      const unitName = new Map(((units ?? []) as { id: string; name: string }[]).map((u) => [u.id, u.name]));
      type PriceRow = {
        product_id: string;
        supplier_id: string;
        packaging_unit_count: number | null;
        suppliers: { name: string } | { name: string }[] | null;
      };
      const priceRows = (prices ?? []) as unknown as PriceRow[];
      const lines: ProductLine[] = ((prods ?? []) as {
        id: string;
        name: string;
        custom_name: string | null;
        base_unit_id: string | null;
        always_in_stock: boolean | null;
        preferred_supplier_id: string | null;
      }[]).map((p) => {
        const rows = priceRows.filter((x) => x.product_id === p.id);
        const pr = rows.find((x) => x.supplier_id === p.preferred_supplier_id) ?? rows[0];
        const sup = pr ? (Array.isArray(pr.suppliers) ? pr.suppliers[0] : pr.suppliers) : null;
        return {
          id: p.id,
          name: p.custom_name?.trim() || p.name,
          unitName: p.base_unit_id ? (unitName.get(p.base_unit_id) ?? null) : null,
          needed: prodSum.get(p.id) ?? 0,
          packSize: pr?.packaging_unit_count ?? null,
          supplier: sup?.name ?? "Geen leverancier",
          alwaysInStock: Boolean(p.always_in_stock),
        };
      });
      lines.sort((a, b) => a.supplier.localeCompare(b.supplier, "nl") || a.name.localeCompare(b.name, "nl"));
      setProducts(lines);
      setHalves(
        ((recs ?? []) as { id: string; name: string; base_unit_id: string | null }[])
          .map((h) => ({
            id: h.id,
            name: h.name,
            needed: halfSum.get(h.id) ?? 0,
            unitName: h.base_unit_id ? (unitName.get(h.base_unit_id) ?? null) : null,
          }))
          .sort((a, b) => a.name.localeCompare(b.name, "nl")),
      );
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [key]);

  if (loading) return <p className="text-sm text-muted">Bestellijst berekenen…</p>;
  if (products.length === 0 && halves.length === 0)
    return <p className="text-sm text-muted">Nog niets te bestellen — voeg onderdelen met regels toe.</p>;

  const bySupplier = new Map<string, ProductLine[]>();
  for (const l of products) bySupplier.set(l.supplier, [...(bySupplier.get(l.supplier) ?? []), l]);

  return (
    <div className="space-y-4 print:space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted print:hidden">
          Alle onderdelen samen. Per onderdeel kun je in het menu zelf de bestellijst afvinken.
        </p>
        <h2 className="hidden text-lg font-semibold print:block">Bestellijst · {title}</h2>
        <Button variant="secondary" size="sm" onClick={() => window.print()} className="print:hidden">
          <Printer className="h-3.5 w-3.5" />
          Afdrukken
        </Button>
      </div>
      {[...bySupplier.entries()].map(([supplier, list]) => (
        <Card key={supplier} className="break-inside-avoid">
          <CardContent className="p-0">
            <p className="border-b border-border px-4 py-2 text-sm font-semibold">{supplier}</p>
            <table className="w-full text-sm">
              <tbody>
                {list.map((l) => (
                  <tr key={l.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-1.5">
                      {l.name}
                      {l.alwaysInStock && <span className="ml-2 text-xs text-muted">(basisvoorraad)</span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-right tabular">
                      {formatAmount(l.needed, l.unitName)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-1.5 text-right tabular font-medium">
                      {l.packSize ? `${Math.ceil(l.needed / l.packSize - 1e-9)} × verpakking` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ))}
      {halves.length > 0 && (
        <Card className="break-inside-avoid">
          <CardContent className="p-0">
            <p className="border-b border-border px-4 py-2 text-sm font-semibold">
              Halfproducten — op voorraad? Anders maken
            </p>
            <table className="w-full text-sm">
              <tbody>
                {halves.map((h) => (
                  <tr key={h.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-1.5">{h.name}</td>
                    <td className="whitespace-nowrap px-4 py-1.5 text-right tabular">
                      {formatAmount(h.needed, h.unitName)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
