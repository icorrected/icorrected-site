-- iCorrected: دور المدير + دالتان للوحة الإدارة.   يُشغَّل مرة واحدة في Supabase > SQL Editor.
-- لا يغيّر جدول wallets ولا صلاحيات الأساتذة.

-- 1) جدول المديرين: لا يقرؤه ولا يكتبه أحد عبر الإنترنت (RLS مفعّل بلا أي سياسة، وسُحبت الصلاحيات).
create table if not exists public.admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  role       text not null default 'owner' check (role in ('owner','finance','support')),
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

-- 2) هل صاحب الطلب مدير؟ (تعمل بصلاحيات مالك الدالة، وتقرأ جدولًا مغلقًا)
create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 3) قائمة الأساتذة وأرصدتهم للمدير فقط (بريد، تاريخ، تأكيد، رصيد). لا أسماء تلاميذ ولا نقط.
create or replace function public.admin_teachers()
returns table (user_id uuid, email text, created_at timestamptz, last_sign_in_at timestamptz, confirmed boolean, balance numeric)
language plpgsql stable security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select u.id, u.email::text, u.created_at, u.last_sign_in_at,
           (u.email_confirmed_at is not null), coalesce(w.balance, 0)::numeric
    from auth.users u
    left join public.wallets w on w.user_id = u.id
    order by u.created_at desc;
end $$;
revoke all on function public.admin_teachers() from public, anon;
grant execute on function public.admin_teachers() to authenticated;

-- 4) حسابك أنت مديرًا (مالك)
insert into public.admins (user_id, role)
select id, 'owner' from auth.users where email = 'hamboxgarena@gmail.com'
on conflict (user_id) do nothing;

-- تحقق (يجب أن يظهر صف واحد بدور owner):
select a.role, u.email from public.admins a join auth.users u on u.id = a.user_id;
