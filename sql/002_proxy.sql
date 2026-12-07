-- iCorrected 002: وسيط Anthropic = إعدادات + سجل استهلاك + دفتر حركات + دوال الخصم والمنح.
-- يُشغَّل مرة واحدة في Supabase > SQL Editor، بعد 001_admin.sql. إعادة تشغيله آمنة.

-- 0) الرصيد بأربعة أرقام بعد الفاصلة (طلب Haiku واحد قد يكلف 0.006 CC، فلا نقرّبه إلى 0.01)
alter table public.wallets alter column balance type numeric(14,4);

-- 1) الإعدادات: أسعار النماذج، قيمة CC، والحدود. يقرأ الأستاذ الأسعار وقيمة CC فقط، ولا يكتب أحد إلا المالك عبر دالة.
create table if not exists public.settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table public.settings enable row level security;
revoke all on public.settings from anon, authenticated;
grant select on public.settings to authenticated;
drop policy if exists settings_read on public.settings;
create policy settings_read on public.settings for select to authenticated using (key in ('prices', 'cc'));

insert into public.settings (key, value) values
  ('prices', '{"as_of":"2026-10-06","cache_read_x":0.1,"cache_write_x":1.25,
               "models":{"claude-haiku-5-5":{"in":0.10,"out":0.50},"claude-sonnet-5-5":{"in":2.0,"out":10.0}}}'),
  ('cc',     '{"cc_per_usd":60}'),
  ('limits', '{"min_balance":1,"user_calls_per_min":40,"user_usd_per_day":2,"global_usd_per_day":5,"max_tokens":8000}')
on conflict (key) do nothing;

-- 2) سجل الاستهلاك: أرقام فقط (نموذج، توكن، كلفة). لا صور ولا نصوص ولا أسماء.
create table if not exists public.usage (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references auth.users(id) on delete cascade,
  model         text not null,
  input_tokens  int  not null default 0 check (input_tokens  >= 0),
  output_tokens int  not null default 0 check (output_tokens >= 0),
  cache_read    int  not null default 0 check (cache_read    >= 0),
  cache_write   int  not null default 0 check (cache_write   >= 0),
  cost_usd      numeric(12,6) not null default 0,
  cc            numeric(14,4) not null default 0,
  ms            int,
  ref           text unique,
  created_at    timestamptz not null default now()
);
create index if not exists usage_user_time on public.usage (user_id, created_at desc);
create index if not exists usage_time      on public.usage (created_at);
alter table public.usage enable row level security;
revoke all on public.usage from anon, authenticated;
grant select on public.usage to authenticated;
drop policy if exists usage_own on public.usage;
create policy usage_own on public.usage for select to authenticated using (user_id = auth.uid());

-- 3) دفتر الحركات: كل تغيّر في الرصيد سطر (منح، خصم، شراء، استرجاع، تصحيح).
create table if not exists public.ledger (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references auth.users(id) on delete cascade,
  delta         numeric(14,4) not null,
  balance_after numeric(14,4) not null,
  kind          text not null check (kind in ('grant','charge','purchase','refund','adjust')),
  ref           text unique,
  note          text,
  created_by    uuid,
  created_at    timestamptz not null default now()
);
create index if not exists ledger_user_time on public.ledger (user_id, created_at desc);
alter table public.ledger enable row level security;
revoke all on public.ledger from anon, authenticated;
grant select on public.ledger to authenticated;
drop policy if exists ledger_own on public.ledger;
create policy ledger_own on public.ledger for select to authenticated using (user_id = auth.uid());

-- الأرصدة الموجودة قبل الدفتر (مثل 200 CC للتجربة) تُسجَّل منحةً أولى، مرة واحدة.
insert into public.ledger (user_id, delta, balance_after, kind, ref, note)
select w.user_id, w.balance, w.balance, 'grant', 'opening:' || w.user_id, 'رصيد البداية'
from public.wallets w where w.balance > 0
on conflict (ref) do nothing;

-- 4) البوابة قبل كل طلب: رصيد كافٍ، وحد الطلبات في الدقيقة، وحد الإنفاق اليومي للأستاذ وللمشروع كله.
create or replace function public.proxy_gate(p_user uuid)
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare
  lim jsonb; bal numeric; n int; uday numeric; gday numeric;
begin
  select value into lim from settings where key = 'limits';
  lim := coalesce(lim, '{}'::jsonb);
  select balance into bal from wallets where user_id = p_user;
  bal := coalesce(bal, 0);
  if bal < coalesce((lim->>'min_balance')::numeric, 1) then
    return jsonb_build_object('ok', false, 'reason', 'no_credit', 'balance', bal);
  end if;
  select count(*) into n from usage where user_id = p_user and created_at > now() - interval '1 minute';
  if n >= coalesce((lim->>'user_calls_per_min')::int, 40) then
    return jsonb_build_object('ok', false, 'reason', 'rate', 'balance', bal);
  end if;
  select coalesce(sum(cost_usd), 0) into uday from usage where user_id = p_user and created_at >= date_trunc('day', now());
  if uday >= coalesce((lim->>'user_usd_per_day')::numeric, 2) then
    return jsonb_build_object('ok', false, 'reason', 'user_day', 'balance', bal);
  end if;
  select coalesce(sum(cost_usd), 0) into gday from usage where created_at >= date_trunc('day', now());
  if gday >= coalesce((lim->>'global_usd_per_day')::numeric, 5) then
    return jsonb_build_object('ok', false, 'reason', 'global_day', 'balance', bal);
  end if;
  return jsonb_build_object('ok', true, 'balance', bal, 'max_tokens', coalesce((lim->>'max_tokens')::int, 8000));
