-- iCorrected 014: صندوق المزامنة المشفّر بين الحاسوب وتطبيقات الأستاذ.
-- الخادم لا يقرأ شيئًا: كل «data» مشفّرة على الجهاز (AES-GCM) بمفتاح لا يصل إلى الخادم أبدًا.
-- لكل هاتف صندوق (kind='phone')، وللنسخة الاحتياطية صندوق (kind='backup') مفتاحه «رمز الاسترجاع».
-- فتح الصندوق يحتاج حساب أستاذ (فلا يملأ غريب قاعدة البيانات)؛ بعدها يكفي سر الصندوق، فيعمل الهاتف بلا حساب.
-- يُشغَّل مرة واحدة في Supabase > SQL Editor. إعادة تشغيله آمنة.

create table if not exists public.sync_boxes (
  box         text primary key,
  secret_hash text not null,
  teacher_id  uuid not null references auth.users(id) on delete cascade,
  kind        text not null default 'phone' check (kind in ('phone', 'backup')),
  created_at  timestamptz not null default now(),
  seen_at     timestamptz not null default now()
);
create index if not exists sync_boxes_teacher on public.sync_boxes (teacher_id);
alter table public.sync_boxes enable row level security;
revoke all on public.sync_boxes from anon, authenticated;

create sequence if not exists public.sync_seq;
revoke all on sequence public.sync_seq from anon, authenticated;

-- dir: up (الهاتف ← الحاسوب)، down (رد الحاسوب على رسالة)، state (آخر نسخة من بيانات، تُستبدل)
create table if not exists public.sync_items (
  box  text not null references public.sync_boxes(box) on delete cascade,
  dir  text not null check (dir in ('up', 'down', 'state')),
  k    text not null,
  seq  bigint not null default nextval('public.sync_seq'),
  data text not null,
  at   timestamptz not null default now(),
  primary key (box, dir, k)
);
alter table public.sync_items enable row level security;
revoke all on public.sync_items from anon, authenticated;

create or replace function public._sync_box(p_box text, p_secret text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.sync_boxes set seen_at = now()
   where box = p_box and secret_hash = encode(sha256(convert_to(coalesce(p_secret, ''), 'UTF8')), 'hex');
  if not found then raise exception 'sync_denied'; end if;
end $$;
revoke all on function public._sync_box(text, text) from public, anon, authenticated;

create or replace function public.sync_open(p_box text, p_hash text, p_kind text default 'phone')
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'sync_login'; end if;
  if p_box !~ '^[0-9a-f]{32}$' or p_hash !~ '^[0-9a-f]{64}$' or p_kind not in ('phone', 'backup') then
    raise exception 'sync_bad';
  end if;
  if exists (select 1 from public.sync_boxes where box = p_box) then
    if exists (select 1 from public.sync_boxes where box = p_box and teacher_id = u) then
      return jsonb_build_object('ok', true);
    end if;
    raise exception 'sync_denied';
  end if;
  -- الأقدم استعمالًا يُحذف حين يمتلئ العدد (هواتف قديمة أُعيد ربطها)
  delete from public.sync_boxes where box in (
    select box from public.sync_boxes where teacher_id = u and kind = p_kind
     order by seen_at desc offset (case when p_kind = 'phone' then 9 else 1 end));
  insert into public.sync_boxes (box, secret_hash, teacher_id, kind) values (p_box, p_hash, u, p_kind);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.sync_open(text, text, text) from public, anon;
grant execute on function public.sync_open(text, text, text) to authenticated;

create or replace function public.sync_put(p_box text, p_secret text, p_dir text, p_k text, p_data text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare total bigint; n int; s bigint;
begin
  perform public._sync_box(p_box, p_secret);
  if p_dir not in ('up', 'down', 'state') or length(coalesce(p_k, '')) not between 1 and 80 then raise exception 'sync_bad'; end if;
  if length(coalesce(p_data, '')) > 6000000 then raise exception 'sync_big'; end if;
  delete from public.sync_items where box = p_box and dir <> 'state' and at < now() - interval '90 days';
  delete from public.sync_items where box = p_box and dir = p_dir and k = p_k;
  select coalesce(sum(length(data)), 0), count(*) into total, n from public.sync_items where box = p_box;
  if total + length(p_data) > 20000000 or n >= 500 then raise exception 'sync_full'; end if;
  insert into public.sync_items (box, dir, k, data) values (p_box, p_dir, p_k, p_data) returning seq into s;
  return jsonb_build_object('ok', true, 'seq', s);
end $$;
revoke all on function public.sync_put(text, text, text, text, text) from public;
grant execute on function public.sync_put(text, text, text, text, text) to anon, authenticated;

-- p_have = {k: seq} لما يملكه الطالب فلا يُعاد إرساله. يُرسل بالترتيب حتى نحو 6 ميغا، و more = بقي شيء
create or replace function public.sync_get(p_box text, p_secret text, p_dir text, p_have jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r record; out jsonb := '[]'::jsonb; size bigint := 0; more boolean := false;
begin
  perform public._sync_box(p_box, p_secret);
  for r in select k, seq, data, extract(epoch from at) as t from public.sync_items
            where box = p_box and dir = p_dir order by seq loop
    continue when (p_have ->> r.k) = r.seq::text;
    if size > 0 and size + length(r.data) > 6000000 then more := true; exit; end if;
    size := size + length(r.data);
    out := out || jsonb_build_object('k', r.k, 'seq', r.seq, 't', r.t, 'data', r.data);
  end loop;
  return jsonb_build_object('items', out, 'more', more);
end $$;
revoke all on function public.sync_get(text, text, text, jsonb) from public;
grant execute on function public.sync_get(text, text, text, jsonb) to anon, authenticated;

create or replace function public.sync_del(p_box text, p_secret text, p_dir text, p_keys text[])
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public._sync_box(p_box, p_secret);
  delete from public.sync_items where box = p_box and dir = p_dir and k = any(p_keys);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.sync_del(text, text, text, text[]) from public;
grant execute on function public.sync_del(text, text, text, text[]) to anon, authenticated;

create or replace function public.sync_close(p_box text, p_secret text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public._sync_box(p_box, p_secret);
  delete from public.sync_boxes where box = p_box;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.sync_close(text, text) from public;
grant execute on function public.sync_close(text, text) to anon, authenticated;
