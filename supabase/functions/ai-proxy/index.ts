// ai-proxy: وسيط Anthropic لبرنامج iCorrected.
// يستقبل طلبًا بصيغة Anthropic Messages API من البرنامج مع رمز دخول الأستاذ، فيتحقق من الأستاذ ورصيده،
// ثم يرسل الطلب إلى Anthropic بمفتاح المشروع (من Secrets)، ويخصم الكلفة الفعلية، ويعيد الجواب كما هو.
// لا يحفظ الصور ولا النصوص: يسجل أرقامًا فقط (نموذج، توكن، كلفة).
// النشر: Supabase > Edge Functions > الاسم ai-proxy، مع إطفاء «Verify JWT» (التحقق يتم هنا بـ getUser).

import { createClient } from "npm:@supabase/supabase-js@2";

const ANTHROPIC_KEY = Deno.env.get("ANTHROPIC_API_KEY") ?? "";
const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";

function serviceKey(): string {
  const k = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (k) return k;
  try {   // نظام المفاتيح الجديد: {"default": "sb_secret_..."}
    const all = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    return String(all.default ?? Object.values(all)[0] ?? "");
  } catch {
    return "";
  }
}
const SERVICE = serviceKey();
const db = createClient(SB_URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });

const MODELS = new Set(["claude-haiku-5-5", "claude-sonnet-5-5"]);
const MAX_BODY = 12 * 1024 * 1024;   // 12 ميغا
const MAX_IMAGES = 40;
const MAX_MESSAGES = 20;

function fail(status: number, type: string, message: string, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify({ type: "error", error: { type, message } }), {
    status,
    headers: { "content-type": "application/json", ...extra },
  });
}

// الحارس: كل رفض أو عطل يُسجَّل حدثًا (رموز وأرقام فقط، لا محتوى الطلب). فشل التسجيل لا يوقف الطلب.
type Lvl = "info" | "warn" | "bad";
async function secLog(ip: string, kind: string, level: Lvl, user: string | null, detail: Record<string, unknown> = {}) {
  try {
    await db.rpc("sec_log", { p_kind: kind, p_level: level, p_user: user, p_ip: ip || null, p_detail: detail });
  } catch (_) { /* السجل لا يعطل التصحيح */ }
}
const GATE_LEVEL: Record<string, Lvl> = {
  no_credit: "info", rate: "warn", user_day: "warn", global_day: "bad", paused: "info", frozen: "warn",
};

