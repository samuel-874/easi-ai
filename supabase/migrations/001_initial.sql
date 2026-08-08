-- ============================================================
-- 001_initial.sql
-- Run in Supabase SQL Editor (Dashboard > SQL Editor > New query)
-- ============================================================

-- 1. PROFILES (one row per auth user)
create table if not exists public.profiles (
  id                          uuid primary key references auth.users(id) on delete cascade,
  first_name                  text,
  last_name                   text,
  phone                       text,
  pin_hash                    text,
  balance                     numeric(15,2) not null default 0,
  account_number              text,
  bank_name                   text not null default 'Easi Bank',
  paystack_customer_code      text,
  paystack_dedicated_account  jsonb,
  biometric_enabled           boolean not null default false,
  tier                        text not null default 'Tier 1',
  created_at                  timestamptz not null default now()
);

-- 2. TRANSACTIONS
create table if not exists public.transactions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  type            text not null check (type in ('debit', 'credit')),
  name            text not null,
  bank            text not null default '',
  account_number  text,
  amount          numeric(15,2) not null,
  category        text not null default 'Transfer',
  category_icon   text not null default 'arrow-up-circle',
  category_color  text not null default '#6C63FF',
  date            text not null,
  date_iso        timestamptz not null default now(),
  reference       text not null default '',
  narration       text not null default '',
  balance_after   numeric(15,2) not null default 0,
  status          text not null default 'success',
  fee             numeric(10,2),
  created_at      timestamptz not null default now()
);

-- 3. AI MESSAGES (chat history)
create table if not exists public.ai_messages (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        text not null check (role in ('user', 'assistant')),
  content     text not null,
  created_at  timestamptz not null default now()
);

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================

alter table public.profiles enable row level security;
alter table public.transactions enable row level security;
alter table public.ai_messages enable row level security;

-- Profiles: users can only see/edit their own profile
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id);

-- Transactions: users can only see/insert their own
create policy "transactions_select_own" on public.transactions
  for select using (auth.uid() = user_id);

create policy "transactions_insert_own" on public.transactions
  for insert with check (auth.uid() = user_id);

-- AI messages: users can only see their own
create policy "ai_messages_select_own" on public.ai_messages
  for select using (auth.uid() = user_id);

create policy "ai_messages_insert_own" on public.ai_messages
  for insert with check (auth.uid() = user_id);

-- ============================================================
-- TRIGGER: auto-create profile row when a new user signs up
-- ============================================================
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (id, first_name, last_name, phone)
  values (
    new.id,
    new.raw_user_meta_data->>'first_name',
    new.raw_user_meta_data->>'last_name',
    new.raw_user_meta_data->>'phone'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
