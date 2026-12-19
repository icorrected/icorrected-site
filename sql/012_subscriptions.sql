-- iCorrected 012: الاشتراك الشهري (المقاعد، الغياب، دفتر النصوص في البرنامج وتطبيق الهاتف).
-- الدفع بالتحويل البنكي برمز IC-XXXXXX كشحن الرصيد، ويعتمده المدير فيُمدَّد الاشتراك. التصحيح بالذكاء الاصطناعي يبقى بالرصيد المشحون وليس جزءًا من الاشتراك.
-- يُشغَّل مرة واحدة في Supabase > SQL Editor، بعد 003 وما تلاه. إعادة تشغيله آمنة.

-- 0) الإعدادات: السعر والباقات ومدة السماح (أيام تبقى فيها الميزات تعمل بعد انتهاء الاشتراك، كي لا يتعطل أستاذ لتأخر تحويله).
--    gate = false: الاشتراك يُطلب ويُفعَّل لكن لا شيء يُقفل بعد. يقلبه المدير إلى true من صفحة «الاشتراكات» حين يقرر.
insert into public.settings (key, value) values
  ('sub', '{"on":true,"gate":false,"price":50,"bundles":[{"months":1,"mad":50},{"months":3,"mad":150},{"months":6,"mad":300},{"months":12,"mad":600}],"grace_days":3}')
on conflict (key) do nothing;
drop policy if exists settings_read on public.settings;
create policy settings_read on public.settings for select to authenticated
  using (key in ('prices', 'cc', 'packages', 'bank', 'sub') or public.is_admin());

-- 1) اشتراك كل أستاذ: صف واحد. يقرؤه صاحبه فقط، ولا يكتبه أحد إلا الدوال أدناه
create table if not exists public.subscriptions (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  until      timestamptz not null,
  note       text,
  updated_at timestamptz not null default now()
);
alter table public.subscriptions enable row level security;
revoke all on public.subscriptions from anon, authenticated;
grant select on public.subscriptions to authenticated;
drop policy if exists subscriptions_own on public.subscriptions;
create policy subscriptions_own on public.subscriptions for select to authenticated using (user_id = auth.uid());

-- 2) طلبات الاشتراك تستعمل جدول الطلبات نفسه (topups) بنوع «sub» وعدد أشهر، ولا ترصيد فيها (cc = 0)
alter table public.topups add column if not exists kind text not null default 'credit';
alter table public.topups add column if not exists months int;
alter table public.topups drop constraint if exists topups_kind_check;
alter table public.topups add constraint topups_kind_check check (kind in ('credit', 'sub'));
alter table public.topups drop constraint if exists topups_cc_check;
alter table public.topups add constraint topups_cc_check check (cc >= 0);
alter table public.topups drop constraint if exists topups_kind_cc;
alter table public.topups add constraint topups_kind_cc check ((kind = 'credit' and cc > 0) or (kind = 'sub' and months between 1 and 24));

-- تمديد اشتراك (داخلية): يبدأ من نهاية الاشتراك الحالي إن كان ساريًا، وإلا من الآن
create or replace function public._sub_extend(p_user uuid, p_months int, p_note text)
returns timestamptz
language plpgsql security definer
set search_path = public
as $$
declare cur timestamptz; nu timestamptz;
begin
  select until into cur from subscriptions where user_id = p_user for update;
  nu := greatest(now(), coalesce(cur, now())) + make_interval(months => p_months);
  insert into subscriptions (user_id, until, note, updated_at) values (p_user, nu, left(p_note, 200), now())
  on conflict (user_id) do update set until = excluded.until, note = excluded.note, updated_at = now();
  return nu;
end $$;
revoke all on function public._sub_extend(uuid, int, text) from public, anon, authenticated;

