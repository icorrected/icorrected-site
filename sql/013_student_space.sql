-- iCorrected 013: فضاء التلميذ.
-- الأستاذ ينشر من البرنامج نتائج فرض (النقطة، ونقطة كل سؤال، ونص الجواب كما قرأه الذكاء الاصطناعي، والملاحظة). لا أسماء ولا صور.
-- التلميذ يفتح حسابًا في الموقع، ثم يربطه مرة واحدة: رمز مسار + تاريخ الازدياد + رمز تفعيل من 6 خانات يطبعه البرنامج لأستاذه.
-- الخادم لا يحفظ رمز مسار ولا تاريخ الازدياد ولا رمز التفعيل بنصّها: بصماتها فقط (sha256)، والرمز مقيَّد بالتلميذ نفسه.
-- التمارين اليومية: قالب لكل سؤال أخطأ فيه تلاميذ (يُولَّد مرة واحدة من نص السؤال والجواب النموذجي، بلا أي معطى عن التلميذ)،
-- والموقع يغيّر الأعداد كل يوم في متصفح التلميذ.
-- يُشغَّل مرة واحدة في Supabase > SQL Editor، بعد 012. إعادة تشغيله آمنة.

-- 0) الإعدادات: الفضاء مفتوح؟ توليد القوالب مفعّل؟ وحد يومي للتوليد
insert into public.settings (key, value) values
  ('ss', '{"on":true,"gen":true,"gen_day":200,"model":"gemini-3.5-flash-lite"}')
on conflict (key) do nothing;

-- بصمة ثابتة للنصوص (تحسبها نفس الطريقة في البرنامج: sha256 بالنص الموحَّد)
create or replace function public._ss_h(p text)
returns text language sql immutable set search_path = public
as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;
revoke all on function public._ss_h(text) from public, anon, authenticated;
create or replace function public._ss_norm(p text)
returns text language sql immutable set search_path = public
as $$ select upper(regexp_replace(coalesce(p, ''), '\s', '', 'g')) $$;
revoke all on function public._ss_norm(text) from public, anon, authenticated;

-- 1) تلاميذ كل أستاذ: بصمة مسار (mh)، بصمة مسار+تاريخ (dh)، بصمة مسار+رمز التفعيل (ch)، والحساب المربوط
create table if not exists public.ss_students (
  teacher_id   uuid not null references auth.users(id) on delete cascade,
  mh           text not null,
  cls          text not null,
  dh           text,
  ch           text,
  code_at      timestamptz,
  student_user uuid references auth.users(id) on delete set null,
  linked_at    timestamptz,
  year         text not null,
  updated_at   timestamptz not null default now(),
  primary key (teacher_id, mh)
);
create index if not exists ss_students_user on public.ss_students (student_user);
create index if not exists ss_students_mh on public.ss_students (mh);
alter table public.ss_students enable row level security;
revoke all on public.ss_students from anon, authenticated;

-- 2) الفروض المنشورة ونتائجها (القراءة عبر الدوال فقط)
create table if not exists public.ss_exams (
  id           bigint generated always as identity primary key,
  teacher_id   uuid not null references auth.users(id) on delete cascade,
  ecode        text not null,
  cls          text not null,
  title        text not null,
  subject      text,
  given        date,
  max          numeric(6,2) not null default 20,
  mean         numeric(6,2),
  n            int,
  year         text not null,
  published_at timestamptz not null default now(),
  unique (teacher_id, ecode)
);
alter table public.ss_exams enable row level security;
revoke all on public.ss_exams from anon, authenticated;

create table if not exists public.ss_results (
  exam_id bigint not null references public.ss_exams(id) on delete cascade,
  mh      text not null,
  total   numeric(6,2),
  absent  boolean not null default false,
  items   jsonb not null default '[]'::jsonb,
  primary key (exam_id, mh)
);
alter table public.ss_results enable row level security;
revoke all on public.ss_results from anon, authenticated;

