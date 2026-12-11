alter table public.ctfunil_mcp_tokens
  add column oauth_client_id text,
  add column oauth_resource text,
  add column oauth_refresh_hash text,
  add column oauth_refresh_expires_at timestamptz;

create unique index ctfunil_mcp_refresh_hash on public.ctfunil_mcp_tokens(oauth_refresh_hash)
  where oauth_refresh_hash is not null;

create table public.ctfunil_mcp_oauth_codes (
  code_hash text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  client_id text not null,
  resource text not null,
  redirect_uri text not null,
  challenge text not null,
  scopes text[] not null,
  expires_at timestamptz not null
);
alter table public.ctfunil_mcp_oauth_codes enable row level security;
revoke all on table public.ctfunil_mcp_oauth_codes from public, anon, authenticated;
grant select, insert, delete on table public.ctfunil_mcp_oauth_codes to service_role;
create index ctfunil_mcp_oauth_codes_expires on public.ctfunil_mcp_oauth_codes(expires_at);
