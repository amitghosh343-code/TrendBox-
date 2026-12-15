-- 006: AI Seller Agent & Omnichannel Inbox (Messenger + WhatsApp + Test Simulator)

create table if not exists public.ai_agent_settings (
  id integer primary key default 1 check (id = 1),
  ai_enabled boolean not null default true,
  bot_name text not null default 'TREND BOX Assistant',
  tone_instructions text not null default 'Reply warmly in natural Bangla or Banglish matching the customer. Mention exact BDT price (৳650), automatic 10% combo discount on 2+ bags, and COD delivery (৳70 Inside Dhaka, ৳130 Outside Dhaka). Ask for Name, 11-digit phone number, and full address to confirm an order.',
  updated_at timestamptz not null default now()
);

insert into public.ai_agent_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.chat_conversations (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('messenger', 'whatsapp', 'web_test')),
  external_user_id text not null,
  customer_name text,
  customer_phone text,
  ai_paused boolean not null default false,
  last_message text,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (channel, external_user_id)
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  sender text not null check (sender in ('customer', 'ai', 'admin')),
  message_text text not null,
  image_url text,
  created_at timestamptz not null default now()
);

create index if not exists idx_chat_messages_conv_created
  on public.chat_messages (conversation_id, created_at desc);

alter table public.ai_agent_settings enable row level security;
alter table public.chat_conversations enable row level security;
alter table public.chat_messages enable row level security;

drop policy if exists "Admin manage ai_agent_settings" on public.ai_agent_settings;
create policy "Admin manage ai_agent_settings" on public.ai_agent_settings
  for all to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

drop policy if exists "Admin manage chat_conversations" on public.chat_conversations;
create policy "Admin manage chat_conversations" on public.chat_conversations
  for all to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

drop policy if exists "Admin manage chat_messages" on public.chat_messages;
create policy "Admin manage chat_messages" on public.chat_messages
  for all to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

grant select, insert, update on public.ai_agent_settings to authenticated;
grant select, insert, update on public.chat_conversations to authenticated;
grant select, insert, update on public.chat_messages to authenticated;
