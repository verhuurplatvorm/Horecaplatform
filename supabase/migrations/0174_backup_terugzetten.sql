-- 0174: back-up terugzetten, per tabel (alleen service role).
-- Per tabel in één transactie: alle huidige regels weg, regels uit de
-- back-up erin. Triggers en FK-controles staan tijdens het terugzetten uit
-- (session_replication_role = replica), zodat de volgorde van tabellen niet
-- uitmaakt en er geen cascades of audit-regels afgaan.
create or replace function public.backup_restore_table(p_table text, p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cols text;
  v_identity boolean;
  v_count integer;
begin
  if p_table = 'audit_log' or p_table like 'backup\_%'
     or not exists (select 1 from public.backup_table_names() t where t = p_table) then
    raise exception 'Tabel % kan niet teruggezet worden', p_table;
  end if;
  if jsonb_typeof(p_rows) <> 'array' then
    raise exception 'Ongeldige back-upgegevens voor %', p_table;
  end if;

  -- Via een SET-statement (niet set_config): Supabase staat dit alleen zo toe.
  execute 'set local session_replication_role = replica';

  select string_agg(quote_ident(a.attname), ', ' order by a.attnum),
         bool_or(a.attidentity = 'a')
    into v_cols, v_identity
  from pg_attribute a
  where a.attrelid = format('public.%I', p_table)::regclass
    and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
    -- Alleen kolommen die ook in de back-up staan: een kolom die er later
    -- bij kwam houdt zo zijn standaardwaarde i.p.v. leeg te worden.
    and (jsonb_array_length(p_rows) = 0 or (p_rows -> 0) ? a.attname::text);

  execute format('delete from public.%I where true', p_table);
  if jsonb_array_length(p_rows) = 0 then
    return 0;
  end if;
  execute format(
    'insert into public.%I (%s) %s select %s from jsonb_populate_recordset(null::public.%I, $1)',
    p_table, v_cols, case when v_identity then 'overriding system value' else '' end, v_cols, p_table
  ) using p_rows;
  get diagnostics v_count = row_count;

  -- Reeksnummers bijwerken zodat nieuwe regels geen bestaand nummer krijgen.
  if p_table = 'products' then
    perform setval('product_number_seq', greatest(coalesce((select max(product_number) from public.products), 0), 1));
  end if;

  return v_count;
end;
$$;
revoke all on function public.backup_restore_table(text, jsonb) from public, anon, authenticated;
grant execute on function public.backup_restore_table(text, jsonb) to service_role;

-- Huidig aantal regels per tabel (voor de vergelijking op het terugzet-scherm).
create or replace function public.backup_table_counts()
returns table(table_name text, row_count bigint)
language plpgsql
security definer
set search_path = public
as $$
declare
  t text;
begin
  for t in select * from public.backup_table_names() loop
    table_name := t;
    execute format('select count(*) from public.%I', t) into row_count;
    return next;
  end loop;
end;
$$;
revoke all on function public.backup_table_counts() from public, anon, authenticated;
grant execute on function public.backup_table_counts() to service_role;

-- Kan terugzetten hier (mag de database in replica-modus)? Wordt vooraf
-- gecontroleerd, zodat er nooit halverwege iets misgaat door rechten.
create or replace function public.backup_restore_check()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  execute 'set local session_replication_role = replica';
  return current_setting('session_replication_role') = 'replica';
exception when others then
  return false;
end;
$$;
revoke all on function public.backup_restore_check() from public, anon, authenticated;
grant execute on function public.backup_restore_check() to service_role;
