-- iCorrected 021: حسابان يطلبان رمز مسار واحد. التلميذ المرفوض يخبر أستاذه، تتوقف النقط عن الحسابين، والأستاذ (أو الإدارة) يقرر من هو التلميذ.
-- الخاسر يُمنع نهائيًا من رمز مسار هذا. يُشغَّل في Supabase > SQL Editor بعد 020. إعادة تشغيله آمنة.

-- ============================ الجداول ============================
create table if not exists public.ss_claims (
  id         bigint generated always as identity primary key,
  mh         text not null,
  dh         text not null,
  level      text not null,
  cls        text,
  claimer    uuid not null references auth.users(id) on delete cascade,
  holder     uuid references auth.users(id) on delete set null,
  teachers   uuid[] not null default '{}',                             -- أساتذة أكّدهم صاحب الحساب الأول قبل الطلب
  approved   uuid[] not null default '{}',                             -- منهم من كان قد وافق: تعود موافقته إن ربح الحساب الأول
  frozen     boolean not null default false,
  state      text not null default 'open' check (state in ('open', 'done')),
  at         timestamptz not null default now(),
  winner     uuid,
  decided_by uuid,
  decided_at timestamptz
);
create unique index if not exists ss_claims_one on public.ss_claims (claimer) where state = 'open';      -- طلب واحد مفتوح لكل حساب
create index if not exists ss_claims_mh on public.ss_claims (mh, state);
create table if not exists public.ss_block (
  id      bigint generated always as identity primary key,
  mh      text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  by_id   uuid,
  at      timestamptz not null default now(),
  unique (mh, user_id)
);
do $$ declare t text; begin
  foreach t in array array['ss_claims', 'ss_block'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ============================ دوال داخلية ============================
create or replace function public._ss_mail(p uuid)
returns text language sql stable security definer set search_path = public, auth
as $$ select left(split_part(email, '@', 1), 2) || '•••@' || split_part(email, '@', 2) from auth.users where id = p $$;

create or replace function public._ss_claimed(p_mh text)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from ss_claims where mh = p_mh and state = 'open') $$;

-- فحوص مشتركة بين التفعيل وطلب الرمز: {err} أو {mh, dh}
create or replace function public._ss_check(u uuid, p_massar text, p_dob date, p_level text)
returns jsonb
language plpgsql security definer
set search_path = public, auth
as $$
declare a ss_accounts; m text; vmh text; vdh text; nf int;
begin
  select * into a from ss_accounts where user_id = u;
  if a.state = 'suspended' then return jsonb_build_object('err', 'suspended'); end if;
  if not public._ss_otp(a.reset_at) then return jsonb_build_object('err', 'code'); end if;
  if a.pw0 is not null and a.pw0 = (select md5(coalesce(encrypted_password, '')) from auth.users where id = u) then return jsonb_build_object('err', 'password'); end if;
  if exists (select 1 from ss_claims where claimer = u and state = 'open') then return jsonb_build_object('err', 'claim'); end if;
  m := public._ss_norm(p_massar);
  if m !~ '^[A-Z]{1,2}[0-9]{7,10}$' then return jsonb_build_object('err', 'massar'); end if;
  if p_dob is null or p_dob > current_date - 1800 or p_dob < current_date - 15000 then return jsonb_build_object('err', 'dob'); end if;
  if p_level is null or p_level not in ('1AC', '2AC', '3AC') then return jsonb_build_object('err', 'level'); end if;
  select count(*) into nf from ss_link_fail where user_id = u and at > now() - interval '15 minutes';
  if nf >= 5 then return jsonb_build_object('err', 'locked'); end if;
  vmh := public._ss_h('icss1|' || m); vdh := public._ss_h('icss1|' || m || '|' || to_char(p_dob, 'YYYY-MM-DD'));
  if exists (select 1 from ss_block where mh = vmh and user_id = u) then return jsonb_build_object('err', 'blocked'); end if;
  select count(*) into nf from ss_link_fail f where f.mh = vmh and f.at > now() - interval '1 day';
  if nf >= 10 then return jsonb_build_object('err', 'locked'); end if;
  -- رمز مسار معروف عند أستاذ بتاريخ ازدياد آخر، ولا أستاذ يوافقه: خطأ
  if exists (select 1 from ss_students s where s.mh = vmh and s.dh is not null and s.dh <> vdh)
     and not exists (select 1 from ss_students s where s.mh = vmh and (s.dh is null or s.dh = vdh)) then
    insert into ss_link_fail (user_id, mh) values (u, vmh);
    return jsonb_build_object('err', 'no match');
  end if;
  return jsonb_build_object('mh', vmh, 'dh', vdh);