const GATE: Record<string, [number, string, string, Record<string, string>]> = {
  paused: [503, "overloaded_error", "خدمة التصحيح متوقفة مؤقتًا للصيانة. سيتابع البرنامج وحده بعد قليل.", { "retry-after": "900" }],
  frozen: [403, "permission_error", "حسابك موقوف مؤقتًا. تواصل مع الدعم لإعادة تفعيله.", {}],
  no_credit: [402, "ic_no_credit", "نفد رصيدك من CC. اشحن رصيدك من صفحة حسابك ثم تابع التصحيح.", {}],
  rate: [429, "rate_limit_error", "طلبات كثيرة في وقت قصير. سيتابع البرنامج بعد لحظات.", { "retry-after": "30" }],
  user_day: [429, "rate_limit_error", "بلغت الحد اليومي للتصحيح. يتابع البرنامج غدًا، أو تواصل مع الدعم لرفع الحد.", { "retry-after": "3600" }],
  global_day: [529, "overloaded_error", "خدمة التصحيح مشغولة الآن. أعد المحاولة بعد قليل.", { "retry-after": "600" }],
};

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return fail(405, "invalid_request_error", "POST only");
  if (!new URL(req.url).pathname.endsWith("/v1/messages")) return fail(404, "not_found_error", "Unknown path");
  if (!ANTHROPIC_KEY || !SERVICE || !SB_URL) {
    console.error("config missing", { anthropic: !!ANTHROPIC_KEY, service: !!SERVICE, url: !!SB_URL });
    return fail(500, "api_error", "خدمة التصحيح غير مهيأة. تواصل مع الدعم.");
  }

  const ip = (req.headers.get("cf-connecting-ip") || (req.headers.get("x-forwarded-for") ?? "").split(",")[0] || "").trim().slice(0, 64);
  const sec = (kind: string, level: Lvl, user: string | null, detail: Record<string, unknown> = {}) => secLog(ip, kind, level, user, detail);

  // 1) من الأستاذ؟ (رمز دخول Supabase، في x-api-key أو Authorization)
  const auth = req.headers.get("authorization") ?? "";
  const token = (req.headers.get("x-api-key") || auth.replace(/^Bearer\s+/i, "")).trim();
  if (!token) {
    await sec("auth_bad", "info", null, { why: "no_token" });
    return fail(401, "authentication_error", "ادخل إلى حسابك في البرنامج ثم أعد المحاولة.");
  }
  const { data: who, error: whoErr } = await db.auth.getUser(token);
  if (whoErr || !who?.user) {
    await sec("auth_bad", "info", null, { why: "bad_token" });
    return fail(401, "authentication_error", "انتهت جلستك. ادخل إلى حسابك من جديد.");
  }
  const uid = who.user.id;
  const bad = async (why: string, msg: string, status = 400, type = "invalid_request_error") => {
    await sec("bad_request", "warn", uid, { why });
    return fail(status, type, msg);
  };

  // 2) الطلب نفسه
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return await bad("too_large", "الطلب أكبر من المسموح.", 413, "request_too_large");
  let body: any;
  try {
    const txt = await req.text();
    if (txt.length > MAX_BODY) return await bad("too_large", "الطلب أكبر من المسموح.", 413, "request_too_large");
    body = JSON.parse(txt);
  } catch {
    return await bad("json", "طلب غير صالح.");
  }
  const model = String(body?.model ?? "");
  if (!MODELS.has(model)) return await bad("model:" + model.replace(/[^a-z0-9.-]/gi, "").slice(0, 40), "نموذج غير مسموح: " + model.slice(0, 40));
  if (!Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > MAX_MESSAGES) {
    return await bad("messages", "طلب غير صالح.");
  }
  if (body.stream || body.tools || body.tool_choice || body.mcp_servers || body.container) {
    return await bad("option", "خيار غير مسموح.");
  }
  let images = 0;
  for (const m of body.messages) {
    if (m?.role !== "user" && m?.role !== "assistant") return await bad("role", "طلب غير صالح.");
    if (!Array.isArray(m.content)) continue;
    for (const c of m.content) {
      if (c?.type === "image") {
        images++;
        if (c.source?.type !== "base64") return await bad("image_url", "الصور تُرسل مضمّنة فقط.");
      } else if (c?.type !== "text") {
        return await bad("content:" + String(c?.type ?? "").slice(0, 20), "نوع محتوى غير مسموح.");
      }
    }
  }
  if (images > MAX_IMAGES) return await bad("images", "صور كثيرة في طلب واحد.");

  // 3) البوابة: زر الطوارئ، الحساب المجمّد، الرصيد والحدود
  const gate = await db.rpc("proxy_gate", { p_user: uid });
  if (gate.error) {
    console.error("gate", gate.error.message);
    await sec("gate_error", "bad", uid, {});
    return fail(503, "api_error", "خدمة التصحيح غير متاحة مؤقتًا. أعد المحاولة بعد قليل.");
  }
  const g = gate.data ?? {};
  if (!g.ok) {
    await sec("gate:" + String(g.reason ?? "unknown").replace(/[^a-z_]/g, ""), GATE_LEVEL[g.reason] ?? "warn", uid, {});
    const [st, ty, msg, hd] = GATE[g.reason] ?? GATE.global_day;
    return fail(st, ty, msg, { ...hd, "x-ic-balance": String(g.balance ?? "") });
  }

  // 4) ما يُرسل إلى Anthropic: الحقول المسموحة فقط
  const out: Record<string, unknown> = {
    model,
    messages: body.messages,
    max_tokens: Math.min(Math.max(1, Number(body.max_tokens) || 1024), Number(g.max_tokens) || 8000),
  };
  if (typeof body.system === "string" || Array.isArray(body.system)) out.system = body.system;
  if (body.output_config && typeof body.output_config === "object" && typeof body.output_config.effort === "string") {
    out.output_config = { effort: body.output_config.effort };
  }
  if (typeof body.temperature === "number") out.temperature = body.temperature;
  if (Array.isArray(body.stop_sequences)) out.stop_sequences = body.stop_sequences.slice(0, 4).map(String);

  const t0 = Date.now();
  let r: Response;
  try {
    r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": ANTHROPIC_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify(out),
      signal: AbortSignal.timeout(140_000),
    });
  } catch (e) {
    console.error("anthropic fetch", String(e));
    return fail(504, "api_error", "تعذّر الوصول إلى خدمة التصحيح. أعد المحاولة.");
  }
  const txt = await r.text();
  if (!r.ok) {
    console.error("anthropic", r.status, txt.slice(0, 300));
    // مشكلة في مفتاحنا أو رصيدنا عند Anthropic: ليست خطأ الأستاذ، ولا نكشف تفاصيلها
    if (r.status === 401 || r.status === 403 || r.status === 402 || /credit balance/i.test(txt)) {
      await sec("anthropic_key", "bad", uid, { status: r.status });
      return fail(529, "overloaded_error", "خدمة التصحيح متوقفة مؤقتًا. أعد المحاولة لاحقًا.", { "retry-after": "600" });
    }
    const hd: Record<string, string> = { "content-type": "application/json" };
    const ra = r.headers.get("retry-after");
    if (ra) hd["retry-after"] = ra;
    return new Response(txt, { status: r.status, headers: hd });
  }

  // 5) الخصم بالكلفة الفعلية (تُحسب في قاعدة البيانات)
  let j: any;
  try {
    j = JSON.parse(txt);
  } catch {
    return fail(502, "api_error", "ردّ غير صالح من خدمة التصحيح.");
  }
  const u = j.usage ?? {};
  // وضع التصحيح الذي يرسله البرنامج (توفير / متوازن / دقة): لكل وضع قيمة CC خاصة (SQL 008)
  const mode = (req.headers.get("x-ic-mode") ?? "").trim().toLowerCase();
  const args: Record<string, unknown> = {
    p_user: uid,
    p_model: String(j.model ?? model),
    p_in: Number(u.input_tokens) | 0,
    p_out: Number(u.output_tokens) | 0,
    p_cr: Number(u.cache_read_input_tokens) | 0,
    p_cw: Number(u.cache_creation_input_tokens) | 0,
    p_ms: Date.now() - t0,
    p_ref: String(j.id ?? crypto.randomUUID()),
  };
  let ch = await db.rpc("charge_usage", { ...args, p_mode: ["economy", "balanced", "precision"].includes(mode) ? mode : null });
  if (ch.error && /charge_usage|PGRST202|function/i.test(ch.error.message ?? "")) {
    ch = await db.rpc("charge_usage", args);   // SQL 008 لم يُشغَّل بعد: الخصم القديم بقيمة واحدة، فلا يضيع أي خصم
  }
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (ch.error) {
    console.error("charge", uid, ch.error.message);
    await sec("charge_fail", "bad", uid, { ref: String(j.id ?? "").slice(0, 40) });
  } else {
    headers["x-ic-balance"] = String(ch.data?.balance ?? "");
    headers["x-ic-cc"] = String(ch.data?.cc ?? "");
  }
  return new Response(txt, { status: 200, headers });
});
