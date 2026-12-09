-- 006: أرقام الأسعار العامة للصفحة الرئيسية (زائر غير مسجل). شغّله مرة واحدة في SQL Editor.
-- تعيد الباقات، وقيمة CC للدولار، وعدد أوراق هدية التسجيل فقط. لا RIB ولا حدود ولا أي إعداد آخر.
create or replace function public.public_pricing()
returns jsonb
language sql security definer stable
set search_path = public
as $$
  select jsonb_build_object(
    'packages', coalesce((select value->'list' from settings where key = 'packages'), '[]'::jsonb),
    'cc_per_usd', (select (value->>'cc_per_usd')::numeric from settings where key = 'cc'),
    'grant_papers', (select (value->>'papers')::int from settings where key = 'grant'));
$$;
revoke all on function public.public_pricing() from public;
grant execute on function public.public_pricing() to anon, authenticated;