-- 3) قوالب التمارين: واحد لكل سؤال (qk = بصمة الأستاذ+الامتحان+السؤال). src = عنوان السؤال والجواب النموذجي فقط
create table if not exists public.ss_tpl (
  qk         text primary key,
  teacher_id uuid references auth.users(id) on delete cascade,
  subject    text,
  src        jsonb not null default '{}'::jsonb,
  tpl        jsonb,
  status     text not null default 'need' check (status in ('need', 'ok', 'fail', 'off')),
  tries      int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ss_tpl_status on public.ss_tpl (status, created_at);
alter table public.ss_tpl enable row level security;
revoke all on public.ss_tpl from anon, authenticated;

-- سجل التمارين المحلولة (لعدد الأيام المتتالية وإحصاء المدير) ومحاولات الربط الفاشلة (للحماية من التخمين)
create table if not exists public.ss_practice (
  id      bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  qk      text not null,
  ok      boolean not null,
  at      timestamptz not null default now()
);
create index if not exists ss_practice_user on public.ss_practice (user_id, at desc);
alter table public.ss_practice enable row level security;
revoke all on public.ss_practice from anon, authenticated;

create table if not exists public.ss_link_fail (
  id      bigint generated always as identity primary key,
  user_id uuid,
  mh      text,
  at      timestamptz not null default now()
);
create index if not exists ss_link_fail_user on public.ss_link_fail (user_id, at desc);
create index if not exists ss_link_fail_mh on public.ss_link_fail (mh, at desc);
alter table public.ss_link_fail enable row level security;
revoke all on public.ss_link_fail from anon, authenticated;

-- حسابات التلاميذ (لتمييزهم عن الأساتذة في أرقام اللوحة)
create table if not exists public.ss_accounts (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.ss_accounts enable row level security;
revoke all on public.ss_accounts from anon, authenticated;

create or replace function public._ss_on()
returns boolean language sql stable security definer set search_path = public
as $$ select coalesce((select (value->>'on')::boolean from settings where key = 'ss'), true) $$;
revoke all on function public._ss_on() from public, anon, authenticated;

-- ============================ الأستاذ (من البرنامج) ============================

-- مزامنة رموز التفعيل لقسم: [{mh, dh, ch}] (البصمات فقط). رمز جديد لتلميذ = فكّ ربط حسابه القديم
create or replace function public.ss_roster_sync(p_cls text, p_year text, p_students jsonb)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare x jsonb; n int := 0;
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if jsonb_typeof(p_students) <> 'array' or jsonb_array_length(p_students) > 120 then raise exception 'bad payload'; end if;
  for x in select * from jsonb_array_elements(p_students) loop
    if coalesce(x->>'mh', '') !~ '^[0-9a-f]{64}$' then continue; end if;
    insert into ss_students (teacher_id, mh, cls, dh, ch, code_at, year)
    values (auth.uid(), x->>'mh', left(p_cls, 40), nullif(x->>'dh', ''), nullif(x->>'ch', ''), case when x->>'ch' is not null then now() end, left(p_year, 12))
    on conflict (teacher_id, mh) do update set
      cls = excluded.cls, year = excluded.year, dh = coalesce(excluded.dh, ss_students.dh), updated_at = now(),
      ch = coalesce(excluded.ch, ss_students.ch),
      code_at = case when excluded.ch is not null and excluded.ch is distinct from ss_students.ch then now() else ss_students.code_at end,
      student_user = case when excluded.ch is not null and excluded.ch is distinct from ss_students.ch then null else ss_students.student_user end,
      linked_at = case when excluded.ch is not null and excluded.ch is distinct from ss_students.ch then null else ss_students.linked_at end;
    n := n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'n', n);
end $$;
revoke all on function public.ss_roster_sync(text, text, jsonb) from public, anon;
grant execute on function public.ss_roster_sync(text, text, jsonb) to authenticated;

-- حالة قسم للأستاذ: من ربط حسابه (بصمات مسار)، وما نُشر من فروضه
create or replace function public.ss_teacher_state(p_cls text)
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'linked', coalesce((select jsonb_agg(mh) from ss_students where teacher_id = auth.uid() and cls = p_cls and student_user is not null), '[]'::jsonb),
    'coded',  coalesce((select jsonb_agg(mh) from ss_students where teacher_id = auth.uid() and cls = p_cls and ch is not null), '[]'::jsonb),
    'exams',  coalesce((select jsonb_agg(jsonb_build_object('ecode', ecode, 'published_at', published_at, 'n', n)) from ss_exams where teacher_id = auth.uid() and cls = p_cls), '[]'::jsonb),
    'on', public._ss_on());
