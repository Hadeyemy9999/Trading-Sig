begin;

select plan(36);

-- Fixtures: users, profiles, and preferences are created by the auth trigger.
insert into auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at
) values
  (
    '00000000-0000-0000-0000-000000000000',
    '11111111-1111-1111-1111-111111111111',
    'authenticated',
    'authenticated',
    'a@example.com',
    '',
    now(),
    '{"provider":"email","providers":["email"]}',
    '{}',
    now(),
    now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '22222222-2222-2222-2222-222222222222',
    'authenticated',
    'authenticated',
    'b@example.com',
    '',
    now(),
    '{"provider":"email","providers":["email"]}',
    '{}',
    now(),
    now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '33333333-3333-3333-3333-333333333333',
    'authenticated',
    'authenticated',
    'c@example.com',
    '',
    now(),
    '{"provider":"email","providers":["email"]}',
    '{}',
    now(),
    now()
  );

insert into public.signals (
  id,
  instrument,
  timeframe,
  bar_open_time,
  direction,
  entry_price,
  stop_price,
  target_price,
  atr,
  strategy_version
) values
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'XAU/USD',
    '1h',
    '2026-12-29T13:00:00Z',
    'long',
    2341.20,
    2326.80,
    2370.00,
    9.60,
    'xauusd-1h-donchian-20-ema50-atr14-v1'
  ),
  (
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    'XAU/USD',
    '1h',
    '2026-12-29T14:00:00Z',
    'long',
    2345.10,
    2330.50,
    2374.30,
    9.70,
    'xauusd-1h-donchian-20-ema50-atr14-v1'
  );

insert into public.scan_runs (
  id, started_at, finished_at, status, bar_open_time, signal_id, message
) values (
  '99999999-9999-9999-9999-999999999999',
  now() - interval '2 hours',
  now() - interval '1 hour',
  'succeeded',
  '2026-12-29T13:00:00Z',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  'scan_ok'
);

update public.alert_preferences
set telegram_enabled = true, sms_enabled = true
where user_id in (
  '11111111-1111-1111-1111-111111111111',
  '22222222-2222-2222-2222-222222222222'
);

update public.alert_preferences
set telegram_enabled = true, sms_enabled = false
where user_id = '33333333-3333-3333-3333-333333333333';

insert into public.telegram_links (user_id, chat_id, telegram_username, connected_at) values
  ('11111111-1111-1111-1111-111111111111', 'chat-a', null, now()),
  ('33333333-3333-3333-3333-333333333333', 'chat-c', 'c_user', now());

insert into public.sms_destinations (user_id, phone_ciphertext, phone_last4, verified_at) values
  ('11111111-1111-1111-1111-111111111111', 'cipher-a', '0123', now());

insert into public.telegram_link_tokens (token_hash, user_id, expires_at, consumed_at) values
  ('hash-valid', '11111111-1111-1111-1111-111111111111', now() + interval '10 minutes', null),
  ('hash-expired', '22222222-2222-2222-2222-222222222222', now() - interval '1 minute', null),
  ('hash-in-use', '22222222-2222-2222-2222-222222222222', now() + interval '10 minutes', null);

insert into public.sms_verification_codes (
  id, user_id, phone_ciphertext, phone_last4, code_hash, expires_at, attempts, consumed_at
) values
  (
    'dddddddd-dddd-dddd-dddd-dddddddddd01',
    '11111111-1111-1111-1111-111111111111',
    'cipher-code-a',
    '9876',
    'code-hash-1',
    now() + interval '10 minutes',
    0,
    null
  ),
  (
    'dddddddd-dddd-dddd-dddd-dddddddddd02',
    '22222222-2222-2222-2222-222222222222',
    'cipher-code-b',
    '5555',
    'code-hash-2',
    now() - interval '1 minute',
    0,
    null
  ),
  (
    'dddddddd-dddd-dddd-dddd-dddddddddd03',
    '11111111-1111-1111-1111-111111111111',
    'cipher-code-a',
    '9876',
    'code-hash-3',
    now() + interval '10 minutes',
    5,
    null
  );

-- Two delivered rows for the RLS checks. They are already sent, so the queue
-- functions below never claim them.
insert into public.deliveries (
  signal_id, user_id, channel, status, attempt_count, provider_message_id
) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'telegram', 'sent', 1, 'seed-a'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'telegram', 'sent', 1, 'seed-b');

