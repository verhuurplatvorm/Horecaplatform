-- Gewicht (gram, ml ≈ gram) van 1 stuk van een halfproduct.
-- Ingevuld "1 stuk = …" wint; anders: som van de ingrediënten ÷ opbrengst
-- in stuks. Stuks-ingrediënten tellen mee via hun gemiddeld gewicht per stuk,
-- halfproducten in stuks recursief. Onbekend gewicht in een regel → null.
create or replace function public.recipe_piece_weight_g(p_recipe_id uuid, p_depth int default 0)
returns numeric
language plpgsql
stable
set search_path = public
as $$
declare
  r record;
  ing record;
  w numeric;
  total numeric := 0;
begin
  if p_depth > 6 then
    return null;
  end if;
  select rc.piece_quantity, rc.yield_quantity, u.dimension as bdim, pu.factor_to_base as pf
    into r
    from recipes rc
    left join units u on u.id = rc.base_unit_id
    left join units pu on pu.id = rc.piece_unit_id
   where rc.id = p_recipe_id;
  if not found then
    return null;
  end if;
  if r.piece_quantity > 0 and r.pf is not null then
    return r.piece_quantity * r.pf;
  end if;
  if r.bdim is distinct from 'aantal' or not (r.yield_quantity > 0) then
    return null;
  end if;
  for ing in
    select ri.quantity, u.dimension as d, coalesce(u.factor_to_base, 1) as f,
           ri.product_id, ri.sub_recipe_id,
           p.avg_unit_quantity as aq, au.factor_to_base as af, au.dimension as ad
      from recipe_ingredients ri
      left join units u on u.id = ri.unit_id
      left join products p on p.id = ri.product_id
      left join units au on au.id = p.avg_unit_id
     where ri.recipe_id = p_recipe_id
  loop
    w := null;
    if ing.quantity is null or ing.quantity = 0 then
      continue;
    elsif ing.d in ('gewicht', 'inhoud') then
      w := ing.quantity * ing.f;
    elsif ing.d = 'aantal' and ing.product_id is not null and ing.aq > 0 and ing.ad in ('gewicht', 'inhoud') then
      w := ing.quantity * ing.f * ing.aq * ing.af;
    elsif ing.d = 'aantal' and ing.sub_recipe_id is not null then
      w := ing.quantity * ing.f * public.recipe_piece_weight_g(ing.sub_recipe_id, p_depth + 1);
    end if;
    if w is null then
      return null;
    end if;
    total := total + w;
  end loop;
  if total <= 0 then
    return null;
  end if;
  return total / r.yield_quantity;
end;
$$;

grant execute on function public.recipe_piece_weight_g(uuid, int) to authenticated;
