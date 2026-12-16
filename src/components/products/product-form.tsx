"use client";

import { PackagingHint } from "@/components/products/packaging-hint";
import { isUnitKey } from "@/lib/packaging";
import { Fragment, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useReturnNavigation } from "@/lib/use-return-navigation";
import { Plus, Trash2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";
import { getCurrentGroupId } from "@/lib/supabase/current-group";
import type {
  Product,
  ProductPackaging,
  Supplier,
  Unit,
} from "@/lib/types/database";
import { PageActions } from "@/components/layout/page-actions";
import { ReplaceItemDialog, type ReplaceIntent } from "@/components/replace-item-dialog";

const ALLERGENS = [
  "gluten",
  "schaaldieren",
  "eieren",
  "vis",
  "pinda",
  "soja",
  "melk",
  "noten",
  "selderij",
  "mosterd",
  "sesam",
  "sulfiet",
  "lupine",
  "weekdieren",
] as const;

const NUTRIENTS: { key: string; label: string; unit: string }[] = [
  { key: "energie", label: "Energie", unit: "kcal" },
  { key: "vet", label: "Vet", unit: "g" },
  { key: "verzadigd_vet", label: "Waarvan verzadigd", unit: "g" },
  { key: "koolhydraten", label: "Koolhydraten", unit: "g" },
  { key: "suikers", label: "Waarvan suikers", unit: "g" },
  { key: "eiwit", label: "Eiwit", unit: "g" },
  { key: "zout", label: "Zout", unit: "g" },
  { key: "vezels", label: "Vezels", unit: "g" },
];

const DIETARY_FLAGS: { key: string; label: string }[] = [
  { key: "vegan", label: "Vegan" },
  { key: "vegetarisch", label: "Vegetarisch" },
  { key: "glutenvrij", label: "Glutenvrij" },
  { key: "lactosevrij", label: "Lactosevrij" },
  { key: "halal", label: "Halal" },
];

interface PackagingRow {
  id?: string;
  name: string;
  quantity_in_base_unit: string; // tekstinvoer, bij opslaan naar number
  is_default: boolean;
}

export interface ProductFormProps {
  /** Welke sectie van het formulier zichtbaar is; de rest blijft in het formulier zitten zodat één keer opslaan alles bewaart. */
  activeTab?: "algemeen" | "allergenen" | "voorraad";
  /** Bij bewerken: het bestaande ingrediënt. Leeg = nieuw ingrediënt. */
  initialProduct?: Product;
  initialPackagings?: ProductPackaging[];
  /** Voorinvulling bij een nieuw ingrediënt (bv. vanuit een niet-gematchte
   * prijsimportregel — spec: ingrediënten worden primair via de prijslijst
   * van leveranciers aangemaakt, niet via handmatige invoer als eerste
   * stap). Wordt genegeerd zodra initialProduct is gezet. */
  prefillName?: string;
  prefillEanCode?: string;
  prefillArticleNumber?: string;
  prefillPackagingName?: string;
  prefillBrand?: string;
  /** 'page' toont een terugknop en navigeert na opslaan; 'dialog' geeft
   * het opgeslagen ingrediënt terug aan de aanroeper (voor snelinvoer vanuit
   * een receptregel of, zoals hier, vanuit de prijsimport). */
  mode?: "page" | "dialog";
  onSaved?: (product: Product) => void;
  onCancel?: () => void;
}

export function ProductForm({
  initialProduct,
  initialPackagings = [],
  prefillName,
  prefillEanCode,
  prefillArticleNumber,
  prefillPackagingName,
  prefillBrand,
  mode = "page",
  onSaved,
  onCancel,
  activeTab = "algemeen",
}: ProductFormProps) {
  const router = useRouter();
  // Terug naar het scherm waar dit ingrediënt vandaan geopend is
  // (recept, menu, overzicht) in plaats van altijd de lijst.
  const goBack = useReturnNavigation("/producten");
  const isEdit = Boolean(initialProduct);

  const [units, setUnits] = useState<Unit[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);

  const [name, setName] = useState(initialProduct?.name ?? prefillName ?? "");
  const [customName, setCustomName] = useState(
    initialProduct?.custom_name ?? initialProduct?.name ?? prefillName ?? ""
  );
  const [customNameTouched, setCustomNameTouched] = useState(Boolean(initialProduct));
  const [initialSupplierId, setInitialSupplierId] = useState("");
  const [initialPackagingDescription, setInitialPackagingDescription] = useState("");
  const [initialPackagingUnitCount, setInitialPackagingUnitCount] = useState("");
  const [initialPurchasePrice, setInitialPurchasePrice] = useState("");
  const [brand, setBrand] = useState(initialProduct?.brand ?? prefillBrand ?? "");
  const [description, setDescription] = useState(
    initialProduct?.description ?? ""
  );
  const [kind, setKind] = useState<Product["kind"]>(
    initialProduct?.kind ?? "inkoopartikel"
  );
  const [productGroup, setProductGroup] = useState(
    initialProduct?.product_group ?? ""
  );
  const [baseUnitId, setBaseUnitId] = useState(
    initialProduct?.base_unit_id ?? ""
  );
  const [avgUnitQuantity, setAvgUnitQuantity] = useState(
    initialProduct?.avg_unit_quantity?.toString() ?? ""
  );
  const [avgUnitId, setAvgUnitId] = useState(initialProduct?.avg_unit_id ?? "");
  const [storageLocation, setStorageLocation] = useState(
    initialProduct?.storage_location ?? ""
  );
  const [imageUrl, setImageUrl] = useState(initialProduct?.image_url ?? "");
  const [synonyms, setSynonyms] = useState((initialProduct?.synonyms ?? []).join(", "));
  const [netUnitQuantity, setNetUnitQuantity] = useState(
    initialProduct?.net_unit_quantity?.toString() ?? ""
  );
  const [eanCode, setEanCode] = useState(
    initialProduct?.ean_code ?? prefillEanCode ?? ""
  );
  const [articleNumber, setArticleNumber] = useState(
    initialProduct?.article_number ?? prefillArticleNumber ?? ""
  );
  const [taxRate, setTaxRate] = useState(
    initialProduct?.tax_rate?.toString() ?? ""
  );
  const [lossPct, setLossPct] = useState(
    initialProduct?.default_loss_percentage?.toString() ?? ""
  );
  const [manualPrice, setManualPrice] = useState(
    initialProduct?.manual_price_per_base_unit != null
      ? initialProduct.manual_price_per_base_unit.toString()
      : ""
  );
  const [preferredSupplierId, setPreferredSupplierId] = useState(
    initialProduct?.preferred_supplier_id ?? ""
  );
  const [minStock, setMinStock] = useState(
    initialProduct?.min_stock_quantity?.toString() ?? ""
  );
  const [reorderQty, setReorderQty] = useState(
    initialProduct?.reorder_quantity?.toString() ?? ""
  );
  const [allergensChecked, setAllergensChecked] = useState<boolean>(
    initialProduct?.allergens_checked ?? false
  );
  const [allergens, setAllergens] = useState<Set<string>>(
    new Set(initialProduct?.allergens ?? [])
  );
  const [traces, setTraces] = useState<Set<string>>(
    new Set(initialProduct?.contains_traces ?? [])
  );
  const [nutrition, setNutrition] = useState<Record<string, string>>(
    Object.fromEntries(
      Object.entries(initialProduct?.nutrition_per_100 ?? {}).map(([k, v]) => [
        k,
        String(v),
      ])
    )
  );
  const [dietaryFlags, setDietaryFlags] = useState<Record<string, boolean>>(
    initialProduct?.dietary_flags ?? {}
  );
  const [packagings, setPackagings] = useState<PackagingRow[]>(
    initialPackagings.length > 0
      ? initialPackagings.map((p) => ({
          id: p.id,
          name: p.name,
          quantity_in_base_unit: String(p.quantity_in_base_unit),
          is_default: p.is_default,
        }))
      : [
          {
            name: prefillPackagingName ?? "",
            quantity_in_base_unit: "",
            is_default: true,
          },
        ]
  );

  const [duplicates, setDuplicates] = useState<
    { id: string; name: string; reason: string }[]
  >([]);
  const [saving, setSaving] = useState(false);
  const [deleting] = useState(false);
  // Verwijderen/vervangen: eerst vragen naar een alternatief (bv. andere leverancier).
  const [replaceIntent, setReplaceIntent] = useState<ReplaceIntent | null>(null);
  const [deleteError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase
      .from("units")
      .select("*")
      .order("dimension")
      .order("sort_order")
      .then(({ data }) => setUnits((data as Unit[]) ?? []));
    supabase
      .from("suppliers")
      .select("*")
      .order("name")
      .then(({ data }) => setSuppliers((data as Supplier[]) ?? []));
  }, []);

  // Niet-blokkerende duplicaatdetectie: op naam (fuzzy), EAN en
  // artikelnummer (exact) — spec §5/§11: dubbele artikelen moeten
  // zichtbaar zijn vóórdat je opslaat, niet pas achteraf ontdekt.
  useEffect(() => {
    const trimmedName = name.trim();
    if (trimmedName.length < 3 && !eanCode && !articleNumber) return;

    let cancelled = false;
    const timeout = setTimeout(async () => {
      const supabase = createClient();

      // Bewust drie losse queries i.p.v. één samengestelde .or()-filter:
      // een ingrediëntnaam kan tekens bevatten die de queryformaat-syntax
      // van Supabase/PostgREST verstoren (bv. haakjes, komma's), wat tot
      // een kapotte filter en willekeurige resultaten leidt.
      const queries = [];
      if (trimmedName.length >= 3) {
        queries.push(
          supabase
            .from("products")
            .select("id, name, ean_code, article_number")
            .ilike("name", `%${trimmedName}%`)
            .limit(5)
        );
      }
      if (eanCode) {
        queries.push(
          supabase
            .from("products")
            .select("id, name, ean_code, article_number")
            .eq("ean_code", eanCode)
            .limit(5)
        );
      }
      if (articleNumber) {
        queries.push(
          supabase
            .from("products")
            .select("id, name, ean_code, article_number")
            .eq("article_number", articleNumber)
            .limit(5)
        );
      }
      if (queries.length === 0) return;

      const results = await Promise.all(queries);
      if (cancelled) return;

      const seen = new Map<
        string,
        { id: string; name: string; reason: string }
      >();
      for (const { data } of results) {
        for (const p of data ?? []) {
          if (p.id === initialProduct?.id || seen.has(p.id)) continue;
          seen.set(p.id, {
            id: p.id,
            name: p.name,
            reason:
              p.ean_code && p.ean_code === eanCode
                ? "zelfde EAN-code"
                : p.article_number && p.article_number === articleNumber
                ? "zelfde artikelnummer"
                : "vergelijkbare naam",
          });
        }
      }
      setDuplicates([...seen.values()].slice(0, 5));
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [name, eanCode, articleNumber, initialProduct?.id]);

  const unitsByDimension = useMemo(() => {
    const groups: Record<string, Unit[]> = {};
    for (const u of units) {
      groups[u.dimension] = groups[u.dimension] ?? [];
      groups[u.dimension].push(u);
    }
    return groups;
  }, [units]);

  const visibleDuplicates =
    name.trim().length < 3 && !eanCode && !articleNumber ? [] : duplicates;

  function toggleAllergen(a: string) {
    setAllergens((prev) => {
      const next = new Set(prev);
      if (next.has(a)) next.delete(a);
      else next.add(a);
      return next;
    });
  }

  function toggleTrace(a: string) {
    setTraces((prev) => {
      const next = new Set(prev);
      if (next.has(a)) next.delete(a);
      else next.add(a);
      return next;
    });
  }

  function updatePackaging(index: number, patch: Partial<PackagingRow>) {
    setPackagings((prev) =>
      prev.map((row, i) => {
        if (i !== index) {
          // is_default is uniek: als deze rij default wordt, anderen uitzetten
          return patch.is_default ? { ...row, is_default: false } : row;
        }
        return { ...row, ...patch };
      })
    );
  }

  function addPackaging() {
    setPackagings((prev) => [
      ...prev,
      { name: "", quantity_in_base_unit: "", is_default: prev.length === 0 },
    ]);
  }

  function removePackaging(index: number) {
    setPackagings((prev) => prev.filter((_, i) => i !== index));
  }

  /** Hoeveel nieuwe basiseenheden zitten er in 1 oude basiseenheid? (null = onbekend) */
  function baseUnitConversionFactor(oldId: string, newId: string): number | null {
    const oldU = units.find((u) => u.id === oldId);
    const newU = units.find((u) => u.id === newId);
    if (!oldU || !newU) return null;
    const of = Number(oldU.factor_to_base);
    const nf = Number(newU.factor_to_base);
    if (oldU.dimension === newU.dimension) return of / nf;
    // Brug via "1 stuk = x gram/ml".
    const avgU = units.find((u) => u.id === avgUnitId);
    const avgQty = Number(avgUnitQuantity.replace(",", "."));
    if (!avgU || !(avgQty > 0)) return null;
    const avgInBase = avgQty * Number(avgU.factor_to_base); // in gram/ml
    if (oldU.dimension === "aantal" && avgU.dimension === newU.dimension) return (of * avgInBase) / nf;
    if (newU.dimension === "aantal" && avgU.dimension === oldU.dimension) return (of / avgInBase) * nf;
    return null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!baseUnitId) {
      setError("Kies een basiseenheid.");
      return;
    }
    const validPackagings = packagings.filter(
      (p) => p.name.trim() && p.quantity_in_base_unit.trim()
    );

    setSaving(true);
    const supabase = createClient();

    const payload = {
      name: name.trim(),
      custom_name: customName.trim() || name.trim(),
      brand: brand.trim() || null,
      description: description.trim() || null,
      kind,
      product_group: productGroup.trim() || null,
      base_unit_id: baseUnitId,
      ean_code: eanCode.trim() || null,
      article_number: articleNumber.trim() || null,
      tax_rate: taxRate ? Number(taxRate) : null,
      default_loss_percentage: lossPct ? Number(lossPct) : null,
      preferred_supplier_id: preferredSupplierId || null,
      // Leeg veld = geen eigen prijs (null); "0" is een geldige, bewuste
      // invoer voor gratis ingrediënten zoals kraanwater.
      manual_price_per_base_unit:
        manualPrice.trim() === "" ? null : Number(manualPrice),
      avg_unit_quantity:
        avgUnitQuantity.trim() === "" || !avgUnitId ? null : Number(avgUnitQuantity),
      avg_unit_id: avgUnitQuantity.trim() === "" ? null : avgUnitId || null,
      storage_location: storageLocation.trim() || null,
      image_url: imageUrl.trim() || null,
      synonyms: synonyms
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
      net_unit_quantity:
        netUnitQuantity.trim() === "" || avgUnitQuantity.trim() === ""
          ? null
          : Number(netUnitQuantity),
      min_stock_quantity: minStock ? Number(minStock) : null,
      reorder_quantity: reorderQty ? Number(reorderQty) : null,
      allergens: Array.from(allergens),
      // Er een allergeen aanvinken betekent dat het is beoordeeld.
      allergens_checked: allergensChecked || allergens.size > 0,
      contains_traces: Array.from(traces),
      dietary_flags: dietaryFlags,
      nutrition_per_100: Object.fromEntries(
        Object.entries(nutrition)
          .filter(([, v]) => v.trim() !== "")
          .map(([k, v]) => [k, Number(v)])
      ),
    };

    let productId = initialProduct?.id;

    if (isEdit && productId) {
      const { error: updateError } = await supabase
        .from("products")
        .update(payload)
        .eq("id", productId);
      if (updateError) {
        setError("Opslaan mislukt: " + updateError.message);
        setSaving(false);
        return;
      }
      // Basiseenheid gewijzigd (bv. stuk → gram): inkoopregels omrekenen,
      // anders blijft "€ 15,95 per stuk" ineens "€ 15,95 per gram".
      const oldBaseId = initialProduct?.base_unit_id ?? null;
      if (oldBaseId && oldBaseId !== baseUnitId) {
        const factor = baseUnitConversionFactor(oldBaseId, baseUnitId);
        const oldName = units.find((u) => u.id === oldBaseId)?.name ?? "oude eenheid";
        const newName = units.find((u) => u.id === baseUnitId)?.name ?? "nieuwe eenheid";
        if (factor && factor > 0 && factor !== 1) {
          const ok = window.confirm(
            `De basiseenheid is gewijzigd van ${oldName} naar ${newName} (1 ${oldName} = ${Number(factor.toFixed(6))} ${newName}).\n\n` +
              `Inkoopprijzen omrekenen naar prijs per ${newName}? De inkoopprijs zelf blijft gelijk.`
          );
          if (ok) {
            const { data: priceRows } = await supabase
              .from("supplier_products")
              .select("id, packaging_unit_count")
              .eq("product_id", productId);
            for (const row of priceRows ?? []) {
              await supabase
                .from("supplier_products")
                .update({ packaging_unit_count: Number(row.packaging_unit_count) * factor })
                .eq("id", row.id);
            }
            if (initialProduct?.manual_price_per_base_unit != null) {
              await supabase
                .from("products")
                .update({ manual_price_per_base_unit: initialProduct.manual_price_per_base_unit / factor })
                .eq("id", productId);
            }
          }
        } else if (!factor) {
          window.alert(
            `Let op: de basiseenheid is gewijzigd van ${oldName} naar ${newName}, maar de inkoopprijzen konden niet automatisch worden omgerekend. ` +
              `Vul "Gemiddeld gewicht/inhoud per stuk" in, of controleer de prijzen onder Prijs & historie.`
          );
        }
      }
      // Simpel vervangen i.p.v. per-rij diffen: verwijder bestaande
      // verpakkingen en schrijf de huidige lijst opnieuw weg.
      await supabase
        .from("product_packagings")
        .delete()
        .eq("product_id", productId);
    } else {
      const groupId = await getCurrentGroupId(supabase);
      if (!groupId) {
        setError("Kan groep van gebruiker niet bepalen. Log opnieuw in.");
        setSaving(false);
        return;
      }
      const { data: created, error: insertError } = await supabase
        .from("products")
        .insert({ ...payload, group_id: groupId })
        .select("id")
        .single();
      if (insertError || !created) {
        setError("Opslaan mislukt: " + (insertError?.message ?? "onbekende fout"));
        setSaving(false);
        return;
      }
      productId = created.id;

      // Meteen een eerste leveranciersprijs vastleggen als de gebruiker
      // die erbij heeft ingevuld — anders moest je na het aanmaken altijd
      // nog apart naar het ingrediënt terug om een prijs toe te voegen.
      if (initialSupplierId && initialPurchasePrice && initialPackagingUnitCount) {
        const { error: priceError } = await supabase.from("supplier_products").insert({
          supplier_id: initialSupplierId,
          product_id: productId,
          company_id: null,
          packaging_description: initialPackagingDescription.trim() || null,
          packaging_unit_count: Number(initialPackagingUnitCount),
          purchase_price: Number(initialPurchasePrice),
          is_contract_price: false,
          valid_from: new Date().toISOString().slice(0, 10),
        });
        if (priceError) {
          console.error("Kan initiële leveranciersprijs niet opslaan:", priceError.message);
        }
      }
    }

    if (validPackagings.length > 0 && productId) {
      const { error: packagingError } = await supabase
        .from("product_packagings")
        .insert(
          validPackagings.map((p, i) => ({
            product_id: productId,
            name: p.name.trim(),
            quantity_in_base_unit: Number(p.quantity_in_base_unit),
            is_default: p.is_default,
            sort_order: i,
          }))
        );
      if (packagingError) {
        setError("Ingrediënt opgeslagen, maar verpakkingen niet: " + packagingError.message);
        setSaving(false);
        return;
      }
    }

    setSaving(false);

    const { data: finalProduct } = await supabase
      .from("products")
      .select("*")
      .eq("id", productId)
      .single();

    if (mode === "dialog" && onSaved && finalProduct) {
      onSaved(finalProduct as Product);
    } else {
      goBack();
    }
  }

  async function handleDelete() {
    if (!initialProduct) return;
    setReplaceIntent("verwijderen");
  }

  return (
    <form
      id="product-form"
      onSubmit={handleSubmit}
      onKeyDown={(e) => {
        const target = e.target as HTMLElement;
        if (e.key === "Enter" && target.tagName === "INPUT") {
          e.preventDefault();
        }
      }}
      className="space-y-4">
      <PageActions inline={mode === "dialog"}>
        {(error || deleteError) && (
          <span className="max-w-xs truncate text-sm text-danger" title={error ?? deleteError ?? ""}>
            {error ?? deleteError}
          </span>
        )}
        <Button type="button" variant="secondary" onClick={() => (onCancel ? onCancel() : goBack())}>
          Annuleren
        </Button>
        <Button type="submit" form="product-form" disabled={saving}>
          {saving ? "Opslaan…" : isEdit ? "Wijzigingen opslaan" : "Ingrediënt aanmaken"}
        </Button>
      </PageActions>
      {visibleDuplicates.length > 0 && (
        <div className="flex items-start gap-2 rounded-md border border-copper/40 bg-copper/10 px-4 py-3 text-sm text-copper">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">Mogelijk al bestaande artikelen:</p>
            <ul className="mt-1 list-disc pl-4">
              {visibleDuplicates.map((d) => (
                <li key={d.id}>
                  {d.name} ({d.reason})
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs">
              Je kunt gewoon doorgaan als dit toch een ander artikel is.
            </p>
          </div>
        </div>
      )}

      {activeTab === "algemeen" && (
      <Card>
        <CardHeader>
          <CardTitle>Ingrediënt</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Naam" required>
            <input
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!customNameTouched) setCustomName(e.target.value);
              }}
              className="input"
            />
          </Field>
          <Field label="Artikelnummer">
            <input
              value={articleNumber}
              onChange={(e) => setArticleNumber(e.target.value)}
              className="input"
            />
          </Field>
          <details className="sm:col-span-2 rounded-md border border-border px-3 py-2">
            <summary className="cursor-pointer text-sm font-medium text-muted">
              Meer gegevens (merk, groep, omschrijving, EAN, …)
            </summary>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Field
            label="Eigen ingrediëntnaam"
            hint="Standaard gelijk aan de naam, vrij aan te passen — wordt meegenomen in alle zoekfuncties."
          >
            <input
              value={customName}
              onChange={(e) => {
                setCustomName(e.target.value);
                setCustomNameTouched(true);
              }}
              className="input"
            />
          </Field>
          <Field label="Merk">
            <input
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              className="input"
            />
          </Field>
          <Field label="Ingrediëntgroep">
            <input
              value={productGroup}
              onChange={(e) => setProductGroup(e.target.value)}
              placeholder="bv. vlees, dranken-alcoholisch"
              className="input"
            />
          </Field>
          <Field label="Type">
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as Product["kind"])}
              className="input"
            >
              <option value="inkoopartikel">Inkoopartikel</option>
              <option value="verkoopartikel">Verkoopartikel</option>
              <option value="beide">Beide</option>
            </select>
          </Field>
          <Field label="Omschrijving" span2>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="input"
            />
          </Field>
          <Field label="Opslaglocatie" hint="bv. Koeling 2, Droogvoorraad">
            <input
              value={storageLocation}
              onChange={(e) => setStorageLocation(e.target.value)}
              className="input"
            />
          </Field>

          <Field
            label="Synoniemen"
            hint="Andere benamingen, gescheiden door komma's — worden meegenomen in het zoeken"
          >
            <input
              value={synonyms}
              onChange={(e) => setSynonyms(e.target.value)}
              placeholder="bv. aubergine, eierplant"
              className="input"
            />
          </Field>

          <Field label="Productafbeelding (URL)" span2>
            <input
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://…"
              className="input"
            />
          </Field>

          <Field label="EAN-code">
            <input
              value={eanCode}
              onChange={(e) => setEanCode(e.target.value)}
              className="input"
            />
          </Field>
            </div>
          </details>
        </CardContent>
      </Card>

      )}

      {activeTab === "algemeen" && (
      <Card>
        <CardHeader>
          <CardTitle>Eenheid &amp; verpakkingen</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Field label="Basiseenheid (waarin recepturen rekenen)" required>
            <select
              required
              value={baseUnitId}
              onChange={(e) => setBaseUnitId(e.target.value)}
              className="input max-w-xs"
            >
              <option value="">Kies een eenheid…</option>
              {Object.entries(unitsByDimension).map(([dimension, list]) => (
                <optgroup key={dimension} label={dimension}>
                  {list.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </Field>

          <Field label="Gemiddeld gewicht/inhoud per stuk (optioneel)">
            <div className="flex max-w-xs items-center gap-2">
              <span className="whitespace-nowrap text-sm text-muted">1 stuk =</span>
              <input
                type="number"
                step="any"
                min="0"
                value={avgUnitQuantity}
                onChange={(e) => setAvgUnitQuantity(e.target.value)}
                placeholder="bv. 80"
                className="input"
              />
              <select
                value={avgUnitId}
                onChange={(e) => setAvgUnitId(e.target.value)}
                className="input"
              >
                <option value="">eenheid…</option>
                {Object.entries(unitsByDimension)
                  .filter(([dimension]) => dimension !== "aantal")
                  .map(([dimension, list]) => (
                    <optgroup key={dimension} label={dimension}>
                      {list.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
              </select>
            </div>
            <p className="mt-1 text-xs text-muted">
              Voor ingrediënten die zowel per stuk als per gewicht/inhoud voorkomen,
              zoals een avocado (per stuk ingekocht, in recepten gebruikt in gram).
              Dit is het <strong>bruto</strong> gewicht/inhoud — het hele stuk zoals je
              het inkoopt. Wordt gebruikt om hoeveelheden om te rekenen.
            </p>
          </Field>

          {initialProduct && (
            <div className="sm:col-span-2 rounded-md border border-border bg-background p-3">
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted">
                Prijs per basiseenheid
              </p>
              <PriceBreakdownLine
                avgUnitQuantity={avgUnitQuantity}
                netUnitQuantity={netUnitQuantity}
                baseUnitName={
                  units.find((u) => u.id === baseUnitId)?.name ?? "basiseenheid"
                }
                avgUnitName={units.find((u) => u.id === avgUnitId)?.name ?? ""}
              />
            </div>
          )}

          <details className="rounded-md border border-border px-3 py-2">
            <summary className="cursor-pointer text-sm font-medium text-muted">
              Geavanceerd (netto bruikbaar, eigen kostprijs, verpakkingen)
            </summary>
            <div className="mt-3 space-y-4">
          <Field label="Netto bruikbaar per stuk (optioneel)">
            <div className="flex max-w-xs items-center gap-2">
              <span className="whitespace-nowrap text-sm text-muted">waarvan bruikbaar</span>
              <input
                type="number"
                step="any"
                min="0"
                value={netUnitQuantity}
                onChange={(e) => setNetUnitQuantity(e.target.value)}
                placeholder="bv. 130"
                disabled={!avgUnitQuantity.trim()}
                className="input"
              />
              <span className="whitespace-nowrap text-sm text-muted">
                {units.find((u) => u.id === avgUnitId)?.name ?? ""}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted">
              Wat er na schoonmaken/snijden overblijft (1 avocado van 180 g levert
              130 g bruikbaar). Hiermee rekent de <strong>kostprijs</strong>: de volle
              inkoopprijs wordt gedeeld door het bruikbare deel. Leeg laten = gelijk aan
              bruto.
            </p>
            {netUnitQuantity.trim() !== "" && avgUnitQuantity.trim() !== "" && (
              <>
                {Number(netUnitQuantity) > Number(avgUnitQuantity) ? (
                  <p className="mt-1 flex items-center gap-1 text-xs text-danger">
                    <TriangleAlert className="h-3.5 w-3.5" />
                    Netto kan niet groter zijn dan bruto.
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-teal">
                    Komt overeen met{" "}
                    {(
                      (1 - Number(netUnitQuantity) / Number(avgUnitQuantity)) * 100
                    ).toFixed(1)}
                    % snijverlies — het standaard verliespercentage hieronder wordt
                    daarom genegeerd voor dit ingrediënt, zodat verlies niet dubbel telt.
                  </p>
                )}
              </>
            )}
          </Field>

          <Field
            label={`Eigen kostprijs per ${
              units.find((u) => u.id === baseUnitId)?.name ?? "basiseenheid"
            } (optioneel)`}
          >
            <input
              type="number"
              step="any"
              min="0"
              value={manualPrice}
              onChange={(e) => setManualPrice(e.target.value)}
              placeholder="bv. 0,00"
              className="input max-w-xs"
            />
            <p className="mt-1 text-xs text-muted">
              Voor ingrediënten zonder leverancier, zoals kraanwater. €0,00 is
              toegestaan en telt dan expliciet als gratis mee in de
              receptkostprijs. Een actieve leveranciersprijs gaat altijd voor.
            </p>
          </Field>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-sm font-medium text-foreground">
                Verpakkingen
              </label>
              <Button type="button" variant="secondary" size="sm" onClick={addPackaging}>
                <Plus className="h-3.5 w-3.5" />
                Verpakking toevoegen
              </Button>
            </div>
            {(() => {
              const baseUnit = units.find((u) => u.id === baseUnitId);
              const baseName = baseUnit?.name ?? "basiseenheid";
              const baseIsPiece = baseUnit?.key === "stuk";
              return (
                <>
                  <p className="mb-2 text-xs text-muted">
                    Een verpakking is een vaste hoeveelheid waarin je dit ingrediënt inkoopt, zoals een
                    doos of krat. Vul in hoeveel <strong>{baseName}</strong> erin zit.{" "}
                    {baseIsPiece ? (
                      <>
                        Voorbeeld: een doos met 2 taarten is naam &quot;doos met 2 taarten&quot; en
                        hoeveel stuks: <strong>2</strong> (niet 1).
                      </>
                    ) : (
                      <>
                        Voorbeeld: een &quot;doos van 12 flessen&quot; met 750 ml per fles is 9000 ml.
                      </>
                    )}{" "}
                    De prijs per leverancier staat op het tabblad Prijs &amp; historie; dit hier is
                    optioneel.
                  </p>
                  {packagings.length === 0 && (
                    <p className="text-sm text-muted">
                      Nog geen verpakkingen. Kies &quot;Verpakking toevoegen&quot; als je er een wilt vastleggen.
                    </p>
                  )}
                  {packagings.length > 0 && (
                    <div className="grid grid-cols-[minmax(0,1fr)_11rem_auto_auto] items-end gap-x-2 gap-y-2">
                      <span className="text-xs font-medium text-muted">Naam van de verpakking</span>
                      <span className="text-xs font-medium text-muted">Hoeveel {baseName}</span>
                      <span className="text-xs font-medium text-muted">Standaard</span>
                      <span />
                      {packagings.map((row, i) => (
                        <Fragment key={i}>
                          <input
                            placeholder={baseIsPiece ? "bv. doos met 2 taarten" : "bv. doos van 12 flessen"}
                            value={row.name}
                            onChange={(e) => updatePackaging(i, { name: e.target.value })}
                            className="input"
                          />
                          <input
                            type="number"
                            step="any"
                            min="0"
                            placeholder={baseIsPiece ? "bv. 2" : `aantal ${baseName}`}
                            value={row.quantity_in_base_unit}
                            onChange={(e) =>
                              updatePackaging(i, { quantity_in_base_unit: e.target.value })
                            }
                            className="input"
                          />
                          <label className="flex h-10 items-center justify-center">
                            <input
                              type="radio"
                              name="default-packaging"
                              aria-label="Standaardverpakking"
                              checked={row.is_default}
                              onChange={() => updatePackaging(i, { is_default: true })}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => removePackaging(i)}
                            className="flex h-10 items-center text-muted hover:text-danger"
                            aria-label="Verpakking verwijderen"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </Fragment>
                      ))}
                    </div>
                  )}
                </>
              );
            })()}
          </div>
            </div>
          </details>
        </CardContent>
      </Card>

      )}

      {!isEdit && activeTab === "algemeen" && (
        <Card>
          <CardHeader>
            <CardTitle>Inkoopprijs (optioneel)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted">
              Meteen een leveranciersprijs vastleggen bij het aanmaken — kan ook later nog via het
              ingrediënt zelf.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Leverancier">
                <select
                  value={initialSupplierId}
                  onChange={(e) => setInitialSupplierId(e.target.value)}
                  className="input"
                >
                  <option value="">Geen (later toevoegen)</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Inkoopprijs (per verpakking)">
                <input
                  type="number"
                  step="0.01"
                  value={initialPurchasePrice}
                  onChange={(e) => setInitialPurchasePrice(e.target.value)}
                  className="input"
                />
              </Field>
              <Field label="Verpakking (omschrijving)">
                <input
                  value={initialPackagingDescription}
                  onChange={(e) => setInitialPackagingDescription(e.target.value)}
                  placeholder="bv. 1 x 700 ml"
                  className="input"
                />
              </Field>
              <Field label="Inhoud (in basiseenheid)">
                <input
                  type="number"
                  step="any"
                  value={initialPackagingUnitCount}
                  onChange={(e) => setInitialPackagingUnitCount(e.target.value)}
                  className="input"
                />
              </Field>
            </div>
            <PackagingHint
              description={initialPackagingDescription}
              count={initialPackagingUnitCount}
              price={initialPurchasePrice}
              baseUnit={(() => {
                const key = units.find((u) => u.id === baseUnitId)?.key;
                return isUnitKey(key) ? key : null;
              })()}
              bridge={(() => {
                const avgKey = units.find((u) => u.id === avgUnitId)?.key;
                const qty = Number(avgUnitQuantity);
                return qty > 0 && isUnitKey(avgKey) ? { quantity: qty, unit: avgKey } : null;
              })()}
              onApply={(value) => setInitialPackagingUnitCount(String(value))}
            />
            {initialSupplierId && (!initialPurchasePrice || !initialPackagingUnitCount) && (
              <p className="text-xs text-copper">
                Vul ook prijs én inhoud in om de leveranciersprijs op te slaan.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {activeTab === "allergenen" && (
      <Card>
        <CardHeader>
          <CardTitle>Allergenen &amp; dieetkenmerken</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="flex items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm">
            <input
              type="checkbox"
              checked={allergensChecked || allergens.size > 0}
              disabled={allergens.size > 0}
              onChange={(e) => setAllergensChecked(e.target.checked)}
            />
            <span>
              Allergenen gecontroleerd{" "}
              <span className="text-muted">
                (vink aan als dit product geen allergenen bevat; zonder vinkje geldt het als onbekend)
              </span>
            </span>
          </label>
          <div>
            <p className="mb-2 text-sm font-medium text-foreground">
              Allergenen (14 wettelijk verplichte EU-allergenen)
            </p>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {ALLERGENS.map((a) => (
                <label key={a} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={allergens.has(a)}
                    onChange={() => toggleAllergen(a)}
                  />
                  <span className="capitalize">{a}</span>
                </label>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium text-foreground">
              Kan sporen bevatten van
            </p>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {ALLERGENS.map((a) => (
                <label key={a} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={traces.has(a)}
                    onChange={() => toggleTrace(a)}
                  />
                  <span className="capitalize">{a}</span>
                </label>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium text-foreground">
              Dieetkenmerken
            </p>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {DIETARY_FLAGS.map((f) => (
                <label key={f.key} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={Boolean(dietaryFlags[f.key])}
                    onChange={() =>
                      setDietaryFlags((prev) => ({
                        ...prev,
                        [f.key]: !prev[f.key],
                      }))
                    }
                  />
                  {f.label}
                </label>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      )}

      {activeTab === "allergenen" && (
      <Card>
        <CardHeader>
          <CardTitle>Voedingswaarden (per 100 basiseenheden)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {NUTRIENTS.map((n) => (
              <div key={n.key}>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {n.label} ({n.unit})
                </label>
                <input
                  type="number"
                  step="any"
                  value={nutrition[n.key] ?? ""}
                  onChange={(e) =>
                    setNutrition((prev) => ({ ...prev, [n.key]: e.target.value }))
                  }
                  className="input"
                />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      )}

      {activeTab === "voorraad" && (
      <Card>
        <CardHeader>
          <CardTitle>Geavanceerd</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Voorkeursleverancier">
            <select
              value={preferredSupplierId}
              onChange={(e) => setPreferredSupplierId(e.target.value)}
              className="input"
            >
              <option value="">Geen voorkeur</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Btw-percentage">
            <input
              type="number"
              step="0.01"
              value={taxRate}
              onChange={(e) => setTaxRate(e.target.value)}
              className="input"
            />
          </Field>
          <Field label="Standaard verlies-/snijverliespercentage">
            <input
              type="number"
              step="0.01"
              value={lossPct}
              onChange={(e) => setLossPct(e.target.value)}
              placeholder="bv. 20 voor 20%"
              className="input"
            />
          </Field>
        </CardContent>
      </Card>

      )}

      {error && <p className="text-sm text-danger">{error}</p>}
      {deleteError && <p className="text-sm text-danger">{deleteError}</p>}

      <div className="flex gap-2">
        {isEdit && (
          <Button type="button" variant="secondary" onClick={() => setReplaceIntent("vervangen")} className="ml-auto">
            Overal vervangen door…
          </Button>
        )}
        {isEdit && (
          <Button
            type="button"
            variant="danger"
            disabled={deleting}
            onClick={handleDelete}
          >
            {deleting ? "Verwijderen…" : "Verwijderen"}
          </Button>
        )}
      </div>
      {replaceIntent && initialProduct && (
        <ReplaceItemDialog
          kind="product"
          item={{ id: initialProduct.id, name: initialProduct.custom_name?.trim() || initialProduct.name }}
          intent={replaceIntent}
          onClose={() => setReplaceIntent(null)}
          onDone={(outcome) => {
            setReplaceIntent(null);
            if (outcome === "vervangen") {
              window.alert("Het ingrediënt is overal vervangen.");
              return;
            }
            goBack();
          }}
        />
      )}

      <style jsx>{`
        .input {
          display: block;
          width: 100%;
          height: 2.5rem;
          border-radius: 0.375rem;
          border: 1px solid var(--border);
          background: var(--surface);
          padding: 0 0.75rem;
          font-size: 0.875rem;
        }
        textarea.input {
          height: auto;
          padding: 0.5rem 0.75rem;
        }
      `}</style>
    </form>
  );
}

function Field({
  label,
  required,
  span2,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  span2?: boolean;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={span2 ? "sm:col-span-2" : undefined}>
      <label className="mb-1 block text-sm font-medium text-foreground">
        {label} {required && <span className="text-danger">*</span>}
      </label>
      {children}
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

/**
 * Laat in gewone taal zien hoe de prijs per basiseenheid tot stand komt,
 * inclusief de stuk-conversie en het netto bruikbare deel. Puur
 * toelichtend — de echte berekening gebeurt centraal in de database.
 */
function PriceBreakdownLine({
  avgUnitQuantity,
  netUnitQuantity,
  baseUnitName,
  avgUnitName,
}: {
  avgUnitQuantity: string;
  netUnitQuantity: string;
  baseUnitName: string;
  avgUnitName: string;
}) {
  const bruto = Number(avgUnitQuantity);
  const netto = Number(netUnitQuantity);

  if (!avgUnitQuantity.trim() || !Number.isFinite(bruto) || bruto <= 0) {
    return (
      <p className="text-sm text-muted">
        De prijs per {baseUnitName} volgt uit de inkoopprijs gedeeld door de inhoud van
        de verpakking. Zie het tabblad <strong>Prijs &amp; historie</strong> voor de
        actuele prijs per leverancier.
      </p>
    );
  }

  const bruikbaar = netUnitQuantity.trim() && Number.isFinite(netto) && netto > 0 ? netto : bruto;
  const verlies = bruikbaar < bruto ? ((1 - bruikbaar / bruto) * 100).toFixed(1) : null;

  return (
    <div className="space-y-1 text-sm">
      <p className="text-foreground">
        1 stuk = <strong>{bruto} {avgUnitName}</strong> bruto
        {bruikbaar !== bruto && (
          <>
            , waarvan <strong>{bruikbaar} {avgUnitName}</strong> bruikbaar
          </>
        )}
      </p>
      <p className="text-muted">
        Kostprijs rekent met het bruikbare deel: inkoopprijs per stuk ÷ {bruikbaar}{" "}
        {avgUnitName} = prijs per {avgUnitName}.
        {verlies && ` Dat is ${verlies}% snijverlies.`}
      </p>
    </div>
  );
}