-- اعتماد طلب: شحن الرصيد يضيف CC، والاشتراك يمدّد المدة (مرة واحدة لكل طلب في الحالتين)
create or replace function public._topup_credit(p_id bigint, p_by uuid, p_note text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare t topups; nb numeric; nu timestamptz;
begin
  select * into t from topups where id = p_id for update;
  if t.id is null then raise exception 'not found'; end if;
  if t.status <> 'pending' then return jsonb_build_object('status', t.status, 'dup', true); end if;
  if t.kind = 'sub' then
    nu := public._sub_extend(t.user_id, t.months, t.code || ' · ' || t.months || ' شهر');
    update topups set status = 'approved', decided_at = now(), decided_by = p_by, admin_note = left(p_note, 300) where id = p_id;
    return jsonb_build_object('status', 'approved', 'until', nu);
  end if;
  insert into wallets (user_id, balance) values (t.user_id, 0) on conflict (user_id) do nothing;
  update wallets set balance = balance + t.cc, updated_at = now() where user_id = t.user_id returning balance into nb;
  insert into ledger (user_id, delta, balance_after, kind, ref, note, created_by)
  values (t.user_id, t.cc, nb, 'purchase', 'topup:' || t.id, t.code || ' · ' || t.mad || ' درهم', p_by);
  update topups set status = 'approved', decided_at = now(), decided_by = p_by, admin_note = left(p_note, 300) where id = p_id;
  return jsonb_build_object('status', 'approved', 'balance', nb);
end $$;
revoke all on function public._topup_credit(bigint, uuid, text) from public, anon, authenticated;

-- الأستاذ: حالة اشتراكه. المدير يُعدّ مشتركًا دائمًا (يجرّب كل الميزات)
create or replace function public.sub_status()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare u timestamptz; adm boolean; g int; gt boolean;
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select until into u from subscriptions where user_id = auth.uid();
  adm := public.is_admin();
  select coalesce((value->>'grace_days')::int, 3), coalesce((value->>'gate')::boolean, false) into g, gt from settings where key = 'sub';
  return jsonb_build_object('active', adm or coalesce(u > now(), false), 'until', u, 'admin', adm, 'grace_days', coalesce(g, 3), 'gate', coalesce(gt, false));
end $$;
revoke all on function public.sub_status() from public, anon;
grant execute on function public.sub_status() to authenticated;

-- الأستاذ: يطلب اشتراكًا بإحدى الباقات المعلنة؛ يحصل على رمز يكتبه في سبب التحويل. طلبان مفتوحان على الأكثر
create or replace function public.sub_request(p_months int)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare b jsonb; n int; c text; t record;
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select e.value into b from settings s, jsonb_array_elements(s.value->'bundles') as e
   where s.key = 'sub' and coalesce((s.value->>'on')::boolean, true) and (e.value->>'months')::int = p_months limit 1;
  if b is null then raise exception 'bad package'; end if;
  select count(*) into n from topups where user_id = auth.uid() and status = 'pending' and kind = 'sub';
  if n >= 2 then raise exception 'too many pending'; end if;
  loop
    c := 'IC-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from topups where code = c);
  end loop;
  insert into topups (code, user_id, cc, mad, kind, months) values (c, auth.uid(), 0, (b->>'mad')::numeric, 'sub', p_months)
  returning id, code, mad, months, status, created_at into t;
  return to_jsonb(t);
end $$;
revoke all on function public.sub_request(int) from public, anon;
grant execute on function public.sub_request(int) to authenticated;

-- المدير: طلبات الشحن أو الاشتراك (الافتراضي: الشحن، فتبقى لوحة «طلبات الشحن» كما هي)
drop function if exists public.admin_topups(text);
create or replace function public.admin_topups(p_status text default 'pending', p_kind text default 'credit')
returns table (id bigint, code text, email text, cc numeric, mad numeric, method text, status text, payer_note text, admin_note text,
               created_at timestamptz, decided_at timestamptz, balance numeric, kind text, months int)
language plpgsql stable security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select t.id, t.code, u.email::text, t.cc, t.mad, t.method, t.status, t.payer_note, t.admin_note, t.created_at, t.decided_at, coalesce(w.balance, 0), t.kind, t.months
    from topups t join auth.users u on u.id = t.user_id left join wallets w on w.user_id = t.user_id
    where (p_status is null or p_status = 'all' or t.status = p_status) and (p_kind is null or t.kind = p_kind)
    order by t.created_at desc limit 300;
end $$;
revoke all on function public.admin_topups(text, text) from public, anon;
grant execute on function public.admin_topups(text, text) to authenticated;

-- المدير: أرقام الاشتراكات
create or replace function public.admin_sub_stats()
returns jsonb
language plpgsql stable security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'active',   (select count(*) from subscriptions where until > now()),
    'expiring', (select count(*) from subscriptions where until > now() and until <= now() + interval '7 days'),
    'expired',  (select count(*) from subscriptions where until <= now()),
    'income_30',(select coalesce(sum(mad), 0) from topups where kind = 'sub' and status = 'approved' and decided_at >= now() - interval '30 days'),
    'pending',  (select count(*) from topups where kind = 'sub' and status = 'pending'),
    'teachers', (select count(*) from auth.users));
