-- 0171: robuustheid als Claude (factuur-OCR) tijdelijk niet bereikbaar is,
-- en een wekelijkse automatische back-up.

-- 1) Factuurmailbox: nieuwe status 'wacht_op_claude'. Een PDF-factuur die
--    niet gelezen kon worden omdat Claude plat/overbelast was, blijft bewaard
--    en wordt automatisch opnieuw geprobeerd (cron elke 15 minuten).
alter table public.inbound_invoice_queue
  drop constraint if exists inbound_invoice_queue_status_check;
alter table public.inbound_invoice_queue
  add constraint inbound_invoice_queue_status_check check (status = any (array[
    'nieuw_ontvangen','wordt_verwerkt','verwerkt','wacht_op_leverancier',
    'wacht_op_claude','fout','dubbele_factuur','afgewezen'
  ]));

alter table public.inbound_invoice_queue
  add column if not exists ocr_attempts integer not null default 0,
  add column if not exists next_retry_at timestamptz;

create index if not exists inbound_invoice_queue_retry_idx
  on public.inbound_invoice_queue (next_retry_at)
  where status = 'wacht_op_claude';

-- 2) Back-ups: lijst van tabellen om te exporteren (alleen service role).
create or replace function public.backup_table_names()
returns setof text
language sql
security definer
set search_path = public
as $$
  select c.relname::text
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r'
  order by c.relname;
$$;
revoke all on function public.backup_table_names() from public, anon, authenticated;
grant execute on function public.backup_table_names() to service_role;

-- Privé opslag-bucket voor de back-upbestanden.
insert into storage.buckets (id, name, public)
values ('backups', 'backups', false)
on conflict (id) do nothing;
