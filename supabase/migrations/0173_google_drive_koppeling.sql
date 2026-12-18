-- 0173: koppeling met Google Drive voor de wekelijkse back-up.
-- Bevat een refresh token: alleen leesbaar via de service role (RLS aan,
-- geen policies), nooit vanuit de browser.
create table if not exists public.google_drive_connections (
  group_id uuid primary key references public.groups(id) on delete cascade,
  refresh_token text not null,
  google_email text,
  folder_id text,
  connected_by uuid references auth.users(id) on delete set null,
  connected_at timestamptz not null default now(),
  last_upload_at timestamptz,
  last_upload_name text,
  last_error text
);
alter table public.google_drive_connections enable row level security;
revoke all on public.google_drive_connections from anon, authenticated;
