-- iCorrected 004: بصمة الجهاز ومنحة التسجيل (5 أوراق لكل جهاز)، والمنح المشبوهة تنتظر قرار المدير.
-- يُشغَّل مرة واحدة في Supabase > SQL Editor، بعد 003. إعادة تشغيله آمنة.
-- البصمة = SHA-256 لرقم الحاسوب (MachineGuid) يحسبه البرنامج نفسه، فلا يصلنا الرقم الحقيقي أبدًا.
-- عنوان IP يُقرأ على الخادم (دالة device) لا من البرنامج، ويُمحى بعد 90 يومًا.

-- 0) إعداد المنحة: عدد الأوراق، كلفة الورقة المتوازنة بالدولار، وحد الحسابات من عنوان واحد في اليوم
insert into public.settings (key, value) values
  ('grant', '{"papers":5,"paper_usd":0.0209,"ip_day_limit":3}')
on conflict (key) do nothing;

create or replace function public.admin_set_setting(p_key text, p_value jsonb)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not exists (select 1 from admins where user_id = auth.uid() and role = 'owner') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_key not in ('prices', 'cc', 'limits', 'packages', 'bank', 'fixed', 'grant') or jsonb_typeof(p_value) <> 'object' then raise exception 'bad setting'; end if;
  insert into settings (key, value, updated_at, updated_by) values (p_key, p_value, now(), auth.uid())
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
  insert into ledger_admin (admin_id, action, detail) values (auth.uid(), 'setting:' || p_key, p_value);
end $$;
revoke all on function public.admin_set_setting(text, jsonb) from public, anon;
grant execute on function public.admin_set_setting(text, jsonb) to authenticated;

-- 1) الأجهزة والحسابات التي ظهرت عليها. لا يقرؤها إلا المدير (عبر دواله).
create table if not exists public.devices (
  hash       text primary key check (hash ~ '^[0-9a-f]{64}$'),
  state      text not null default '' check (state in ('', 'shared', 'blocked')),
  note       text,
  first_seen timestamptz not null default now(),
  last_seen  timestamptz not null default now()
);
create table if not exists public.device_accounts (
  device     text not null references public.devices(hash) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  first_seen timestamptz not null default now(),
  last_seen  timestamptz not null default now(),
  last_ip    text,
  ip_at      timestamptz,
  primary key (device, user_id)
);
create index if not exists device_accounts_user on public.device_accounts (user_id);

-- 2) طلبات منحة التسجيل: واحدة لكل حساب. granted / held (تنتظر المدير) / rejected / denied (جهاز أخذها)
create table if not exists public.grant_claims (
  id         bigint generated always as identity primary key,
  user_id    uuid not null unique references auth.users(id) on delete cascade,
  device     text,
  ip         text,
  status     text not null check (status in ('granted', 'held', 'rejected', 'denied')),
  reason     text,
  cc         numeric(14,4) not null default 0,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid
);
create index if not exists grant_claims_ip on public.grant_claims (ip, created_at);
create index if not exists grant_claims_status on public.grant_claims (status, created_at);

alter table public.devices enable row level security;
alter table public.device_accounts enable row level security;
alter table public.grant_claims enable row level security;
revoke all on public.devices, public.device_accounts, public.grant_claims from anon, authenticated;

-- قيمة المنحة بالـ CC الآن: عدد الأوراق × كلفة الورقة المتوازنة × قيمة الدولار
create or replace function public._grant_cc()
returns numeric
language sql stable security definer
set search_path = public
as $$
  select round(coalesce((g.value->>'papers')::numeric, 5) * coalesce((g.value->>'paper_usd')::numeric, 0.0209)
               * coalesce((c.value->>'cc_per_usd')::numeric, 35), 2)
  from (select value from settings where key = 'grant') g, (select value from settings where key = 'cc') c
$$;
revoke all on function public._grant_cc() from public, anon, authenticated;

