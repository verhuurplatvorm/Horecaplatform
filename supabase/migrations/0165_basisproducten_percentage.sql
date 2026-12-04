-- 0165: Basisproducten (bloem, zout, olie, boter e.d.) als percentage van de
-- ingrediëntkosten van een gerecht. Standaard per groep, per gerecht aan te passen.
-- Telt op bij het afval%: kostprijs = ingrediënten x (1 + (afval% + basis%) / 100) + margevrije kosten.
-- Alleen voor gerechten, niet voor halfproducten (anders dubbel geteld).
alter table public.groups add column if not exists default_basics_pct numeric(5,2) not null default 3;
alter table public.recipes add column if not exists basics_pct numeric(5,2);
comment on column public.recipes.basics_pct is 'Basisproducten (bloem, zout, olie, boter) in % van de ingrediëntkosten; leeg = standaard van de groep. Alleen gerechten.';

create or replace function public.recipe_surcharge_pct(p_recipe_id uuid)
returns numeric
language sql
stable
set search_path to 'public'
as $$
  select coalesce(r.waste_percentage, 0)
       + case when r.recipe_kind = 'gerecht'
              then coalesce(r.basics_pct, g.default_basics_pct, 0)
              else 0 end
  from public.recipes r
  left join public.groups g on g.id = r.group_id
  where r.id = p_recipe_id;
$$;

do $$
declare f text; def text;
begin
  foreach f in array array[
    'public.calculate_recipe_cost(uuid,uuid,integer)',
    'public.calculate_recipe_cost_asof(uuid,uuid,date,integer)',
    'public.calculate_recipe_cost_override(uuid,uuid,uuid,numeric,integer)'
  ] loop
    def := pg_get_functiondef(f::regprocedure);
    if position('coalesce(waste_percentage, 0)' in def) = 0 then raise exception 'patroon niet gevonden in %', f; end if;
    execute replace(def, 'coalesce(waste_percentage, 0)', 'public.recipe_surcharge_pct(id)');
  end loop;
  def := pg_get_functiondef('public.calculate_recipe_costs(uuid,uuid[])'::regprocedure);
  if position('coalesce(rc.waste_percentage, 0)' in def) = 0 then raise exception 'patroon niet gevonden in calculate_recipe_costs'; end if;
  execute replace(def, 'coalesce(rc.waste_percentage, 0)', 'public.recipe_surcharge_pct(rc.id)');
end $$;
