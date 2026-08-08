-- ============================================================
-- 002_chat_sessions.sql
-- Run in Supabase SQL Editor (Dashboard > SQL Editor > New query)
-- ============================================================

-- 1. CHAT SESSIONS TABLE
create table if not exists public.chat_sessions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  title        text not null default 'New Conversation',
  preview      text not null default '',
  tags         text[] not null default '{Active}',
  is_archived  boolean not null default false,
  deleted_at   timestamptz default null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- 2. UPDATE AI_MESSAGES TABLE
alter table public.ai_messages 
  add column if not exists session_id uuid references public.chat_sessions(id) on delete cascade,
  add column if not exists type text not null default 'text',
  add column if not exists data jsonb default null,
  add column if not exists deleted_at timestamptz default null;

-- 3. INDEXES FOR HIGH-PERFORMANCE QUERYING
create index if not exists idx_chat_sessions_user_updated 
  on public.chat_sessions (user_id, updated_at desc) 
  where deleted_at is null;

create index if not exists idx_ai_messages_session_created 
  on public.ai_messages (session_id, created_at asc) 
  where deleted_at is null;

create index if not exists idx_ai_messages_user_created 
  on public.ai_messages (user_id, created_at asc) 
  where deleted_at is null;

-- 4. ROW LEVEL SECURITY
alter table public.chat_sessions enable row level security;

-- Chat sessions RLS: Users only manage their own sessions
create policy "chat_sessions_select_own" on public.chat_sessions
  for select using (auth.uid() = user_id and deleted_at is null);

create policy "chat_sessions_insert_own" on public.chat_sessions
  for insert with check (auth.uid() = user_id);

create policy "chat_sessions_update_own" on public.chat_sessions
  for update using (auth.uid() = user_id);

create policy "chat_sessions_delete_own" on public.chat_sessions
  for delete using (auth.uid() = user_id);

-- Update ai_messages RLS to support session-based queries
drop policy if exists "ai_messages_select_own" on public.ai_messages;
drop policy if exists "ai_messages_insert_own" on public.ai_messages;

create policy "ai_messages_select_own" on public.ai_messages
  for select using (auth.uid() = user_id and deleted_at is null);

create policy "ai_messages_insert_own" on public.ai_messages
  for insert with check (auth.uid() = user_id);

create policy "ai_messages_update_own" on public.ai_messages
  for update using (auth.uid() = user_id);

-- 5. TRIGGER: Auto-update chat_sessions.updated_at & preview on message insert
create or replace function public.handle_ai_message_inserted()
returns trigger language plpgsql security definer as $$
begin
  if new.session_id is not null then
    update public.chat_sessions
    set 
      updated_at = now(),
      preview = substring(new.content from 1 for 120)
    where id = new.session_id;
  end if;
  return new;
end;
$$;

drop trigger if exists on_ai_message_inserted on public.ai_messages;
create trigger on_ai_message_inserted
  after insert on public.ai_messages
  for each row execute procedure public.handle_ai_message_inserted();
