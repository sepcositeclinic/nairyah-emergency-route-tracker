-- ============================================================================
-- Nairayah-1 Routes Tracker — Supabase PostgreSQL Schema, RLS & Realtime
-- Run this entire script in the Supabase SQL Editor (Dashboard -> SQL Editor).
-- ============================================================================

-- 1. Enable UUID extension
create extension if not exists "pgcrypto";

-- 2. PROFILES TABLE (tracks authenticated users, roles, Main Admin & approval status)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text,
  department text,
  role text not null default 'medical' check (role in ('admin', 'safety', 'medical')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  is_main_admin boolean not null default false,
  created_at timestamptz not null default now()
);

-- Safe idempotent upgrades for existing databases
alter table public.profiles add column if not exists department text;
alter table public.profiles add column if not exists status text not null default 'pending';
alter table public.profiles add column if not exists is_main_admin boolean not null default false;
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'profiles_status_check'
  ) then
    alter table public.profiles
      add constraint profiles_status_check check (status in ('pending', 'approved', 'rejected'));
  end if;
end $$;
-- Ensure existing admin accounts are always approved & earliest admin is marked Main Admin
update public.profiles set status = 'approved' where role = 'admin' and status <> 'approved';
update public.profiles
set is_main_admin = true
where id = (
  select id from public.profiles where role = 'admin' order by created_at asc limit 1
)
and not exists (select 1 from public.profiles where is_main_admin = true);

-- 3. LAYOUTS TABLE (versioned site map images)
create table if not exists public.layouts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  image_url text not null,
  is_active boolean not null default false,
  uploaded_by_email text not null,
  created_at timestamptz not null default now()
);

-- 4. MAP NODES TABLE (percentage 0-100 coordinates for responsive SVG scaling)
create table if not exists public.map_nodes (
  id uuid primary key default gen_random_uuid(),
  layout_id uuid not null references public.layouts(id) on delete cascade,
  x_percent double precision not null check (x_percent >= 0 and x_percent <= 100),
  y_percent double precision not null check (y_percent >= 0 and y_percent <= 100),
  label text not null,
  full_name text,
  node_type text not null default 'intersection' check (node_type in ('intersection', 'zone', 'clinic')),
  created_at timestamptz not null default now()
);

alter table public.map_nodes add column if not exists full_name text;

create index if not exists idx_map_nodes_layout on public.map_nodes(layout_id);

-- 5. ROAD EDGES TABLE (road segments connecting two map_nodes)
create table if not exists public.road_edges (
  id uuid primary key default gen_random_uuid(),
  layout_id uuid not null references public.layouts(id) on delete cascade,
  from_node_id uuid not null references public.map_nodes(id) on delete cascade,
  to_node_id uuid not null references public.map_nodes(id) on delete cascade,
  road_name text not null,
  status text not null default 'open' check (status in ('open', 'closed', 'caution')),
  is_safety_recommended boolean not null default false,
  reason text,
  updated_by_email text,
  updated_at timestamptz not null default now()
);

create index if not exists idx_road_edges_layout on public.road_edges(layout_id);

-- 6. RECOMMENDED / ALTERNATIVE ROUTES TABLE (segment-based OR freehand waypoint paths)
create table if not exists public.recommended_routes (
  id uuid primary key default gen_random_uuid(),
  layout_id uuid not null references public.layouts(id) on delete cascade,
  blocked_edge_id uuid references public.road_edges(id) on delete set null,
  target_zone_node_id uuid references public.map_nodes(id) on delete set null,
  edge_ids uuid[] not null default '{}',
  title text,
  waypoints jsonb,
  note text,
  created_by_email text not null,
  updated_at timestamptz not null default now()
);

alter table public.recommended_routes add column if not exists title text;
alter table public.recommended_routes add column if not exists waypoints jsonb;

create index if not exists idx_recommended_routes_layout on public.recommended_routes(layout_id);

