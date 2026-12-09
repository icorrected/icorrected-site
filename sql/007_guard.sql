-- iCorrected 007: الحارس = سجل أحداث أمنية + قواعد تُفحص كل 5 دقائق + إنذارات + زر طوارئ + تجميد حساب.
-- يُشغَّل مرة واحدة في Supabase > SQL Editor، بعد 006. إعادة تشغيله آمنة.
-- السجل أرقام ورموز فقط (نوع الحدث، الأستاذ، المبالغ). لا صور ولا نصوص أوراق ولا أسماء تلاميذ.

-- 0) إعدادات الحارس (يعدّلها المالك من صفحة «الحارس»)
insert into public.settings (key, value) values
  ('guard', '{"paused":false,"pause_note":"","user_usd_hour":1,"global_pct":80,"rejects_10min":30,
              "auth_bad_10min":60,"topup_hours":24,"big_grant_cc":200,"keep_days":90}')
on conflict (key) do nothing;

-- 1) سجل الأحداث الأمنية: يكتبه الوسيط (عبر sec_log) والقاعدة نفسها، ولا يقرؤه إلا المدير عبر دواله.
create table if not exists public.security_events (
  id         bigint generated always as identity primary key,
  kind       text not null,
  level      text not null default 'info' check (level in ('info', 'warn', 'bad')),
  user_id    uuid references auth.users(id) on delete set null,
  ip         text,
  detail     jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists security_events_time on public.security_events (created_at desc);
create index if not exists security_events_kind on public.security_events (kind, created_at desc);
create index if not exists security_events_user on public.security_events (user_id, created_at desc);

-- 2) الإنذارات: إنذار واحد مفتوح لكل (قاعدة، موضوع) حتى يغلقه المدير. الموضوع يحمل الساعة أو اليوم،
--    فإن أغلقته لا يعود الإنذار نفسه كل 5 دقائق، ويُفتح من جديد فقط إن تكرر الخطر في ساعة/يوم آخر.
create table if not exists public.guard_alerts (
  id        bigint generated always as identity primary key,
  rule      text not null,
  subject   text not null default '',
  level     text not null check (level in ('info', 'warn', 'bad')),
  title     text not null,
  detail    jsonb not null default '{}'::jsonb,
  user_id   uuid references auth.users(id) on delete set null,
  hits      int not null default 1,
  opened_at timestamptz not null default now(),
  seen_at   timestamptz not null default now(),
  closed_at timestamptz,
  closed_by uuid,
  note      text
);
create unique index if not exists guard_alerts_one on public.guard_alerts (rule, subject);
create index if not exists guard_alerts_open on public.guard_alerts (closed_at, opened_at desc);

-- 3) الحسابات المجمّدة: الوسيط يرفض طلبات تصحيحها حتى يرفع المالك التجميد.
create table if not exists public.frozen_users (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  note       text,
  created_at timestamptz not null default now(),
  created_by uuid
);

alter table public.security_events enable row level security;
alter table public.guard_alerts enable row level security;
alter table public.frozen_users enable row level security;
revoke all on public.security_events, public.guard_alerts, public.frozen_users from anon, authenticated;

-- 4) كتابة حدث. للوسيط (service_role) وللدوال الداخلية فقط.
create or replace function public.sec_log(p_kind text, p_level text, p_user uuid, p_ip text, p_detail jsonb)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if p_kind is null or p_kind !~ '^[a-z_:]{2,40}$' then return; end if;
  insert into security_events (kind, level, user_id, ip, detail)
  values (p_kind, case when p_level in ('info', 'warn', 'bad') then p_level else 'info' end, p_user, left(p_ip, 64),
          case when p_detail is null or length(p_detail::text) > 2000 then '{}'::jsonb else p_detail end);