-- Signed-in user A

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}',
  true
);

-- 1
select results_eq(
  'select user_id::text from public.alert_preferences order by user_id',
  $$ values ('11111111-1111-1111-1111-111111111111') $$,
  'user A sees only their own preferences'
);

-- 2
select is_empty(
  $$ update public.alert_preferences set telegram_enabled = true where user_id = '22222222-2222-2222-2222-222222222222' returning user_id $$,
  'user A cannot update user B preferences'
);

-- 3
select throws_ok(
  $$ update public.alert_preferences set user_id = '22222222-2222-2222-2222-222222222222' where user_id = '11111111-1111-1111-1111-111111111111' $$,
  '42501',
  null,
  'signed-in user cannot reassign their preference row'
);

-- 4
select results_eq(
  $$ update public.alert_preferences set telegram_enabled = true where user_id = '11111111-1111-1111-1111-111111111111' returning telegram_enabled $$,
  $$ values (true) $$,
  'user A can update their own preferences'
);

-- 5
select isnt_empty('select id from public.signals', 'signed-in user can read signals');

-- 6
select isnt_empty('select id from public.scan_runs', 'signed-in user can read scan runs');

-- 7
select throws_ok(
  $$ insert into public.signals (instrument, timeframe, bar_open_time, direction, entry_price, stop_price, target_price, atr, strategy_version) values ('XAU/USD', '1h', now(), 'long', 1, 1, 1, 1, 'x') $$,
  '42501',
  null,
  'signed-in user cannot insert signals'
);

-- 8
select results_eq(
  'select user_id::text from public.deliveries order by id',
  $$ values ('11111111-1111-1111-1111-111111111111') $$,
  'user A sees only their own deliveries'
);

-- 9
select throws_ok(
  $$ update public.deliveries set status = 'sent' where user_id = '11111111-1111-1111-1111-111111111111' $$,
  '42501',
  null,
  'signed-in user cannot update deliveries'
);

-- Anonymous users

-- 10
reset role;
set local role anon;
select throws_ok('select id from public.signals', '42501', null, 'anonymous user cannot read signals');

-- Service-only functions are not callable by signed-in users

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}',
  true
);

-- 11
select throws_ok('select * from public.claim_deliveries(10)', '42501', null, 'signed-in user cannot claim deliveries');

-- 12
select throws_ok(
  $$ select public.enqueue_signal_deliveries('00000000-0000-0000-0000-000000000000') $$,
  '42501',
  null,
  'signed-in user cannot enqueue deliveries'
);

reset role;

-- Service role: queue functions and delivery claiming

set local role service_role;

