-- iCorrected 020: تفعيل حساب التلميذ (رمز البريد + رمز مسار + تاريخ الازدياد)، موافقة الأستاذ على النقط،
-- دروس كل قسم، تتبع التلاميذ، وإلغاء التفعيل / الإيقاف. يُشغَّل في Supabase > SQL Editor بعد 013 و019. إعادة تشغيله آمنة.
-- لا تصل أسماء لوائح الأستاذ: الاسم الظاهر هو ما كتبه التلميذ عند فتح حسابه.

-- ============================ الجداول ============================
alter table public.ss_accounts
  add column if not exists state text not null default 'new',        -- new | active | suspended
  add column if not exists mh text,
  add column if not exists dh text,
  add column if not exists level text,
  add column if not exists cls text,
  add column if not exists activated_at timestamptz,
  add column if not exists reset_at timestamptz,
  add column if not exists pw0 text;                                 -- بصمة كلمة السر القديمة: يجب أن تتغير بعد إلغاء التفعيل
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'ss_accounts_state') then
    alter table public.ss_accounts add constraint ss_accounts_state check (state in ('new', 'active', 'suspended'));
  end if;
end $$;
create unique index if not exists ss_accounts_mh on public.ss_accounts (mh) where mh is not null;   -- رمز مسار واحد = حساب واحد

-- s_ok: التلميذ أكّد أن هذا أستاذه. t_ok: الأستاذ وافق على ظهور النقط. no: رقم التلميذ في لائحة الأستاذ (بلا اسم)
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'ss_students' and column_name = 's_ok') then
    alter table public.ss_students add column s_ok boolean, add column t_ok timestamptz;
    update public.ss_students set s_ok = true, t_ok = now() where student_user is not null;   -- رُبطوا من قبل برمز سلّمه الأستاذ
  end if;
end $$;
alter table public.ss_students add column if not exists no int;

create table if not exists public.ss_class_lv (
  teacher_id uuid not null references auth.users(id) on delete cascade,
  cls        text not null,
  lv         text not null check (lv in ('1AC', '2AC', '3AC', 'all')),
  updated_at timestamptz not null default now(),
  primary key (teacher_id, cls)
);
create table if not exists public.ss_visits (
  id      bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  start   timestamptz not null default now(),
  last    timestamptz not null default now(),
  sec     int not null default 0,
  app     boolean not null default false
);
create index if not exists ss_visits_user on public.ss_visits (user_id, start desc);
create table if not exists public.ss_lesson_log (
  id      bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson  text not null,
  step    text not null,
  score   smallint,
  at      timestamptz not null default now()
);
create index if not exists ss_lesson_log_user on public.ss_lesson_log (user_id, at desc);
create table if not exists public.ss_log (
  id      bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete cascade,
  by_id   uuid,
  who     text not null,
  act     text not null,
  reason  text,
  cls     text,
  at      timestamptz not null default now()
);
create index if not exists ss_log_at on public.ss_log (at desc);
do $$ declare t text; begin
  foreach t in array array['ss_class_lv', 'ss_visits', 'ss_lesson_log', 'ss_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ============================ دوال داخلية ============================
create or replace function public._ss_active(p uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from ss_accounts where user_id = p and state = 'active') $$;

-- هل دخلت هذه الجلسة برمز البريد (بعد آخر إلغاء تفعيل)؟ Supabase يكتب طريقة الدخول ووقتها في amr
create or replace function public._ss_otp(p_after timestamptz)
returns boolean language plpgsql stable set search_path = public
as $$
declare a jsonb;
begin
  a := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb->'amr', '[]'::jsonb);
  if jsonb_typeof(a) <> 'array' then return false; end if;
  return exists (select 1 from jsonb_array_elements(a) x where jsonb_typeof(x) = 'object' and x->>'method' in ('otp', 'recovery', 'magiclink', 'email/signup')
                 and to_timestamp((x->>'timestamp')::double precision) >= coalesce(p_after, '-infinity'::timestamptz));
end $$;

