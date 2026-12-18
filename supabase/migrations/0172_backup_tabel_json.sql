-- 0172: back-up leest elke tabel in één keer als JSON (geen pagina's van
-- 1000 regels, dus ook tabellen zonder id-kolom compleet). Alleen service role.
create or replace function public.backup_table_json(p_table text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v json;
begin
  if not exists (select 1 from public.backup_table_names() t where t = p_table) then
    raise exception 'Onbekende tabel: %', p_table;
  end if;
  execute format('select coalesce(json_agg(t), ''[]''::json) from public.%I t', p_table) into v;
  return v;
end;
$$;
revoke all on function public.backup_table_json(text) from public, anon, authenticated;
grant execute on function public.backup_table_json(text) to service_role;
