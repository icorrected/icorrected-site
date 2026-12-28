-- 018: إصدارات التطبيقات والتحديث الضروري. يُنفَّذ مرة في Supabase (إعادته لا تضر).
-- settings.apps = {ic:{latest,min,url,notes}, cahier:{…}, pc:{…}}
--   latest = الإصدار المنشور، min = أقل إصدار مسموح به (الأقدم منه يُقفل)، url = رابط التحميل (https)، notes = سطر يقرؤه الأستاذ.

create or replace function public._ver_ok(v text) returns boolean language sql immutable as $$
  select coalesce(v ~ '^[0-9]{1,4}(\.[0-9]{1,4}){1,2}$', false)
$$;
create or replace function public._ver_arr(v text) returns int[] language sql immutable as $$
  select (string_to_array(v, '.')::int[] || array[0, 0])[1:3]
$$;
revoke all on function public._ver_ok(text), public._ver_arr(text) from public, anon, authenticated;

-- تُقرأ قبل الدخول أيضًا (لا شيء خاص فيها)
create or replace function public.app_versions()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select value from settings where key = 'apps'), '{}'::jsonb)
$$;
revoke all on function public.app_versions() from public;
grant execute on function public.app_versions() to anon, authenticated;

create or replace function public.admin_app_set(p_app text, p_latest text, p_min text, p_url text, p_notes text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb; lo text := coalesce(nullif(trim(p_min), ''), '0.0');
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_app is null or p_app not in ('ic', 'cahier', 'pc') then raise exception 'bad app'; end if;
  if not public._ver_ok(trim(p_latest)) or not public._ver_ok(lo) then raise exception 'bad version'; end if;
  if public._ver_arr(lo) > public._ver_arr(trim(p_latest)) then raise exception 'min above latest'; end if;
  if coalesce(trim(p_url), '') !~ '^https://[^[:space:]"''<>]+$' or length(p_url) > 400 then raise exception 'bad url'; end if;
  v := jsonb_build_object('latest', trim(p_latest), 'min', lo, 'url', trim(p_url), 'notes', left(coalesce(trim(p_notes), ''), 300), 'at', now());
  insert into settings (key, value, updated_at, updated_by) values ('apps', jsonb_build_object(p_app, v), now(), auth.uid())
  on conflict (key) do update set value = settings.value || excluded.value, updated_at = now(), updated_by = auth.uid();
  insert into ledger_admin (admin_id, action, detail) values (auth.uid(), 'app_set', v || jsonb_build_object('app', p_app));
  return public.app_versions();
end $$;
revoke all on function public.admin_app_set(text, text, text, text, text) from public, anon;
grant execute on function public.admin_app_set(text, text, text, text, text) to authenticated;