create or replace function public._ss_autolink(p uuid)
returns void language sql security definer set search_path = public
as $$
  update ss_students s set student_user = a.user_id, linked_at = now(), s_ok = null, t_ok = null
  from ss_accounts a
  where a.user_id = p and a.state = 'active' and a.mh is not null and s.mh = a.mh and s.student_user is null and (s.dh is null or s.dh = a.dh);
$$;

-- إرجاع حساب إلى «غير مفعّل»: يُفك الربط، ويتحرر رمز مسار، وتُغلق الجلسات، ويُطلب رمز وكلمة سر جديدان. تقدم الدروس يبقى
create or replace function public._ss_reset(p uuid, p_state text)
returns void language plpgsql security definer set search_path = public, auth
as $$
begin
  update ss_students set student_user = null, linked_at = null, s_ok = null, t_ok = null where student_user = p;
  update ss_accounts set state = p_state, mh = null, dh = null, reset_at = now(),
    pw0 = (select md5(coalesce(u.encrypted_password, '')) from auth.users u where u.id = p) where user_id = p;
  begin delete from auth.sessions where user_id = p; exception when others then null; end;
end $$;

create or replace function public._ss_lv(p_teacher uuid, p_cls text)
returns text language sql stable security definer set search_path = public
as $$ select coalesce((select lv from ss_class_lv where teacher_id = p_teacher and cls = p_cls), substring(p_cls from '^\s*([123])\s*[Aa]') || 'AC') $$;

create or replace function public._ss_name(p uuid)
returns text language sql stable security definer set search_path = public, auth
as $$ select left(coalesce(nullif(trim(raw_user_meta_data->>'full_name'), ''), split_part(email, '@', 1)), 80) from auth.users where id = p $$;

