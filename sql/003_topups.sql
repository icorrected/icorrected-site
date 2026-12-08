-- iCorrected 003: شحن الرصيد (تحويل بنكي يعتمده المدير الآن، ووسيط دفع لاحقًا بالدالة نفسها)،
-- فصل الرصيد المجاني عن المدفوع (لحساب الخسائر)، وأرقام لوحة الإدارة.
-- يُشغَّل مرة واحدة في Supabase > SQL Editor، بعد 001 و002. إعادة تشغيله آمنة.

-- 0) الإعدادات: الأستاذ يقرأ الأسعار وقيمة CC والباقات ومعلومات التحويل؛ المدير يقرأ كل شيء.
drop policy if exists settings_read on public.settings;
create policy settings_read on public.settings for select to authenticated
  using (key in ('prices', 'cc', 'packages', 'bank') or public.is_admin());

insert into public.settings (key, value) values
  ('packages', '{"list":[{"cc":50,"mad":50},{"cc":100,"mad":100},{"cc":200,"mad":200},{"cc":500,"mad":500}]}'),
  ('bank',     '{"holder":"","bank":"","rib":"","whatsapp":"","note":""}'),
  ('fixed',    '{"list":[{"n":"النطاق icorrected.ma","m":10,"note":"120 درهم في السنة"}]}')
on conflict (key) do nothing;

-- 1) سجل أعمال الإدارة: كل منح، اعتماد، رفض، تغيير إعداد. لا يُحذف ولا يقرؤه إلا المدير.
create table if not exists public.ledger_admin (
  id         bigint generated always as identity primary key,
  admin_id   uuid,
  action     text not null,
  detail     jsonb,
  created_at timestamptz not null default now()
);
alter table public.ledger_admin enable row level security;
revoke all on public.ledger_admin from anon, authenticated;

create or replace function public.admin_set_setting(p_key text, p_value jsonb)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not exists (select 1 from admins where user_id = auth.uid() and role = 'owner') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_key not in ('prices', 'cc', 'limits', 'packages', 'bank', 'fixed') or jsonb_typeof(p_value) <> 'object' then raise exception 'bad setting'; end if;
  insert into settings (key, value, updated_at, updated_by) values (p_key, p_value, now(), auth.uid())
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
  insert into ledger_admin (admin_id, action, detail) values (auth.uid(), 'setting:' || p_key, p_value);
end $$;

-- 2) الرصيد المجاني منفصل: المنح تُضاف إليه، والخصم يبدأ منه، فتُحسب كلفة الأوراق المجانية بدقة.
alter table public.wallets add column if not exists free_balance numeric(14,4) not null default 0;
alter table public.usage   add column if not exists free_cc      numeric(14,4) not null default 0;
-- الأرصدة القديمة كلها منح (تجارب): تُعدّ مجانية مرة واحدة
update public.wallets w set free_balance = w.balance
 where w.free_balance = 0 and w.balance > 0
   and not exists (select 1 from public.ledger l where l.user_id = w.user_id and l.kind = 'purchase');

