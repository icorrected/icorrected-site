-- 005: رصيد Anthropic المقدَّر + سماح بحفظ إعداداته. شغّله مرة واحدة في SQL Editor.
-- المبدأ: يكتب المالك الرصيد الذي يراه في console.anthropic.com (balance_usd) فنحفظه مع وقته،
-- ثم نطرح كلفة كل النداءات التي مرّت من البروكسي بعد ذلك الوقت.

insert into public.settings (key, value) values
  ('anthropic', '{"balance_usd":0,"as_of":null,"warn_usd":5}')
on conflict (key) do nothing;

create or replace function public.admin_set_setting(p_key text, p_value jsonb)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not exists (select 1 from admins where user_id = auth.uid() and role = 'owner') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_key not in ('prices', 'cc', 'limits', 'packages', 'bank', 'fixed', 'grant', 'anthropic') or jsonb_typeof(p_value) <> 'object' then raise exception 'bad setting'; end if;
  insert into settings (key, value, updated_at, updated_by) values (p_key, p_value, now(), auth.uid())
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
  insert into ledger_admin (admin_id, action, detail) values (auth.uid(), 'setting:' || p_key, p_value);
end $$;
revoke all on function public.admin_set_setting(text, jsonb) from public, anon;

create or replace function public.admin_anthropic()
returns jsonb
language plpgsql security definer stable
set search_path = public
as $$
declare s jsonb; t timestamptz; spent numeric; bal numeric; daily numeric;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select value into s from settings where key = 'anthropic';
  bal := coalesce((s->>'balance_usd')::numeric, 0);
  t := nullif(s->>'as_of', '')::timestamptz;
  if t is null then
    return jsonb_build_object('set', false, 'warn_usd', coalesce((s->>'warn_usd')::numeric, 5));
  end if;
  select coalesce(sum(cost_usd), 0) into spent from usage where created_at >= t;
  select coalesce(sum(cost_usd), 0) / 7 into daily from usage where created_at >= now() - interval '7 days';
  return jsonb_build_object('set', true, 'balance_usd', bal, 'as_of', t, 'spent_usd', round(spent, 4),
    'left_usd', round(bal - spent, 4), 'daily_usd', round(daily, 4),
    'days_left', case when daily > 0 then round((bal - spent) / daily, 1) end,
    'warn_usd', coalesce((s->>'warn_usd')::numeric, 5));
end $$;
revoke all on function public.admin_anthropic() from public, anon;
grant execute on function public.admin_anthropic() to authenticated;