do $$ declare f text; begin
  foreach f in array array['_ss_active(uuid)', '_ss_otp(timestamptz)', '_ss_autolink(uuid)', '_ss_reset(uuid, text)', '_ss_lv(uuid, text)', '_ss_name(uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
  end loop;
end $$;

-- ============================ التلميذ ============================

-- مفتاح التفعيل. الجلسة يجب أن تكون مفتوحة برمز البريد. الرفض نتيجة {ok:false, err} كي تبقى المحاولة محفوظة
create or replace function public.ss_activate(p_massar text, p_dob date, p_level text, p_cls text default null)
returns jsonb
language plpgsql security definer
set search_path = public, auth
as $$
declare u uuid := auth.uid(); a ss_accounts; m text; vmh text; vdh text; nf int;
begin
  if u is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if not public._ss_on() then raise exception 'ss off'; end if;
  if exists (select 1 from admins where user_id = u) then raise exception 'admin account'; end if;
  insert into ss_accounts (user_id) values (u) on conflict do nothing;
  select * into a from ss_accounts where user_id = u for update;
  if a.state = 'suspended' then return jsonb_build_object('ok', false, 'err', 'suspended'); end if;
  if a.state = 'active' then return jsonb_build_object('ok', true); end if;
  if not public._ss_otp(a.reset_at) then return jsonb_build_object('ok', false, 'err', 'code'); end if;
  if a.pw0 is not null and a.pw0 = (select md5(coalesce(encrypted_password, '')) from auth.users where id = u) then return jsonb_build_object('ok', false, 'err', 'password'); end if;
  m := public._ss_norm(p_massar);
  if m !~ '^[A-Z]{1,2}[0-9]{7,10}$' then return jsonb_build_object('ok', false, 'err', 'massar'); end if;
  if p_dob is null or p_dob > current_date - 1800 or p_dob < current_date - 15000 then return jsonb_build_object('ok', false, 'err', 'dob'); end if;
  if p_level is null or p_level not in ('1AC', '2AC', '3AC') then return jsonb_build_object('ok', false, 'err', 'level'); end if;
  select count(*) into nf from ss_link_fail where user_id = u and at > now() - interval '15 minutes';
  if nf >= 5 then return jsonb_build_object('ok', false, 'err', 'locked'); end if;
  vmh := public._ss_h('icss1|' || m); vdh := public._ss_h('icss1|' || m || '|' || to_char(p_dob, 'YYYY-MM-DD'));
  select count(*) into nf from ss_link_fail f where f.mh = vmh and f.at > now() - interval '1 day';
  if nf >= 10 then return jsonb_build_object('ok', false, 'err', 'locked'); end if;
  -- رمز مسار معروف عند أستاذ بتاريخ ازدياد آخر، ولا أستاذ يوافقه: خطأ
  if exists (select 1 from ss_students s where s.mh = vmh and s.dh is not null and s.dh <> vdh)
     and not exists (select 1 from ss_students s where s.mh = vmh and (s.dh is null or s.dh = vdh)) then
    insert into ss_link_fail (user_id, mh) values (u, vmh);
    return jsonb_build_object('ok', false, 'err', 'no match');
  end if;
  if exists (select 1 from ss_accounts x where x.mh = vmh and x.user_id <> u) or exists (select 1 from ss_students s where s.mh = vmh and s.student_user is not null and s.student_user <> u) then
    insert into ss_link_fail (user_id, mh) values (u, vmh);
    return jsonb_build_object('ok', false, 'err', 'taken');
  end if;
  begin
    update ss_accounts set state = 'active', mh = vmh, dh = vdh, level = p_level, cls = nullif(left(trim(coalesce(p_cls, '')), 20), ''), activated_at = now(), pw0 = null where user_id = u;
  exception when unique_violation then return jsonb_build_object('ok', false, 'err', 'taken'); end;
  perform public._ss_autolink(u);
  insert into ss_log (user_id, by_id, who, act) values (u, u, 'self', 'activate');
  return jsonb_build_object('ok', true);
end $$;

-- «هل هذا أستاذك؟» جواب التلميذ. دونه لا يرى الأستاذ شيئًا من حسابه
create or replace function public.ss_confirm(p_teacher uuid, p_yes boolean)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public._ss_active(auth.uid()) then raise exception 'inactive' using errcode = '42501'; end if;
  update ss_students set s_ok = coalesce(p_yes, false), t_ok = null where student_user = auth.uid() and teacher_id = p_teacher and s_ok is null;
end $$;

create or replace function public.ss_level(p_level text)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public._ss_active(auth.uid()) then raise exception 'inactive' using errcode = '42501'; end if;
  if p_level is null or p_level not in ('1AC', '2AC', '3AC') then raise exception 'bad level'; end if;
  update ss_accounts set level = p_level where user_id = auth.uid();
end $$;

-- نبضة كل دقيقة ما دامت الصفحة ظاهرة. أكثر من 10 دقائق انقطاع = زيارة جديدة. يُحذف ما مضى عليه عام
create or replace function public.ss_ping(p_app boolean default false)
returns void
language plpgsql security definer
set search_path = public
as $$
declare u uuid := auth.uid(); v ss_visits;
begin
  if u is null or not public._ss_active(u) then return; end if;
  select * into v from ss_visits where user_id = u order by start desc limit 1 for update;
  if v.id is not null and v.last > now() - interval '10 minutes' then
    update ss_visits set sec = sec + least(75, greatest(0, extract(epoch from now() - v.last)::int)), last = now() where id = v.id;
  else
    insert into ss_visits (user_id, app) values (u, coalesce(p_app, false));
    delete from ss_visits where start < now() - interval '1 year';
    delete from ss_lesson_log where user_id = u and at < now() - interval '1 year';
  end if;
end $$;

create or replace function public.ss_me()
returns jsonb
language plpgsql stable security definer
set search_path = public, auth
as $$
declare u uuid := auth.uid(); res jsonb; a ss_accounts; adm boolean; st text; lvs text[];
begin
  if u is null then raise exception 'forbidden' using errcode = '42501'; end if;
  adm := exists (select 1 from admins where user_id = u);
  select * into a from ss_accounts where user_id = u;
  st := case when adm then 'active' else coalesce(a.state, 'new') end;
  if st <> 'active' then
    return jsonb_build_object('on', public._ss_on(), 'state', st, 'reset', a.reset_at is not null, 'code_ok', public._ss_otp(a.reset_at),
      'pw', a.pw0 is not null and a.pw0 = (select md5(coalesce(encrypted_password, '')) from auth.users where id = u),
      'linked', false, 'classes', '[]'::jsonb, 'exams', '[]'::jsonb, 'streak', 0, 'today', 0);
  end if;
  select array_agg(distinct public._ss_lv(s.teacher_id, s.cls)) filter (where public._ss_lv(s.teacher_id, s.cls) is not null) into lvs
    from ss_students s where s.student_user = u and s.s_ok;
  select jsonb_build_object(
    'on', public._ss_on(), 'state', 'active', 'level', a.level, 'own_cls', a.cls,
    'levels', coalesce(to_jsonb(lvs), '[]'::jsonb), 'all', adm or 'all' = any(coalesce(lvs, '{}')),
    'linked', exists (select 1 from ss_students where student_user = u and s_ok),
    'waiting', exists (select 1 from ss_students where student_user = u and s_ok and t_ok is null),
    'ask', coalesce((select jsonb_agg(jsonb_build_object('t', s.teacher_id, 'name', public._ss_name(s.teacher_id), 'cls', s.cls)) from ss_students s where s.student_user = u and s.s_ok is null), '[]'::jsonb),
    'classes', coalesce((select jsonb_agg(jsonb_build_object('cls', s.cls, 'year', s.year, 'ok', s.t_ok is not null, 'teacher', public._ss_name(s.teacher_id))) from ss_students s where s.student_user = u and s.s_ok), '[]'::jsonb),
    'exams', coalesce((select jsonb_agg(x order by x.published desc) from (
        select e.id, e.title, e.subject, e.cls, e.given, e.max, e.mean, e.n, e.published_at published, r.total, r.absent,
               (select coalesce(jsonb_agg(i->>'s'), '[]'::jsonb) from jsonb_array_elements(r.items) i) marks
        from ss_students s join ss_exams e on e.teacher_id = s.teacher_id and e.cls = s.cls
        left join ss_results r on r.exam_id = e.id and r.mh = s.mh
        where s.student_user = u and s.s_ok and s.t_ok is not null) x), '[]'::jsonb),
    'streak', (with d as (select distinct (at at time zone 'Africa/Casablanca')::date dd from ss_practice where user_id = u),
                    g as (select dd, dd - (row_number() over (order by dd))::int grp from d)
               select coalesce(max(c), 0) from (select grp, count(*) c, max(dd) last from g group by grp) z
               where last >= (now() at time zone 'Africa/Casablanca')::date - 1),
    'today', (select count(*) from ss_practice where user_id = u and (at at time zone 'Africa/Casablanca')::date = (now() at time zone 'Africa/Casablanca')::date)
  ) into res;
  return res;
end $$;

create or replace function public.ss_exam(p_id bigint)
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare res jsonb;
begin
  if auth.uid() is null or not public._ss_active(auth.uid()) then raise exception 'forbidden' using errcode = '42501'; end if;
  select jsonb_build_object('id', e.id, 'title', e.title, 'subject', e.subject, 'cls', e.cls, 'given', e.given, 'max', e.max, 'mean', e.mean, 'n', e.n,
                            'total', r.total, 'absent', r.absent, 'items', coalesce(r.items, '[]'::jsonb),
                            'best', (select max(total) from ss_results where exam_id = e.id))
    into res
  from ss_students s join ss_exams e on e.teacher_id = s.teacher_id and e.cls = s.cls
  left join ss_results r on r.exam_id = e.id and r.mh = s.mh
  where s.student_user = auth.uid() and s.s_ok and s.t_ok is not null and e.id = p_id limit 1;
  if res is null then raise exception 'not found'; end if;
  return res;
end $$;

create or replace function public.ss_practice_today()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare res jsonb;
begin
  if auth.uid() is null or not public._ss_active(auth.uid()) then raise exception 'forbidden' using errcode = '42501'; end if;
  with wrong as (
    select distinct on (i->>'k') i->>'k' qk, i->>'t' title, e.title etitle, e.published_at
    from ss_students s join ss_exams e on e.teacher_id = s.teacher_id and e.cls = s.cls
    join ss_results r on r.exam_id = e.id and r.mh = s.mh, jsonb_array_elements(r.items) i
    where s.student_user = auth.uid() and s.s_ok and s.t_ok is not null and i->>'s' in ('bad', 'part', 'blank') and coalesce(i->>'k', '') <> ''
    order by i->>'k', e.published_at desc)
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object('qk', w.qk, 'title', w.title, 'exam', w.etitle, 'tpl', t.tpl) order by w.published_at desc)
                       from wrong w join ss_tpl t on t.qk = w.qk and t.status = 'ok'), '[]'::jsonb),
    'pending', (select count(*) from wrong w join ss_tpl t on t.qk = w.qk and t.status = 'need'),
    'done_today', coalesce((select jsonb_agg(distinct qk) from ss_practice where user_id = auth.uid() and ok
                            and (at at time zone 'Africa/Casablanca')::date = (now() at time zone 'Africa/Casablanca')::date), '[]'::jsonb))
  into res;
  return res;