end $$;

-- 5) الخصم بعد كل طلب ناجح: الكلفة تُحسب هنا من التوكن الفعلي وأسعار settings. ref = رقم رسالة Anthropic،
--    فلا يُخصم الطلب نفسه مرتين أبدًا.
create or replace function public.charge_usage(p_user uuid, p_model text, p_in int, p_out int, p_cr int, p_cw int, p_ms int, p_ref text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  pr jsonb; m jsonb; mk text; cost numeric; ccv numeric; amt numeric; nb numeric; uid_row bigint;
begin
  if p_user is null or p_ref is null or p_ref = '' then raise exception 'bad request'; end if;
  select value into pr from settings where key = 'prices';
  select k into mk from jsonb_object_keys(pr->'models') as k
   where lower(coalesce(p_model, '')) like k || '%' order by length(k) desc limit 1;
  if mk is null then        -- نموذج غير معروف: نسعّره بأغلى نموذج مسموح، احتياطًا
    select e.key into mk from jsonb_each(pr->'models') as e order by (e.value->>'out')::numeric desc limit 1;
  end if;
  m := pr->'models'->mk;
  cost := ( greatest(p_in, 0)  * (m->>'in')::numeric
          + greatest(p_cr, 0)  * (m->>'in')::numeric * coalesce((pr->>'cache_read_x')::numeric, 0.1)
          + greatest(p_cw, 0)  * (m->>'in')::numeric * coalesce((pr->>'cache_write_x')::numeric, 1.25)
          + greatest(p_out, 0) * (m->>'out')::numeric ) / 1000000.0;
  select (value->>'cc_per_usd')::numeric into ccv from settings where key = 'cc';
  amt := round(cost * coalesce(ccv, 60), 4);

  insert into usage (user_id, model, input_tokens, output_tokens, cache_read, cache_write, cost_usd, cc, ms, ref)
  values (p_user, left(coalesce(p_model, ''), 80), greatest(p_in, 0), greatest(p_out, 0), greatest(p_cr, 0), greatest(p_cw, 0),
          round(cost, 6), amt, p_ms, p_ref)
  on conflict (ref) do nothing
  returning id into uid_row;
  if uid_row is null then   -- سبق خصمه
    select balance into nb from wallets where user_id = p_user;
    return jsonb_build_object('dup', true, 'cc', 0, 'balance', coalesce(nb, 0));
  end if;

  insert into wallets (user_id, balance) values (p_user, 0) on conflict (user_id) do nothing;
  update wallets set balance = greatest(balance - amt, 0), updated_at = now()
   where user_id = p_user returning balance into nb;
  insert into ledger (user_id, delta, balance_after, kind, ref) values (p_user, -amt, nb, 'charge', p_ref);
  return jsonb_build_object('cc', amt, 'cost_usd', round(cost, 6), 'balance', nb);
end $$;

-- البوابة والخصم: لدالة الوسيط وحدها (service_role)، لا للأستاذ ولا للزائر.
revoke all on function public.proxy_gate(uuid) from public, anon, authenticated;
revoke all on function public.charge_usage(uuid, text, int, int, int, int, int, text) from public, anon, authenticated;
grant execute on function public.proxy_gate(uuid) to service_role;
grant execute on function public.charge_usage(uuid, text, int, int, int, int, int, text) to service_role;

-- 6) منح رصيد من لوحة الإدارة: المالك بلا حد، والدعم حتى 100 CC منحًا فقط. كل منح يُسجَّل باسم من فعله.
create or replace function public.admin_grant(p_email text, p_amount numeric, p_note text default null)
returns jsonb
language plpgsql security definer
set search_path = public, auth
as $$
declare r text; uid uuid; nb numeric;
begin
  select role into r from admins where user_id = auth.uid();
  if r is null or r not in ('owner', 'support') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_amount is null or p_amount = 0 or abs(p_amount) > 100000 then raise exception 'bad amount'; end if;
  if r = 'support' and (p_amount < 0 or p_amount > 100) then raise exception 'forbidden' using errcode = '42501'; end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email));
  if uid is null then raise exception 'no such user'; end if;
  insert into wallets (user_id, balance) values (uid, 0) on conflict (user_id) do nothing;
  update wallets set balance = balance + p_amount, updated_at = now() where user_id = uid returning balance into nb;
  insert into ledger (user_id, delta, balance_after, kind, note, created_by)
  values (uid, p_amount, nb, case when p_amount > 0 then 'grant' else 'adjust' end, left(p_note, 200), auth.uid());
  return jsonb_build_object('balance', nb);
end $$;
revoke all on function public.admin_grant(text, numeric, text) from public, anon;
grant execute on function public.admin_grant(text, numeric, text) to authenticated;

-- 7) تعديل الإعدادات (قيمة CC، الأسعار، الحدود): المالك وحده.
create or replace function public.admin_set_setting(p_key text, p_value jsonb)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not exists (select 1 from admins where user_id = auth.uid() and role = 'owner') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_key not in ('prices', 'cc', 'limits') or jsonb_typeof(p_value) <> 'object' then raise exception 'bad setting'; end if;
  insert into settings (key, value, updated_at, updated_by) values (p_key, p_value, now(), auth.uid())
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
end $$;
revoke all on function public.admin_set_setting(text, jsonb) from public, anon;
grant execute on function public.admin_set_setting(text, jsonb) to authenticated;

-- تحقق: ثلاثة إعدادات، ورصيدك في الدفتر
select key, value from public.settings order by key;
select kind, delta, balance_after, note from public.ledger order by created_at desc limit 5;
