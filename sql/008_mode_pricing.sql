-- iCorrected 008: ثمن مستقل لكل وضع تصحيح (توفير / متوازن / دقة).
-- يُشغَّل مرة واحدة في Supabase > SQL Editor، بعد 007، وقبل نشر الوسيط الجديد. إعادة تشغيله آمنة.
-- القيمة: settings.cc.modes = {"economy": CC لكل دولار, "balanced": …, "precision": …}، يضبطها المالك من «قيمة العملة CC».
-- البرنامج يرسل وضع الورقة في الترويسة x-ic-mode، والوسيط يمرّره هنا. بلا وضع: قيمة cc_per_usd القديمة (= متوازن).

alter table public.usage add column if not exists mode text;

create or replace function public.charge_usage(p_user uuid, p_model text, p_in int, p_out int, p_cr int, p_cw int, p_ms int, p_ref text, p_mode text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  pr jsonb; m jsonb; mk text; cost numeric; cc jsonb; md text; ccv numeric; amt numeric; nb numeric; fb numeric; fpart numeric; uid_row bigint;
begin
  if p_user is null or p_ref is null or p_ref = '' then raise exception 'bad request'; end if;
  md := case when p_mode in ('economy', 'balanced', 'precision') then p_mode end;
  select value into pr from settings where key = 'prices';
  select k into mk from jsonb_object_keys(pr->'models') as k
   where lower(coalesce(p_model, '')) like k || '%' order by length(k) desc limit 1;
  if mk is null then
    select e.key into mk from jsonb_each(pr->'models') as e order by (e.value->>'out')::numeric desc limit 1;
  end if;
  m := pr->'models'->mk;
  cost := ( greatest(p_in, 0)  * (m->>'in')::numeric
          + greatest(p_cr, 0)  * (m->>'in')::numeric * coalesce((pr->>'cache_read_x')::numeric, 0.1)
          + greatest(p_cw, 0)  * (m->>'in')::numeric * coalesce((pr->>'cache_write_x')::numeric, 1.25)
          + greatest(p_out, 0) * (m->>'out')::numeric ) / 1000000.0;
  select value into cc from settings where key = 'cc';
  ccv := coalesce(case when md is not null then nullif(cc->'modes'->>md, '')::numeric end, (cc->>'cc_per_usd')::numeric, 60);
  amt := round(cost * ccv, 4);

  insert into wallets (user_id, balance) values (p_user, 0) on conflict (user_id) do nothing;
  select free_balance into fb from wallets where user_id = p_user for update;
  fpart := least(greatest(coalesce(fb, 0), 0), amt);

  insert into usage (user_id, model, input_tokens, output_tokens, cache_read, cache_write, cost_usd, cc, free_cc, ms, ref, mode)
  values (p_user, left(coalesce(p_model, ''), 80), greatest(p_in, 0), greatest(p_out, 0), greatest(p_cr, 0), greatest(p_cw, 0),
          round(cost, 6), amt, fpart, p_ms, p_ref, md)
  on conflict (ref) do nothing
  returning id into uid_row;
  if uid_row is null then
    select balance into nb from wallets where user_id = p_user;
    return jsonb_build_object('dup', true, 'cc', 0, 'balance', coalesce(nb, 0));
  end if;

  update wallets set balance = greatest(balance - amt, 0), free_balance = greatest(free_balance - fpart, 0), updated_at = now()
   where user_id = p_user returning balance into nb;
  insert into ledger (user_id, delta, balance_after, kind, ref) values (p_user, -amt, nb, 'charge', p_ref);
  return jsonb_build_object('cc', amt, 'cost_usd', round(cost, 6), 'balance', nb, 'mode', md);
end $$;
revoke all on function public.charge_usage(uuid, text, int, int, int, int, int, text, text) from public, anon, authenticated;
grant execute on function public.charge_usage(uuid, text, int, int, int, int, int, text, text) to service_role;

-- أسعار الصفحة الرئيسية: تضيف قيمة كل وضع
create or replace function public.public_pricing()
returns jsonb
language sql security definer stable
set search_path = public
as $$
  select jsonb_build_object(
    'packages', coalesce((select value->'list' from settings where key = 'packages'), '[]'::jsonb),
    'cc_per_usd', (select (value->>'cc_per_usd')::numeric from settings where key = 'cc'),
    'modes', coalesce((select value->'modes' from settings where key = 'cc'), '{}'::jsonb),
    'grant_papers', (select (value->>'papers')::int from settings where key = 'grant'));
$$;
revoke all on function public.public_pricing() from public;
grant execute on function public.public_pricing() to anon, authenticated;

-- تحقق: الدالة الجديدة موجودة
select proname, pronargs from pg_proc where proname = 'charge_usage' order by pronargs;
