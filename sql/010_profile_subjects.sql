-- iCorrected 010: مواد الابتدائي (النشاط العلمي، الأمازيغية) في بطاقة الأستاذ، و«جميع المواد» تنفرد وحدها، وحد أقصى 5 مواد.
-- يُشغَّل مرة واحدة في Supabase > SQL Editor، بعد 009. إعادة تشغيله آمنة.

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
   where x in ('all', 'ar', 'fr', 'en', 'es', 'amz', 'math', 'sci', 'phys', 'svt', 'hg', 'islam', 'phil', 'info', 'eco', 'tech', 'art', 'other');
  if 'all' = any(subj) then subj := array['all']; end if;                       -- «جميع المواد» وحدها
  if coalesce(array_length(subj, 1), 0) > 5 then raise exception 'bad subjects'; end if;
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

-- تحقق: صف واحد
select proname from pg_proc where proname = 'profile_save';
