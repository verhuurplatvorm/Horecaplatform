-- Menu's & buffetten archiveren: uit Actueel en mappen, terug te zetten.
alter table public.event_menus add column if not exists archived_at timestamptz;
create index if not exists event_menus_archived_at_idx on public.event_menus (archived_at);