end $$;

create or replace function public.ss_practice_done(p_qk text, p_ok boolean)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public._ss_active(auth.uid()) then raise exception 'forbidden' using errcode = '42501'; end if;
  if (select count(*) from ss_practice where user_id = auth.uid() and at > now() - interval '1 day') >= 300 then return; end if;
  insert into ss_practice (user_id, qk, ok) values (auth.uid(), left(p_qk, 64), coalesce(p_ok, false));
end $$;

create or replace function public.ss_lesson_mark(p_lesson text, p_step text, p_score int default 0)
returns void
language plpgsql security definer
set search_path = public
as $$
declare sc int := greatest(0, least(5, coalesce(p_score, 0)));
begin
  if auth.uid() is null or not public._ss_active(auth.uid()) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_lesson is null or p_lesson !~ '^[123]ac-o(0[1-9]|1[0-9])$' then raise exception 'bad lesson'; end if;
  if p_step is null or p_step not in ('v', 's', 'f', 'q') then raise exception 'bad step'; end if;
  insert into ss_lesson_prog as t (user_id, lesson, v, s, f, q, best)
  values (auth.uid(), p_lesson, p_step = 'v', p_step = 's', p_step = 'f', p_step = 'q', case when p_step = 'q' then sc else 0 end)
  on conflict (user_id, lesson) do update
    set v = t.v or excluded.v, s = t.s or excluded.s, f = t.f or excluded.f, q = t.q or excluded.q,
        best = greatest(t.best, excluded.best), at = now();
  if (select count(*) from ss_lesson_log where user_id = auth.uid() and at > now() - interval '1 day') < 200 then
    insert into ss_lesson_log (user_id, lesson, step, score) values (auth.uid(), p_lesson, p_step, case when p_step = 'q' then sc end);
  end if;
