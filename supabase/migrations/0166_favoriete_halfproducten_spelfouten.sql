-- Zoekvenster ingrediënten & halfproducten (search_ingredients_picker):
-- 1. Halfproducten kunnen ook een ster krijgen (recipes.is_favorite);
--    favorieten staan altijd bovenaan, net als bij ingrediënten (0141).
-- 2. Spelfouten: levert de gewone zoekopdracht niets op, dan tonen we de
--    meest gelijkende namen (pg_trgm, per zoekwoord). Bv. "beenhom" of
--    "beenhan" → Beenham…, "mozarela" → Mozzarella. Deze treffers krijgen
--    match_rank 5 en worden bij automatisch koppelen nooit zelf gekozen.

create extension if not exists pg_trgm;

alter table public.recipes
  add column if not exists is_favorite boolean not null default false;

create index if not exists idx_recipes_favorite on public.recipes(is_favorite) where is_favorite;

create or replace function public.search_ingredients_picker(p_search text, p_company_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 60)
 RETURNS TABLE(kind text, id uuid, name text, custom_name text, brand text, article_number text, base_unit text, base_unit_id uuid, supplier_name text, supplier_article_code text, purchase_price numeric, packaging_description text, packaging_unit_count numeric, price_per_base_unit numeric, yield_quantity numeric, yield_unit text, match_rank integer, is_favorite boolean)
 LANGUAGE sql
 STABLE
