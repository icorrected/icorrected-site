-- 019: تقدم التلميذ في الدروس (الفيديو v، الملخص s، اللوحة f، التمارين q مع أحسن نتيجة من 5).
-- لا اسم ولا قسم: رقم الحساب ورمز الدرس فقط. يُحذف مع الحساب. آمن عند إعادة التشغيل.
create table if not exists public.ss_lesson_prog (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson  text not null,
  v boolean not null default false,
  s boolean not null default false,
  f boolean not null default false,
  q boolean not null default false,
  best smallint not null default 0,
  at timestamptz not null default now(),
  primary key (user_id, lesson)
);
alter table public.ss_lesson_prog enable row level security;
revoke all on public.ss_lesson_prog from anon, authenticated;

create or replace function public.ss_lessons()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((select jsonb_object_agg(lesson, jsonb_build_object('v', v, 's', s, 'f', f, 'q', q, 'b', best))
                   from ss_lesson_prog where user_id = auth.uid()), '{}'::jsonb);
end $$;
revoke all on function public.ss_lessons() from public, anon;
grant execute on function public.ss_lessons() to authenticated;

-- مرحلة تمّت. لا ترجع مرحلة إلى الوراء، والنتيجة تبقى الأحسن
create or replace function public.ss_lesson_mark(p_lesson text, p_step text, p_score int default 0)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_lesson is null or p_lesson !~ '^[123]ac-o(0[1-9]|1[0-9])$' then raise exception 'bad lesson'; end if;
  if p_step is null or p_step not in ('v', 's', 'f', 'q') then raise exception 'bad step'; end if;
  insert into ss_lesson_prog as t (user_id, lesson, v, s, f, q, best)
  values (auth.uid(), p_lesson, p_step = 'v', p_step = 's', p_step = 'f', p_step = 'q',
          case when p_step = 'q' then greatest(0, least(5, coalesce(p_score, 0))) else 0 end)
  on conflict (user_id, lesson) do update
    set v = t.v or excluded.v, s = t.s or excluded.s, f = t.f or excluded.f, q = t.q or excluded.q,
        best = greatest(t.best, excluded.best), at = now();
end $$;
revoke all on function public.ss_lesson_mark(text, text, int) from public, anon;
grant execute on function public.ss_lesson_mark(text, text, int) to authenticated;
