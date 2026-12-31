-- iCorrected 022: الروابط القديمة (رمز التفعيل المطبوع، قبل 020) لا تحجز رمز مسار بعد الآن.
-- حساب رُبط قديمًا ولم يُفعَّل بعد كان يجعل الرمز «مستعملًا» بلا حساب مفعّل. النقط والدروس لا تُمس.
-- يُشغَّل في Supabase > SQL Editor بعد 021. إعادة تشغيله آمنة.
update public.ss_students s
   set student_user = null, linked_at = null, s_ok = null, t_ok = null
 where s.student_user is not null
   and not exists (select 1 from public.ss_accounts a where a.user_id = s.student_user and a.mh = s.mh);