end $$;
revoke all on function public.ss_teacher_state(text) from public, anon;
grant execute on function public.ss_teacher_state(text) to authenticated;

-- نشر فرض: يستبدل النتائج السابقة لنفس الفرض. p = {ecode, cls, title, subject, given, max, mean, n, year, results:[{mh,total,absent,items}], qsrc:{qk:{t,model,ex}}}
create or replace function public.ss_publish(p jsonb)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare eid bigint; r jsonb; k text; nres int := 0;
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if not public._ss_on() then raise exception 'ss off'; end if;
  if coalesce(p->>'ecode', '') = '' or coalesce(p->>'cls', '') = '' or jsonb_typeof(p->'results') <> 'array' or jsonb_array_length(p->'results') > 120 then raise exception 'bad payload'; end if;
  insert into ss_exams (teacher_id, ecode, cls, title, subject, given, max, mean, n, year, published_at)
  values (auth.uid(), left(p->>'ecode', 40), left(p->>'cls', 40), left(coalesce(p->>'title', p->>'ecode'), 80), left(p->>'subject', 60),
          nullif(p->>'given', '')::date, coalesce((p->>'max')::numeric, 20), (p->>'mean')::numeric, (p->>'n')::int, left(coalesce(p->>'year', ''), 12), now())
  on conflict (teacher_id, ecode) do update set cls = excluded.cls, title = excluded.title, subject = excluded.subject, given = excluded.given,
    max = excluded.max, mean = excluded.mean, n = excluded.n, year = excluded.year, published_at = now()
  returning id into eid;
  delete from ss_results where exam_id = eid;
  for r in select * from jsonb_array_elements(p->'results') loop
    if coalesce(r->>'mh', '') !~ '^[0-9a-f]{64}$' then continue; end if;
    if jsonb_typeof(r->'items') = 'array' and (jsonb_array_length(r->'items') > 60 or length((r->'items')::text) > 40000) then raise exception 'bad payload'; end if;
    insert into ss_results (exam_id, mh, total, absent, items)
    values (eid, r->>'mh', (r->>'total')::numeric, coalesce((r->>'absent')::boolean, false), coalesce(r->'items', '[]'::jsonb));
    nres := nres + 1;
  end loop;
  -- قوالب التمارين المطلوبة: كل سؤال له مصدر (عنوان + جواب نموذجي)، يُولَّد مرة واحدة
  if jsonb_typeof(p->'qsrc') = 'object' then
    for k in select jsonb_object_keys(p->'qsrc') loop
      if k !~ '^[0-9a-f]{64}$' then continue; end if;
      insert into ss_tpl (qk, teacher_id, subject, src) values (k, auth.uid(), left(p->>'subject', 60), (p->'qsrc')->k)
      on conflict (qk) do update set src = excluded.src, updated_at = now()
        where ss_tpl.status in ('need', 'fail');
    end loop;
  end if;
  return jsonb_build_object('ok', true, 'id', eid, 'n', nres);
end $$;
revoke all on function public.ss_publish(jsonb) from public, anon;
grant execute on function public.ss_publish(jsonb) to authenticated;

create or replace function public.ss_unpublish(p_ecode text)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from ss_exams where teacher_id = auth.uid() and ecode = p_ecode;
end $$;
revoke all on function public.ss_unpublish(text) from public, anon;
grant execute on function public.ss_unpublish(text) to authenticated;

-- حذف قسم (آخر السنة): كل ما نُشر عنه وتلاميذه
create or replace function public.ss_class_delete(p_cls text)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from ss_exams where teacher_id = auth.uid() and cls = p_cls;
  delete from ss_students where teacher_id = auth.uid() and cls = p_cls;
end $$;
revoke all on function public.ss_class_delete(text) from public, anon;
grant execute on function public.ss_class_delete(text) to authenticated;

-- ============================ التلميذ (من الموقع) ============================

