-- Business leads (Leads tab in the admin): run once in the Supabase SQL editor.
-- Only the server (service role) reads and writes this table; visitors have no access.
create extension if not exists pgcrypto;

create table if not exists public.business_leads (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('osm', 'google_maps')),
  source_id text not null unique,              -- e.g. osm:node/123 or gmaps:ChIJ...
  name text not null,
  category text,
  address text,
  area text,                                   -- the area searched, e.g. "Baguio"
  phone text,
  facebook text,
  website text,
  has_website boolean not null default false,
  maps_url text,
  latitude double precision,
  longitude double precision,
  rating numeric(2,1),
  reviews_count integer,
  score smallint not null default 0 check (score between 0 and 100),
  status text not null default 'new'
    check (status in ('new', 'contacted', 'replied', 'won', 'not_a_fit', 'do_not_contact')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists business_leads_status_idx on public.business_leads(status);
create index if not exists business_leads_area_idx on public.business_leads(area);
create index if not exists business_leads_score_idx on public.business_leads(score desc);

alter table public.business_leads enable row level security;
-- No policies on purpose: only the service role (server code) can use this table.

notify pgrst, 'reload schema';
