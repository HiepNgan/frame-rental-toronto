-- Run this in Supabase Dashboard > SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'customer' check (role in ('customer','admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.cameras (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  price_6h numeric(10,2) not null default 40,
  price_24h numeric(10,2) not null default 50,
  deposit_cad numeric(10,2) not null,
  available boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  camera_name text not null,
  customer_name text not null,
  email text not null,
  phone text not null,
  duration text not null,
  pickup_date date not null,
  pickup_time time not null,
  deposit_cad numeric(10,2) not null,
  rental_total_cad numeric(10,2) not null default 0,
  status text not null default 'pending' check (status in ('pending','confirmed','rejected','completed','cancelled')),
  created_at timestamptz not null default now()
);

insert into public.cameras (name, price_6h, price_24h, deposit_cad)
values ('Canon EOS R50',40,50,500),('DJI Osmo Pocket 3',40,50,400)
on conflict (name) do nothing;

-- Create a Supabase Auth user first in Authentication > Users.
-- Replace the UUID below with that user's UID to grant admin access:
-- insert into public.profiles (id, role) values ('YOUR_AUTH_USER_UUID','admin')
-- on conflict (id) do update set role='admin';

alter table public.profiles enable row level security;
alter table public.cameras enable row level security;
alter table public.bookings enable row level security;

-- Profiles: signed-in users can read only their own profile.
create policy "users read own profile" on public.profiles
for select to authenticated using (id = auth.uid());

-- Public visitors can view camera catalogue.
create policy "public read cameras" on public.cameras
for select to anon, authenticated using (true);

-- Public visitors can submit booking requests. Admin-only reads and updates.
create policy "public submit booking" on public.bookings
for insert to anon, authenticated
with check (status = 'pending');

create policy "admins read bookings" on public.bookings
for select to authenticated
using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

create policy "admins update bookings" on public.bookings
for update to authenticated
using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

create policy "admins manage cameras" on public.cameras
for all to authenticated
using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