end $$;
revoke all on function public.sec_log(text, text, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.sec_log(text, text, uuid, text, jsonb) to service_role;

-- فتح إنذار أو تحديثه (داخلية)
create or replace function public._alert(p_rule text, p_subject text, p_level text, p_title text, p_detail jsonb, p_user uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  insert into guard_alerts (rule, subject, level, title, detail, user_id)
  values (p_rule, coalesce(p_subject, ''), p_level, p_title, coalesce(p_detail, '{}'::jsonb), p_user)
  on conflict (rule, subject) do update
    set seen_at = now(),
        hits = guard_alerts.hits + 1,
        title = excluded.title,
        detail = excluded.detail,
        level = case when guard_alerts.level = 'bad' or excluded.level = 'bad' then 'bad'
                     when guard_alerts.level = 'warn' or excluded.level = 'warn' then 'warn' else 'info' end
    where guard_alerts.closed_at is null;          -- إنذار أغلقه المدير لا يُفتح من جديد بالموضوع نفسه
end $$;
revoke all on function public._alert(text, text, text, text, jsonb, uuid) from public, anon, authenticated;

-- 5) البوابة قبل كل طلب: كما في 002، مع زر الطوارئ والحساب المجمّد أولًا.
create or replace function public.proxy_gate(p_user uuid)
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare
  lim jsonb; gd jsonb; bal numeric; n int; uday numeric; gday numeric;
begin
  select value into gd from settings where key = 'guard';
  select balance into bal from wallets where user_id = p_user;
  bal := coalesce(bal, 0);
  if coalesce((gd->>'paused')::boolean, false) then
    return jsonb_build_object('ok', false, 'reason', 'paused', 'balance', bal);
  end if;
  if exists (select 1 from frozen_users where user_id = p_user) then
    return jsonb_build_object('ok', false, 'reason', 'frozen', 'balance', bal);
  end if;
  select value into lim from settings where key = 'limits';
  lim := coalesce(lim, '{}'::jsonb);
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
revoke all on function public.proxy_gate(uuid) from public, anon, authenticated;
grant execute on function public.proxy_gate(uuid) to service_role;

-- 6) منحة التسجيل الموقوفة أو المرفوضة تُسجَّل حدثًا (بلا تعديل دالة device_checkin)
create or replace function public._sec_claim()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if new.reason is not null then
    perform sec_log('grant_' || new.reason, 'warn', new.user_id, new.ip, jsonb_build_object('device', left(new.device, 8)));
  end if;
  return new;
end $$;
revoke all on function public._sec_claim() from public, anon, authenticated;
drop trigger if exists sec_claim on public.grant_claims;
create trigger sec_claim after insert on public.grant_claims for each row execute function public._sec_claim();

-- 7) الفحص: كل 5 دقائق (pg_cron)، وعند فتح صفحة «الحارس».
create or replace function public.guard_scan()
returns int
language plpgsql security definer
set search_path = public, auth
as $$
declare
  g jsonb; lim jsonb; an jsonb; r record; n int := 0; v numeric; cap numeric; pct numeric; t timestamptz;
  hb text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24');
  db text := to_char(now() at time zone 'utc', 'YYYY-MM-DD');
