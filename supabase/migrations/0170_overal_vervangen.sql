-- 0170: Ingrediënt of halfproduct overal vervangen door een alternatief.
--
-- item_usage(kind, id): waar wordt dit gebruikt (recepten, menu's/buffetten,
--   verkoopproducten), met hoeveelheid en eenheid per regel.
-- replace_item_usage(kind, old, new): zet alle verwijzingen in één keer om.
--   Hoeveelheden en eenheden blijven staan. Historie (nacalculatie, afval,
--   productie, stickers) blijft naar het oude item wijzen.
-- kind = 'product' (ingrediënt) of 'halfproduct'.

create or replace function public.item_usage(p_kind text, p_id uuid)
returns table (
  place text,          -- 'recept' | 'menu' | 'verkoopproduct'
  owner_id uuid,
  owner_name text,
  owner_kind text,     -- gerecht/halfproduct of menutype
  quantity numeric,
  unit_name text,
  unit_dimension text
)
language sql
stable
set search_path = public
as $$
  select 'recept', r.id, r.name, r.recipe_kind::text, ri.quantity, u.name, u.dimension
    from recipe_ingredients ri
    join recipes r on r.id = ri.recipe_id
    left join units u on u.id = ri.unit_id
   where (p_kind = 'product' and ri.product_id = p_id)
      or (p_kind = 'halfproduct' and ri.sub_recipe_id = p_id)
  union all
  select 'menu', m.id, m.name, coalesce(m.menu_type, 'menu'), l.quantity_per_person, u.name, u.dimension
    from event_menu_lines l
    join event_menus m on m.id = l.menu_id
    left join units u on u.id = l.unit_id
   where (p_kind = 'product' and l.product_id = p_id)
      or (p_kind = 'halfproduct' and l.recipe_id = p_id)
  union all
  select 'verkoopproduct', sp.id, sp.name, 'verkoopproduct', c.quantity, null, null
    from sales_product_components c
    join sales_products sp on sp.id = c.sales_product_id
   where p_kind = 'halfproduct' and c.recipe_id = p_id
$$;

create or replace function public.replace_item_usage(p_kind text, p_old uuid, p_new uuid)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  n_recipes int := 0;
  n_menus int := 0;
  n_sales int := 0;
begin
  if p_old is null or p_new is null or p_old = p_new then
    raise exception 'Kies een ander item om mee te vervangen.';
  end if;
  if p_kind = 'product' then
    update recipe_ingredients set product_id = p_new where product_id = p_old;
    get diagnostics n_recipes = row_count;
    update event_menu_lines set product_id = p_new where product_id = p_old;
    get diagnostics n_menus = row_count;
  elsif p_kind = 'halfproduct' then
    -- Niet het nieuwe halfproduct in zichzelf zetten.
    update recipe_ingredients set sub_recipe_id = p_new
     where sub_recipe_id = p_old and recipe_id <> p_new;
    get diagnostics n_recipes = row_count;
    update event_menu_lines set recipe_id = p_new where recipe_id = p_old;
    get diagnostics n_menus = row_count;
    update sales_product_components set recipe_id = p_new where recipe_id = p_old;
    get diagnostics n_sales = row_count;
  else
    raise exception 'Onbekende soort: %', p_kind;
  end if;
  return jsonb_build_object('recepten', n_recipes, 'menus', n_menus, 'verkoopproducten', n_sales);
end;
$$;

grant execute on function public.item_usage(text, uuid) to authenticated;
grant execute on function public.replace_item_usage(text, uuid, uuid) to authenticated;
