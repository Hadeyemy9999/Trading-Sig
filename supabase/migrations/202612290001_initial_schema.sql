-- Bellwether initial schema.
-- All browser access goes through row-level security and narrow column grants.
-- The worker uses the service role and the four security-definer functions below.

-- 1. Enums

create type public.signal_direction as enum ('long', 'short');
create type public.delivery_channel as enum ('telegram', 'sms');
create type public.delivery_status as enum ('pending', 'sending', 'sent', 'delivered', 'failed');
create type public.scan_status as enum ('succeeded', 'failed');

-- 2. Tables

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.signals (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity unique,
  instrument text not null,
  timeframe text not null,
  bar_open_time timestamptz not null,
  direction public.signal_direction not null,
  entry_price numeric(18, 5) not null,
  stop_price numeric(18, 5) not null,
  target_price numeric(18, 5) not null,
  atr numeric(18, 5) not null,
  strategy_version text not null,
  created_at timestamptz not null default now(),
  constraint signals_instrument_timeframe_bar_open_time_strategy_version_key
    unique (instrument, timeframe, bar_open_time, strategy_version)
);

create table public.alert_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  telegram_enabled boolean not null default false,
  sms_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.telegram_links (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  chat_id text not null unique,
  telegram_username text,
  connected_at timestamptz not null default now()
);

create table public.telegram_link_tokens (
  token_hash text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  expires_at timestamptz not null,
  consumed_at timestamptz
);

create table public.sms_destinations (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  phone_ciphertext text not null,
  phone_last4 text not null,
  verified_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table public.sms_verification_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  phone_ciphertext text not null,
  phone_last4 text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index sms_verification_codes_user_created_idx
  on public.sms_verification_codes (user_id, created_at desc);

create table public.deliveries (
  id uuid primary key default gen_random_uuid(),
  signal_id uuid not null references public.signals (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  channel public.delivery_channel not null,
  status public.delivery_status not null default 'pending',
  attempt_count integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  provider_message_id text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint deliveries_signal_id_user_id_channel_key unique (signal_id, user_id, channel)
);

create index deliveries_status_next_attempt_idx
  on public.deliveries (status, next_attempt_at);

create index deliveries_provider_message_id_idx
  on public.deliveries (provider_message_id);

create table public.scan_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null,
  finished_at timestamptz not null,
  status public.scan_status not null,
  bar_open_time timestamptz,
  signal_id uuid references public.signals (id) on delete set null,
  message text
);

create table public.webhook_events (
  provider text not null,
  event_id text not null,
  received_at timestamptz not null default now(),
  primary key (provider, event_id)
);

-- 3. Updated-at trigger

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger alert_preferences_set_updated_at
  before update on public.alert_preferences
  for each row execute function public.set_updated_at();

create trigger deliveries_set_updated_at
  before update on public.deliveries
  for each row execute function public.set_updated_at();

-- 4. Profile and preference provisioning

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id)
  values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

create or replace function public.handle_new_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.alert_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

drop trigger if exists on_profile_created on public.profiles;
create trigger on_profile_created
  after insert on public.profiles
  for each row execute function public.handle_new_profile();

-- Backfill profiles and preferences for users that already exist.
insert into public.profiles (id)
select u.id from auth.users u
on conflict (id) do nothing;

insert into public.alert_preferences (user_id)
select p.id from public.profiles p
on conflict (user_id) do nothing;

-- 5. Service-only functions