-- إضافة المنحة إلى الرصيد المجاني، بسطر «منح» في الدفتر
create or replace function public._grant_credit(p_claim bigint, p_by uuid)
returns numeric
language plpgsql security definer
set search_path = public
as $$
declare c grant_claims; amt numeric; nb numeric; pp numeric;
begin
  select * into c from grant_claims where id = p_claim for update;
  amt := public._grant_cc();
  select coalesce((value->>'papers')::numeric, 5) into pp from settings where key = 'grant';
  insert into wallets (user_id, balance) values (c.user_id, 0) on conflict (user_id) do nothing;
  update wallets set balance = balance + amt, free_balance = free_balance + amt, updated_at = now()
   where user_id = c.user_id returning balance into nb;
  insert into ledger (user_id, delta, balance_after, kind, ref, note, created_by)
  values (c.user_id, amt, nb, 'grant', 'signup:' || c.user_id, 'منحة التسجيل · ' || pp || ' أوراق', p_by)
  on conflict (ref) do nothing;
  update grant_claims set status = 'granted', cc = amt, decided_at = case when p_by is null then null else now() end, decided_by = p_by where id = p_claim;
  return nb;
end $$;
revoke all on function public._grant_credit(bigint, uuid) from public, anon, authenticated;

-- 3) عند كل دخول من البرنامج (دالة الخادم device وحدها تستدعيها، بمفتاح الخادم):
--    تسجيل الجهاز والحساب، ثم منحة التسجيل إن لم يطلبها هذا الحساب من قبل.
create or replace function public.device_checkin(p_user uuid, p_device text, p_ip text)
returns jsonb
language plpgsql security definer
set search_path = public, auth
as $$
declare d devices; c grant_claims; lim int; n int; other int; st text; why text; nb numeric;
begin
  if p_user is null or p_device is null or p_device !~ '^[0-9a-f]{64}$' then raise exception 'bad request'; end if;
  -- محو العناوين القديمة (90 يومًا)
  update device_accounts set last_ip = null where ip_at < now() - interval '90 days' and last_ip is not null;
  update grant_claims set ip = null where created_at < now() - interval '90 days' and ip is not null;

  insert into devices (hash) values (p_device) on conflict (hash) do update set last_seen = now();
  insert into device_accounts (device, user_id, last_ip, ip_at) values (p_device, p_user, left(p_ip, 64), now())
  on conflict (device, user_id) do update set last_seen = now(), last_ip = excluded.last_ip, ip_at = now();

  select * into c from grant_claims where user_id = p_user;
  if c.id is not null then
    select balance into nb from wallets where user_id = p_user;
    return jsonb_build_object('grant', c.status, 'cc', c.cc, 'balance', coalesce(nb, 0), 'new', false);
  end if;
  if not exists (select 1 from auth.users where id = p_user and email_confirmed_at is not null) then
    return jsonb_build_object('grant', 'unconfirmed', 'new', false);
  end if;

  select * into d from devices where hash = p_device;
  select coalesce((value->>'ip_day_limit')::int, 3) into lim from settings where key = 'grant';
  select count(*) into other from grant_claims where device = p_device and status = 'granted';
  select count(*) into n from grant_claims where ip = left(p_ip, 64) and p_ip is not null and p_ip <> ''
     and created_at > now() - interval '1 day' and status in ('granted', 'held');
  if d.state = 'blocked' then st := 'denied'; why := 'device_blocked';
  elsif d.state <> 'shared' and other > 0 then st := 'denied'; why := 'device_used';
  elsif n >= coalesce(lim, 3) then st := 'held'; why := 'ip_many';
  else st := 'granted'; why := null;
  end if;
  insert into grant_claims (user_id, device, ip, status, reason) values (p_user, p_device, left(p_ip, 64), case when st = 'granted' then 'held' else st end, why)
  returning * into c;
  if st = 'granted' then nb := public._grant_credit(c.id, null); end if;
  if nb is null then select balance into nb from wallets where user_id = p_user; end if;
  return jsonb_build_object('grant', st, 'reason', why, 'cc', case when st = 'granted' then public._grant_cc() else 0 end,
                            'papers', (select coalesce((value->>'papers')::numeric, 5) from settings where key = 'grant'),
                            'balance', coalesce(nb, 0), 'new', true);
end $$;
revoke all on function public.device_checkin(uuid, text, text) from public, anon, authenticated;
grant execute on function public.device_checkin(uuid, text, text) to service_role;