end $$;

-- الحسابات المتنافسة على رمز واحد: صاحب الحساب الأول ثم من طلبه بعده
create or replace function public._ss_claim_rows(p_teacher uuid)
returns jsonb
language sql stable security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(g order by g.at), '[]'::jsonb) from (
    select min(c.id) id, min(c.at) at, bool_or(c.frozen) frozen,
      (select s.no from ss_students s where s.mh = c.mh and (p_teacher is null or s.teacher_id = p_teacher) order by s.updated_at desc limit 1) "no",
      coalesce((select s.cls from ss_students s where s.mh = c.mh and (p_teacher is null or s.teacher_id = p_teacher) order by s.updated_at desc limit 1), max(c.cls)) cls,
      (select jsonb_agg(distinct public._ss_name(t)) from ss_claims k, unnest(k.teachers) t where k.mh = c.mh and k.state = 'open') teachers,
      coalesce((select jsonb_agg(jsonb_build_object('id', h, 'name', public._ss_name(h), 'mail', public._ss_mail(h), 'first', true,
                  'at', (select a.activated_at from ss_accounts a where a.user_id = h), 'last', (select max(v.last) from ss_visits v where v.user_id = h)))
                from (select distinct k.holder h from ss_claims k where k.mh = c.mh and k.state = 'open' and k.holder is not null) hh), '[]'::jsonb)
      || jsonb_agg(jsonb_build_object('id', c.claimer, 'name', public._ss_name(c.claimer), 'mail', public._ss_mail(c.claimer), 'first', false, 'at', c.at, 'last', null) order by c.at) who
    from ss_claims c
    where c.state = 'open' and (p_teacher is null or p_teacher = any(c.teachers)
      or exists (select 1 from ss_students s where s.teacher_id = p_teacher and s.mh = c.mh and s.student_user = c.holder and s.s_ok))
    group by c.mh) g
$$;