create or replace function public.enqueue_signal_deliveries(p_signal_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted_count integer := 0;
  batch_count integer := 0;
begin
  if p_signal_id is null then
    return 0;
  end if;

  insert into public.deliveries (signal_id, user_id, channel)
  select p_signal_id, ap.user_id, 'telegram'::public.delivery_channel
  from public.alert_preferences ap
  join public.telegram_links tl on tl.user_id = ap.user_id
  where ap.telegram_enabled
  on conflict (signal_id, user_id, channel) do nothing;

  get diagnostics batch_count = row_count;
  inserted_count := inserted_count + batch_count;

  insert into public.deliveries (signal_id, user_id, channel)
  select p_signal_id, ap.user_id, 'sms'::public.delivery_channel
  from public.alert_preferences ap
  join public.sms_destinations sd on sd.user_id = ap.user_id
  where ap.sms_enabled
  on conflict (signal_id, user_id, channel) do nothing;

  get diagnostics batch_count = row_count;
  inserted_count := inserted_count + batch_count;

  return inserted_count;
end;
$$;

create or replace function public.claim_deliveries(p_limit integer default 50)
returns setof public.deliveries
language sql
security definer
set search_path = ''
as $$
  with candidates as (
    select d.id
    from public.deliveries d
    where d.status = 'pending'::public.delivery_status
      and d.next_attempt_at <= now()
      and d.attempt_count < 5
    order by d.next_attempt_at, d.created_at, d.id
    limit greatest(coalesce(p_limit, 0), 0)
    for update skip locked
  )
  update public.deliveries d
  set status = 'sending'::public.delivery_status,
      attempt_count = d.attempt_count + 1,
      updated_at = now()
  from candidates c
  where d.id = c.id
  returning d.*;
$$;

create or replace function public.redeem_telegram_link(
  p_token_hash text,
  p_chat_id text,
  p_username text,
  p_now timestamptz
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  token_user_id uuid;
  token_expires_at timestamptz;
  token_consumed_at timestamptz;
begin
  if p_token_hash is null or p_chat_id is null or p_now is null then
    return 'invalid';
  end if;

  select t.user_id, t.expires_at, t.consumed_at
  into token_user_id, token_expires_at, token_consumed_at
  from public.telegram_link_tokens t
  where t.token_hash = p_token_hash
  for update;

  if not found
    or token_consumed_at is not null
    or token_expires_at <= p_now
  then
    return 'invalid';
  end if;

  if exists (
    select 1
    from public.telegram_links l
    where l.chat_id = p_chat_id
      and l.user_id <> token_user_id
  ) then
    return 'chat_in_use';
  end if;

  insert into public.telegram_links (user_id, chat_id, telegram_username, connected_at)
  values (token_user_id, p_chat_id, p_username, p_now)
  on conflict (user_id) do update
    set chat_id = excluded.chat_id,
        telegram_username = excluded.telegram_username,
        connected_at = excluded.connected_at;

  update public.telegram_link_tokens t
  set consumed_at = p_now
  where t.token_hash = p_token_hash;

  insert into public.alert_preferences (user_id, telegram_enabled)
  values (token_user_id, true)
  on conflict (user_id) do update
    set telegram_enabled = true;

  return 'linked';
end;
$$;

create or replace function public.activate_sms_destination(
  p_code_id uuid,
  p_user_id uuid,
  p_phone_ciphertext text,
  p_phone_last4 text,
  p_now timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_code_id is null
    or p_user_id is null
    or p_phone_ciphertext is null
    or p_phone_last4 is null
    or p_now is null
  then
    return false;
  end if;

  update public.sms_verification_codes c
  set consumed_at = p_now
  where c.id = p_code_id
    and c.user_id = p_user_id
    and c.consumed_at is null
    and c.expires_at > p_now
    and c.attempts < 5;

  if not found then
    return false;
  end if;

  insert into public.sms_destinations (user_id, phone_ciphertext, phone_last4, verified_at)
  values (p_user_id, p_phone_ciphertext, p_phone_last4, p_now)
  on conflict (user_id) do update
    set phone_ciphertext = excluded.phone_ciphertext,
        phone_last4 = excluded.phone_last4,
        verified_at = excluded.verified_at;

  insert into public.alert_preferences (user_id, sms_enabled)
  values (p_user_id, true)
  on conflict (user_id) do update
    set sms_enabled = true;

  return true;
end;
$$;

-- 6. Row-level security

alter table public.profiles enable row level security;
alter table public.signals enable row level security;
alter table public.alert_preferences enable row level security;
alter table public.telegram_links enable row level security;
alter table public.telegram_link_tokens enable row level security;
alter table public.sms_destinations enable row level security;
alter table public.sms_verification_codes enable row level security;
alter table public.deliveries enable row level security;
alter table public.scan_runs enable row level security;
alter table public.webhook_events enable row level security;

create policy signals_select_authenticated
  on public.signals for select to authenticated
  using (true);

create policy scan_runs_select_authenticated
  on public.scan_runs for select to authenticated
  using (true);

create policy alert_preferences_select_own
  on public.alert_preferences for select to authenticated
  using ((select auth.uid()) = user_id);

create policy alert_preferences_update_own
  on public.alert_preferences for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy deliveries_select_own
  on public.deliveries for select to authenticated
  using ((select auth.uid()) = user_id);

-- 7. Privileges

revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;

grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

grant select on public.signals to authenticated;
grant select on public.scan_runs to authenticated;
grant select on public.alert_preferences to authenticated;
grant update (telegram_enabled, sms_enabled, updated_at) on public.alert_preferences to authenticated;
grant select on public.deliveries to authenticated;

revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.handle_new_profile() from public, anon, authenticated;

revoke all on function public.enqueue_signal_deliveries(uuid) from public, anon, authenticated;
revoke all on function public.claim_deliveries(integer) from public, anon, authenticated;
revoke all on function public.redeem_telegram_link(text, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.activate_sms_destination(uuid, uuid, text, text, timestamptz) from public, anon, authenticated;

grant execute on function public.enqueue_signal_deliveries(uuid) to service_role;
grant execute on function public.claim_deliveries(integer) to service_role;
grant execute on function public.redeem_telegram_link(text, text, text, timestamptz) to service_role;
grant execute on function public.activate_sms_destination(uuid, uuid, text, text, timestamptz) to service_role;