-- 4) لوحة الإدارة
create or replace function public.admin_grant_claims(p_status text default 'held')
returns table (id bigint, email text, device text, ip text, status text, reason text, cc numeric, created_at timestamptz, device_accounts bigint)
language plpgsql stable security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select g.id, u.email::text, g.device, g.ip, g.status, g.reason, g.cc, g.created_at,
           (select count(*) from device_accounts a where a.device = g.device)
    from grant_claims g join auth.users u on u.id = g.user_id
    where p_status is null or p_status = 'all' or g.status = p_status
    order by g.created_at desc limit 300;
end $$;
revoke all on function public.admin_grant_claims(text) from public, anon;
grant execute on function public.admin_grant_claims(text) to authenticated;

create or replace function public.admin_claim_decide(p_id bigint, p_ok boolean)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare s text;
begin
  if not exists (select 1 from admins where user_id = auth.uid() and role in ('owner', 'support')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select status into s from grant_claims where id = p_id for update;
  if s is null or s not in ('held', 'denied') then raise exception 'not pending'; end if;
  if p_ok then
    perform public._grant_credit(p_id, auth.uid());
  else
    update grant_claims set status = 'rejected', decided_at = now(), decided_by = auth.uid() where id = p_id;
  end if;
  insert into ledger_admin (admin_id, action, detail) values (auth.uid(), case when p_ok then 'claim:grant' else 'claim:reject' end, jsonb_build_object('id', p_id));
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.admin_claim_decide(bigint, boolean) from public, anon;
grant execute on function public.admin_claim_decide(bigint, boolean) to authenticated;

-- الأجهزة التي ظهر عليها أكثر من حساب (أو كلها)، مع حساباتها ومن أخذ المنحة
create or replace function public.admin_devices(p_multi boolean default true)
returns table (hash text, state text, note text, first_seen timestamptz, last_seen timestamptz, accounts jsonb)
language plpgsql stable security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select d.hash, d.state, d.note, d.first_seen, d.last_seen,
           (select jsonb_agg(jsonb_build_object('email', u.email, 'grant', g.status, 'cc', g.cc, 'ip', a.last_ip, 'seen', a.last_seen) order by a.first_seen)
              from device_accounts a join auth.users u on u.id = a.user_id left join grant_claims g on g.user_id = a.user_id
             where a.device = d.hash)
    from devices d
    where not p_multi or (select count(*) from device_accounts a where a.device = d.hash) > 1
    order by d.last_seen desc limit 300;
end $$;
revoke all on function public.admin_devices(boolean) from public, anon;
grant execute on function public.admin_devices(boolean) to authenticated;

create or replace function public.admin_device_set(p_hash text, p_state text, p_note text default null)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not exists (select 1 from admins where user_id = auth.uid() and role in ('owner', 'support')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_state not in ('', 'shared', 'blocked') then raise exception 'bad state'; end if;
  update devices set state = p_state, note = coalesce(left(p_note, 200), note) where hash = p_hash;
  if not found then raise exception 'not found'; end if;
  insert into ledger_admin (admin_id, action, detail) values (auth.uid(), 'device:' || coalesce(nullif(p_state, ''), 'normal'), jsonb_build_object('hash', p_hash));
end $$;
revoke all on function public.admin_device_set(text, text, text) from public, anon;
grant execute on function public.admin_device_set(text, text, text) to authenticated;

create or replace function public.admin_device_stats()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'devices', (select count(*) from devices),
    'multi', (select count(*) from (select device from device_accounts group by device having count(*) > 1) x),
    'shared', (select count(*) from devices where state = 'shared'),
    'held', (select count(*) from grant_claims where status = 'held'),
    'denied', (select count(*) from grant_claims where status in ('denied', 'rejected')),
    'granted', (select count(*) from grant_claims where status = 'granted'),
    'granted_cc', (select coalesce(sum(cc), 0) from grant_claims where status = 'granted'),
    'ips', coalesce((select jsonb_agg(x) from (
        select ip, count(*) accounts, count(distinct device) devices from grant_claims
         where ip is not null and created_at > now() - interval '30 days' group by ip having count(*) > 1 order by 2 desc limit 20) x), '[]'::jsonb));
end $$;
revoke all on function public.admin_device_stats() from public, anon;
grant execute on function public.admin_device_stats() to authenticated;

-- تحقق
select key, value from public.settings where key = 'grant';