AS $function$
  with q as (
    select
      lower(trim(coalesce(p_search, ''))) as q,
      array(
        select '%' || t || '%'
        from unnest(regexp_split_to_array(lower(trim(coalesce(p_search, ''))), '\s+')) t
        where t <> ''
      ) as pats,
      array(
        select t
        from unnest(regexp_split_to_array(lower(trim(coalesce(p_search, ''))), '\s+')) t
        where t <> ''
      ) as words
  ),
  sup as (
    select
      spx.product_id,
      string_agg(s.name, ' ') as names,
      array_agg(spx.supplier_article_code) filter (where spx.supplier_article_code is not null) as codes
    from public.supplier_products spx
    join public.suppliers s on s.id = spx.supplier_id
    where spx.valid_to is null
      and (spx.company_id is null or spx.company_id = p_company_id)
    group by spx.product_id
  ),
  prod as (
    select
      p.id, p.name, p.custom_name, p.brand, p.article_number, p.base_unit,
      p.base_unit_id, p.manual_price_per_base_unit, p.is_favorite,
      lower(concat_ws(' ', p.name, p.custom_name, p.brand, p.article_number,
        p.ean_code, array_to_string(p.synonyms, ' '), sup.names,
        array_to_string(sup.codes, ' '))) as haystack,
      lower(concat_ws(' ', p.name, p.custom_name, array_to_string(p.synonyms, ' '))) as names_text,
      (
        lower(p.name) = q.q
        or lower(coalesce(p.custom_name, '')) = q.q
        or lower(coalesce(p.article_number, '')) = q.q
        or coalesce(p.ean_code, '') = q.q
        or exists (select 1 from unnest(p.synonyms) sy where lower(sy) = q.q)
        or exists (select 1 from unnest(sup.codes) c where lower(c) = q.q)
      ) as is_exact,
      lower(p.name) as lname,
      lower(coalesce(p.custom_name, '')) as lcustom,
      q.q as qq
    from public.products p
    cross join q
    left join sup on sup.product_id = p.id
    where p.is_active
  ),
  prod_ranked as (
    select
      'ingrediënt'::text as kind, id, name, custom_name, brand, article_number,
      base_unit, base_unit_id, manual_price_per_base_unit,
      null::numeric as yield_quantity, null::text as yield_unit,
      case
        when qq = '' then 4
        when is_exact then 0
        when lname like qq || '%' or lcustom like qq || '%' then 1
        when lname like '% ' || qq || '%' or lcustom like '% ' || qq || '%' then 2
        when lname like '%' || qq || '%' or lcustom like '%' || qq || '%' then 3
        else 4
      end as match_rank,
      is_favorite,
      1::real as score
    from prod, q
    where q.q = '' or prod.haystack ilike all (q.pats)
  ),
  hp_ranked as (
    select
      'halfproduct'::text as kind, r.id, r.name, null::text as custom_name,
      null::text as brand, null::text as article_number,
      r.yield_unit as base_unit, r.base_unit_id,
      null::numeric as manual_price_per_base_unit,
      r.yield_quantity, r.yield_unit,
      case
        when q.q = '' then 4
        when lower(r.name) = q.q then 0
        when lower(r.name) like q.q || '%' then 1
        when lower(r.name) like '% ' || q.q || '%' then 2
        when lower(r.name) like '%' || q.q || '%' then 3
        else 4
      end as match_rank,
      r.is_favorite,
      1::real as score
    from public.recipes r, q
    where r.recipe_kind = 'halfproduct'
      and (q.q = '' or lower(r.name) ilike all (q.pats))
  ),
  regular as (
    select * from prod_ranked
    union all
    select * from hp_ranked
  ),
  -- Alleen als er geen gewone treffers zijn: per zoekwoord de best
  -- gelijkende naam. Elk woord (vanaf 3 tekens) moet ergens op lijken;
  -- kortere woorden moeten er letterlijk in staan.
  fuzzy_src as (
    select 'ingrediënt'::text as kind, p.id, p.name, p.custom_name, p.brand, p.article_number,
      p.base_unit, p.base_unit_id, p.manual_price_per_base_unit,
      null::numeric as yield_quantity, null::text as yield_unit,
      p.is_favorite, p.names_text as txt
    from prod p
    union all
    select 'halfproduct'::text, r.id, r.name, null::text, null::text, null::text,
      r.yield_unit, r.base_unit_id, null::numeric,
      r.yield_quantity, r.yield_unit,
      r.is_favorite, lower(r.name)
    from public.recipes r
    where r.recipe_kind = 'halfproduct'
  ),
  fuzzy_scored as (
    select f.*,
      (select min(case when length(w) < 3
                       then case when f.txt like '%' || w || '%' then 1 else 0 end
                       else word_similarity(w, f.txt) end)
         from unnest(q.words) w) as min_sim,
      (select avg(word_similarity(w, f.txt)) from unnest(q.words) w) as avg_sim
    from fuzzy_src f, q
    where length(q.q) >= 3
      and not exists (select 1 from regular)
  ),
  fuzzy as (
    select kind, id, name, custom_name, brand, article_number, base_unit, base_unit_id,
      manual_price_per_base_unit, yield_quantity, yield_unit,
      5 as match_rank, is_favorite, avg_sim::real as score
    from fuzzy_scored
    where min_sim >= 0.45
  ),
  top as (
    select * from (
      select * from regular
      union all
      select * from fuzzy
    ) u
    order by is_favorite desc, match_rank, score desc, name
    limit greatest(p_limit, 1)
  )
  select
    t.kind,
    t.id,
    t.name,
    t.custom_name,
    t.brand,
    t.article_number,
    t.base_unit,
    t.base_unit_id,
    s.name,
    sp.supplier_article_code,
    sp.purchase_price,
    sp.packaging_description,
    sp.packaging_unit_count,
    case
      when t.kind = 'ingrediënt' then coalesce(cpc.price_per_base_unit, t.manual_price_per_base_unit)
      when p_company_id is not null and coalesce(t.yield_quantity, 0) > 0
        then public.calculate_recipe_cost(t.id, p_company_id) / t.yield_quantity
      else null
    end,
    t.yield_quantity,
    t.yield_unit,
    t.match_rank,
    t.is_favorite
  from top t
  left join lateral (
    select c.supplier_id, c.price_per_base_unit
    from public.current_product_cost c
    where t.kind = 'ingrediënt'
      and c.product_id = t.id
      and (p_company_id is null or c.company_id = p_company_id)
    order by c.price_per_base_unit
    limit 1
  ) cpc on true
  left join lateral (
    select sp2.supplier_article_code, sp2.purchase_price, sp2.packaging_description, sp2.packaging_unit_count
    from public.supplier_products sp2
    where cpc.supplier_id is not null
      and sp2.product_id = t.id
      and sp2.supplier_id = cpc.supplier_id
      and sp2.valid_from <= current_date
      and (sp2.valid_to is null or sp2.valid_to >= current_date)
    order by sp2.valid_from desc
    limit 1
  ) sp on true
  left join public.suppliers s on s.id = cpc.supplier_id
  order by t.is_favorite desc, t.match_rank, t.score desc, t.name;
$function$;
