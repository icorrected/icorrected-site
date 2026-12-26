-- iCorrected 016: بصمة الهاتف. حين يُغلق حساب، تُحظر الهواتف التي فُتح منها، فلا يعمل عليها أي حساب آخر.
-- الشبكة لا تُحظر أبدًا (ويفي المدرسة وشبكات الهاتف مشتركة بين أساتذة كثيرين): تظهر للمدير كتنبيه فقط.
-- الأستاذ يرى «الخدمة غير متاحة حاليًا على هذا الجهاز» وحدها: السبب لا يخرج من لوحة الإدارة.
-- يُشغَّل مرة واحدة في Supabase > SQL Editor، بعد 015. إعادة تشغيله آمنة.

create table if not exists public.phones (
  hash       text primary key check (hash ~ '^[0-9a-f]{32}$'),
  state      text not null default '' check (state in ('', 'blocked', 'allowed')),   -- allowed: رفع المدير الحظر، فلا يُحظر تلقائيًا بعدها
  blocked_by uuid references auth.users(id) on delete set null,                       -- الحساب المغلق الذي سبّب الحظر (فارغ = المدير بنفسه)
  model      text,
  first_seen timestamptz not null default now(),
  last_seen  timestamptz not null default now()
);
create table if not exists public.phone_accounts (
  phone      text not null references public.phones(hash) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  first_seen timestamptz not null default now(),
  last_seen  timestamptz not null default now(),
  last_ip    text,
  ip_at      timestamptz,
  primary key (phone, user_id)
);
create index if not exists phone_accounts_user on public.phone_accounts (user_id);
create index if not exists phone_accounts_ip on public.phone_accounts (last_ip);
alter table public.phones enable row level security;
alter table public.phone_accounts enable row level security;
revoke all on public.phones, public.phone_accounts from anon, authenticated;

-- هاتف دخل منه مدير لا يُحظر تلقائيًا (كي لا يُقفل هاتف صاحب المشروع بسبب حساب تجربة)
create or replace function public._phone_guarded(p text)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from phone_accounts a join admins m on m.user_id = a.user_id where a.phone = p) $$;
revoke all on function public._phone_guarded(text) from public, anon, authenticated;

create or replace function public._req_ip()
returns text language plpgsql stable set search_path = public
as $$
declare h jsonb;
begin
  h := nullif(current_setting('request.headers', true), '')::jsonb;
  return left(nullif(trim(coalesce(h->>'cf-connecting-ip', split_part(h->>'x-forwarded-for', ',', 1))), ''), 64);
exception when others then return null;
end $$;
revoke all on function public._req_ip() from public, anon, authenticated;

-- حالة الحساب للتطبيقين والبرنامج: بلا سبب الإغلاق
create or replace function public.my_plan()
returns jsonb language plpgsql stable security definer set search_path = public
as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'login'; end if;
  return jsonb_build_object('plan', public._plan_of(u), 'uid', u, 'admin', exists (select 1 from admins where user_id = u), 'at', now());
end $$;
revoke all on function public.my_plan() from public, anon;
grant execute on function public.my_plan() to authenticated;

-- التطبيقان يسألان هذه بدل my_plan: تسجّل الهاتف، وتعيد «مغلق» إن كان الحساب أو الهاتف محظورًا
create or replace function public.phone_checkin(p_phone text, p_model text default null)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare u uuid := auth.uid(); pl text; st text; adm boolean; ip text := public._req_ip();
begin
  if u is null then raise exception 'login'; end if;
  pl := public._plan_of(u);
  adm := exists (select 1 from admins where user_id = u);
  if p_phone ~ '^[0-9a-f]{32}$'
     and (exists (select 1 from phone_accounts where phone = p_phone and user_id = u)
          or (select count(*) from phone_accounts where user_id = u) < 30) then
    update phone_accounts set last_ip = null where ip_at < now() - interval '90 days' and last_ip is not null;
    insert into phones (hash, model) values (p_phone, left(p_model, 60))
    on conflict (hash) do update set last_seen = now(), model = coalesce(excluded.model, phones.model);
    insert into phone_accounts (phone, user_id, last_ip, ip_at) values (p_phone, u, ip, now())
    on conflict (phone, user_id) do update set last_seen = now(), last_ip = excluded.last_ip, ip_at = now();
    if pl = 'closed' and not public._phone_guarded(p_phone) then
      update phones set state = 'blocked', blocked_by = u where hash = p_phone and state = '';
    end if;
  end if;
  select state into st from phones where hash = p_phone;
  if st = 'blocked' and not adm then pl := 'closed'; end if;
  return jsonb_build_object('plan', pl, 'uid', u, 'admin', adm, 'at', now());
