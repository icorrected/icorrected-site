-- iCorrected 015: حالة كل حساب يختارها المدير: «مدفوع» أو «مجاني» أو «مغلق» (مؤقتًا يدويًا، ثم تلقائيًا حسب الاشتراك).
-- مدفوع: كل الميزات. مجاني: تقدم التصحيح والنقط في iCorrected، وتدوين الحصص وحده في دفتر النصوص. مغلق: لا دخول إلى التطبيقين.
-- البرنامج والتطبيقان يسألون my_plan() ويعملون بآخر حالة معروفة أسبوعًا دون إنترنت.
-- يُشغَّل مرة واحدة في Supabase > SQL Editor، بعد 014. إعادة تشغيله آمنة.

create table if not exists public.account_plans (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  plan       text not null check (plan in ('paid', 'free', 'closed')),
  reason     text,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table public.account_plans enable row level security;
revoke all on public.account_plans from anon, authenticated;

-- حالة من لم يُحدَّد له شيء (مؤقتًا «مدفوع» كي لا يتغير شيء على الأساتذة الحاليين)
insert into public.settings (key, value) values ('plans', '{"default":"paid"}') on conflict (key) do nothing;

create or replace function public._plan_of(u uuid)
returns text language sql stable security definer set search_path = public
as $$
  select case when exists (select 1 from admins where user_id = u) then 'paid'
              else coalesce((select plan from account_plans where user_id = u),
                            (select value->>'default' from settings where key = 'plans'), 'paid') end
$$;
revoke all on function public._plan_of(uuid) from public, anon, authenticated;

create or replace function public.my_plan()
returns jsonb language plpgsql stable security definer set search_path = public
as $$
declare u uuid := auth.uid(); r text;
begin
  if u is null then raise exception 'login'; end if;
  select reason into r from account_plans where user_id = u and plan = 'closed';
  return jsonb_build_object('plan', public._plan_of(u), 'reason', r, 'uid', u,
                            'admin', exists (select 1 from admins where user_id = u), 'at', now());
end $$;
revoke all on function public.my_plan() from public, anon;
grant execute on function public.my_plan() to authenticated;

-- معلومات من جداول قد لا تكون أُنشئت بعد (004، 012): بلا خطأ إن غابت
create or replace function public._n_devices(u uuid)
returns int language plpgsql stable security definer set search_path = public
as $$ begin return (select count(*) from device_accounts where user_id = u); exception when undefined_table then return null; end $$;
revoke all on function public._n_devices(uuid) from public, anon, authenticated;
create or replace function public._sub_until(u uuid)
returns timestamptz language plpgsql stable security definer set search_path = public
as $$ begin return (select until from subscriptions where user_id = u); exception when undefined_table then return null; end $$;
revoke all on function public._sub_until(uuid) from public, anon, authenticated;
create or replace function public._balance(u uuid)
returns numeric language plpgsql stable security definer set search_path = public
as $$ begin return (select balance from wallets where user_id = u); exception when undefined_table then return null; end $$;
revoke all on function public._balance(uuid) from public, anon, authenticated;

-- حسابات التلاميذ (013) لا تظهر في «المستخدمون»
create or replace function public.ss_accounts_ids()
returns table (user_id uuid) language plpgsql stable security definer set search_path = public
as $$ begin return query execute 'select user_id from public.ss_accounts'; exception when undefined_table then return; end $$;
revoke all on function public.ss_accounts_ids() from public, anon, authenticated;

-- «المستخدمون» في لوحة الإدارة: كل الحسابات (بلا حسابات التلاميذ) مع حالتها
create or replace function public.admin_users(p_q text default '', p_plan text default 'all')
returns jsonb language plpgsql stable security definer set search_path = public, auth
as $$
declare d text; out jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select coalesce(value->>'default', 'paid') into d from settings where key = 'plans';
  select coalesce(jsonb_agg(x order by x->>'created_at' desc), '[]'::jsonb) into out from (
    select jsonb_build_object(
      'id', u.id, 'email', u.email,
      'name', coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', u.raw_user_meta_data->>'first_name', ''),
      'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at, 'confirmed', u.email_confirmed_at is not null,
      'admin', a.user_id is not null,
      'plan', public._plan_of(u.id), 'set', p.plan is not null, 'reason', p.reason, 'plan_at', p.updated_at,
      'balance', public._balance(u.id), 'sub_until', public._sub_until(u.id), 'devices', public._n_devices(u.id),
      'phones', (select count(*) from sync_boxes b where b.teacher_id = u.id and b.kind = 'phone'),
      'phone_seen', (select max(seen_at) from sync_boxes b where b.teacher_id = u.id and b.kind = 'phone')) x
    from auth.users u
    left join admins a on a.user_id = u.id
    left join account_plans p on p.user_id = u.id
    where u.id not in (select i.user_id from public.ss_accounts_ids() i)
  ) s
  where (coalesce(p_q, '') = '' or x->>'email' ilike '%' || p_q || '%' or x->>'name' ilike '%' || p_q || '%')
    and (coalesce(p_plan, 'all') = 'all' or x->>'plan' = p_plan)
  limit 1000;
  return jsonb_build_object('default', d, 'users', coalesce(out, '[]'::jsonb));
end $$;
revoke all on function public.admin_users(text, text) from public, anon;
grant execute on function public.admin_users(text, text) to authenticated;

create or replace function public.admin_user_plan(p_user uuid, p_plan text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public, auth
as $$
declare em text;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_plan not in ('paid', 'free', 'closed', 'default') then raise exception 'bad plan'; end if;
  select email into em from auth.users where id = p_user;
  if em is null then raise exception 'no such user'; end if;
  if exists (select 1 from admins where user_id = p_user) and p_plan <> 'default' then raise exception 'admin account'; end if;
  if p_plan = 'default' then
    delete from account_plans where user_id = p_user;
  else
    insert into account_plans (user_id, plan, reason, updated_at, updated_by)
    values (p_user, p_plan, case when p_plan = 'closed' then left(nullif(trim(p_reason), ''), 300) end, now(), auth.uid())
    on conflict (user_id) do update set plan = excluded.plan, reason = excluded.reason, updated_at = now(), updated_by = auth.uid();
  end if;
  insert into ledger_admin (admin_id, action, detail)
  values (auth.uid(), 'plan', jsonb_build_object('user', p_user, 'email', em, 'plan', p_plan, 'reason', p_reason));
  return jsonb_build_object('ok', true, 'plan', public._plan_of(p_user));
end $$;
revoke all on function public.admin_user_plan(uuid, text, text) from public, anon;
grant execute on function public.admin_user_plan(uuid, text, text) to authenticated;

create or replace function public.admin_plan_default(p_plan text)
returns jsonb language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_plan not in ('paid', 'free') then raise exception 'bad plan'; end if;
  insert into settings (key, value, updated_at, updated_by) values ('plans', jsonb_build_object('default', p_plan), now(), auth.uid())
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
  insert into ledger_admin (admin_id, action, detail) values (auth.uid(), 'plan_default', jsonb_build_object('plan', p_plan));
  return jsonb_build_object('ok', true, 'default', p_plan);
end $$;
revoke all on function public.admin_plan_default(text) from public, anon;
grant execute on function public.admin_plan_default(text) to authenticated;

-- الحساب المغلق لا يفتح صندوق مزامنة جديدًا (014)
create or replace function public.sync_open(p_box text, p_hash text, p_kind text default 'phone')
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'sync_login'; end if;
  if public._plan_of(u) = 'closed' then raise exception 'sync_closed'; end if;
  if p_box !~ '^[0-9a-f]{32}$' or p_hash !~ '^[0-9a-f]{64}$' or p_kind not in ('phone', 'backup') then
    raise exception 'sync_bad';
  end if;
  if exists (select 1 from public.sync_boxes where box = p_box) then
    if exists (select 1 from public.sync_boxes where box = p_box and teacher_id = u) then
      return jsonb_build_object('ok', true);
    end if;
    raise exception 'sync_denied';
  end if;
  delete from public.sync_boxes where box in (
    select box from public.sync_boxes where teacher_id = u and kind = p_kind
     order by seen_at desc offset (case when p_kind = 'phone' then 9 else 1 end));
  insert into public.sync_boxes (box, secret_hash, teacher_id, kind) values (p_box, p_hash, u, p_kind);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.sync_open(text, text, text) from public, anon;
grant execute on function public.sync_open(text, text, text) to authenticated;