-- 13
select is(
  public.enqueue_signal_deliveries('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  3,
  'enqueue creates one delivery per eligible destination'
);

-- 14
select is(
  public.enqueue_signal_deliveries('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  0,
  'a second enqueue for the same signal inserts nothing'
);

-- 15
select is(
  (select count(*)::int from public.deliveries where signal_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  3,
  'the signal keeps exactly three deliveries after a repeat enqueue'
);

-- 16
select results_eq(
  $$ select status::text, attempt_count from public.claim_deliveries(1) $$,
  $$ values ('sending', 1) $$,
  'claim_deliveries(1) claims one pending delivery'
);

-- 17
select is(
  (select count(*)::int from public.claim_deliveries(10)),
  2,
  'claim_deliveries(10) claims the other two deliveries'
);

-- 18
select is(
  (
    select count(*)::int
    from public.deliveries
    where signal_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
      and status = 'sending'
      and attempt_count = 1
  ),
  3,
  'all three deliveries are sending with one attempt'
);

-- 19
select is_empty('select id from public.claim_deliveries(10)', 'a third claim returns no rows');

-- Telegram link redemption

-- 20
select is(
  public.redeem_telegram_link('hash-valid', 'chat-a-new', null, now()),
  'linked',
  'a valid Telegram token links the chat'
);

-- 21
select results_eq(
  $$
    select l.chat_id, t.consumed_at is not null, ap.telegram_enabled
    from public.telegram_links l
    join public.telegram_link_tokens t on t.user_id = l.user_id
    join public.alert_preferences ap on ap.user_id = l.user_id
    where l.user_id = '11111111-1111-1111-1111-111111111111'
      and t.token_hash = 'hash-valid'
  $$,
  $$ values ('chat-a-new', true, true) $$,
  'redeeming creates the link, consumes the token, and enables Telegram'
);

-- 22
select is(
  public.redeem_telegram_link('hash-valid', 'chat-a-new', null, now()),
  'invalid',
  'a consumed Telegram token cannot be reused'
);

-- 23
select is(
  public.redeem_telegram_link('hash-expired', 'chat-b', 'b_user', now()),
  'invalid',
  'an expired Telegram token is rejected'
);

-- 24
select is(
  public.redeem_telegram_link('hash-in-use', 'chat-c', 'b_user', now()),
  'chat_in_use',
  'a chat owned by another user is rejected'
);

-- 25
select is(
  (select consumed_at is null from public.telegram_link_tokens where token_hash = 'hash-in-use'),
  true,
  'a chat-in-use rejection leaves the token unconsumed'
);

-- SMS activation

-- 26
select is(
  public.activate_sms_destination(
    'dddddddd-dddd-dddd-dddd-dddddddddd01',
    '22222222-2222-2222-2222-222222222222',
    'cipher-wrong-user',
    '5555',
    now()
  ),
  false,
  'a code owned by another user cannot be activated'
);

-- 27
select is(
  public.activate_sms_destination(
    'dddddddd-dddd-dddd-dddd-dddddddddd02',
    '22222222-2222-2222-2222-222222222222',
    'cipher-expired',
    '5555',
    now()
  ),
  false,
  'an expired SMS code cannot be activated'
);

-- 28
select is(
  public.activate_sms_destination(
    'dddddddd-dddd-dddd-dddd-dddddddddd03',
    '11111111-1111-1111-1111-111111111111',
    'cipher-too-many',
    '9876',
    now()
  ),
  false,
  'an SMS code at five attempts cannot be activated'
);

-- 29
select is(
  (select consumed_at is null from public.sms_verification_codes where id = 'dddddddd-dddd-dddd-dddd-dddddddddd01'),
  true,
  'a failed activation leaves the code unconsumed'
);

-- 30
select is(
  public.activate_sms_destination(
    'dddddddd-dddd-dddd-dddd-dddddddddd01',
    '11111111-1111-1111-1111-111111111111',
    'cipher-a-new',
    '9876',
    now()
  ),
  true,
  'a valid SMS code activates the destination'
);

-- 31
select results_eq(
  $$
    select d.phone_ciphertext, d.phone_last4, ap.sms_enabled, c.consumed_at is not null
    from public.sms_destinations d
    join public.alert_preferences ap on ap.user_id = d.user_id
    join public.sms_verification_codes c on c.id = 'dddddddd-dddd-dddd-dddd-dddddddddd01'
    where d.user_id = '11111111-1111-1111-1111-111111111111'
  $$,
  $$ values ('cipher-a-new'::text, '9876'::text, true, true) $$,
  'activation replaces the destination, enables SMS, and consumes the code'
);

-- 32
select is(
  public.activate_sms_destination(
    'dddddddd-dddd-dddd-dddd-dddddddddd01',
    '11111111-1111-1111-1111-111111111111',
    'cipher-a-new',
    '9876',
    now()
  ),
  false,
  'a consumed SMS code cannot be reused'
);

-- 33
select is(
  (select consumed_at is null from public.sms_verification_codes where id = 'dddddddd-dddd-dddd-dddd-dddddddddd02'),
  true,
  'an expired SMS code stays unconsumed'
);

-- Unique keys

-- 34
select throws_ok(
  $$
    insert into public.signals (instrument, timeframe, bar_open_time, direction, entry_price, stop_price, target_price, atr, strategy_version)
    values ('XAU/USD', '1h', '2026-12-29T13:00:00Z', 'long'::public.signal_direction, 2341.20, 2326.80, 2370.00, 9.60, 'xauusd-1h-donchian-20-ema50-atr14-v1')
  $$,
  '23505',
  null,
  'a duplicate signal is rejected'
);

-- 35
select throws_ok(
  $$
    insert into public.deliveries (signal_id, user_id, channel)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'telegram'::public.delivery_channel)
  $$,
  '23505',
  null,
  'a duplicate delivery is rejected'
);

-- 36
select throws_ok(
  $$
    insert into public.telegram_links (user_id, chat_id)
    values ('22222222-2222-2222-2222-222222222222', 'chat-c')
  $$,
  '23505',
  null,
  'a duplicate Telegram chat is rejected'
);

reset role;

select * from finish();
rollback;
