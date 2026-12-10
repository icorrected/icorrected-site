-- iCorrected 009: «بطاقة الأستاذ» (المادة، السلك، عدد الأقسام، نوع المؤسسة، الموقع، اسم المؤسسة).
-- تُملأ في صفحة الحساب بعد التسجيل، وبها تُقترح الباقة المناسبة، ولا تُمنح هدية التسجيل إلا بعد إكمالها.
-- يُشغَّل مرة واحدة في Supabase > SQL Editor، بعد 008. إعادة تشغيله آمنة.
-- لا أسماء تلاميذ ولا نقط: معلومات عن الأستاذ ومؤسسته فقط، واسم المؤسسة اختياري.

create table if not exists public.teacher_profiles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  subjects     text[] not null default '{}',
  levels       text[] not null default '{}',
  sections     int  not null check (sections between 1 and 60),
  pupils       int  not null default 40 check (pupils between 5 and 80),
  sector       text not null check (sector in ('public', 'private')),
  ryada        boolean,
  region       text,
  province     text,
  commune      text,
  school       text,
  completed_at timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
alter table public.teacher_profiles enable row level security;
revoke all on public.teacher_profiles from anon, authenticated;

-- قراءة بطاقتي
create or replace function public.profile_get()
returns jsonb
language sql stable security definer
set search_path = public
as $$
  select to_jsonb(p) - 'user_id' from teacher_profiles p where p.user_id = auth.uid()
$$;
revoke all on function public.profile_get() from public, anon;
grant execute on function public.profile_get() to authenticated;

-- حفظ بطاقتي (إنشاء أو تعديل). كل قيمة تُتحقق هنا، لا في المتصفح وحده.
create or replace function public.profile_save(p_subjects text[], p_levels text[], p_sections int, p_pupils int, p_sector text,
                                               p_ryada boolean, p_region text, p_province text, p_commune text, p_school text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare subj text[]; lev text[];
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select coalesce(array_agg(distinct x), '{}') into subj from unnest(coalesce(p_subjects, '{}')) x
   where x in ('all', 'ar', 'fr', 'en', 'es', 'math', 'phys', 'svt', 'hg', 'islam', 'phil', 'info', 'eco', 'tech', 'art', 'other');
  select coalesce(array_agg(distinct x), '{}') into lev from unnest(coalesce(p_levels, '{}')) x where x in ('primary', 'college', 'lycee');
  if coalesce(array_length(subj, 1), 0) = 0 then raise exception 'bad subjects'; end if;
  if coalesce(array_length(lev, 1), 0) = 0 then raise exception 'bad levels'; end if;
  if p_sections is null or p_sections < 1 or p_sections > 60 then raise exception 'bad sections'; end if;
  if p_sector not in ('public', 'private') then raise exception 'bad sector'; end if;
  insert into teacher_profiles (user_id, subjects, levels, sections, pupils, sector, ryada, region, province, commune, school)
  values (auth.uid(), subj, lev, p_sections, least(greatest(coalesce(p_pupils, 40), 5), 80), p_sector,
          case when p_sector = 'public' then p_ryada end,
          left(nullif(trim(p_region), ''), 80), left(nullif(trim(p_province), ''), 80), left(nullif(trim(p_commune), ''), 80),
          left(nullif(trim(p_school), ''), 120))
  on conflict (user_id) do update set
    subjects = excluded.subjects, levels = excluded.levels, sections = excluded.sections, pupils = excluded.pupils,
    sector = excluded.sector, ryada = excluded.ryada, region = excluded.region, province = excluded.province,
    commune = excluded.commune, school = excluded.school, updated_at = now();
  return public.profile_get();
end $$;
revoke all on function public.profile_save(text[], text[], int, int, text, boolean, text, text, text, text) from public, anon;
grant execute on function public.profile_save(text[], text[], int, int, text, boolean, text, text, text, text) to authenticated;

-- منحة التسجيل: الحالة «profile» = أكمل بطاقتك أولًا (بدل منحة فورية)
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
  -- هدية التسجيل لا تُمنح قبل إكمال «بطاقة الأستاذ» (المادة، عدد الأقسام، نوع المؤسسة)
  if not exists (select 1 from teacher_profiles where user_id = p_user) then
    return jsonb_build_object('grant', 'profile', 'new', false);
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

-- لوحة الإدارة: من هم الأساتذة؟ (أرقام مجمّعة فقط، لا بريد)
create or replace function public.admin_profile_stats()
returns jsonb
language plpgsql stable security definer
set search_path = public, auth
as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select jsonb_build_object(
    'total', (select count(*) from teacher_profiles),
    'without', (select count(*) from auth.users u where u.email_confirmed_at is not null and not exists (select 1 from teacher_profiles p where p.user_id = u.id)),
    'sections', (select coalesce(sum(sections), 0) from teacher_profiles),
    'papers_term', (select coalesce(sum(sections * pupils), 0) from teacher_profiles),
    'sector', (select coalesce(jsonb_object_agg(sector, c), '{}'::jsonb) from (select sector, count(*) c from teacher_profiles group by sector) x),
    'ryada', (select count(*) from teacher_profiles where ryada),
    'public', (select count(*) from teacher_profiles where sector = 'public'),
    'subjects', (select coalesce(jsonb_object_agg(s, c), '{}'::jsonb) from (select s, count(*) c from teacher_profiles, unnest(subjects) s group by s) x),
    'levels', (select coalesce(jsonb_object_agg(l, c), '{}'::jsonb) from (select l, count(*) c from teacher_profiles, unnest(levels) l group by l) x),
    'regions', (select coalesce(jsonb_agg(jsonb_build_object('r', region, 'c', c) order by c desc), '[]'::jsonb) from (select region, count(*) c from teacher_profiles where region is not null group by region) x)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_profile_stats() from public, anon;
grant execute on function public.admin_profile_stats() to authenticated;

-- بطاقة أستاذ واحد (لدرج الأستاذ في اللوحة)
create or replace function public.admin_teacher_profile(p_email text)
returns jsonb
language plpgsql stable security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select to_jsonb(p) - 'user_id' from teacher_profiles p join auth.users u on u.id = p.user_id where lower(u.email) = lower(trim(p_email)));
end $$;
revoke all on function public.admin_teacher_profile(text) from public, anon;
grant execute on function public.admin_teacher_profile(text) to authenticated;

-- تحقق: الدوال موجودة (5 صفوف)
select proname from pg_proc where proname in ('profile_get', 'profile_save', 'admin_profile_stats', 'admin_teacher_profile', 'device_checkin') order by 1;
