// ss-tpl: يولّد قوالب تمارين فضاء التلميذ (Gemini المجاني). يستدعيها متصفح التلميذ أو لوحة المدير برمز دخول صاحبها.
// ما يُرسَل إلى Gemini: عنوان السؤال، والجواب النموذجي للأستاذ، والمادة. لا اسم، ولا نقطة، ولا جواب تلميذ.
// كل قالب يُفحص هنا قبل حفظه (بنفس الملف الذي تستعمله صفحة التلميذ: _shared/tpl.js)، ويُرفض كل قالب لا يعطي تمرينًا صالحًا.
// النشر: Supabase > Edge Functions > الاسم ss-tpl، مع إطفاء «Verify JWT» (التحقق هنا بـ getUser).
// السر: GEMINI_API_KEY (Supabase > Edge Functions > Secrets). لا يوضع المفتاح أبدًا في البرنامج أو الموقع أو التطبيق.

import { createClient } from "npm:@supabase/supabase-js@2";
import "../_shared/tpl.js";
// deno-lint-ignore no-explicit-any
const ICTPL = (globalThis as any).ICTPL;

const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
const GEMINI = Deno.env.get("GEMINI_API_KEY") ?? "";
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
const CORS = { "access-control-allow-origin": "https://icorrected.ma", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info", "access-control-allow-methods": "POST, OPTIONS" };
const out = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...CORS } });

const PROMPT = (s: { t?: string; model?: string; ex?: string }, subject: string) => `You write ONE practice exercise TEMPLATE for a Moroccan middle-school student who got this exam question wrong.
Subject: ${subject || "Mathématiques"}
Exam question (title): ${String(s.t || "").slice(0, 300)}
Teacher's model answer: ${String(s.model || "").slice(0, 800)}

Return ONLY a JSON object, same skill as the question, written in the language of the question (usually French), with random integer parameters so the exercise changes every day:
{"v":1,"vars":{"a":{"min":2,"max":9,"not":[0]}},"q":"exercise text using {a} placeholders and {=a+b} for computed values","answer":"arithmetic expression in the vars giving the exact answer","wrong":["3 expressions giving typical WRONG answers (sign error, forgotten step…)"],"explain":"one short sentence of method, may use {ans}","int":true}
Rules: answers must be numbers computable with + - * / ^ and parentheses only (exact fractions allowed); use "int":true when the answer should be an integer; keep numbers small; no LaTeX, write × ÷ − and fractions as a/b.
If the skill cannot be expressed with a numeric answer, use instead {"v":1,"vars":{},"q":"…","answer_text":"correct option","wrong_text":["…","…","…"],"explain":"…"}.`;

async function gemini(model: string, prompt: string): Promise<unknown> {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": GEMINI },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0.4, maxOutputTokens: 1200 } }),
  });
  if (!r.ok) throw new Error("Gemini " + r.status + ": " + (await r.text()).replace(/\s+/g, " ").slice(0, 220));
  const j = await r.json();
  const txt = j?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  return JSON.parse(String(txt).replace(/^```json\s*|```$/g, ""));
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return out(405, { error: "POST only" });
  if (!SERVICE || !SB_URL || !GEMINI || !ICTPL) return out(503, { error: "توليد التمارين غير مهيأ بعد." });
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  const { data: who, error } = await db.auth.getUser(token);
  if (error || !who?.user) return out(401, { error: "ادخل إلى حسابك من جديد." });
  const { data: cfg } = await db.from("settings").select("value").eq("key", "ss").maybeSingle();
  const model = String((cfg?.value as Record<string, unknown>)?.model || "gemini-3.5-flash-lite");
  const { data: rows, error: e2 } = await db.rpc("ss_tpl_take", { p_n: 3 });
  if (e2) return out(500, { error: "تعذّر الوصول إلى القوالب." });
  let made = 0, failed = 0;
  const errors: string[] = [];
  for (const row of (rows ?? []) as Array<{ qk: string; subject: string; src: Record<string, string> }>) {
    let tpl: unknown = null, ok = false;
    try {
      tpl = await gemini(model, PROMPT(row.src || {}, row.subject || ""));
      const w = ICTPL.why(tpl);
      ok = !w && JSON.stringify(tpl).length < 4000;
      if (!ok) errors.push("قالب مرفوض (" + (w || "طويل جدًا") + "): " + JSON.stringify(tpl).slice(0, 200));
    } catch (e) {
      ok = false;
      errors.push(String((e as Error)?.message || e).slice(0, 300));
    }
    if (!ok) console.error("ss-tpl", row.qk.slice(0, 8), errors[errors.length - 1]);
    await db.rpc("ss_tpl_save", { p_qk: row.qk, p_tpl: ok ? tpl : null, p_ok: ok });
    ok ? made++ : failed++;
  }
  return out(200, { ok: true, made, failed, model, errors: errors.slice(0, 3) });
});