create or replace function public.charge_usage(p_user uuid, p_model text, p_in int, p_out int, p_cr int, p_cw int, p_ms int, p_ref text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  pr jsonb; m jsonb; mk text; cost numeric; ccv numeric; amt numeric; nb numeric; fb numeric; fpart numeric; uid_row bigint;
begin
  if p_user is null or p_ref is null or p_ref = '' then raise exception 'bad request'; end if;
  select value into pr from settings where key = 'prices';
  select k into mk from jsonb_object_keys(pr->'models') as k
   where lower(coalesce(p_model, '')) like k || '%' order by length(k) desc limit 1;
  if mk is null then
    select e.key into mk from jsonb_each(pr->'models') as e order by (e.value->>'out')::numeric desc limit 1;
  end if;
  m := pr->'models'->mk;
  cost := ( greatest(p_in, 0)  * (m->>'in')::numeric
          + greatest(p_cr, 0)  * (m->>'in')::numeric * coalesce((pr->>'cache_read_x')::numeric, 0.1)
          + greatest(p_cw, 0)  * (m->>'in')::numeric * coalesce((pr->>'cache_write_x')::numeric, 1.25)
          + greatest(p_out, 0) * (m->>'out')::numeric ) / 1000000.0;
  select (value->>'cc_per_usd')::numeric into ccv from settings where key = 'cc';
  amt := round(cost * coalesce(ccv, 60), 4);

  insert into wallets (user_id, balance) values (p_user, 0) on conflict (user_id) do nothing;
  select free_balance into fb from wallets where user_id = p_user for update;
  fpart := least(greatest(coalesce(fb, 0), 0), amt);

  insert into usage (user_id, model, input_tokens, output_tokens, cache_read, cache_write, cost_usd, cc, free_cc, ms, ref)
  values (p_user, left(coalesce(p_model, ''), 80), greatest(p_in, 0), greatest(p_out, 0), greatest(p_cr, 0), greatest(p_cw, 0),
          round(cost, 6), amt, fpart, p_ms, p_ref)
  on conflict (ref) do nothing
  returning id into uid_row;
  if uid_row is null then
    select balance into nb from wallets where user_id = p_user;
    return jsonb_build_object('dup', true, 'cc', 0, 'balance', coalesce(nb, 0));
  end if;

  update wallets set balance = greatest(balance - amt, 0), free_balance = greatest(free_balance - fpart, 0), updated_at = now()
   where user_id = p_user returning balance into nb;
  insert into ledger (user_id, delta, balance_after, kind, ref) values (p_user, -amt, nb, 'charge', p_ref);
  return jsonb_build_object('cc', amt, 'cost_usd', round(cost, 6), 'balance', nb);
end $$;
revoke all on function public.charge_usage(uuid, text, int, int, int, int, int, text) from public, anon, authenticated;
grant execute on function public.charge_usage(uuid, text, int, int, int, int, int, text) to service_role;

-- المنح من لوحة الإدارة تذهب إلى الرصيد المجاني أيضًا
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
  update wallets set balance = greatest(balance + p_amount, 0),
                     free_balance = case when p_amount > 0 then free_balance + p_amount else greatest(free_balance + p_amount, 0) end,
                     updated_at = now()
   where user_id = uid returning balance into nb;
  insert into ledger (user_id, delta, balance_after, kind, note, created_by)
  values (uid, p_amount, nb, case when p_amount > 0 then 'grant' else 'adjust' end, left(p_note, 200), auth.uid());
  insert into ledger_admin (admin_id, action, detail) values (auth.uid(), 'grant', jsonb_build_object('email', p_email, 'cc', p_amount, 'note', p_note));
  return jsonb_build_object('balance', nb);
end $$;
revoke all on function public.admin_grant(text, numeric, text) from public, anon;
grant execute on function public.admin_grant(text, numeric, text) to authenticated;

-- 3) طلبات الشحن. method: bank (تحويل، يعتمده المدير) أو gateway (وسيط دفع، يعتمده إشعاره الموقَّع).
create table if not exists public.topups (
  id           bigint generated always as identity primary key,
  code         text not null unique,
  user_id      uuid not null references auth.users(id) on delete cascade,
  cc           numeric(14,4) not null check (cc > 0),
  mad          numeric(12,2) not null check (mad > 0),
  method       text not null default 'bank' check (method in ('bank', 'gateway')),
  status       text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  payer_note   text,
  provider     text,
  provider_ref text unique,
  admin_note   text,
  created_at   timestamptz not null default now(),
  decided_at   timestamptz,
  decided_by   uuid
);
create index if not exists topups_user on public.topups (user_id, created_at desc);
create index if not exists topups_status on public.topups (status, created_at);
alter table public.topups enable row level security;
revoke all on public.topups from anon, authenticated;
grant select on public.topups to authenticated;
drop policy if exists topups_own on public.topups;
create policy topups_own on public.topups for select to authenticated using (user_id = auth.uid());

