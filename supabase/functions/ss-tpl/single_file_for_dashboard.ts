// ss-tpl: يولّد قوالب تمارين فضاء التلميذ (Gemini المجاني). يستدعيها متصفح التلميذ أو لوحة المدير برمز دخول صاحبها.
// ما يُرسَل إلى Gemini: عنوان السؤال، والجواب النموذجي للأستاذ، والمادة. لا اسم، ولا نقطة، ولا جواب تلميذ.
// كل قالب يُفحص هنا قبل حفظه (بنفس الملف الذي تستعمله صفحة التلميذ: _shared/tpl.js)، ويُرفض كل قالب لا يعطي تمرينًا صالحًا.
// النشر: Supabase > Edge Functions > الاسم ss-tpl، مع إطفاء «Verify JWT» (التحقق هنا بـ getUser).
// السر: GEMINI_API_KEY (Supabase > Edge Functions > Secrets). لا يوضع المفتاح أبدًا في البرنامج أو الموقع أو التطبيق.

import { createClient } from "npm:@supabase/supabase-js@2";
// ---- tpl.js مدمج هنا (نفس ملف صفحة التلميذ) ----
/* iCorrected — قوالب تمارين فضاء التلميذ (ملف واحد: صفحة التلميذ public/student/tpl.js نسخة طبق الأصل منه، ودالة التوليد تستعمله للتحقق).
   القالب JSON آمن: أعداد عشوائية صحيحة + عبارات حسابية بسيطة (+ − × ÷ ^ وأقواس) تُحسب بالكسور، بلا eval ولا كود.
   {v:1, vars:{a:{min,max,not:[0]}}, q:"Résoudre : {a}x − {b} = {c}", answer:"(c+b)/a" | answer_text:"…", wrong:["…"] | wrong_text:["…"],
    explain:"… x = {ans}", int:true}   النص يقبل {a} و{=a+b} و{ans}. */