do $$ declare f text; begin
  foreach f in array array['_ss_mail(uuid)', '_ss_claimed(text)', '_ss_check(uuid, text, date, text)', '_ss_claim_rows(uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
  end loop;
end $$;

-- ============================ التلميذ ============================
create or replace function public.ss_activate(p_massar text, p_dob date, p_level text, p_cls text default null)
returns jsonb
language plpgsql security definer
set search_path = public, auth
as $$
declare u uuid := auth.uid(); a ss_accounts; k jsonb; vmh text;
begin
  if u is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if not public._ss_on() then raise exception 'ss off'; end if;
  if exists (select 1 from admins where user_id = u) then raise exception 'admin account'; end if;
  insert into ss_accounts (user_id) values (u) on conflict do nothing;
  select * into a from ss_accounts where user_id = u for update;
  if a.state = 'active' then return jsonb_build_object('ok', true); end if;
  k := public._ss_check(u, p_massar, p_dob, p_level);
  if k ? 'err' then return k || '{"ok": false}'::jsonb; end if;
  vmh := k->>'mh';
  if public._ss_claimed(vmh) or exists (select 1 from ss_accounts x where x.mh = vmh and x.user_id <> u)
     or exists (select 1 from ss_students s where s.mh = vmh and s.student_user is not null and s.student_user <> u) then
    insert into ss_link_fail (user_id, mh) values (u, vmh);
    return jsonb_build_object('ok', false, 'err', 'taken');
  end if;
  begin
    update ss_accounts set state = 'active', mh = vmh, dh = k->>'dh', level = p_level, cls = nullif(left(trim(coalesce(p_cls, '')), 20), ''), activated_at = now(), pw0 = null where user_id = u;
  exception when unique_violation then return jsonb_build_object('ok', false, 'err', 'taken'); end;
  perform public._ss_autolink(u);
  insert into ss_log (user_id, by_id, who, act) values (u, u, 'self', 'activate');
  return jsonb_build_object('ok', true);
end $$;

-- «هذا رمزي أنا، أخبر أستاذي»: تتوقف نقط الحساب الأول حتى القرار. إن سبق أن قرر أستاذ أن الحساب الأول هو التلميذ لا تتوقف نقطه ثانية
create or replace function public.ss_claim(p_massar text, p_dob date, p_level text, p_cls text default null)
returns jsonb
language plpgsql security definer
set search_path = public, auth
as $$
declare u uuid := auth.uid(); a ss_accounts; k jsonb; vmh text; h uuid; ts uuid[]; ap uuid[]; settled boolean; prev ss_claims;
begin
  if u is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if not public._ss_on() then raise exception 'ss off'; end if;
  if exists (select 1 from admins where user_id = u) then raise exception 'admin account'; end if;
  insert into ss_accounts (user_id) values (u) on conflict do nothing;
  select * into a from ss_accounts where user_id = u for update;
  if a.state = 'active' then return jsonb_build_object('ok', false, 'err', 'active'); end if;
  k := public._ss_check(u, p_massar, p_dob, p_level);
  if k ? 'err' then return k || '{"ok": false}'::jsonb; end if;
  vmh := k->>'mh';
  perform pg_advisory_xact_lock(hashtext(vmh));
  select * into prev from ss_claims where mh = vmh and state = 'open' order by id limit 1;
  if prev.id is not null then h := prev.holder;
  else
    select x.user_id into h from ss_accounts x where x.mh = vmh and x.user_id <> u;
    if h is null then select s.student_user into h from ss_students s where s.mh = vmh and s.student_user is not null and s.student_user <> u limit 1; end if;
    if h is null then return jsonb_build_object('ok', false, 'err', 'free'); end if;
  end if;
  settled := exists (select 1 from ss_claims where mh = vmh and state = 'done' and winner = h);
  if prev.id is not null then ts := prev.teachers; ap := prev.approved;
  else
    select coalesce(array_agg(teacher_id), '{}'), coalesce(array_agg(teacher_id) filter (where t_ok is not null), '{}') into ts, ap
      from ss_students where mh = vmh and student_user = h and s_ok;
    if not settled then update ss_students set t_ok = null where mh = vmh and student_user = h; end if;
  end if;
  insert into ss_claims (mh, dh, level, cls, claimer, holder, teachers, approved, frozen)
    values (vmh, k->>'dh', p_level, nullif(left(trim(coalesce(p_cls, '')), 20), ''), u, h, ts, ap, not settled);
  insert into ss_log (user_id, by_id, who, act, cls) values (u, u, 'self', 'claim', nullif(left(trim(coalesce(p_cls, '')), 20), ''));
  return jsonb_build_object('ok', true);
end $$;

-- open: طلبي ينتظر القرار · hold: نقطي متوقفة لأن حسابًا آخر يطلب رمزي · lost: قرر الأستاذ أن رمز مسار ليس لي
create or replace function public.ss_claim_me()
returns jsonb
language sql stable security definer
set search_path = public
as $$
  select jsonb_build_object(
    'open', exists (select 1 from ss_claims where claimer = auth.uid() and state = 'open'),
    'teacher', exists (select 1 from ss_claims where claimer = auth.uid() and state = 'open' and cardinality(teachers) > 0),
    'hold', exists (select 1 from ss_claims where holder = auth.uid() and state = 'open' and frozen),
    'lost', exists (select 1 from ss_block where user_id = auth.uid()))
$$;

-- ============================ الأستاذ ============================
create or replace function public.ss_approve(p_ids uuid[])
returns int
language plpgsql security definer
set search_path = public
as $$
declare n int;
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  update ss_students set t_ok = now() where teacher_id = auth.uid() and student_user = any(p_ids) and s_ok and t_ok is null and not public._ss_claimed(mh);
  get diagnostics n = row_count; return n;
end $$;

-- «ليس هو التلميذ»: يُمنع هذا الحساب نهائيًا من رمز مسار نفسه، كي لا يعود قبل صاحبه
create or replace function public.ss_deactivate(p_id uuid, p_reason text)
returns void
language plpgsql security definer
set search_path = public
as $$
declare c text; vmh text;
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select cls, mh into c, vmh from ss_students where teacher_id = auth.uid() and student_user = p_id and s_ok limit 1;
  if c is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if (select state from ss_accounts where user_id = p_id) = 'suspended' then raise exception 'suspended'; end if;   -- إيقاف الإدارة لا يلغيه الأستاذ
  if public._ss_claimed(vmh) then raise exception 'claim open'; end if;                                            -- القرار من بطاقة «حسابان يطلبان الرمز نفسه»
  if p_reason = 'ليس هو التلميذ' then insert into ss_block (mh, user_id, by_id) values (vmh, p_id, auth.uid()) on conflict do nothing; end if;
  perform public._ss_reset(p_id, 'new');
  insert into ss_log (user_id, by_id, who, act, reason, cls) values (p_id, auth.uid(), 'teacher', 'reset', left(p_reason, 200), c);
end $$;

create or replace function public.ss_claim_list()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  return public._ss_claim_rows(auth.uid());
end $$;

-- القرار: p_winner = الحساب الصحيح، أو فارغ = لا أحد منهما. كل حساب آخر يُمنع نهائيًا من هذا الرمز
create or replace function public.ss_claim_decide(p_id bigint, p_winner uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
declare u uuid := auth.uid(); adm boolean := public.is_admin(); vmh text; c ss_claims; w ss_claims; x uuid; act text;
begin
  if u is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select mh into vmh from ss_claims where id = p_id;
  if vmh is null then raise exception 'not found'; end if;
  perform pg_advisory_xact_lock(hashtext(vmh));
  select * into c from ss_claims where mh = vmh and state = 'open' order by id limit 1;
  if c.id is null then raise exception 'not found'; end if;
  if not adm and not (u = any(c.teachers) or exists (select 1 from ss_students s where s.teacher_id = u and s.mh = vmh and s.student_user = c.holder and s.s_ok)) then
    raise exception 'forbidden' using errcode = '42501'; end if;
  select * into w from ss_claims where mh = vmh and state = 'open' and claimer = p_winner;
  if p_winner is not null and w.id is null and p_winner is distinct from c.holder then raise exception 'bad winner'; end if;
  if w.id is not null and (select state from ss_accounts where user_id = p_winner) is distinct from 'new' then raise exception 'suspended'; end if;

  for x in select claimer from ss_claims where mh = vmh and state = 'open' union select c.holder where c.holder is not null loop
    act := case when x = p_winner then 'claim_win' else 'claim_lose' end;
    if x is distinct from p_winner then
      insert into ss_block (mh, user_id, by_id) values (vmh, x, u) on conflict do nothing;
      if x = c.holder and (exists (select 1 from ss_accounts where user_id = x and mh = vmh) or exists (select 1 from ss_students where student_user = x and mh = vmh)) then
        perform public._ss_reset(x, case when (select state from ss_accounts where user_id = x) = 'suspended' then 'suspended' else 'new' end);
      end if;
    end if;
    insert into ss_log (user_id, by_id, who, act, cls) values (x, u, case when adm then 'admin' else 'teacher' end, act, c.cls);
  end loop;
  update ss_claims set state = 'done', winner = p_winner, decided_by = u, decided_at = now() where mh = vmh and state = 'open';

  if w.id is not null then
    update ss_accounts set state = 'active', mh = vmh, dh = w.dh, level = w.level, cls = w.cls, activated_at = now(), pw0 = null where user_id = p_winner;
    perform public._ss_autolink(p_winner);
    update ss_students set s_ok = true, t_ok = now() where teacher_id = u and mh = vmh and student_user = p_winner;     -- طلب التلميذ أن يُخبَر أستاذه، والأستاذ أكّده
  elsif p_winner is not null then
    update ss_students set t_ok = now() where mh = vmh and student_user = p_winner and s_ok and (teacher_id = any(c.approved) or teacher_id = u) and t_ok is null;
  end if;
  if adm then insert into ledger_admin (admin_id, action, detail) values (u, 'ss:claim', jsonb_build_object('claim', p_id, 'winner', p_winner)); end if;
end $$;

-- ============================ الإدارة ============================
create or replace function public.admin_ss_claims()
returns jsonb
language plpgsql stable security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object('open', public._ss_claim_rows(null),
    'blocks', coalesce((select jsonb_agg(z order by z.at desc) from (
      select b.id, b.at, public._ss_name(b.user_id) as name, u.email, y.email by_email from ss_block b join auth.users u on u.id = b.user_id left join auth.users y on y.id = b.by_id order by b.at desc limit 100) z), '[]'::jsonb));
end $$;

create or replace function public.admin_ss_unblock(p_id bigint)
returns void
language plpgsql security definer
set search_path = public
as $$
declare x uuid;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from ss_block where id = p_id returning user_id into x;
  if x is null then raise exception 'not found'; end if;
  insert into ss_log (user_id, by_id, who, act) values (x, auth.uid(), 'admin', 'unblock');
  insert into ledger_admin (admin_id, action, detail) values (auth.uid(), 'ss:unblock', jsonb_build_object('user', x));
end $$;

do $$ declare f text; begin
  foreach f in array array['ss_activate(text, date, text, text)', 'ss_claim(text, date, text, text)', 'ss_claim_me()', 'ss_approve(uuid[])', 'ss_deactivate(uuid, text)', 'ss_claim_list()', 'ss_claim_decide(bigint, uuid)',
    'admin_ss_claims()', 'admin_ss_unblock(bigint)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