-- يطلب الأستاذ باقة: يحصل على رمز يكتبه في سبب التحويل. باقة من القائمة فقط، و3 طلبات مفتوحة على الأكثر.
create or replace function public.topup_request(p_cc numeric, p_note text default null)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare pk jsonb; m numeric; n int; c text; t record;
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select e.value into pk from settings s, jsonb_array_elements(s.value->'list') as e
   where s.key = 'packages' and (e.value->>'cc')::numeric = p_cc limit 1;
  if pk is null then raise exception 'bad package'; end if;
  m := (pk->>'mad')::numeric;
  select count(*) into n from topups where user_id = auth.uid() and status = 'pending';
  if n >= 3 then raise exception 'too many pending'; end if;
  loop
    c := 'IC-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from topups where code = c);
  end loop;
  insert into topups (code, user_id, cc, mad, payer_note) values (c, auth.uid(), p_cc, m, left(p_note, 300))
  returning id, code, cc, mad, status, created_at into t;
  return to_jsonb(t);
end $$;
revoke all on function public.topup_request(numeric, text) from public, anon;
grant execute on function public.topup_request(numeric, text) to authenticated;

-- يضيف الأستاذ معلومات تحويله (الاسم، التاريخ، رقم العملية) أو يلغي طلبًا لم يُعتمد بعد
create or replace function public.topup_note(p_id bigint, p_note text, p_cancel boolean default false)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  update topups set payer_note = case when p_cancel then payer_note else left(p_note, 300) end,
                    status = case when p_cancel then 'cancelled' else status end
   where id = p_id and user_id = auth.uid() and status = 'pending';
  if not found then raise exception 'not found'; end if;
end $$;
revoke all on function public.topup_note(bigint, text, boolean) from public, anon;
grant execute on function public.topup_note(bigint, text, boolean) to authenticated;