begin
  select value into g from settings where key = 'guard';      g := coalesce(g, '{}'::jsonb);
  select value into lim from settings where key = 'limits';   lim := coalesce(lim, '{}'::jsonb);

  -- أ) أستاذ صرف في ساعة أكثر من الحد: خطأ في البرنامج أو حساب مسروق
  for r in select u.user_id, sum(u.cost_usd) usd, count(*) calls from usage u
            where u.created_at > now() - interval '1 hour' group by u.user_id
           having sum(u.cost_usd) >= coalesce((g->>'user_usd_hour')::numeric, 1) loop
    perform _alert('user_hour', r.user_id || ':' || hb, 'warn', 'استهلاك غير عادي في ساعة واحدة',
      jsonb_build_object('msg', '$' || round(r.usd, 2) || ' في آخر ساعة · ' || r.calls || ' طلب'), r.user_id);
    n := n + 1;
  end loop;

  -- ب) الإنفاق العام اليوم مقابل السقف
  select coalesce(sum(cost_usd), 0) into v from usage where created_at >= date_trunc('day', now());
  cap := coalesce((lim->>'global_usd_per_day')::numeric, 5);
  pct := case when cap > 0 then 100 * v / cap else 0 end;
  if pct >= 100 then
    perform _alert('global_cap', db, 'bad', 'بلغ الإنفاق اليومي السقف العام: التصحيح متوقف عند كل الأساتذة حتى بداية اليوم الجديد',
      jsonb_build_object('msg', '$' || round(v, 2) || ' من $' || cap || '. ارفع السقف من «الإعدادات والحدود» إن كان الاستهلاك طبيعيًا.'), null);
    n := n + 1;
  elsif pct >= coalesce((g->>'global_pct')::numeric, 80) then
    perform _alert('global_near', db, 'warn', 'الإنفاق اليومي قارب السقف العام',
      jsonb_build_object('msg', '$' || round(v, 2) || ' من $' || cap || ' (' || round(pct) || '%)'), null);
    n := n + 1;
  end if;

  -- ج) رفض متكرر لأستاذ في 10 دقائق: برنامج معدَّل أو حلقة خاطئة
  for r in select e.user_id, count(*) c from security_events e
            where e.created_at > now() - interval '10 minutes' and e.user_id is not null
              and e.kind in ('gate:rate', 'gate:user_day', 'gate:frozen', 'bad_request')
            group by e.user_id having count(*) >= coalesce((g->>'rejects_10min')::int, 30) loop
    perform _alert('rejects', r.user_id || ':' || hb, 'warn', 'طلبات مرفوضة كثيرة من حساب واحد',
      jsonb_build_object('msg', r.c || ' رفض في آخر 10 دقائق'), r.user_id);
    n := n + 1;
  end loop;

  -- د) رموز دخول غير صالحة كثيرة: محاولة تخمين أو برنامج قديم
  select count(*) into v from security_events where kind = 'auth_bad' and created_at > now() - interval '10 minutes';
  if v >= coalesce((g->>'auth_bad_10min')::int, 60) then
    perform _alert('auth_flood', hb, 'warn', 'محاولات دخول بالوسيط برموز غير صالحة',
      jsonb_build_object('msg', v || ' محاولة في آخر 10 دقائق'), null);
    n := n + 1;
  end if;

  -- هـ) أعطال تمس المال أو الخدمة كلها
  for r in select e.kind, count(*) c, max(e.created_at) last from security_events e
            where e.created_at > now() - interval '10 minutes' and e.kind in ('anthropic_key', 'charge_fail', 'gate_error')
            group by e.kind loop
    perform _alert(r.kind, hb, 'bad',
      case r.kind when 'anthropic_key' then 'Anthropic رفضت مفتاحنا أو رصيدنا: التصحيح متوقف'
                  when 'charge_fail' then 'طلبات نجحت ولم يُخصم ثمنها'
                  else 'تعذّر على الوسيط فحص الرصيد والحدود' end,
      jsonb_build_object('msg', r.c || ' مرة في آخر 10 دقائق'), null);
    n := n + 1;
  end loop;

  -- و) رصيد Anthropic المقدَّر تحت حد التنبيه
  select value into an from settings where key = 'anthropic';
  t := nullif(an->>'as_of', '')::timestamptz;
  if t is not null then
    select coalesce((an->>'balance_usd')::numeric, 0) - coalesce(sum(cost_usd), 0) into v from usage where created_at >= t;
    if v <= coalesce((an->>'warn_usd')::numeric, 5) then
      perform _alert('anthropic_low', t::text, 'bad', 'رصيد Anthropic قارب النفاد',
        jsonb_build_object('msg', 'المتبقي المقدَّر $' || round(v, 2) || '. اشحن حساب Anthropic ثم أعد ضبط الرصيد في «نظرة عامة».'), null);
      n := n + 1;
    end if;
  end if;

  -- ز) طلبات شحن ومنح تنتظر قرارك منذ مدة
  select count(*) into v from topups where status = 'pending'
     and created_at < now() - make_interval(hours => coalesce((g->>'topup_hours')::int, 24));
  if v > 0 then
    perform _alert('topup_old', db, 'warn', v || ' طلب شحن ينتظر التحقق منذ أكثر من ' || coalesce((g->>'topup_hours')::int, 24) || ' ساعة',
      jsonb_build_object('msg', 'الأستاذ ينتظر رصيده. راجعها في «طلبات الشحن».', 'go', 'topups'), null);
    n := n + 1;
  end if;
  select count(*) into v from grant_claims where status = 'held' and created_at < now() - interval '24 hours';
  if v > 0 then
    perform _alert('claims_old', db, 'info', v || ' منحة تسجيل تنتظر قرارك منذ أكثر من يوم',
      jsonb_build_object('msg', 'راجعها في «الأجهزة والحسابات».', 'go', 'devices'), null);
    n := n + 1;
  end if;

  -- ح) منح أو سحب كبير من لوحة الإدارة (كل منح يُراجع، حتى من المالك)
  for r in select a.id, a.admin_id, a.detail from ledger_admin a
            where a.action = 'grant' and a.created_at > now() - interval '1 day'
              and abs(coalesce((a.detail->>'cc')::numeric, 0)) >= coalesce((g->>'big_grant_cc')::numeric, 200) loop
    perform _alert('big_grant', r.id::text, 'warn', 'منح أو سحب كبير من لوحة الإدارة',
      jsonb_build_object('msg', (r.detail->>'cc') || ' CC · ' || coalesce(r.detail->>'email', '') || ' · بواسطة ' ||
        coalesce((select email from auth.users where id = r.admin_id), '?')), null);
    n := n + 1;
  end loop;

  -- تنظيف: أحداث وإنذارات مغلقة أقدم من مدة الحفظ
  delete from security_events where created_at < now() - make_interval(days => greatest(coalesce((g->>'keep_days')::int, 90), 7));
  delete from guard_alerts where closed_at < now() - make_interval(days => greatest(coalesce((g->>'keep_days')::int, 90), 7));

  insert into settings (key, value, updated_at) values ('guard_scan', jsonb_build_object('at', now(), 'found', n), now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
  return n;
end $$;
revoke all on function public.guard_scan() from public, anon, authenticated;

-- 8) دوال صفحة «الحارس»
create or replace function public._admin_role()
returns text
language sql stable security definer
set search_path = public
as $$ select role from admins where user_id = auth.uid() $$;
revoke all on function public._admin_role() from public, anon, authenticated;

