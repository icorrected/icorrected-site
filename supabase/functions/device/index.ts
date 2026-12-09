// device: يستدعيها البرنامج بعد كل دخول، مع رمز دخول الأستاذ وبصمة الحاسوب (SHA-256، لا الرقم الحقيقي).
// تسجّل الجهاز والحساب، وتمنح «منحة التسجيل» مرة واحدة لكل جهاز (القاعدة كلها في SQL: device_checkin).
// عنوان IP يُقرأ هنا من ترويسات الطلب، لا مما يرسله البرنامج، فلا يُزوَّر.
// النشر: Supabase > Edge Functions > الاسم device، مع إطفاء «Verify JWT» (التحقق يتم هنا بـ getUser).

import { createClient } from "npm:@supabase/supabase-js@2";

const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
function serviceKey(): string {
  const k = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (k) return k;
  try {
    const all = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    return String(all.default ?? Object.values(all)[0] ?? "");
  } catch {
    return "";
  }
}
const SERVICE = serviceKey();
const db = createClient(SB_URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });

function out(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return out(405, { error: "POST only" });
  if (!SERVICE || !SB_URL) {
    console.error("config missing");
    return out(500, { error: "الخدمة غير مهيأة. تواصل مع الدعم." });
  }
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return out(401, { error: "ادخل إلى حسابك ثم أعد المحاولة." });
  const { data: who, error: whoErr } = await db.auth.getUser(token);
  if (whoErr || !who?.user) return out(401, { error: "انتهت جلستك. ادخل إلى حسابك من جديد." });

  let body: any;
  try {
    const txt = await req.text();
    if (txt.length > 2000) return out(413, { error: "طلب غير صالح." });
    body = JSON.parse(txt);
  } catch {
    return out(400, { error: "طلب غير صالح." });
  }
  const device = String(body?.device ?? "").toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(device)) return out(400, { error: "طلب غير صالح." });

  // عنوان الأستاذ كما يراه الخادم (Cloudflare/Supabase يضعانه في الترويسات)
  const ip = (req.headers.get("cf-connecting-ip") || (req.headers.get("x-forwarded-for") ?? "").split(",")[0] || "").trim().slice(0, 64);

  const r = await db.rpc("device_checkin", { p_user: who.user.id, p_device: device, p_ip: ip || null });
  if (r.error) {
    console.error("checkin", who.user.id, r.error.message);
    return out(500, { error: "تعذّر التحقق الآن. أعد المحاولة لاحقًا." });
  }
  return out(200, r.data ?? {});
});
