-- iCorrected 017: تواصل تطبيقي الهاتف (iCorrected ودفتر النصوص) عبر حساب الأستاذ، دون برنامج الحاسوب.
-- الدفتر يرفع: استعمال الزمن، العطل، الدروس المنجزة، الواجبات. iCorrected يرفع: رموز الأقسام وعدد التلاميذ.
-- لا أسماء تلاميذ ولا غياب ولا نقط ولا صور. كل أستاذ يقرأ بياناته وحده، عبر الدالتين فقط.
-- يُشغَّل مرة واحدة في Supabase > SQL Editor، بعد 016. إعادة تشغيله آمنة.

create table if not exists public.app_link (
  user_id    uuid not null references auth.users(id) on delete cascade,
  part       text not null check (part in ('cahier', 'ic')),
  rev        bigint not null,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, part)
);
alter table public.app_link enable row level security;
revoke all on public.app_link from anon, authenticated;

create or replace function public.app_link_put(p_part text, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); r bigint; n bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  if u is null then raise exception 'login'; end if;
  if public._plan_of(u) = 'closed' then raise exception 'closed'; end if;
  if p_part is null or p_part not in ('cahier', 'ic') or p_data is null or jsonb_typeof(p_data) <> 'object' then raise exception 'bad'; end if;
  if length(p_data::text) > 1500000 then raise exception 'too big'; end if;
  insert into app_link (user_id, part, rev, data) values (u, p_part, n, p_data)
  on conflict (user_id, part) do update set rev = greatest(app_link.rev + 1, n), data = excluded.data, updated_at = now()
  returning rev into r;
  return jsonb_build_object('ok', true, 'rev', r);
end $$;
revoke all on function public.app_link_put(text, jsonb) from public, anon;
grant execute on function public.app_link_put(text, jsonb) to authenticated;

-- p_have: آخر نسخة عند التطبيق؛ إن لم تتغير لا تُرسل البيانات من جديد
create or replace function public.app_link_get(p_part text, p_have bigint default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := auth.uid(); l record;
begin
  if u is null then raise exception 'login'; end if;
  if public._plan_of(u) = 'closed' then raise exception 'closed'; end if;
  select rev, data into l from app_link where user_id = u and part = p_part;
  if not found then return jsonb_build_object('rev', 0); end if;
  if l.rev = coalesce(p_have, 0) then return jsonb_build_object('rev', l.rev); end if;
  return jsonb_build_object('rev', l.rev, 'data', l.data);
end $$;
revoke all on function public.app_link_get(text, bigint) from public, anon;
grant execute on function public.app_link_get(text, bigint) to authenticated;