(function (G) {
  "use strict";
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
  const R = (n, d = 1) => { if (!Number.isFinite(n) || !Number.isFinite(d) || d === 0) throw new Error("div0"); if (d < 0) { n = -n; d = -d; } const g = gcd(n, d); return { n: n / g, d: d / g }; };
  const ops = {
    "+": (a, b) => R(a.n * b.d + b.n * a.d, a.d * b.d), "-": (a, b) => R(a.n * b.d - b.n * a.d, a.d * b.d),
    "*": (a, b) => R(a.n * b.n, a.d * b.d), "/": (a, b) => { if (b.n === 0) throw new Error("div0"); return R(a.n * b.d, a.d * b.n); },
    "^": (a, b) => { if (b.d !== 1 || Math.abs(b.n) > 12) throw new Error("pow"); let r = R(1); for (let i = 0; i < Math.abs(b.n); i++) r = ops["*"](r, a); return b.n < 0 ? ops["/"](R(1), r) : r; }
  };
  function tokens(s) {
    const out = []; let i = 0; s = String(s).replace(/[−–]/g, "-").replace(/[×·]/g, "*").replace(/÷/g, "/").replace(/,/g, ".");
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (/[0-9.]/.test(c)) { let j = i; while (j < s.length && /[0-9.]/.test(s[j])) j++; out.push({ t: "n", v: s.slice(i, j) }); i = j; continue; }
      if (/[a-z]/i.test(c)) { let j = i; while (j < s.length && /[a-z0-9_]/i.test(s[j])) j++; out.push({ t: "v", v: s.slice(i, j) }); i = j; continue; }
      if ("+-*/^()".includes(c)) { out.push({ t: c }); i++; continue; }
      throw new Error("char " + c);
    }
    return out;
  }
  function num(str) { if (!/^\d+(\.\d+)?$/.test(str)) throw new Error("num"); const [a, b = ""] = str.split("."); return R(parseInt(a + b, 10), Math.pow(10, b.length)); }
  /** يحسب عبارة بمتغيراتها (كسور). يرمي خطأ لأي شيء غير مسموح. */
  function evalExpr(src, env) {
    const tk = tokens(src); let p = 0;
    const peek = () => tk[p], take = t => { if (!tk[p] || tk[p].t !== t) throw new Error("expect " + t); return tk[p++]; };
    function atom() {
      const x = peek(); if (!x) throw new Error("end");
      if (x.t === "n") { p++; return num(x.v); }
      if (x.t === "v") { p++; if (!Object.prototype.hasOwnProperty.call(env, x.v) || typeof env[x.v] !== "object") throw new Error("var " + x.v); return env[x.v]; }
      if (x.t === "(") { p++; const v = expr(); take(")"); return v; }
      if (x.t === "-") { p++; const v = power(); return R(-v.n, v.d); }
      if (x.t === "+") { p++; return power(); }
      throw new Error("tok " + x.t);
    }
    function power() { const b = atom(); if (peek() && peek().t === "^") { p++; return ops["^"](b, power()); } return b; }
    function term() { let v = power(); while (peek() && (peek().t === "*" || peek().t === "/" || peek().t === "(" || peek().t === "v" || peek().t === "n")) {
        const o = peek().t === "*" || peek().t === "/" ? tk[p++].t : "*"; v = ops[o](v, power()); } return v; }   // 2a = 2*a
    function expr() { let v = term(); while (peek() && (peek().t === "+" || peek().t === "-")) { const o = tk[p++].t; v = ops[o](v, term()); } return v; }
    const v = expr(); if (p !== tk.length) throw new Error("trailing");
    if (Math.abs(v.n) > 1e9 || v.d > 1e6) throw new Error("big");
    return v;
  }
  const fmt = v => (v.n < 0 ? "−" : "") + (v.d === 1 ? Math.abs(v.n) : Math.abs(v.n) + "/" + v.d);
  const same = (a, b) => a.n === b.n && a.d === b.d;
  function rng(seed) { let h = 2166136261; for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } let s = h >>> 0;
    return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function fill(text, env, ans) {
    return String(text || "").replace(/\{(=?)([^{}]{1,80})\}/g, (m, eq, body) => {
      if (body === "ans") return ans;
      if (eq) return fmt(evalExpr(body, env));
      if (Object.prototype.hasOwnProperty.call(env, body)) return fmt(env[body]);
      throw new Error("ph " + body);
    });
  }
  /** نسخة من القالب بأعداد هذا اليوم: {q, choices:[نصوص], correct: رقم الجواب الصحيح بين الاختيارات, explain}. */
  function make(tpl, seed) {
    if (!tpl || typeof tpl !== "object") throw new Error("tpl");
    const vars = tpl.vars || {}, names = Object.keys(vars);
    if (names.length > 8 || names.some(n => !/^[a-z]\w{0,5}$/i.test(n))) throw new Error("vars");
    const rand = rng(seed);
    for (let tries = 0; tries < 80; tries++) {
      const env = Object.create(null);
      for (const n of names) { const o = vars[n] || {}, lo = Math.ceil(+o.min), hi = Math.floor(+o.max);
        if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi < lo || hi - lo > 10000) throw new Error("range " + n);
        let v, k = 0; do { v = lo + Math.floor(rand() * (hi - lo + 1)); } while ((o.not || []).includes(v) && ++k < 30);
        env[n] = R(v); }
      try {
        let ans, choices, ansTxt;
        if (tpl.answer != null) {
          const a = evalExpr(tpl.answer, env);
          if (tpl.int && a.d !== 1) continue;
          ansTxt = fmt(a);
          const ws = [];
          for (const w of tpl.wrong || []) { try { const x = evalExpr(w, env); if (!same(x, a) && !ws.some(y => same(x, y))) ws.push(x); } catch (e) { /* خيار خاطئ معطوب: يُترك */ } }
          for (const d of [R(-a.n, a.d), ops["+"](a, R(1)), ops["-"](a, R(1)), ops["*"](a, R(2))]) { if (ws.length >= 3) break; if (!same(d, a) && !ws.some(y => same(d, y))) ws.push(d); }
          choices = [ansTxt].concat(ws.slice(0, 3).map(fmt));
        } else if (tpl.answer_text) {
          ansTxt = fill(tpl.answer_text, env, "");
          choices = [ansTxt].concat((tpl.wrong_text || []).map(w => fill(w, env, "")).filter((w, i, a) => w && w !== ansTxt && a.indexOf(w) === i).slice(0, 3));
        } else throw new Error("answer");
        if (choices.length < 2) throw new Error("choices");
        const q = fill(tpl.q, env, ansTxt), ex = fill(tpl.explain || "", env, ansTxt);
        if (!q || q.length > 400) throw new Error("q");
        const order = choices.map((c, i) => [rand(), i]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
        return { q, choices: order.map(i => choices[i]), correct: order.indexOf(0), explain: ex };
      } catch (e) { if (tries > 70) throw e; }
    }
    throw new Error("no instance");
  }
  /** قالب صالح؟ يُجرَّب بـ 6 بذور مختلفة. */
  function check(tpl) { try { for (let i = 0; i < 6; i++) { const x = make(tpl, "check" + i); if (x.choices.length < 2) return false; } return true; } catch (e) { return false; } }
  /** سبب رفض القالب (للتشخيص في لوحة المدير)، أو "" إن كان صالحًا. */
  function why(tpl) { try { for (let i = 0; i < 6; i++) make(tpl, "check" + i); return ""; } catch (e) { return String(e && e.message || e); } }
  const API = { evalExpr, make, check, why, fmt };
  G.ICTPL = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof globalThis !== "undefined" ? globalThis : this);

// ---- نهاية tpl.js ----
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