end $$;

-- الدخول يربط أيضًا بقسم أضافه الأستاذ بعد التفعيل
create or replace function public.ss_hello()
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if exists (select 1 from admins where user_id = auth.uid()) or exists (select 1 from wallets where user_id = auth.uid()) then return; end if;
  insert into ss_accounts (user_id) values (auth.uid()) on conflict do nothing;
  perform public._ss_autolink(auth.uid());
end $$;

-- الربط القديم برمز ورقة الأستاذ: أُلغي
do $$ begin
  if to_regprocedure('public.ss_link(text, date, text)') is not null then
    revoke all on function public.ss_link(text, date, text) from public, anon, authenticated;
  end if;
end $$;

-- ============================ الأستاذ ============================

-- لائحة القسم من البرنامج: [{mh, dh, n}] بصمات ورقم فقط. الحسابات المفعّلة المطابقة تُربط وتنتظر جواب التلميذ
create or replace function public.ss_roster_sync(p_cls text, p_year text, p_students jsonb)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare x jsonb; n int := 0;
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if exists (select 1 from ss_accounts where user_id = auth.uid() and state <> 'new') then raise exception 'student account' using errcode = '42501'; end if;
  if jsonb_typeof(p_students) <> 'array' or jsonb_array_length(p_students) > 120 then raise exception 'bad payload'; end if;
  for x in select * from jsonb_array_elements(p_students) loop
    if coalesce(x->>'mh', '') !~ '^[0-9a-f]{64}$' then continue; end if;
    insert into ss_students (teacher_id, mh, cls, dh, ch, code_at, year, no)
    values (auth.uid(), x->>'mh', left(p_cls, 40), nullif(x->>'dh', ''), nullif(x->>'ch', ''), case when x->>'ch' is not null then now() end, left(p_year, 12),
            case when x->>'n' ~ '^[0-9]{1,3}$' then (x->>'n')::int end)
    on conflict (teacher_id, mh) do update set
      cls = excluded.cls, year = excluded.year, dh = coalesce(excluded.dh, ss_students.dh), updated_at = now(),
      ch = coalesce(excluded.ch, ss_students.ch), no = coalesce(excluded.no, ss_students.no);
    n := n + 1;
  end loop;
  update ss_students s set student_user = a.user_id, linked_at = now(), s_ok = null, t_ok = null
    from ss_accounts a
   where s.teacher_id = auth.uid() and s.cls = left(p_cls, 40) and s.student_user is null and a.state = 'active' and a.mh = s.mh and (s.dh is null or s.dh = a.dh);
  return jsonb_build_object('ok', true, 'n', n);