-- الحالة كلها في طلب واحد (وتفحص أولًا، فالصفحة دقيقة حتى بلا pg_cron)
create or replace function public.admin_guard()
returns jsonb
language plpgsql security definer
set search_path = public, auth
as $$
declare g jsonb; sc jsonb; cron_on boolean := false; res jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform guard_scan();
  select value into g from settings where key = 'guard';
  select value into sc from settings where key = 'guard_scan';
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin
      execute 'select exists (select 1 from cron.job where jobname = ''ic-guard'' and active)' into cron_on;
    exception when others then cron_on := false;
    end;
  end if;
  select jsonb_build_object(
    'role', _admin_role(),
    'settings', coalesce(g, '{}'::jsonb),
    'scan_at', sc->>'at',
    'cron', cron_on,
    'open', coalesce((select jsonb_agg(x order by x.rank, x.opened_at desc) from (
        select a.id, a.rule, a.level, a.title, a.detail, a.hits, a.opened_at, a.seen_at, u.email,
               case a.level when 'bad' then 0 when 'warn' then 1 else 2 end rank
          from guard_alerts a left join auth.users u on u.id = a.user_id
         where a.closed_at is null) x), '[]'::jsonb),
    'closed', coalesce((select jsonb_agg(x order by x.closed_at desc) from (
        select a.id, a.level, a.title, a.detail, a.closed_at, a.note, u.email, c.email closed_by
          from guard_alerts a left join auth.users u on u.id = a.user_id left join auth.users c on c.id = a.closed_by
         where a.closed_at is not null order by a.closed_at desc limit 10) x), '[]'::jsonb),
    'day', (select jsonb_build_object('info', count(*) filter (where level = 'info'), 'warn', count(*) filter (where level = 'warn'),
                                      'bad', count(*) filter (where level = 'bad'))
              from security_events where created_at > now() - interval '24 hours'),
    'kinds', coalesce((select jsonb_agg(jsonb_build_object('kind', kind, 'c', c) order by c desc) from (
        select kind, count(*) c from security_events where created_at > now() - interval '7 days' group by kind) k), '[]'::jsonb),
    'frozen', coalesce((select jsonb_agg(jsonb_build_object('email', u.email, 'note', f.note, 'at', f.created_at) order by f.created_at desc)
        from frozen_users f join auth.users u on u.id = f.user_id), '[]'::jsonb)
  ) into res;
  return res;
