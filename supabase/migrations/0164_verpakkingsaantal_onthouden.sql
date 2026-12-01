-- 0164: Gekoppelde factuurregel zonder verpakkingsaantal neemt het aantal over
-- van de huidige prijs bij dezelfde leverancier (groepsprijs eerst), zodat het
-- niet bij elke factuur opnieuw ingevuld hoeft te worden.
create or replace function public.price_import_row_fill_packaging()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if new.matched_product_id is not null and new.packaging_unit_count is null then
    select sp.packaging_unit_count into new.packaging_unit_count
    from public.supplier_products sp
    join public.price_import_batches b on b.id = new.batch_id
    where sp.product_id = new.matched_product_id
      and sp.supplier_id = b.supplier_id
      and sp.valid_to is null
      and sp.packaging_unit_count > 0
      and (sp.company_id is null or sp.company_id = b.company_id)
    order by (sp.company_id is null) desc, sp.valid_from desc, sp.created_at desc
    limit 1;
  end if;
  return new;
end;
$$;

create or replace trigger trg_price_import_row_fill_packaging
before insert or update of matched_product_id, packaging_unit_count on public.price_import_rows
for each row execute function public.price_import_row_fill_packaging();

-- Openstaande regels meteen aanvullen (de trigger vult ze bij deze update).
update public.price_import_rows r
set packaging_unit_count = null
where r.matched_product_id is not null
  and r.packaging_unit_count is null
  and r.status in ('gematcht', 'ongewijzigd', 'niet_gematcht');
