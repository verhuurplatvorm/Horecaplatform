-- 0169: Samengestelde partijen.
--
-- Een partij (bv. "Bruiloft Jansen") bestaat uit onderdelen met elk een eigen
-- aantal personen: 40 man lunch, 50 man barbecue, 30 man dessertbuffet.
-- Elk onderdeel is een gewoon menu (event_menus) met party_id; meestal een
-- kopie van een sjabloon, zodat werklijst, bestellijst en kostprijs per
-- onderdeel blijven werken. Partij verwijderen verwijdert ook de onderdelen.

create table if not exists public.event_parties (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  company_id uuid references public.companies(id) on delete set null,
  name text not null check (length(trim(name)) > 0),
  service_date date,
  notes text,
  status text not null default 'concept',
  archived_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists event_parties_group_idx on public.event_parties (group_id, service_date desc);

alter table public.event_menus
  add column if not exists party_id uuid references public.event_parties(id) on delete cascade,
  add column if not exists party_sort integer not null default 0;

create index if not exists event_menus_party_idx on public.event_menus (party_id);

alter table public.event_parties enable row level security;

create policy event_parties_select on public.event_parties
  for select using (group_id = (select public.current_user_group_id()));

create policy event_parties_write on public.event_parties
  for all using (group_id = (select public.current_user_group_id()))
  with check (group_id = (select public.current_user_group_id()));

create policy operator_readonly_insert on public.event_parties
  as restrictive for insert to authenticated with check (not (select public.current_user_is_operator()));
create policy operator_readonly_update on public.event_parties
  as restrictive for update to authenticated using (not (select public.current_user_is_operator()));
create policy operator_readonly_delete on public.event_parties
  as restrictive for delete to authenticated using (not (select public.current_user_is_operator()));

grant select, insert, update, delete on public.event_parties to authenticated;