end $$;
revoke all on function public.admin_guard() from public, anon;
grant execute on function public.admin_guard() to authenticated;

create or replace function public.admin_guard_events(p_level text default null, p_kind text default null, p_email text default null, p_limit int default 200)
returns table (id bigint, kind text, level text, email text, ip text, detail jsonb, created_at timestamptz)
language plpgsql stable security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select e.id, e.kind, e.level, u.email::text, e.ip, e.detail, e.created_at
      from security_events e left join auth.users u on u.id = e.user_id
     where (p_level is null or p_level = '' or e.level = p_level or (p_level = 'warn' and e.level = 'bad'))
       and (p_kind is null or p_kind = '' or e.kind like p_kind || '%')
       and (p_email is null or p_email = '' or lower(u.email) like '%' || lower(trim(p_email)) || '%')
     order by e.created_at desc
     limit least(greatest(coalesce(p_limit, 200), 1), 500);
end $$;
revoke all on function public.admin_guard_events(text, text, text, int) from public, anon;
grant execute on function public.admin_guard_events(text, text, text, int) to authenticated;

-- إغلاق إنذار (كل مدير)، بملاحظة تبقى في السجل
create or replace function public.admin_alert_close(p_id bigint, p_note text default null)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  update guard_alerts set closed_at = now(), closed_by = auth.uid(), note = left(nullif(trim(p_note), ''), 300)
   where id = p_id and closed_at is null;
  if not found then raise exception 'not pending'; end if;
  insert into ledger_admin (admin_id, action, detail) values (auth.uid(), 'guard:close', jsonb_build_object('id', p_id, 'note', p_note));
end $$;
revoke all on function public.admin_alert_close(bigint, text) from public, anon;
grant execute on function public.admin_alert_close(bigint, text) to authenticated;

-- زر الطوارئ: يوقف التصحيح عند كل الأساتذة أو يعيده (المالك وحده)
create or replace function public.admin_guard_pause(p_on boolean, p_note text default null)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare g jsonb;
begin
  if coalesce(_admin_role(), '') <> 'owner' then raise exception 'forbidden' using errcode = '42501'; end if;
  select value into g from settings where key = 'guard';
  g := coalesce(g, '{}'::jsonb) || jsonb_build_object('paused', coalesce(p_on, false), 'pause_note', left(coalesce(trim(p_note), ''), 200),
                                                      'paused_at', case when p_on then now() end, 'paused_by', auth.uid());
  insert into settings (key, value, updated_at, updated_by) values ('guard', g, now(), auth.uid())
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
  insert into ledger_admin (admin_id, action, detail) values (auth.uid(), case when p_on then 'guard:pause' else 'guard:resume' end, jsonb_build_object('note', p_note));
  perform sec_log(case when p_on then 'admin:pause' else 'admin:resume' end, case when p_on then 'bad' else 'info' end, auth.uid(), null,
                  jsonb_build_object('note', left(coalesce(p_note, ''), 200)));
  return g;