end $$;

-- كل أقسام الأستاذ وتلاميذه المرتبطين. من لم يوافق عليه الأستاذ بعد: الاسم والرقم فقط
create or replace function public.ss_watch()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'classes', coalesce((select jsonb_agg(c order by c.cls) from (
        select s.cls, count(*) total, count(*) filter (where s.s_ok) linked, count(*) filter (where s.s_ok and s.t_ok is null) waiting,
               count(*) filter (where s.student_user is not null and s.s_ok is null) asked, public._ss_lv(u, s.cls) lv
        from ss_students s where s.teacher_id = u group by s.cls) c), '[]'::jsonb),
    'students', coalesce((select jsonb_agg(z order by z.cls, z.no nulls last, z.name) from (
        select s.student_user id, s.cls, s.no, public._ss_name(s.student_user) as name, s.t_ok is not null ok, s.linked_at,
          case when s.t_ok is not null then jsonb_build_object(
            'last', (select max(v.last) from ss_visits v where v.user_id = s.student_user),
            'days', (select count(distinct (v.start at time zone 'Africa/Casablanca')::date) from ss_visits v where v.user_id = s.student_user and v.start > now() - interval '30 days'),
            'sec7', (select coalesce(sum(v.sec), 0) from ss_visits v where v.user_id = s.student_user and v.start > now() - interval '7 days'),
            'sec', (select coalesce(sum(v.sec), 0) from ss_visits v where v.user_id = s.student_user and v.start > now() - interval '30 days'),
            'les', (select coalesce(jsonb_object_agg(p.lesson, jsonb_build_object('v', p.v, 's', p.s, 'f', p.f, 'q', p.q, 'b', p.best)), '{}'::jsonb) from ss_lesson_prog p where p.user_id = s.student_user),
            'quiz', (select count(*) from ss_lesson_log l where l.user_id = s.student_user and l.step = 'q'),
            'pn', (select count(*) from ss_practice p where p.user_id = s.student_user and p.at > now() - interval '30 days'),
            'pok', (select count(*) from ss_practice p where p.user_id = s.student_user and p.ok and p.at > now() - interval '30 days')) end d
        from ss_students s where s.teacher_id = u and s.student_user is not null and s.s_ok) z), '[]'::jsonb));
end $$;

