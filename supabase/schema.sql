-- IVerify (African Bank PoC) Supabase Schema
-- Run this in the Supabase SQL Editor for project dmvxvboolkgeykffvlbw

create table if not exists public.iverify_devices (
  device_id text primary key,
  label text not null,
  secret_hex text not null,
  last_accepted_counter integer not null default -1,
  created_at timestamptz not null default now()
);

create table if not exists public.iverify_challenges (
  challenge_code text primary key,
  beneficiary_account text not null,
  branch_code text not null,
  amount_cents bigint not null,
  payment_ref text not null,
  status text not null check (status in ('PENDING', 'APPROVED', 'BLOCKED')) default 'PENDING',
  created_at timestamptz not null default now()
);

create table if not exists public.iverify_audit_log (
  id text primary key,
  timestamp timestamptz not null default now(),
  event_type text not null,
  summary text not null,
  prev_hash text not null,
  hash text not null
);

-- Seed default demo device for African Bank PoC
insert into public.iverify_devices (device_id, label, secret_hex, last_accepted_counter)
values (
  'demo-device-01',
  'African Bank Demo Authenticator',
  '495665726966792d426f7261696e65546563682d464e422d506f432d32303236',
  -1
)
on conflict (device_id) do nothing;
