-- iCorrected 011: عدد الفروض في الدورة لكل مادة في بطاقة الأستاذ (tests = {"math": 3, "phys": 2}).
-- أوراق الدورة المتوقعة = الأقسام × التلاميذ × مجموع فروض كل مواده. القيمة الافتراضية لمادة بلا عدد: 2.
-- يُشغَّل مرة واحدة في Supabase > SQL Editor، بعد 010. إعادة تشغيله آمنة.

alter table public.teacher_profiles add column if not exists tests jsonb not null default '{}'::jsonb;

-- مجموع فروض الدورة لمواد أستاذ (غير المذكورة تُحسب 2)
create or replace function public._profile_tests(p_subj text[], p_tests jsonb)
returns int
language sql immutable
set search_path = public
as $$
  select coalesce(sum(case when (p_tests->>s) ~ '^[0-9]{1,2}$' then least(greatest((p_tests->>s)::int, 1), 10) else 2 end), 0)::int
  from unnest(coalesce(p_subj, '{}')) s
$$;
revoke all on function public._profile_tests(text[], jsonb) from public, anon, authenticated;

-- الدالة القديمة (10 معاملات) تُحذف حتى لا يلتبس النداء بالجديدة
drop function if exists public.profile_save(text[], text[], int, int, text, boolean, text, text, text, text);

create or replace function public.profile_save(p_subjects text[], p_levels text[], p_sections int, p_pupils int, p_sector text,
                                               p_ryada boolean, p_region text, p_province text, p_commune text, p_school text,
                                               p_tests jsonb default null)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare subj text[]; lev text[]; tst jsonb;
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select coalesce(array_agg(distinct x), '{}') into subj from unnest(coalesce(p_subjects, '{}')) x
   where x in ('all', 'ar', 'fr', 'en', 'es', 'amz', 'math', 'sci', 'phys', 'svt', 'hg', 'islam', 'phil', 'info', 'eco', 'tech', 'art', 'other');
  if 'all' = any(subj) then subj := array['all']; end if;
  if coalesce(array_length(subj, 1), 0) > 5 then raise exception 'bad subjects'; end if;
  select coalesce(array_agg(distinct x), '{}') into lev from unnest(coalesce(p_levels, '{}')) x where x in ('primary', 'college', 'lycee');
  if coalesce(array_length(subj, 1), 0) = 0 then raise exception 'bad subjects'; end if;
  if coalesce(array_length(lev, 1), 0) = 0 then raise exception 'bad levels'; end if;
  if p_sections is null or p_sections < 1 or p_sections > 60 then raise exception 'bad sections'; end if;
  if p_sector not in ('public', 'private') then raise exception 'bad sector'; end if;
  -- فروض كل مادة: رقم من 1 إلى 10، والمواد المحذوفة لا تبقى
  select coalesce(jsonb_object_agg(s, case when (p_tests->>s) ~ '^[0-9]{1,2}$' then least(greatest((p_tests->>s)::int, 1), 10) else 2 end), '{}'::jsonb)
    into tst from unnest(subj) s;
  insert into teacher_profiles (user_id, subjects, levels, sections, pupils, sector, ryada, region, province, commune, school, tests)
  values (auth.uid(), subj, lev, p_sections, least(greatest(coalesce(p_pupils, 40), 5), 80), p_sector,
          case when p_sector = 'public' then p_ryada end,
          left(nullif(trim(p_region), ''), 80), left(nullif(trim(p_province), ''), 80), left(nullif(trim(p_commune), ''), 80),
          left(nullif(trim(p_school), ''), 120), tst)
  on conflict (user_id) do update set
    subjects = excluded.subjects, levels = excluded.levels, sections = excluded.sections, pupils = excluded.pupils,
    sector = excluded.sector, ryada = excluded.ryada, region = excluded.region, province = excluded.province,
    commune = excluded.commune, school = excluded.school, tests = excluded.tests, updated_at = now();
  return public.profile_get();
end $$;
revoke all on function public.profile_save(text[], text[], int, int, text, boolean, text, text, text, text, jsonb) from public, anon;
grant execute on function public.profile_save(text[], text[], int, int, text, boolean, text, text, text, text, jsonb) to authenticated;

-- أرقام اللوحة: أوراق الدورة بمجموع فروض كل أستاذ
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
    'papers_term', (select coalesce(sum(sections * pupils * public._profile_tests(subjects, tests)), 0) from teacher_profiles),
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

-- تحقق: صفّان (profile_save و admin_profile_stats)
select proname from pg_proc where proname in ('profile_save', 'admin_profile_stats') order by 1;