create or replace function public._ss_detail(p uuid)
returns jsonb
language sql stable security definer
set search_path = public
as $$
  select jsonb_build_object(
    'visits', coalesce((select jsonb_agg(jsonb_build_object('s', v.start, 'e', v.last, 'sec', v.sec, 'app', v.app) order by v.start desc)
                        from (select * from ss_visits where user_id = p and start > now() - interval '60 days' order by start desc limit 300) v), '[]'::jsonb),
    'log', coalesce((select jsonb_agg(jsonb_build_object('l', g.lesson, 'k', g.step, 'n', g.score, 'at', g.at) order by g.at desc)
                     from (select * from ss_lesson_log where user_id = p order by at desc limit 200) g), '[]'::jsonb),
    'les', coalesce((select jsonb_object_agg(lesson, jsonb_build_object('v', v, 's', s, 'f', f, 'q', q, 'b', best)) from ss_lesson_prog where user_id = p), '{}'::jsonb),
    'prac', coalesce((select jsonb_agg(jsonb_build_object('d', d, 'n', n, 'ok', ok) order by d desc) from (
        select (at at time zone 'Africa/Casablanca')::date d, count(*) n, count(*) filter (where ss_practice.ok) ok from ss_practice where user_id = p and at > now() - interval '60 days' group by 1) y), '[]'::jsonb))
$$;
revoke all on function public._ss_detail(uuid) from public, anon, authenticated;

create or replace function public.ss_watch_one(p_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not exists (select 1 from ss_students where teacher_id = auth.uid() and student_user = p_id and s_ok and t_ok is not null) then raise exception 'forbidden' using errcode = '42501'; end if;
  return public._ss_detail(p_id);
end $$;

create or replace function public.ss_approve(p_ids uuid[])
returns int
language plpgsql security definer
set search_path = public
as $$
declare n int;
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  update ss_students set t_ok = now() where teacher_id = auth.uid() and student_user = any(p_ids) and s_ok and t_ok is null;
  get diagnostics n = row_count; return n;
end $$;

create or replace function public.ss_deactivate(p_id uuid, p_reason text)
returns void
language plpgsql security definer
set search_path = public
as $$
declare c text;
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select cls into c from ss_students where teacher_id = auth.uid() and student_user = p_id and s_ok limit 1;
  if c is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if (select state from ss_accounts where user_id = p_id) = 'suspended' then raise exception 'suspended'; end if;   -- إيقاف الإدارة لا يلغيه الأستاذ
  perform public._ss_reset(p_id, 'new');
  insert into ss_log (user_id, by_id, who, act, reason, cls) values (p_id, auth.uid(), 'teacher', 'reset', left(p_reason, 200), c);
end $$;

-- ============================ الإدارة ============================
create or replace function public.admin_ss_list(p_q text default '', p_state text default '')
returns jsonb
language plpgsql stable security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'n', (select jsonb_build_object('new', count(*) filter (where state = 'new'), 'active', count(*) filter (where state = 'active'), 'suspended', count(*) filter (where state = 'suspended')) from ss_accounts),
    'rows', coalesce((select jsonb_agg(z order by z.created_at desc) from (
      select a.user_id id, u.email, public._ss_name(a.user_id) as name, a.state, a.level, a.cls own_cls, a.created_at, a.activated_at, a.reset_at,
        (select max(last) from ss_visits v where v.user_id = a.user_id) last,
        coalesce((select jsonb_agg(jsonb_build_object('cls', s.cls, 'teacher', t.email, 'ok', s.t_ok is not null, 's', s.s_ok)) from ss_students s join auth.users t on t.id = s.teacher_id where s.student_user = a.user_id), '[]'::jsonb) links
      from ss_accounts a join auth.users u on u.id = a.user_id
      where (coalesce(p_state, '') = '' or a.state = p_state)
        and (coalesce(trim(p_q), '') = '' or strpos(lower(u.email), lower(trim(p_q))) > 0 or strpos(lower(coalesce(u.raw_user_meta_data->>'full_name', '')), lower(trim(p_q))) > 0
             or a.mh = public._ss_h('icss1|' || public._ss_norm(p_q)))
      order by a.created_at desc limit 200) z), '[]'::jsonb),
    'log', coalesce((select jsonb_agg(l order by l.at desc) from (
      select g.at, g.who, g.act, g.reason, g.cls, u.email, b.email by_email from ss_log g left join auth.users u on u.id = g.user_id left join auth.users b on b.id = g.by_id
      where g.act <> 'activate' order by g.at desc limit 60) l), '[]'::jsonb),
    'classes', coalesce((select jsonb_agg(c order by c.teacher, c.cls) from (
      select s.teacher_id tid, t.email teacher, s.cls, count(*) total, count(*) filter (where s.s_ok) linked, public._ss_lv(s.teacher_id, s.cls) lv,
             exists (select 1 from ss_class_lv k where k.teacher_id = s.teacher_id and k.cls = s.cls) set
      from ss_students s join auth.users t on t.id = s.teacher_id group by s.teacher_id, t.email, s.cls) c), '[]'::jsonb));