end $$;
revoke all on function public.admin_sub_stats() from public, anon;
grant execute on function public.admin_sub_stats() to authenticated;

-- المدير: قائمة المشتركين (من لهم صف اشتراك، حاليًا أو منتهيًا)
create or replace function public.admin_subs()
returns table (user_id uuid, email text, until timestamptz, note text, updated_at timestamptz, paid_mad numeric, paid_n bigint, joined timestamptz)
language plpgsql stable security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select s.user_id, u.email::text, s.until, s.note, s.updated_at,
           coalesce((select sum(t.mad) from topups t where t.user_id = s.user_id and t.kind = 'sub' and t.status = 'approved'), 0),
           (select count(*) from topups t where t.user_id = s.user_id and t.kind = 'sub' and t.status = 'approved'),
           u.created_at
    from subscriptions s join auth.users u on u.id = s.user_id
    order by s.until desc limit 500;
end $$;
revoke all on function public.admin_subs() from public, anon;
grant execute on function public.admin_subs() to authenticated;

-- المدير (مالك أو مالية): تمديد يدوي بعدد أشهر، أو إيقاف فوري
create or replace function public.admin_sub_grant(p_email text, p_months int, p_note text default null)
returns timestamptz
language plpgsql security definer
set search_path = public, auth
as $$
declare uid uuid; nu timestamptz;
begin
  if not exists (select 1 from admins where user_id = auth.uid() and role in ('owner', 'finance')) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_months is null or p_months < 1 or p_months > 24 then raise exception 'bad months'; end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email));
  if uid is null then raise exception 'no such user'; end if;
  nu := public._sub_extend(uid, p_months, coalesce(nullif(p_note, ''), 'منح يدوي'));
  insert into ledger_admin (admin_id, action, detail) values (auth.uid(), 'sub:grant', jsonb_build_object('email', p_email, 'months', p_months, 'note', p_note));
  return nu;
end $$;
revoke all on function public.admin_sub_grant(text, int, text) from public, anon;
grant execute on function public.admin_sub_grant(text, int, text) to authenticated;

create or replace function public.admin_sub_stop(p_email text)
returns void
language plpgsql security definer
set search_path = public, auth
as $$
declare uid uuid;
begin
  if not exists (select 1 from admins where user_id = auth.uid() and role in ('owner', 'finance')) then raise exception 'forbidden' using errcode = '42501'; end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email));
  if uid is null then raise exception 'no such user'; end if;
  update subscriptions set until = now(), note = 'أوقفه المدير', updated_at = now() where user_id = uid;
  insert into ledger_admin (admin_id, action, detail) values (auth.uid(), 'sub:stop', jsonb_build_object('email', p_email));
end $$;
revoke all on function public.admin_sub_stop(text) from public, anon;
grant execute on function public.admin_sub_stop(text) to authenticated;

-- أرقام نظرة عامة: طلبات الشحن وطلبات الاشتراك تُعدّان كلٌّ على حدة (الدخل يشملهما معًا)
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
    'pending_topups', (select count(*) from topups where status = 'pending' and kind = 'credit'),
    'pending_subs', (select count(*) from topups where status = 'pending' and kind = 'sub'),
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

-- المدير (المالك) يحفظ باقات الاشتراك: مفتاح «sub» يُضاف إلى المفاتيح المسموحة
create or replace function public.admin_set_setting(p_key text, p_value jsonb)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not exists (select 1 from admins where user_id = auth.uid() and role = 'owner') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_key not in ('prices', 'cc', 'limits', 'packages', 'bank', 'fixed', 'grant', 'anthropic', 'sub') or jsonb_typeof(p_value) <> 'object' then raise exception 'bad setting'; end if;
  insert into settings (key, value, updated_at, updated_by) values (p_key, p_value, now(), auth.uid())
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
  insert into ledger_admin (admin_id, action, detail) values (auth.uid(), 'setting:' || p_key, p_value);
end $$;
revoke all on function public.admin_set_setting(text, jsonb) from public, anon;
grant execute on function public.admin_set_setting(text, jsonb) to authenticated;
