create table public.ctfunil_mcp_tokens (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  token_hash text not null unique,
  scopes text[] not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_used_at timestamptz,
  revoked_at timestamptz
);
alter table public.ctfunil_mcp_tokens enable row level security;
revoke all on table public.ctfunil_mcp_tokens from public, anon, authenticated;
grant select, insert, update on table public.ctfunil_mcp_tokens to service_role;
create index on public.ctfunil_mcp_tokens(owner_id, created_at desc);

create table public.ctfunil_mcp_activity (
  id uuid primary key default gen_random_uuid(),
  token_id uuid not null references public.ctfunil_mcp_tokens(id) on delete cascade,
  operation text not null,
  target text,
  outcome text not null,
  created_at timestamptz not null default now()
);
alter table public.ctfunil_mcp_activity enable row level security;
revoke all on table public.ctfunil_mcp_activity from public, anon, authenticated;
grant select, insert, update on table public.ctfunil_mcp_activity to service_role;
create index on public.ctfunil_mcp_activity(token_id, created_at desc);