end $$;

-- suspend: إيقاف · resume: تشغيل · reset: إرجاع إلى غير مفعّل · free: بريد مسروق (إيقاف هذا الحساب وتحرير رمز مسار)
create or replace function public.admin_ss_set(p_id uuid, p_act text, p_reason text default null)
returns void
language plpgsql security definer
set search_path = public
as $$
declare st text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select state into st from ss_accounts where user_id = p_id for update;
  if st is null then raise exception 'not found'; end if;
  if p_act = 'suspend' then update ss_accounts set state = 'suspended' where user_id = p_id;
  elsif p_act = 'resume' then
    if st <> 'suspended' then raise exception 'not suspended'; end if;
    update ss_accounts set state = case when mh is null then 'new' else 'active' end where user_id = p_id;
  elsif p_act = 'reset' then perform public._ss_reset(p_id, 'new');
  elsif p_act = 'free' then perform public._ss_reset(p_id, 'suspended');
  else raise exception 'bad action'; end if;
  insert into ss_log (user_id, by_id, who, act, reason) values (p_id, auth.uid(), 'admin', p_act, left(p_reason, 200));
  insert into ledger_admin (admin_id, action, detail) values (auth.uid(), 'ss:' || p_act, jsonb_build_object('user', p_id, 'reason', left(p_reason, 200)));
end $$;

create or replace function public.admin_ss_one(p_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return public._ss_detail(p_id);
end $$;

-- p_lv فارغ = الرجوع إلى مستوى القسم نفسه
create or replace function public.admin_ss_class(p_teacher uuid, p_cls text, p_lv text)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if coalesce(p_lv, '') = '' then delete from ss_class_lv where teacher_id = p_teacher and cls = p_cls;
  else
    insert into ss_class_lv (teacher_id, cls, lv) values (p_teacher, left(p_cls, 40), p_lv)
    on conflict (teacher_id, cls) do update set lv = excluded.lv, updated_at = now();
  end if;
  insert into ledger_admin (admin_id, action, detail) values (auth.uid(), 'ss:class', jsonb_build_object('teacher', p_teacher, 'cls', p_cls, 'lv', p_lv));
end $$;

do $$ declare f text; begin
  foreach f in array array['ss_activate(text, date, text, text)', 'ss_confirm(uuid, boolean)', 'ss_level(text)', 'ss_ping(boolean)', 'ss_me()', 'ss_exam(bigint)', 'ss_practice_today()',
    'ss_practice_done(text, boolean)', 'ss_lesson_mark(text, text, int)', 'ss_hello()', 'ss_roster_sync(text, text, jsonb)', 'ss_watch()', 'ss_watch_one(uuid)', 'ss_approve(uuid[])', 'ss_deactivate(uuid, text)',
    'admin_ss_list(text, text)', 'admin_ss_set(uuid, text, text)', 'admin_ss_one(uuid)', 'admin_ss_class(uuid, text, text)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
