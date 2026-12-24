import {
  RIAT_MARKET_ACCOUNT_NO,
  RIAT_MARKET_PAYBILL,
  RIAT_MARKET_ROSTER,
} from '../data/riatMarketRoster';

function escapeSql(value: string): string {
  return value.replace(/'/g, "''");
}

const riatSeedRows = RIAT_MARKET_ROSTER.map((o) => {
  const note = o.note
    ? o.note
    : o.units
    ? `Imported from RIAT Market collection sheet (${o.units} unit${o.units === 1 ? '' : 's'}).`
    : 'Imported from RIAT Market collection sheet.';
  return `  ('${o.id}', 'prop-riat-market', ${o.slotNumber}, '${escapeSql(o.name)}', '', '${RIAT_MARKET_PAYBILL}', '${RIAT_MARKET_ACCOUNT_NO}', 10000, 'Quarterly', '40ft by 6ft container', 'Active', '${escapeSql(note)}')`;
}).join(',\n');

const riatTenantRows = RIAT_MARKET_ROSTER.flatMap((o) => {
  if (!o.units || o.units <= 0) return [];
  return Array.from({ length: o.units }, (_, i) => {
    const idx = i + 1;
    return `  ('${o.id}-t${idx}', '${o.id}', 'Tenant ${idx}', '', '', '')`;
  });
}).join(',\n');

export const SUPABASE_SCHEMA_SQL = `-- Suqomuqo Enterprises Ltd — Rent Management Schema for Supabase (PostgreSQL)
-- Run this script inside your Supabase project: SQL Editor -> New Query -> Run

create table if not exists public.company_settings (
  id text primary key default 'default',
  company_name text not null default 'Suqomuqo Enterprises Ltd',
  default_paybill text default '${RIAT_MARKET_PAYBILL}',
  currency text not null default 'Ksh',
  agreement_title text not null default 'Agreement Entered Between Landlord and Container Owner',
  agreement_terms jsonb not null default '[]'::jsonb,
  available_years integer[] not null default array[2021, 2022, 2023, 2024, 2025, 2026],
  updated_at timestamptz not null default now()
);

create table if not exists public.properties (
  id text primary key,
  name text not null unique,
  code text not null,
  location text not null default '',
  default_paybill text not null default '',
  default_account_no text not null default '',
  default_monthly_rate numeric(12, 2) not null default 10000,
  billing_cycle text not null default 'Quarterly' check (billing_cycle in ('Quarterly', 'Monthly')),
  default_container_size text not null default '40ft by 6ft container',
  custom_terms_title text,
  custom_terms jsonb,
  notes text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.container_owners (
  id text primary key,
  property_id text not null references public.properties(id) on delete cascade,
  slot_number integer not null default 1,
  name text not null,
  phone text not null default '',
  paybill text not null default '',
  account_no text not null default '',
  monthly_rate numeric(12, 2) not null default 10000,
  billing_cycle text not null default 'Quarterly' check (billing_cycle in ('Quarterly', 'Monthly')),
  container_size text not null default '40ft by 6ft container',
  status text not null default 'Active' check (status in ('Active', 'Notice Given', 'Inactive')),
  notes text default '',
  created_at timestamptz not null default now(),
  unique (property_id, slot_number)
);

create index if not exists idx_container_owners_property on public.container_owners(property_id);

create table if not exists public.tenants (
  id text primary key,
  owner_id text not null references public.container_owners(id) on delete cascade,
  unit_label text not null default 'Tenant',
  name text not null default '',
  phone text not null default '',
  business_type text not null default '',
  move_in_date date,
  created_at timestamptz not null default now()
);

create index if not exists idx_tenants_owner on public.tenants(owner_id);

-- M-Pesa Payment Receipts belong directly to each container owner record
create table if not exists public.rent_payments (
  id text primary key, -- format: {owner_id}_{year}_{month_index}
  owner_id text not null references public.container_owners(id) on delete cascade,
  year integer not null,
  month_index integer not null check (month_index between 0 and 11),
  expected_amount numeric(12, 2) not null default 0,
  paid_amount numeric(12, 2) not null default 0,
  mpesa_receipt_code text not null default '',
  payment_date date,
  payment_method text not null default 'M-Pesa' check (payment_method in ('M-Pesa', 'Bank Transfer', 'Cash', 'Cheque')),
  notes text not null default '',
  updated_at timestamptz not null default now(),
  unique (owner_id, year, month_index)
);

create index if not exists idx_rent_payments_owner_year on public.rent_payments(owner_id, year);
create index if not exists idx_rent_payments_mpesa on public.rent_payments(mpesa_receipt_code) where mpesa_receipt_code <> '';

-- Seed separated properties
insert into public.properties (id, name, code, location, default_paybill, default_account_no, default_monthly_rate, billing_cycle, default_container_size, custom_terms_title, custom_terms, notes)
values
  (
    'prop-riat-market',
    'RIAT Market',
    'RIAT',
    'RIAT Market',
    '${RIAT_MARKET_PAYBILL}',
    '${RIAT_MARKET_ACCOUNT_NO}',
    10000,
    'Quarterly',
    '40ft by 6ft container',
    'Agreement Entered Between Landlord and Container Owner',
    '["That the rented unit shall be a 40ft by 6ft container.","That the rental amount shall be Ksh 10,000/- per month.","That payment shall be quarterly at 10,000 × 3 = 30,000 paid in advance.","The development is temporary and three months notice shall be given on termination of agreements."]'::jsonb,
    '40 container owners imported from RIAT Market Rent Payment Collections sheet.'
  ),
  (
    'prop-asembo-hardware',
    'Asembo Hardware',
    'ASEMBO',
    'Asembo',
    '',
    '',
    0,
    'Monthly',
    'Commercial unit / shop',
    null,
    null,
    '5-year rent schedule (June 2021 – June 2026, due on the 1st of every month) from ASEMBO_RENT4_117276ae.pdf.'
  )
on conflict (id) do nothing;

-- Seed all 40 RIAT Market container owners (from DOCUMENT2C_22bcf7cb.pdf)
insert into public.container_owners (id, property_id, slot_number, name, phone, paybill, account_no, monthly_rate, billing_cycle, container_size, status, notes)
values
${riatSeedRows}
on conflict (id) do nothing;

-- Seed Asembo Hardware main premises account (no fabricated payments or amounts)
insert into public.container_owners (id, property_id, slot_number, name, phone, paybill, account_no, monthly_rate, billing_cycle, container_size, status, notes)
values
  ('owner-asembo-hardware-main', 'prop-asembo-hardware', 1, 'Asembo Hardware', '', '', '', 0, 'Monthly', 'Commercial unit / shop', 'Active', '5-year rent due-date schedule imported from ASEMBO_RENT4_117276ae.pdf (June 2021 – June 2026, due on the 1st of each month; June 1, 2023 highlighted).')
on conflict (id) do nothing;

-- Seed tenant slots for owners with unit counts specified in the sheet
insert into public.tenants (id, owner_id, unit_label, name, phone, business_type)
values
${riatTenantRows}
on conflict (id) do nothing;

-- Seed default company settings row
insert into public.company_settings (id, company_name, default_paybill, currency, available_years)
values ('default', 'Suqomuqo Enterprises Ltd', '${RIAT_MARKET_PAYBILL}', 'Ksh', array[2021, 2022, 2023, 2024, 2025, 2026])
on conflict (id) do nothing;

-- Enable Supabase Realtime replication for all 5 tables (required for the live green sync light)
do $$
declare
  tbl text;
begin
  foreach tbl in array array['company_settings', 'properties', 'container_owners', 'tenants', 'rent_payments'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    exception when duplicate_object then
      null;
    end;
  end loop;
end $$;

-- Ensure PostgREST roles can access the tables (avoids PostgreSQL 42501 permission denied)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table
  public.company_settings,
  public.properties,
  public.container_owners,
  public.tenants,
  public.rent_payments
to anon, authenticated;

-- Row Level Security (RLS) note:
-- This app currently connects with your VITE_SUPABASE_ANON_KEY (no login screen yet).
-- For production with a public URL, add Supabase Auth first and restrict policies to
-- authenticated admin users (e.g. auth.role() = 'authenticated').
-- To allow the current single-team dashboard to sync before adding Auth, uncomment and run:
--
-- do $$
-- declare
--   tbl text;
-- begin
--   foreach tbl in array array['company_settings', 'properties', 'container_owners', 'tenants', 'rent_payments'] loop
--     execute format('alter table public.%I enable row level security', tbl);
--     execute format('drop policy if exists "suqomuqo_app_access" on public.%I', tbl);
--     execute format('create policy "suqomuqo_app_access" on public.%I for all to anon, authenticated using (true) with check (true)', tbl);
--   end loop;
-- end $$;
`;

export const SUPABASE_LOCKDOWN_RLS_SQL = `-- Suqomuqo Enterprises Ltd — Authenticated-Only RLS Lockdown
-- Run this AFTER creating your Admin user in Supabase → Authentication → Users → Add User
-- and confirming you can sign in to the Admin Section of the app.

revoke all on table
  public.company_settings,
  public.properties,
  public.container_owners,
  public.tenants,
  public.rent_payments
from anon;

grant usage on schema public to authenticated;
grant select, insert, update, delete on table
  public.company_settings,
  public.properties,
  public.container_owners,
  public.tenants,
  public.rent_payments
to authenticated;

do $$
declare
  tbl text;
begin
  foreach tbl in array array['company_settings', 'properties', 'container_owners', 'tenants', 'rent_payments'] loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('drop policy if exists "suqomuqo_app_access" on public.%I', tbl);
    execute format('drop policy if exists "suqomuqo_admin_only" on public.%I', tbl);
    execute format(
      'create policy "suqomuqo_admin_only" on public.%I for all to authenticated using (auth.role() = ''authenticated'') with check (auth.role() = ''authenticated'')',
      tbl
    );
  end loop;
end $$;
`;