end $$;
revoke all on function public.admin_guard_pause(boolean, text) from public, anon;
grant execute on function public.admin_guard_pause(boolean, text) to authenticated;

-- تجميد حساب واحد أو رفع تجميده (المالك وحده). الحساب يبقى، ورصيده يبقى، فقط التصحيح يُرفض.
create or replace function public.admin_freeze(p_email text, p_on boolean, p_note text default null)
returns void
language plpgsql security definer
set search_path = public, auth
as $$
declare uid uuid;
begin
  if coalesce(_admin_role(), '') <> 'owner' then raise exception 'forbidden' using errcode = '42501'; end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email));
  if uid is null then raise exception 'no such user'; end if;
  if p_on then
    insert into frozen_users (user_id, note, created_by) values (uid, left(nullif(trim(p_note), ''), 200), auth.uid())
    on conflict (user_id) do update set note = excluded.note, created_at = now(), created_by = auth.uid();
  else
    delete from frozen_users where user_id = uid;
  end if;
  insert into ledger_admin (admin_id, action, detail) values (auth.uid(), case when p_on then 'guard:freeze' else 'guard:unfreeze' end,
                                                             jsonb_build_object('email', p_email, 'note', p_note));
  perform sec_log(case when p_on then 'admin:freeze' else 'admin:unfreeze' end, 'warn', uid, null, jsonb_build_object('note', left(coalesce(p_note, ''), 200)));
end $$;
revoke all on function public.admin_freeze(text, boolean, text) from public, anon;
grant execute on function public.admin_freeze(text, boolean, text) to authenticated;

-- حدود القواعد (المالك وحده). لا يمس زر الطوارئ.
create or replace function public.admin_guard_set(p_value jsonb)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare g jsonb; k text; x numeric;
begin
  if coalesce(_admin_role(), '') <> 'owner' then raise exception 'forbidden' using errcode = '42501'; end if;
  select value into g from settings where key = 'guard';
  g := coalesce(g, '{}'::jsonb);
  foreach k in array array['user_usd_hour', 'global_pct', 'rejects_10min', 'auth_bad_10min', 'topup_hours', 'big_grant_cc', 'keep_days'] loop
    if p_value ? k then
      x := (p_value->>k)::numeric;
      if x is null or x <= 0 or x > 100000 then raise exception 'bad setting'; end if;
      g := g || jsonb_build_object(k, x);
    end if;
  end loop;
  update settings set value = g, updated_at = now(), updated_by = auth.uid() where key = 'guard';
  insert into ledger_admin (admin_id, action, detail) values (auth.uid(), 'setting:guard', p_value);
  return g;
end $$;
revoke all on function public.admin_guard_set(jsonb) from public, anon;
grant execute on function public.admin_guard_set(jsonb) to authenticated;

-- 9) الفحص التلقائي كل 5 دقائق. إن ظهر خطأ هنا: Database > Extensions > فعّل pg_cron، ثم أعد تشغيل هذا الجزء.
do $$
begin
  begin
    create extension if not exists pg_cron;
  exception when others then
    raise notice 'pg_cron غير متاح: %', sqlerrm;
  end;
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $c$ select cron.schedule('ic-guard', '*/5 * * * *', 'select public.guard_scan()') $c$;
  end if;
end $$;

-- تحقق: يجب أن يظهر صف ic-guard (إن فُعّل pg_cron)، وأول فحص
select public.guard_scan() as found_now;