-- الربط: رمز مسار + تاريخ الازدياد + رمز التفعيل. 5 محاولات خاطئة في 15 دقيقة = انتظار، و10 في اليوم لنفس رمز مسار.
-- الرفض يُعاد نتيجةً {ok:false, err} لا استثناءً، كي يبقى سطر المحاولة الفاشلة محفوظًا.
create or replace function public.ss_link(p_massar text, p_dob date, p_code text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare m text; vmh text; s ss_students; nf int;
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if not public._ss_on() then raise exception 'ss off'; end if;
  if exists (select 1 from admins where user_id = auth.uid()) then raise exception 'admin account'; end if;
  select count(*) into nf from ss_link_fail where user_id = auth.uid() and at > now() - interval '15 minutes';
  if nf >= 5 then return jsonb_build_object('ok', false, 'err', 'locked'); end if;
  m := public._ss_norm(p_massar);
  vmh := public._ss_h('icss1|' || m);
  select count(*) into nf from ss_link_fail where ss_link_fail.mh = vmh and at > now() - interval '1 day';
  if nf >= 10 then return jsonb_build_object('ok', false, 'err', 'locked'); end if;
  select * into s from ss_students st
   where st.mh = vmh and st.ch = public._ss_h('icss1c|' || m || '|' || public._ss_norm(p_code))
     and (st.dh is null or (p_dob is not null and st.dh = public._ss_h('icss1|' || m || '|' || to_char(p_dob, 'YYYY-MM-DD'))))
   limit 1;
  if s.mh is null then
    insert into ss_link_fail (user_id, mh) values (auth.uid(), vmh);     -- يُحفظ (لا استثناء يلغيه) فتعمل حدود التخمين
    return jsonb_build_object('ok', false, 'err', 'no match');
  end if;
  if s.student_user is not null and s.student_user <> auth.uid() then return jsonb_build_object('ok', false, 'err', 'taken'); end if;
  update ss_students set student_user = auth.uid(), linked_at = coalesce(linked_at, now()) where teacher_id = s.teacher_id and ss_students.mh = s.mh;
  insert into ss_accounts (user_id) values (auth.uid()) on conflict do nothing;
  return jsonb_build_object('ok', true, 'cls', s.cls);
end $$;
revoke all on function public.ss_link(text, date, text) from public, anon;
grant execute on function public.ss_link(text, date, text) to authenticated;

-- صفحة التلميذ تنادي هذه بعد الدخول: يُعدّ الحساب حساب تلميذ (لا يُحسب في «الأساتذة»)، إلا المدير ومن له رصيد أستاذ
create or replace function public.ss_hello()
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if exists (select 1 from admins where user_id = auth.uid()) or exists (select 1 from wallets where user_id = auth.uid()) then return; end if;
  insert into ss_accounts (user_id) values (auth.uid()) on conflict do nothing;
end $$;
revoke all on function public.ss_hello() from public, anon;
grant execute on function public.ss_hello() to authenticated;

-- فضاء التلميذ: أقسامه، فروضه المنشورة (ونتيجته في كل واحد)، وتمارين اليوم
create or replace function public.ss_me()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare res jsonb;
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select jsonb_build_object(
    'on', public._ss_on(),
    'linked', exists (select 1 from ss_students where student_user = auth.uid()),
    'classes', coalesce((select jsonb_agg(jsonb_build_object('cls', s.cls, 'year', s.year)) from ss_students s where s.student_user = auth.uid()), '[]'::jsonb),
    'exams', coalesce((select jsonb_agg(x order by x.published desc) from (
        select e.id, e.title, e.subject, e.cls, e.given, e.max, e.mean, e.n, e.published_at published, r.total, r.absent,
               (select coalesce(jsonb_agg(i->>'s'), '[]'::jsonb) from jsonb_array_elements(r.items) i) marks
        from ss_students s join ss_exams e on e.teacher_id = s.teacher_id and e.cls = s.cls
        left join ss_results r on r.exam_id = e.id and r.mh = s.mh
        where s.student_user = auth.uid()) x), '[]'::jsonb),
    'streak', (with d as (select distinct (at at time zone 'Africa/Casablanca')::date dd from ss_practice where user_id = auth.uid()),
                    g as (select dd, dd - (row_number() over (order by dd))::int grp from d)
               select coalesce(max(c), 0) from (select grp, count(*) c, max(dd) last from g group by grp) z
               where last >= (now() at time zone 'Africa/Casablanca')::date - 1),
    'today', (select count(*) from ss_practice where user_id = auth.uid() and (at at time zone 'Africa/Casablanca')::date = (now() at time zone 'Africa/Casablanca')::date)
  ) into res;
  return res;
end $$;
revoke all on function public.ss_me() from public, anon;
grant execute on function public.ss_me() to authenticated;

create or replace function public.ss_exam(p_id bigint)
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare res jsonb;
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select jsonb_build_object('id', e.id, 'title', e.title, 'subject', e.subject, 'cls', e.cls, 'given', e.given, 'max', e.max, 'mean', e.mean, 'n', e.n,
                            'total', r.total, 'absent', r.absent, 'items', coalesce(r.items, '[]'::jsonb),
                            'best', (select max(total) from ss_results where exam_id = e.id))
    into res
  from ss_students s join ss_exams e on e.teacher_id = s.teacher_id and e.cls = s.cls
  left join ss_results r on r.exam_id = e.id and r.mh = s.mh
  where s.student_user = auth.uid() and e.id = p_id limit 1;
  if res is null then raise exception 'not found'; end if;
  return res;
end $$;
revoke all on function public.ss_exam(bigint) from public, anon;
grant execute on function public.ss_exam(bigint) to authenticated;

-- تمارين اليوم: قوالب جاهزة لأسئلة أخطأ فيها التلميذ (الأحدث أولًا)، وعدد ما زال يُحضَّر
create or replace function public.ss_practice_today()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare res jsonb;
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  with wrong as (
    select distinct on (i->>'k') i->>'k' qk, i->>'t' title, e.title etitle, e.published_at
    from ss_students s join ss_exams e on e.teacher_id = s.teacher_id and e.cls = s.cls
    join ss_results r on r.exam_id = e.id and r.mh = s.mh, jsonb_array_elements(r.items) i
    where s.student_user = auth.uid() and i->>'s' in ('bad', 'part', 'blank') and coalesce(i->>'k', '') <> ''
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
revoke all on function public.ss_practice_today() from public, anon;
grant execute on function public.ss_practice_today() to authenticated;

create or replace function public.ss_practice_done(p_qk text, p_ok boolean)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if (select count(*) from ss_practice where user_id = auth.uid() and at > now() - interval '1 day') >= 300 then return; end if;
  insert into ss_practice (user_id, qk, ok) values (auth.uid(), left(p_qk, 64), coalesce(p_ok, false));
end $$;
revoke all on function public.ss_practice_done(text, boolean) from public, anon;
grant execute on function public.ss_practice_done(text, boolean) to authenticated;

-- ============================ دالة التوليد (Edge Function بمفتاح الخادم) ============================
create or replace function public.ss_tpl_take(p_n int default 3)
returns setof ss_tpl
language plpgsql security definer
set search_path = public
as $$
declare lim int; done int;
begin
  select coalesce((value->>'gen_day')::int, 200) into lim from settings where key = 'ss';
  select count(*) into done from ss_tpl where updated_at > now() - interval '1 day' and tries > 0;
  if coalesce((select (value->>'gen')::boolean from settings where key = 'ss'), true) is not true or done >= coalesce(lim, 200) then return; end if;
  return query update ss_tpl set tries = tries + 1, updated_at = now()
    where qk in (select qk from ss_tpl where status = 'need' order by created_at limit least(greatest(p_n, 1), 10) for update skip locked)
    returning *;
end $$;
revoke all on function public.ss_tpl_take(int) from public, anon, authenticated;
grant execute on function public.ss_tpl_take(int) to service_role;

create or replace function public.ss_tpl_save(p_qk text, p_tpl jsonb, p_ok boolean)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  update ss_tpl set tpl = case when p_ok then p_tpl else tpl end,
                    status = case when p_ok then 'ok' when tries >= 3 then 'fail' else 'need' end, updated_at = now()
   where qk = p_qk;
end $$;
revoke all on function public.ss_tpl_save(text, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.ss_tpl_save(text, jsonb, boolean) to service_role;

-- ============================ المدير ============================
create or replace function public.admin_ss_stats()
returns jsonb
language plpgsql stable security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'students',  (select count(*) from ss_accounts),
    'linked',    (select count(*) from ss_students where student_user is not null),
    'coded',     (select count(*) from ss_students where ch is not null),
    'teachers',  (select count(distinct teacher_id) from ss_exams),
    'exams',     (select count(*) from ss_exams),
    'results',   (select count(*) from ss_results),
    'practice_today', (select count(*) from ss_practice where at > date_trunc('day', now())),
    'practice_users', (select count(distinct user_id) from ss_practice where at > now() - interval '7 days'),
    'tpl_ok',    (select count(*) from ss_tpl where status = 'ok'),
    'tpl_need',  (select count(*) from ss_tpl where status = 'need'),
    'tpl_fail',  (select count(*) from ss_tpl where status = 'fail'),
    'tpl_today', (select count(*) from ss_tpl where tries > 0 and updated_at > now() - interval '1 day'),
    'fails_today', (select count(*) from ss_link_fail where at > now() - interval '1 day'),
    'fails_top', coalesce((select jsonb_agg(z) from (select left(mh, 8) mh, count(*) n, max(at) last from ss_link_fail where at > now() - interval '1 day' group by mh order by 2 desc limit 5) z), '[]'::jsonb),
    'old_years', coalesce((select jsonb_agg(distinct year) from ss_exams), '[]'::jsonb));
end $$;
revoke all on function public.admin_ss_stats() from public, anon;
grant execute on function public.admin_ss_stats() to authenticated;

-- الحذف السنوي: كل ما نُشر لسنة دراسية (والتلاميذ وروابطهم)
create or replace function public.admin_ss_purge(p_year text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare ne int; ns int;
begin
  if not exists (select 1 from admins where user_id = auth.uid() and role = 'owner') then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from ss_exams where year = p_year; get diagnostics ne = row_count;
  delete from ss_students where year = p_year; get diagnostics ns = row_count;
  insert into ledger_admin (admin_id, action, detail) values (auth.uid(), 'ss:purge', jsonb_build_object('year', p_year, 'exams', ne, 'students', ns));
  return jsonb_build_object('exams', ne, 'students', ns);
end $$;
revoke all on function public.admin_ss_purge(text) from public, anon;
grant execute on function public.admin_ss_purge(text) to authenticated;

-- المفاتيح المسموحة في الإعدادات: «ss» أيضًا
create or replace function public.admin_set_setting(p_key text, p_value jsonb)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not exists (select 1 from admins where user_id = auth.uid() and role = 'owner') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_key not in ('prices', 'cc', 'limits', 'packages', 'bank', 'fixed', 'grant', 'anthropic', 'sub', 'ss') or jsonb_typeof(p_value) <> 'object' then raise exception 'bad setting'; end if;
  insert into settings (key, value, updated_at, updated_by) values (p_key, p_value, now(), auth.uid())
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
  insert into ledger_admin (admin_id, action, detail) values (auth.uid(), 'setting:' || p_key, p_value);
end $$;
revoke all on function public.admin_set_setting(text, jsonb) from public, anon;
grant execute on function public.admin_set_setting(text, jsonb) to authenticated;

-- أرقام نظرة عامة: «الأساتذة» لا يعدّ حسابات التلاميذ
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
    'teachers',   (select count(*) from auth.users u where not exists (select 1 from ss_accounts a where a.user_id = u.id)),
    'students',   (select count(*) from ss_accounts),
    'new_week',   (select count(*) from auth.users u where created_at > now() - interval '7 days' and not exists (select 1 from ss_accounts a where a.user_id = u.id)),
    'unconfirmed',(select count(*) from auth.users where email_confirmed_at is null),
    'top', coalesce((select jsonb_agg(t) from (
        select u.email, sum(s.cc) cc from usage s join auth.users u on u.id = s.user_id
        where s.created_at >= since group by u.email order by 2 desc limit 5) t), '[]'::jsonb)
  ) into res;
  return res;
end $$;
revoke all on function public.admin_stats(int) from public, anon;
grant execute on function public.admin_stats(int) to authenticated;