-- 7. ROAD BLOCK PINS TABLE (drop a roadblock at any point on any road or site area)
create table if not exists public.road_block_pins (
  id uuid primary key default gen_random_uuid(),
  layout_id uuid not null references public.layouts(id) on delete cascade,
  x_percent double precision not null check (x_percent >= 0 and x_percent <= 100),
  y_percent double precision not null check (y_percent >= 0 and y_percent <= 100),
  nearest_edge_id uuid references public.road_edges(id) on delete set null,
  road_name text not null,
  severity text not null default 'closed' check (severity in ('closed', 'caution')),
  reason text not null default 'Work in progress — road blocked',
  created_by_email text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_road_block_pins_layout on public.road_block_pins(layout_id);

-- 8. EMERGENCY ALERTS TABLE (Safety triggers live emergency at any exact map point)
create table if not exists public.emergency_alerts (
  id uuid primary key default gen_random_uuid(),
  layout_id uuid not null references public.layouts(id) on delete cascade,
  x_percent double precision not null check (x_percent >= 0 and x_percent <= 100),
  y_percent double precision not null check (y_percent >= 0 and y_percent <= 100),
  location_name text not null,
  emergency_type text not null default 'Medical Emergency',
  note text,
  status text not null default 'active' check (status in ('active', 'acknowledged', 'resolved')),
  created_by_email text not null,
  acknowledged_by_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_emergency_alerts_layout on public.emergency_alerts(layout_id);

-- ============================================================================
-- AUTO-CREATE PROFILE ON SIGNUP
-- First user automatically becomes approved MAIN ADMIN (is_main_admin = true).
-- Every other staff signup starts as 'pending' until an Admin approves them.
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  user_count integer;
  assigned_role text;
  assigned_status text;
  assigned_main boolean;
  requested_role text;
begin
  select count(*) into user_count from public.profiles;
  requested_role := coalesce(new.raw_user_meta_data->>'requested_role', 'medical');

  if user_count = 0 then
    assigned_role := 'admin';
    assigned_status := 'approved';
    assigned_main := true;
  else
    -- Staff can request 'safety' or 'medical'; never self-assign 'admin'
    if requested_role = 'safety' then
      assigned_role := 'safety';
    else
      assigned_role := 'medical';
    end if;
    assigned_status := 'pending';
    assigned_main := false;
  end if;

  insert into public.profiles (id, email, full_name, department, role, status, is_main_admin)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(coalesce(new.email, ''), '@', 1)),
    new.raw_user_meta_data->>'department',
    assigned_role,
    assigned_status,
    assigned_main
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Helper functions to check current user's role, Main Admin & approval safely in RLS
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.current_user_status()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select status from public.profiles where id = auth.uid();
$$;

create or replace function public.is_approved_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and status = 'approved'
  );
$$;

create or replace function public.is_approved_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and status = 'approved'
  );
$$;

create or replace function public.is_main_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and status = 'approved' and is_main_admin = true
  );
$$;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- Unapproved ('pending' or 'rejected') accounts cannot access any site data.
-- Main Admin can manage/remove any other Admin; other Admins cannot touch Main Admin.
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.layouts enable row level security;
alter table public.map_nodes enable row level security;
alter table public.road_edges enable row level security;
alter table public.recommended_routes enable row level security;
alter table public.road_block_pins enable row level security;
alter table public.emergency_alerts enable row level security;

-- PROFILES
drop policy if exists "Authenticated users can view profiles" on public.profiles;
create policy "Authenticated users can view profiles"
  on public.profiles for select
  to authenticated
  using (
    id = auth.uid()
    or public.is_approved_admin()
    or (public.is_approved_user() and status = 'approved')
  );

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  to authenticated
  with check (
    id = auth.uid()
    and role in ('medical', 'safety')
    and status = 'pending'
    and is_main_admin = false
  );

drop policy if exists "Admins can update any profile role" on public.profiles;
create policy "Admins can update any profile role"
  on public.profiles for update
  to authenticated
  using (
    -- Main Admin can manage anyone
    public.is_main_admin()
    -- Co-Admins can approve pending users or manage non-admin staff (never Main Admin or other Admins)
    or (public.is_approved_admin() and is_main_admin = false and (status = 'pending' or role <> 'admin'))
    -- Users can edit own display name only
    or id = auth.uid()
  )
  with check (
    (public.is_main_admin() and (id = auth.uid() or is_main_admin = false))
    or (
      public.is_approved_admin()
      and is_main_admin = false
    )
    or (
      id = auth.uid()
      and role = public.current_user_role()
      and status = public.current_user_status()
      and is_main_admin = public.is_main_admin()
    )
  );

-- LAYOUTS
drop policy if exists "Authenticated users can view layouts" on public.layouts;
create policy "Authenticated users can view layouts"
  on public.layouts for select
  to authenticated
  using (public.is_approved_user());

drop policy if exists "Admins can manage layouts" on public.layouts;
create policy "Admins can manage layouts"
  on public.layouts for all
  to authenticated
  using (public.is_approved_admin())
  with check (public.is_approved_admin());

-- MAP NODES
drop policy if exists "Authenticated users can view map_nodes" on public.map_nodes;
create policy "Authenticated users can view map_nodes"
  on public.map_nodes for select
  to authenticated
  using (public.is_approved_user());

drop policy if exists "Admins can manage map_nodes" on public.map_nodes;
create policy "Admins can manage map_nodes"
  on public.map_nodes for all
  to authenticated
  using (public.is_approved_admin())
  with check (public.is_approved_admin());