-- إضافة الرصيد المدفوع (داخلية): مرة واحدة لكل طلب، بسطر «شراء» في الدفتر
create or replace function public._topup_credit(p_id bigint, p_by uuid, p_note text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare t topups; nb numeric;
begin
  select * into t from topups where id = p_id for update;
  if t.id is null then raise exception 'not found'; end if;
  if t.status <> 'pending' then return jsonb_build_object('status', t.status, 'dup', true); end if;
  insert into wallets (user_id, balance) values (t.user_id, 0) on conflict (user_id) do nothing;
  update wallets set balance = balance + t.cc, updated_at = now() where user_id = t.user_id returning balance into nb;
  insert into ledger (user_id, delta, balance_after, kind, ref, note, created_by)
  values (t.user_id, t.cc, nb, 'purchase', 'topup:' || t.id, t.code || ' · ' || t.mad || ' درهم', p_by);
  update topups set status = 'approved', decided_at = now(), decided_by = p_by, admin_note = left(p_note, 300) where id = p_id;
  return jsonb_build_object('status', 'approved', 'balance', nb);
end $$;
revoke all on function public._topup_credit(bigint, uuid, text) from public, anon, authenticated;

-- المدير: قائمة الطلبات، والاعتماد أو الرفض
create or replace function public.admin_topups(p_status text default 'pending')
returns table (id bigint, code text, email text, cc numeric, mad numeric, method text, status text, payer_note text, admin_note text,
               created_at timestamptz, decided_at timestamptz, balance numeric)
language plpgsql stable security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select t.id, t.code, u.email::text, t.cc, t.mad, t.method, t.status, t.payer_note, t.admin_note, t.created_at, t.decided_at, coalesce(w.balance, 0)
    from topups t join auth.users u on u.id = t.user_id left join wallets w on w.user_id = t.user_id
    where p_status is null or p_status = 'all' or t.status = p_status
    order by t.created_at desc limit 300;
end $$;
revoke all on function public.admin_topups(text) from public, anon;
grant execute on function public.admin_topups(text) to authenticated;

create or replace function public.admin_topup_decide(p_id bigint, p_ok boolean, p_note text default null)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare r jsonb;
begin
  if not exists (select 1 from admins where user_id = auth.uid() and role in ('owner', 'finance')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_ok then
    r := public._topup_credit(p_id, auth.uid(), p_note);
  else
    update topups set status = 'rejected', decided_at = now(), decided_by = auth.uid(), admin_note = left(p_note, 300)
     where id = p_id and status = 'pending';
    if not found then raise exception 'not pending'; end if;
    r := jsonb_build_object('status', 'rejected');
  end if;
  insert into ledger_admin (admin_id, action, detail) values (auth.uid(), case when p_ok then 'topup:approve' else 'topup:reject' end,
                                                             jsonb_build_object('id', p_id, 'note', p_note));
  return r;
end $$;
revoke all on function public.admin_topup_decide(bigint, boolean, text) from public, anon;
grant execute on function public.admin_topup_decide(bigint, boolean, text) to authenticated;

-- وسيط الدفع لاحقًا: دالة الإشعار (Edge Function بمفتاح الخادم) تتحقق من التوقيع ثم تستدعي هذه.
-- لا يُعتمد إلا مبلغ يساوي الطلب أو يزيد، ومرة واحدة لكل رقم عملية.
create or replace function public.topup_paid(p_code text, p_provider text, p_ref text, p_mad numeric)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare t topups;
begin
  if exists (select 1 from topups where provider_ref = p_ref) then return jsonb_build_object('dup', true); end if;
  select * into t from topups where code = p_code for update;
  if t.id is null then raise exception 'not found'; end if;
  if p_mad < t.mad then raise exception 'amount mismatch'; end if;
  update topups set method = 'gateway', provider = left(p_provider, 40), provider_ref = left(p_ref, 120) where id = t.id;
  return public._topup_credit(t.id, null, p_provider);
end $$;
revoke all on function public.topup_paid(text, text, text, numeric) from public, anon, authenticated;
grant execute on function public.topup_paid(text, text, text, numeric) to service_role;

-- 4) أرقام لوحة الإدارة (المدير فقط): الاستهلاك اليومي، الدخل، المنح، الأكثر استهلاكًا
create or replace function public.admin_stats(p_days int default 30)
returns jsonb
language plpgsql stable security definer
set search_path = public, auth
as $$
declare since timestamptz := date_trunc('day', now()) - make_interval(days => greatest(p_days, 1) - 1); res jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select jsonb_build_object(
    'days', coalesce((select jsonb_agg(x order by x.d) from (
        select date_trunc('day', created_at)::date d,
               sum(cost_usd) filter (where model ilike 'claude-haiku%') haiku,
               sum(cost_usd) filter (where model not ilike 'claude-haiku%') other,
               sum(cc) cc, sum(case when cc > 0 then cost_usd * free_cc / cc else 0 end) free_usd, count(*) calls
        from usage where created_at >= since group by 1) x), '[]'::jsonb),
    'cost_usd',   (select coalesce(sum(cost_usd), 0) from usage where created_at >= since),
    'free_usd',   (select coalesce(sum(case when cc > 0 then cost_usd * free_cc / cc else 0 end), 0) from usage where created_at >= since),
    'calls',      (select count(*) from usage where created_at >= since),
    'calls_min',  (select count(*) from usage where created_at > now() - interval '1 minute'),
    'median_ms',  (select percentile_cont(0.5) within group (order by ms) from usage where created_at > now() - interval '1 day' and ms is not null),
    'today_usd',  (select coalesce(sum(cost_usd), 0) from usage where created_at >= date_trunc('day', now())),
    'income_mad', (select coalesce(sum(mad), 0) from topups where status = 'approved' and decided_at >= since),
    'income_n',   (select count(*) from topups where status = 'approved' and decided_at >= since),
    'pending_topups', (select count(*) from topups where status = 'pending'),
    'grants_cc',  (select coalesce(sum(delta), 0) from ledger where kind = 'grant' and created_at >= since),
    'free_left',  (select coalesce(sum(free_balance), 0) from wallets),
    'teachers',   (select count(*) from auth.users),
    'new_week',   (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'unconfirmed',(select count(*) from auth.users where email_confirmed_at is null),
    'top', coalesce((select jsonb_agg(t) from (
        select u.email, sum(s.cc) cc from usage s join auth.users u on u.id = s.user_id
        where s.created_at >= since group by u.email order by 2 desc limit 5) t), '[]'::jsonb)
  ) into res;
  return res;
end $$;
revoke all on function public.admin_stats(int) from public, anon;
grant execute on function public.admin_stats(int) to authenticated;

create or replace function public.admin_ledger(p_limit int default 200, p_email text default null)
returns table (id bigint, email text, delta numeric, balance_after numeric, kind text, note text, created_at timestamptz)
language plpgsql stable security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select l.id, u.email::text, l.delta, l.balance_after, l.kind, l.note, l.created_at
    from ledger l join auth.users u on u.id = l.user_id
    where (p_email is null or lower(u.email) = lower(p_email))
      and (l.kind <> 'charge' or p_email is not null)      -- الخصومات كثيرة: تظهر في صفحة الأستاذ وحده
    order by l.created_at desc limit least(greatest(p_limit, 1), 1000);
end $$;
revoke all on function public.admin_ledger(int, text) from public, anon;
grant execute on function public.admin_ledger(int, text) to authenticated;

create or replace function public.admin_teacher_usage(p_email text, p_days int default 30)
returns jsonb
language plpgsql stable security definer
set search_path = public, auth
as $$
declare uid uuid;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select id into uid from auth.users where lower(email) = lower(p_email);
  return jsonb_build_object(
    'days', coalesce((select jsonb_agg(x order by x.d) from (
       select date_trunc('day', created_at)::date d, sum(cc) cc from usage
        where user_id = uid and created_at >= now() - make_interval(days => p_days) group by 1) x), '[]'::jsonb),
    'cc', (select coalesce(sum(cc), 0) from usage where user_id = uid and created_at >= now() - make_interval(days => p_days)),
    'free', (select free_balance from wallets where user_id = uid));
end $$;
revoke all on function public.admin_teacher_usage(text, int) from public, anon;
grant execute on function public.admin_teacher_usage(text, int) to authenticated;


-- 5) استهلاك كل أستاذ في الفترة (لجدول الأساتذة)، وسجل أعمال الإدارة (لسجل قيمة CC)
create or replace function public.admin_teachers_usage(p_days int default 30)
returns table (email text, cc numeric, calls bigint, free numeric)
language plpgsql stable security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select u.email::text, coalesce(sum(s.cc), 0), count(s.id), coalesce(max(w.free_balance), 0)
    from auth.users u left join usage s on s.user_id = u.id and s.created_at >= now() - make_interval(days => p_days)
    left join wallets w on w.user_id = u.id
    group by u.email;
end $$;
revoke all on function public.admin_teachers_usage(int) from public, anon;
grant execute on function public.admin_teachers_usage(int) to authenticated;

create or replace function public.admin_actions(p_prefix text default null, p_limit int default 50)
returns table (action text, detail jsonb, email text, created_at timestamptz)
language plpgsql stable security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select a.action, a.detail, u.email::text, a.created_at
    from ledger_admin a left join auth.users u on u.id = a.admin_id
    where p_prefix is null or a.action like p_prefix || '%'
    order by a.created_at desc limit least(greatest(p_limit, 1), 500);
end $$;
revoke all on function public.admin_actions(text, int) from public, anon;
grant execute on function public.admin_actions(text, int) to authenticated;

-- تحقق
select key from public.settings order by key;
select count(*) as topups from public.topups;