end $$;
revoke all on function public.phone_checkin(text, text) from public, anon;
grant execute on function public.phone_checkin(text, text) to authenticated;

-- إغلاق الحساب يحظر هواتفه، وفتحه يرفع الحظر الذي سبّبه (إلا إن كان على الهاتف حساب مغلق آخر)
create or replace function public._plan_phones()
returns trigger language plpgsql security definer set search_path = public
as $$
declare u uuid := coalesce(new.user_id, old.user_id); shut boolean := tg_op <> 'DELETE' and new.plan = 'closed';
begin
  if shut then
    update phones p set state = 'blocked', blocked_by = u
     where p.state = '' and exists (select 1 from phone_accounts a where a.phone = p.hash and a.user_id = u)
       and not public._phone_guarded(p.hash);
  else
    update phones p set blocked_by = o.user_id, state = case when o.user_id is null then '' else 'blocked' end
      from (select f.hash, (select a.user_id from phone_accounts a join account_plans c on c.user_id = a.user_id and c.plan = 'closed'
                             where a.phone = f.hash and a.user_id <> u limit 1) as user_id
              from phones f where f.state = 'blocked' and f.blocked_by = u) o
     where p.hash = o.hash;
  end if;
  return null;
end $$;
revoke all on function public._plan_phones() from public, anon, authenticated;
drop trigger if exists plan_phones on public.account_plans;
create trigger plan_phones after insert or update or delete on public.account_plans for each row execute function public._plan_phones();

-- لوحة الإدارة: الهواتف المحظورة أو التي عليها أكثر من حساب، وتنبيه الشبكة (حساب مفتوح على عنوان حساب مغلق، آخر 30 يومًا)
create or replace function public.admin_phones()
returns jsonb language plpgsql stable security definer set search_path = public, auth
as $$
declare ph jsonb; nets jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select coalesce(jsonb_agg(x order by x->>'last_seen' desc), '[]'::jsonb) into ph from (
    select jsonb_build_object('hash', p.hash, 'state', p.state, 'model', p.model, 'first_seen', p.first_seen, 'last_seen', p.last_seen,
             'by', (select email from auth.users where id = p.blocked_by),
             'accounts', (select jsonb_agg(jsonb_build_object('email', u.email, 'plan', public._plan_of(u.id), 'seen', a.last_seen) order by a.first_seen)
                            from phone_accounts a join auth.users u on u.id = a.user_id where a.phone = p.hash)) x
      from phones p
     where p.state <> '' or (select count(*) from phone_accounts a where a.phone = p.hash) > 1
     order by p.last_seen desc limit 300) s;
  select coalesce(jsonb_agg(x), '[]'::jsonb) into nets from (
    select jsonb_build_object('email', uo.email, 'closed', uc.email, 'seen', max(o.last_seen)) x
      from account_plans ap
      join phone_accounts c on c.user_id = ap.user_id and c.last_ip is not null and c.ip_at > now() - interval '30 days'
      join phone_accounts o on o.last_ip = c.last_ip and o.user_id <> c.user_id and o.phone <> c.phone and o.ip_at > now() - interval '30 days'
      join auth.users uo on uo.id = o.user_id
      join auth.users uc on uc.id = c.user_id
     where ap.plan = 'closed' and public._plan_of(o.user_id) <> 'closed' and not exists (select 1 from admins m where m.user_id = o.user_id)
     group by uo.email, uc.email order by max(o.last_seen) desc limit 100) s;
  return jsonb_build_object('phones', ph, 'nets', nets);
end $$;
revoke all on function public.admin_phones() from public, anon;
grant execute on function public.admin_phones() to authenticated;

create or replace function public.admin_phone_set(p_phone text, p_state text)
returns jsonb language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_state not in ('blocked', 'allowed') then raise exception 'bad state'; end if;
  update phones set state = p_state, blocked_by = null where hash = p_phone;
  if not found then raise exception 'no such phone'; end if;
  insert into ledger_admin (admin_id, action, detail) values (auth.uid(), 'phone', jsonb_build_object('phone', left(p_phone, 8), 'state', p_state));
  return jsonb_build_object('ok', true, 'state', p_state);
end $$;
revoke all on function public.admin_phone_set(text, text) from public, anon;
grant execute on function public.admin_phone_set(text, text) to authenticated;