-- ROAD EDGES
drop policy if exists "Authenticated users can view road_edges" on public.road_edges;
create policy "Authenticated users can view road_edges"
  on public.road_edges for select
  to authenticated
  using (public.is_approved_user());

drop policy if exists "Admins can insert/delete road_edges" on public.road_edges;
create policy "Admins can insert/delete road_edges"
  on public.road_edges for insert
  to authenticated
  with check (public.is_approved_admin());

drop policy if exists "Admins can delete road_edges" on public.road_edges;
create policy "Admins can delete road_edges"
  on public.road_edges for delete
  to authenticated
  using (public.is_approved_admin());

drop policy if exists "Safety and Admins can update road_edges" on public.road_edges;
create policy "Safety and Admins can update road_edges"
  on public.road_edges for update
  to authenticated
  using (public.is_approved_user() and public.current_user_role() in ('admin', 'safety'))
  with check (public.is_approved_user() and public.current_user_role() in ('admin', 'safety'));

-- RECOMMENDED / ALTERNATIVE ROUTES (Approved Safety, Admin & Medical)
drop policy if exists "Authenticated users can view recommended_routes" on public.recommended_routes;
create policy "Authenticated users can view recommended_routes"
  on public.recommended_routes for select
  to authenticated
  using (public.is_approved_user());

drop policy if exists "Safety and Admins can manage recommended_routes" on public.recommended_routes;
drop policy if exists "Site team can manage recommended_routes" on public.recommended_routes;
create policy "Site team can manage recommended_routes"
  on public.recommended_routes for all
  to authenticated
  using (public.is_approved_user() and public.current_user_role() in ('admin', 'safety', 'medical'))
  with check (public.is_approved_user() and public.current_user_role() in ('admin', 'safety', 'medical'));

-- ROAD BLOCK PINS (Approved Safety, Admin & Medical)
drop policy if exists "Authenticated users can view road_block_pins" on public.road_block_pins;
create policy "Authenticated users can view road_block_pins"
  on public.road_block_pins for select
  to authenticated
  using (public.is_approved_user());

drop policy if exists "Site team can manage road_block_pins" on public.road_block_pins;
create policy "Site team can manage road_block_pins"
  on public.road_block_pins for all
  to authenticated
  using (public.is_approved_user() and public.current_user_role() in ('admin', 'safety', 'medical'))
  with check (public.is_approved_user() and public.current_user_role() in ('admin', 'safety', 'medical'));

-- EMERGENCY ALERTS (Approved Safety/Admin trigger; Approved Medical team acknowledges/resolves)
drop policy if exists "Authenticated users can view emergency_alerts" on public.emergency_alerts;
create policy "Authenticated users can view emergency_alerts"
  on public.emergency_alerts for select
  to authenticated
  using (public.is_approved_user());

drop policy if exists "Site team can manage emergency_alerts" on public.emergency_alerts;
create policy "Site team can manage emergency_alerts"
  on public.emergency_alerts for all
  to authenticated
  using (public.is_approved_user() and public.current_user_role() in ('admin', 'safety', 'medical'))
  with check (public.is_approved_user() and public.current_user_role() in ('admin', 'safety', 'medical'));

-- ============================================================================
-- SUPABASE STORAGE BUCKET FOR SITE LAYOUT IMAGES
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('site-layouts', 'site-layouts', true)
on conflict (id) do nothing;

drop policy if exists "Public can view site layout images" on storage.objects;
create policy "Public can view site layout images"
  on storage.objects for select
  using (bucket_id = 'site-layouts');

drop policy if exists "Admins can upload site layout images" on storage.objects;
create policy "Admins can upload site layout images"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'site-layouts'
    and public.is_approved_admin()
  );

drop policy if exists "Admins can delete site layout images" on storage.objects;
create policy "Admins can delete site layout images"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'site-layouts'
    and public.is_approved_admin()
  );

-- ============================================================================
-- ENABLE SUPABASE REALTIME (including profiles for instant admin approval unlock)
-- ============================================================================
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'profiles'
  ) then
    alter publication supabase_realtime add table public.profiles;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'road_edges'
  ) then
    alter publication supabase_realtime add table public.road_edges;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'recommended_routes'
  ) then
    alter publication supabase_realtime add table public.recommended_routes;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'map_nodes'
  ) then
    alter publication supabase_realtime add table public.map_nodes;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'layouts'
  ) then
    alter publication supabase_realtime add table public.layouts;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'road_block_pins'
  ) then
    alter publication supabase_realtime add table public.road_block_pins;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'emergency_alerts'
  ) then
    alter publication supabase_realtime add table public.emergency_alerts;
  end if;
end $$;
