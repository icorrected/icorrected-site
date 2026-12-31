/* فضاء التلميذ (19 دجنبر 2026). كل القراءة عبر دوال SQL 013 (ss_me / ss_exam / ss_practice_today)، والتلميذ لا يرى إلا ما رُبط بحسابه.
   لا يُفتح شيء قبل تفعيل الحساب (activ.js، SQL 020). ثم الدروس (cours.js) حسب مستوى قسمه؛ تقدمها في SQL 019. النقط بعد موافقة الأستاذ.
   التمارين: قوالب tpl.js بأعداد هذا اليوم. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id), app = $("app"), cfg = window.IC || {};
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = v => v == null ? "—" : String(Math.round(+v * 100) / 100).replace(".", ",");
  const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Casablanca" });
  const dfmt = d => d ? new Date(d).toLocaleDateString("ar-MA-u-nu-latn", { day: "numeric", month: "long" }) : "";
  if (!window.supabase || !cfg.SUPABASE_URL) { app.innerHTML = '<div class="msg err">تعذّر تحميل الصفحة. أعد المحاولة بعد قليل.</div>'; return; }
  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "ic-student-auth" } });   // جلسة منفصلة عن حساب الأستاذ في الموقع نفسه
  const C = window.COURS, ic = C.ic;
  const S = { les: null, user: null, me: null, prac: null, exams: {}, genTried: false, day: "" };
  // تطبيق IC Student (أندرويد) يفتح هذه الصفحة ويضع الجسر window.ICApp: نخبره بحالة تمارين اليوم ليقرر التذكير اليومي
  const APP = window.ICApp || null;
  function appState() {
    if (!APP) return;
    try {
      const pr = S.prac || {}, items = pr.items || [], tot = Math.min(5, items.length), done = pr.done_today || [];
      const left = items.slice(0, 5).filter(x => !done.includes(x.qk)).length;
      APP.state(JSON.stringify({ date: today(), total: tot, left, pending: pr.pending || 0, streak: (S.me && S.me.streak) || 0 }));
    } catch (e) { /* الجسر غير متاح */ }
  }
  const ST = { ok: ["#1F9D5B", "#E6F4EC", "✓"], part: ["#C98A00", "#FFF4DC", "◐"], bad: ["#D2261C", "#FDECEA", "✗"], blank: ["#D2261C", "#FDECEA", "∅"] };
  // نص القراءة والملاحظة قد يحمل صيغ LaTeX من الذكاء الاصطناعي ($11{,}72$، rac…): تُعرض كتابةً عادية مقروءة
  const SUP = {"0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻"};
  const clean = t => String(t || "").replace(/\{,\}/g, ",").replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, "($1)/($2)").replace(/\\sqrt\{([^{}]*)\}/g, "√($1)")
    .replace(/\^\{?(-?\d{1,2})\}?/g, (m, d) => d.split("").map(c => SUP[c] || c).join("")).replace(/\\(times|cdot)/g, "×").replace(/\\div/g, "÷").replace(/\\(approx|simeq)/g, "≈")
    .replace(/\\(leq|le)\b/g, "≤").replace(/\\(geq|ge)\b/g, "≥").replace(/\\neq/g, "≠").replace(/\\pi/g, "π").replace(/\\(left|right)/g, "").replace(/\\(cos|sin|tan|ln|log|exp|lim)/g, "$1").replace(/\\[a-z]+/gi, "").replace(/[${}]/g, "").replace(/\s{2,}/g, " ").trim();
  const nT = n => n === 1 ? "تمرين واحد" : n === 2 ? "تمرينان" : n + " تمارين";
  const tabs = (on, wide) => { $("tabs").hidden = !on; document.body.classList.toggle("out", !on); C.leave(); app.className = wide ? "wrap" : "wrap nar"; document.querySelectorAll("#tabs a").forEach(a => { const v = a.dataset.t === on; a.classList.toggle("on", v); if (v) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); }); };
  const lock = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 11h12v9H6zM9 11V8a3 3 0 016 0v3"/></svg>', info = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.1"/></svg>';
  const back = (h, l) => `<a class="back" href="${h}" aria-label="${l || "رجوع"}">${ic("bk")}</a>`;
  const msg = (id, kind, text) => { const m = $(id); if (!m) return; m.className = "msg " + kind; m.textContent = text; m.hidden = !text; };
  async function rpc(fn, args) { const r = await sb.rpc(fn, args || {}); if (r.error) throw r.error; return r.data; }
  const errText = e => /ss off/.test(e && e.message) ? "فضاء التلميذ متوقف مؤقتًا. أعد المحاولة لاحقًا." : /JWT|session/i.test(e && e.message) ? "انتهت جلستك. ادخل من جديد." : "تعذّر الاتصال. تحقق من الإنترنت ثم أعد المحاولة.";

  const AC = window.ACTIV({ $, app, sb, esc, msg, rpc, tabs, lock, info, S, errText, boot: () => boot(), login: () => authView("in") });

  /* ---------------- الدخول وفتح الحساب ---------------- */
  function authView(mode) {
    tabs(null); mode = mode || "in";
    app.innerHTML = `<div class="top"><a class="logo" href="/"><i>iC</i><b>iCorrected</b></a>${LBT()}</div>
      <div class="card" style="display:flex;flex-direction:column;gap:14px">
        <div><h2>فضاء التلميذ</h2><p class="lead">دروس الرياضيات بالفيديو والتمارين، وفروضك المصحَّحة سؤالًا بسؤال.</p></div>
        ${mode === "forgot" ? "" : `<div class="tabs"><button type="button" data-m="in" class="${mode === "in" ? "on" : ""}">دخول</button><button type="button" data-m="up" class="${mode === "up" ? "on" : ""}">حساب جديد</button></div>`}
        <div id="am" class="msg" hidden></div>
        ${mode === "up" ? `<div class="f"><label for="aN">الاسم والنسب</label><input class="in" id="aN" autocomplete="name" maxlength="60"></div>` : ""}
        <div class="f"><label for="aE">البريد الإلكتروني</label><input class="in" id="aE" type="email" dir="ltr" autocomplete="email"></div>
        ${mode === "forgot" ? `<div id="fStep2" hidden style="display:flex;flex-direction:column;gap:12px"><div class="f"><label for="aC">الرمز الذي وصلك في البريد (6 أرقام)</label><input class="in" id="aC" inputmode="numeric" dir="ltr" maxlength="6"></div>
            <div class="f"><label for="aP">كلمة سر جديدة</label><input class="in" id="aP" type="password" dir="ltr" autocomplete="new-password"></div></div>`
          : `<div class="f"><label for="aP">كلمة السر</label><input class="in" id="aP" type="password" dir="ltr" autocomplete="${mode === "up" ? "new-password" : "current-password"}"></div>`}
        ${mode === "up" ? `<label style="display:flex;gap:8px;font-size:13px;color:var(--mut);align-items:flex-start"><input type="checkbox" id="aT" style="margin-top:5px"> <span>قرأت <a href="/legal/terms/" target="_blank" rel="noopener">الشروط</a> و<a href="/legal/privacy/" target="_blank" rel="noopener">سياسة الخصوصية</a>، وأخبرت وليّ أمري.</span></label>` : ""}
        <button class="btn" type="button" id="aGo">${mode === "in" ? "دخول" : mode === "up" ? "فتح حسابي" : "أرسل الرمز"}</button>
        ${mode === "in" ? `<button class="link" type="button" id="aF">نسيت كلمة السر؟</button>` : mode === "forgot" ? `<button class="link" type="button" data-m="in">العودة إلى الدخول</button>` : ""}
      </div>
      <div class="safe">${lock} <span>نقطك تراها أنت وأستاذك فقط. لا يُنشر اسمك ولا صورة ورقتك، بل ما قرأه الذكاء الاصطناعي من أجوبتك وملاحظة أستاذك.</span></div>`;
    document.querySelectorAll("[data-m]").forEach(b => b.onclick = () => authView(b.dataset.m));
    if ($("aF")) $("aF").onclick = () => authView("forgot");
    $("aGo").onclick = async () => {
      const em = $("aE").value.trim().toLowerCase(), pw = $("aP") ? $("aP").value : "", go = $("aGo");
      if (!/^\S+@\S+\.\S+$/.test(em)) return msg("am", "err", "اكتب بريدك الإلكتروني كاملًا.");
      go.disabled = true;
      try {
        if (mode === "in") {
          const r = await sb.auth.signInWithPassword({ email: em, password: pw });
          if (r.error && /confirm/i.test(r.error.message)) { AC.pend.set(em); return AC.activate(em, true); }
          if (r.error) return msg("am", "err", "البريد أو كلمة السر غير صحيحة.");
          return boot();
        }
        if (mode === "up") {
          const nm = $("aN").value.trim();
          if (nm.length < 2) return msg("am", "err", "اكتب اسمك ونسبك.");
          if (pw.length < 8) return msg("am", "err", "كلمة السر 8 أحرف على الأقل.");
          if (!$("aT").checked) return msg("am", "err", "وافق على الشروط أولًا.");
          const r = await sb.auth.signUp({ email: em, password: pw, options: { data: { full_name: nm, role: "student" }, emailRedirectTo: location.origin + "/student/" } });
          if (r.error) return msg("am", "err", /registered|exists/i.test(r.error.message) ? "لهذا البريد حساب من قبل. ادخل به، أو اختر «نسيت كلمة السر»." : "تعذّر فتح الحساب. أعد المحاولة بعد قليل.");
          if (r.data && r.data.session) return boot();
          AC.pend.set(em); return AC.activate(em);
        }
        // نسيت كلمة السر: رمز من 6 أرقام بالبريد، ثم كلمة سر جديدة
        if ($("fStep2").hidden) {
          await sb.auth.resetPasswordForEmail(em);
          $("fStep2").hidden = false; go.textContent = "حفظ كلمة السر"; return msg("am", "info", "إن كان لهذا البريد حساب، يصله رمز من 6 أرقام. اكتبه هنا مع كلمة سر جديدة.");
        }
        if (pw.length < 8) return msg("am", "err", "كلمة السر 8 أحرف على الأقل.");
        const v = await sb.auth.verifyOtp({ email: em, token: $("aC").value.trim(), type: "recovery" });
        if (v.error) return msg("am", "err", "الرمز غير صحيح أو انتهت صلاحيته. اطلب رمزًا جديدًا.");
        const u = await sb.auth.updateUser({ password: pw });
        if (u.error) return msg("am", "err", "تعذّر حفظ كلمة السر. اختر كلمة أقوى ثم أعد المحاولة.");
        return boot();
      } catch (e) { msg("am", "err", "تعذّر الاتصال. تحقق من الإنترنت ثم أعد المحاولة."); }
      finally { go.disabled = false; }
    };
  }

  /* ---------------- الرئيسية ---------------- */
  const ringCls = (t, mx) => t == null ? "n" : (+t / (+mx || 20)) >= 0.5 ? "" : "r";
  function examCard(x) {
    const marks = x.marks || [], col = { ok: "#1F9D5B", part: "#F4B740", bad: "#D2261C", blank: "#D2261C" };
    return `<a class="ex" href="#exam/${x.id}"><div class="ring ${x.absent ? "n" : ringCls(x.total, x.max)}" style="font-size:${String(num(x.total)).length > 3 ? 26 : 32}px">${x.absent ? "غ" : esc(num(x.total))}</div>
      <div class="t"><b>${esc(x.title)}</b><small>${esc(x.subject || "")}${x.given ? " · " + dfmt(x.given) : ""}${x.mean != null ? " · معدل القسم " + num(x.mean) : ""}</small>
      ${marks.length ? `<div class="qb">${marks.map(s => `<i style="background:${col[s] || "#E3E3E6"}"></i>`).join("")}</div>` : ""}</div>${ic("go")}</a>`;
  }
  function chart(ex) {
    const pts = ex.filter(x => x.total != null && !x.absent).slice(0, 6).reverse();
    if (pts.length < 2) return "";
    const W = 330, H = 110, X = i => 20 + i * (W - 40) / (pts.length - 1), Y = v => H - 10 - (v / 20) * (H - 20);
    const g = (x) => 20 * (+x.total) / (+x.max || 20), m = (x) => x.mean != null ? 20 * (+x.mean) / (+x.max || 20) : null;
    const line = pts.map((x, i) => `${i ? "L" : "M"}${(W - X(i)).toFixed(1)} ${Y(g(x)).toFixed(1)}`).join(" ");
    const mline = pts.every(x => m(x) != null) ? pts.map((x, i) => `${i ? "L" : "M"}${(W - X(i)).toFixed(1)} ${Y(m(x)).toFixed(1)}`).join(" ") : "";
    const d = g(pts[pts.length - 1]) - g(pts[0]);
    return `<div class="card"><div class="sec" style="margin-bottom:6px"><b style="font:500 15.5px 'Readex Pro'">تطوّري</b><small style="color:${d >= 0 ? "var(--ok)" : "var(--red)"};font-weight:500">${d >= 0 ? "↑ +" : "↓ "}${num(d)} منذ أول فرض</small></div>
      <svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}"><line x1="0" y1="${Y(10)}" x2="${W}" y2="${Y(10)}" stroke="#E3E3E6" stroke-dasharray="4 5"/>
      ${mline ? `<path d="${mline}" fill="none" stroke="#A39A8F" stroke-width="2" stroke-dasharray="3 5"/>` : ""}<path d="${line}" fill="none" stroke="#D2261C" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      ${pts.map((x, i) => `<circle cx="${(W - X(i)).toFixed(1)}" cy="${Y(g(x)).toFixed(1)}" r="${i === pts.length - 1 ? 6 : 4.5}" fill="${i === pts.length - 1 ? "#D2261C" : "#FFFEFB"}" stroke="#D2261C" stroke-width="2.5"/>`).join("")}</svg>
      <div style="display:flex;gap:14px;font-size:11.5px;color:var(--mut)"><span>━ نقطتي (على 20)</span>${mline ? "<span>┅ معدل القسم</span>" : ""}</div></div>`;
  }
  const linkCard = () => AC.card(), seen = () => (S.me.classes || []).some(c => c.ok !== false);
  async function homeView() {
    tabs("home", true);
    const me = S.me, nm = ((S.user.user_metadata || {}).full_name || S.user.email.split("@")[0]).trim(), lk = me.linked && seen();
    if (lk && !S.prac) { app.innerHTML = '<div class="spin"></div>'; await loadPractice(); if ((location.hash || "#home") !== "#home") return; }
    const pr = S.prac || { items: [], done_today: [], pending: 0 }, its = (pr.items || []).slice(0, 5), tot = its.length, left = its.filter(x => !(pr.done_today || []).includes(x.qk)).length;
    const sub = [C.levelName(), (me.classes || []).map(c => c.cls).join("، ")].filter(Boolean).join(" · ");
    // تمرين اليوم: من أخطائه إن وُجدت، وإلا فمن درسه الحالي
    const day = tot && left ? ["#practice", "تمرين اليوم", `${nT(left)} من أخطائك${me.streak ? ` · ${me.streak === 1 ? "يوم واحد" : me.streak === 2 ? "يومان متتاليان" : me.streak + (me.streak > 10 ? " يومًا متتاليًا" : " أيام متتالية")}` : ""}`]
      : C.has() ? [C.link("quiz", C.next()), tot ? "أنهيت تمارين اليوم. أحسنت!" : "تمارين من درسك", "5 أسئلة تتغيّر كل مرة"] : null;
    const last = me.exams[0], wr = last ? (last.marks || []).filter(x => x !== "ok").length : 0;
    app.innerHTML = `<div class="top"><div class="av">${esc(nm.slice(0, 1))}</div><div><h1>${AC.hello() || `مرحبًا ${esc(nm)}`}</h1><small>${esc(sub)}</small></div>${LBT()}</div>
      <div class="hg">${C.card()}<div class="col2" style="display:flex;flex-direction:column;gap:18px">
        ${day ? `<a class="card row" id="hP" href="${day[0]}"><span class="back" style="background:var(--paper2);border:0">${ic("pen")}</span><div><b>${day[1]}</b><br><span class="mut">${day[2]}</span></div>${ic("go")}</a>` : ""}
        ${!lk ? linkCard() : last ? `<div><div class="sec" style="margin-bottom:10px"><b>آخر فرض</b>${wr && !last.absent ? `<small>${wr === 1 ? "سؤال يحتاج مراجعة" : wr === 2 ? "سؤالان يحتاجان مراجعة" : wr + (wr > 10 ? " سؤالًا يحتاج مراجعة" : " أسئلة تحتاج مراجعة")}</small>` : ""}</div>${examCard(last)}</div>` : `<div class="card empty">لم ينشر أستاذك أي فرض بعد. ستجد نتائجك هنا فور نشرها.</div>`}
      </div></div>${lk ? chart(me.exams) : ""}`;
    C.bindLv();
    if (pr.pending && !S.genTried) genTemplates();
  }
  function examsView() {
    tabs("exams");
    app.innerHTML = `<div class="top"><div><h1>فروضي</h1><small>النتائج والأخطاء كما نشرها أستاذك</small></div></div>${!(S.me.linked && seen()) ? linkCard() : S.me.exams.length ? S.me.exams.map(examCard).join("") : `<div class="card empty">لم ينشر أستاذك أي فرض بعد.</div>`}`;
  }
  // سؤال خاطئ: تدريب على مثله، ومراجعة الدرس إن عرفناه من نص السؤال
  function acts(i) {
    const d = C.match(i.t), b = d ? `<a class="btn sm dark" href="${C.link("summary", d)}">${ic("les")}راجع هذا الدرس</a>` : "", a = i.k ? `<a class="btn sm ${d ? "ghost" : "dark"}" href="#practice">${ic("pen")}تدرّب على مثله</a>` : "";
    return b || a ? `<div class="acts">${b}${a}</div>` : "";
  }
  async function examView(id) {
    tabs("exams"); app.innerHTML = '<div class="spin"></div>';
    let x; try { x = S.exams[id] || (S.exams[id] = await rpc("ss_exam", { p_id: +id })); } catch (e) { app.innerHTML = `<div class="top">${back("#exams", "رجوع إلى فروضي")}</div><div class="msg err">لم نجد هذا الفرض.</div>`; return; }
    const its = x.items || [], c = k => its.filter(i => i.s === k).length, wrong = its.filter(i => i.s !== "ok");
    const draw = all => {
      const list = all ? its : wrong;
      $("qs").innerHTML = list.length ? list.map(i => { const s = ST[i.s] || ST.bad; return `<div class="q" style="border-inline-start-color:${s[0]}">
        <div class="h"><span>${i.ex && !String(i.t || "").startsWith(i.ex) ? esc(i.ex) : ""}</span><b style="color:${s[0]}">${num(i.p)} / ${num(i.m)}</b></div>
        <div class="qt">${esc(i.t || "")}</div>
        ${i.r ? `<div class="rd"><small>ما كتبتَ (كما قُرئ من ورقتك)</small><p>${esc(clean(i.r))}</p></div>` : i.s === "blank" ? `<div class="rd"><small>ما كتبتَ</small><p style="font:500 14px 'Readex Pro';color:var(--mut)">لم تُجب عن هذا السؤال.</p></div>` : ""}
        ${i.n ? `<div class="nt"><i style="background:${s[1]};color:${s[0]}">${s[2]}</i><span dir="auto" style="flex:1">${esc(clean(i.n))}</span></div>` : ""}
        ${i.s !== "ok" ? acts(i) : ""}</div>`; }).join("")
        : `<div class="card empty">${all ? "لا تفاصيل أسئلة لهذا الفرض." : "لم تخطئ في أي سؤال. أحسنت!"}</div>`;
    };
    app.innerHTML = `<div class="top">${back("#exams", "رجوع إلى فروضي")}<div style="flex:1"><h1>${esc(x.title)}</h1><small>${esc(x.subject || "")}${x.given ? " · " + dfmt(x.given) : ""}</small></div></div>
      <div class="card" style="display:flex;align-items:center;gap:16px"><div class="ring ${x.absent ? "n" : ringCls(x.total, x.max)}" style="width:90px;height:90px;font-size:42px">${x.absent ? "غ" : esc(num(x.total))}</div>
        <div style="flex:1;display:flex;flex-direction:column;gap:8px"><small style="color:var(--mut)">على ${num(x.max)}${x.mean != null ? " · معدل القسم " + num(x.mean) : ""}${x.best != null ? " · أعلى نقطة " + num(x.best) : ""}</small>
        <div class="chips">${c("ok") ? `<span class="chip" style="background:#E6F4EC;color:#1F7A48">✓ ${c("ok")} صحيحة</span>` : ""}${c("part") ? `<span class="chip" style="background:#FFF4DC;color:#8A5E00">◐ ${c("part")} جزئية</span>` : ""}${c("bad") + c("blank") ? `<span class="chip" style="background:#FDECEA;color:#B3241B">✗ ${c("bad") + c("blank")} خاطئة</span>` : ""}</div></div></div>
      ${x.absent ? `<div class="msg info">سجّلك أستاذك غائبًا في هذا الفرض.</div>` : `<div class="tabs"><button type="button" data-a="1">كل الأسئلة</button><button type="button" data-a="0" class="on">ما أخطأت فيه (${wrong.length})</button></div><div id="qs" style="display:flex;flex-direction:column;gap:12px"></div>`}
      <div class="safe">${info} <span>هذه قراءة آلية لورقتك. إن رأيت خطأً في القراءة أو في النقطة فكلّم أستاذك: هو صاحب الكلمة الأخيرة.</span></div>`;
    if (!x.absent) { draw(false); document.querySelectorAll("[data-a]").forEach(b => b.onclick = () => { document.querySelectorAll("[data-a]").forEach(z => z.classList.toggle("on", z === b)); draw(b.dataset.a === "1"); }); }
  }

  /* ---------------- تمارين اليوم ---------------- */
  async function loadPractice() { try { S.prac = await rpc("ss_practice_today"); appState(); } catch (e) { S.prac = { items: [], pending: 0, done_today: [] }; } return S.prac; }
  async function genTemplates() {          // قوالب ما زالت تُحضَّر: نطلب توليدها مرة في الجلسة (دالة الخادم تحدّ العدد اليومي)
    S.genTried = true;
    try { const s = (await sb.auth.getSession()).data.session; if (!s) return;
      const r = await fetch(cfg.SUPABASE_URL + "/functions/v1/ss-tpl", { method: "POST", headers: { authorization: "Bearer " + s.access_token, apikey: cfg.SUPABASE_KEY, "content-type": "application/json" }, body: "{}" });
      if (r.ok && (await r.json()).made) { await loadPractice(); if ((location.hash || "#home") === "#home") homeView(); }
    } catch (e) { /* التوليد غير مهيأ بعد: تبقى «تُحضَّر» */ }
  }
  async function practiceView() {
    tabs("home"); app.innerHTML = '<div class="spin"></div>';
    const pr = await loadPractice(), list = (pr.items || []).slice(0, 5), uid = S.user.id;
    if (!list.length) { app.innerHTML = `<div class="top">${back("#home")}<div><h1>تمارين اليوم</h1></div></div><div class="card empty">${pr.pending ? "تمارينك تُحضَّر من أخطائك… عد بعد قليل." : "لا تمارين الآن: لم تخطئ في أسئلة الفروض المنشورة، أو لم يُنشر فرض بعد."}</div>`; if (pr.pending && !S.genTried) genTemplates(); return; }
    let i = Math.max(0, list.findIndex(x => !(pr.done_today || []).includes(x.qk))); if (i < 0 || (pr.done_today || []).includes(list[i].qk)) i = 0;
    const show = () => {
      const it = list[i]; let inst;
      try { inst = window.ICTPL.make(it.tpl, uid + "|" + today() + "|" + it.qk); } catch (e) { i = (i + 1) % list.length; return show(); }
      const txt = it.tpl.answer == null, done = new Set(pr.done_today || []);
      app.innerHTML = `<div class="top">${back("#home")}<div class="prog">${list.map((x, k) => `<i class="${done.has(x.qk) ? "d" : k === i ? "c" : ""}"></i>`).join("")}</div><b style="color:var(--mut);font-size:13px" dir="ltr">${i + 1} / ${list.length}</b></div>
        <span class="chip" style="align-self:flex-start;background:#fff;border:1px solid var(--line);color:var(--mut)">من خطئك في: ${esc(it.exam)}</span>
        <div class="card" style="display:flex;flex-direction:column;gap:12px;padding:22px 20px"><div class="pq ${/[a-z]{4,}/i.test(inst.q.replace(/[{}]/g, "")) && inst.q.length > 26 ? "txt" : ""}">${esc(inst.q)}</div><small style="color:var(--mut);text-align:center">اختر الجواب الصحيح</small></div>
        <div class="opts">${inst.choices.map((c, k) => `<button type="button" class="opt ${txt ? "txt" : ""}" data-k="${k}">${esc(c)}</button>`).join("")}</div>
        <div id="fb"></div><button class="btn" type="button" id="nx" disabled>اختر جوابًا</button>
        <small style="text-align:center;color:#8A8178">تمارين اليوم تتغيّر أعدادها كل صباح، فلا تُحفظ أجوبتها.</small>`;
      let first = true;
      document.querySelectorAll("[data-k]").forEach(b => b.onclick = async () => {
        const k = +b.dataset.k, good = k === inst.correct;
        document.querySelectorAll("[data-k]").forEach(z => z.classList.remove("good", "bad")); b.classList.add(good ? "good" : "bad");
        $("fb").innerHTML = good ? `<div class="msg ok"><b>أحسنت! ✓</b><div dir="auto">${esc(inst.explain || "")}</div></div>` : `<div class="msg err"><b>ليس بعد.</b> ${first ? "جرّب مرة أخرى." : `<div dir="auto">${esc(inst.explain || "")}</div>`}</div>`;
        if (first) { first = false; try { await rpc("ss_practice_done", { p_qk: it.qk, p_ok: good }); if (good) { (pr.done_today = pr.done_today || []).push(it.qk); appState(); } } catch (e) {} }
        if (good) { $("nx").disabled = false; $("nx").textContent = i < list.length - 1 ? "التمرين التالي" : "إنهاء"; }
      });
      $("nx").onclick = () => { if (i < list.length - 1) { i++; show(); } else { S.me = null; location.hash = "#home"; boot(); } };
    };
    show();
  }

  /* ---------------- حسابي ---------------- */
  function meView() {
    tabs("me");
    const own = !C.fromClass() && !S.me.linked, cl = (S.me.classes || []).map(c => c.cls).join("، ");
    app.innerHTML = `<div class="top"><div><h1>حسابي</h1></div>${LBT()}</div>
      <div class="card" style="display:flex;flex-direction:column;gap:18px"><div class="row">${ic("me")}<div><span class="mut">البريد</span><br><b dir="ltr" style="word-break:break-all">${esc(S.user.email)}</b></div></div>
        <div class="row">${ic("link")}<div>${AC.role() || (S.me.linked ? `<b>مرتبط بقسمك</b><br><span class="mut">${esc(cl)}. ${seen() ? "تصلك نتائجك فور نشرها." : "تظهر نقطك بعد موافقة أستاذك."}</span>` : `<b>غير مرتبط بقسم</b><br><span class="mut">الدروس مفتوحة لك. يُربط حسابك عندما يضيف أستاذك قسمك.</span>`)}</div></div>
        ${own ? "" : `<div class="row">${ic("les")}<div><b>مستواك: ${C.levelName()}</b><br><span class="mut">يُحدَّد من رمز قسمك.</span></div></div>`}</div>
      ${own ? `<div class="lkc"><b>مستواك في الإعدادي</b><div class="lvl" role="group" aria-label="المستوى">${[["1AC", "الأولى"], ["2AC", "الثانية"], ["3AC", "الثالثة"]].map(([k, t]) => `<button type="button" data-own="${k}" aria-pressed="${k === C.level()}">${t}</button>`).join("")}</div></div>` : ""}
      <button class="btn ghost" type="button" id="mO" style="color:var(--red)">تسجيل الخروج</button>
      ${S.me.linked ? `<div class="safe">${info}<span>أستاذك يرى أوقات دخولك وما أنجزته من دروس وتمارين.</span></div>` : ""}`;
    C.bindLv();
    $("mO").onclick = async () => { await sb.auth.signOut(); S.user = S.me = S.prac = null; S.exams = {}; if (APP) try { APP.state('{"out":true}'); } catch (e) {} authView("in"); };
    if (APP) remCard();
  }
  // التذكير اليومي (داخل التطبيق فقط): تشغيل/إيقاف + الساعة
  function remCard() {
    let r = {}; try { r = JSON.parse(APP.reminder() || "{}"); } catch (e) {}
    const hrs = Array.from({ length: 15 }, (_, i) => i + 8), cur = `${r.h == null ? 18 : r.h}:${r.m || 0}`;
    const box = document.createElement("div"); box.className = "card"; box.id = "mRem";
    box.style.cssText = "display:flex;flex-direction:column;gap:12px";
    box.innerHTML = `<label style="display:flex;align-items:center;gap:12px;cursor:pointer"><span style="flex:1"><b style="display:block">تذكير تمرين اليوم</b><small style="color:var(--mut)">إشعار واحد في اليوم، لا يصلك إن أنهيت تمارينك.</small></span>
        <input type="checkbox" id="rOn" ${r.on !== false ? "checked" : ""} style="width:22px;height:22px;accent-color:#D2261C"></label>
      <div class="f" ${r.on === false ? "hidden" : ""} id="rT"><label for="rH">الساعة</label><select class="in" id="rH">${hrs.flatMap(h => [0, 30].map(m => `<option value="${h}:${m}" ${`${h}:${m}` === cur ? "selected" : ""}>${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}</option>`)).join("")}</select></div>
      ${r.on !== false && r.allowed === false ? `<div class="msg err">الإشعارات متوقفة لهذا التطبيق في إعدادات الهاتف. اضغط على المفتاح مرة أخرى لفتح الإعدادات وتفعيلها.</div>` : ""}`;
    app.insertBefore(box, $("mO"));
    const save = () => { const [h, m] = $("rH").value.split(":").map(Number); try { APP.setReminder($("rOn").checked, h, m); } catch (e) {} meView(); };
    $("rOn").onchange = save; $("rH").onchange = save;
  }
  // زر الرجوع في الهاتف: خطوة إلى الوراء داخل الفضاء، والخروج من الرئيسية
  window.onAppBack = () => {
    const h = location.hash || "#home";
    if (!S.me || h === "#home") return "exit";
    location.hash = /^#exam\//.test(h) ? "#exams" : /^#lesson-/.test(h) ? "#lessons" : "#home"; return true;
  };
  // عند العودة إلى التطبيق في يوم جديد: تمارين جديدة
  window.onAppResume = () => { if (S.user && S.day && S.day !== today()) { S.me = S.prac = null; S.exams = {}; if (!/^#lesson-/.test(location.hash)) boot(); else S.stale = true; } };

  /* ---------------- التشغيل ---------------- */
  function route() {
    if (!S.user || !S.me) return;
    const h = location.hash || "#home", m = /^#exam\/(\d+)$/.exec(h);
    if (/^#lesson-/.test(h)) { $("tabs").hidden = true; document.body.classList.remove("out"); if (C.open(h.slice(1))) return; }
    if (m) return examView(m[1]);
    if (h === "#lessons") { tabs("lessons", true); C.showList(); }
    else ({ "#exams": examsView, "#practice": S.me.linked ? practiceView : homeView, "#me": meView }[h] || homeView)();
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  async function boot() {
    app.innerHTML = '<div class="spin"></div>';
    const s = (await sb.auth.getSession()).data.session;
    if (!s) { if (APP) try { APP.state('{"out":true}'); } catch (e) {} const pe = AC.pend.get(); return pe ? AC.activate(pe, true) : authView("in"); }
    S.user = s.user; S.day = today();
    try { await rpc("ss_hello"); } catch (e) { /* SQL 013 غير مشغّل بعد */ }
    try { S.me = await rpc("ss_me"); } catch (e) { app.innerHTML = `<div class="top"><a class="logo" href="/"><i>iC</i><b>iCorrected</b></a></div><div class="msg err">${esc(/Could not find|does not exist/.test(e.message) ? "فضاء التلميذ يُفتح قريبًا." : errText(e))}</div>`; return; }
    if (S.me.on === false) { app.innerHTML = `<div class="top"><a class="logo" href="/"><i>iC</i><b>iCorrected</b></a></div><div class="msg info">فضاء التلميذ متوقف مؤقتًا. أعد المحاولة لاحقًا.</div>`; return; }
    const st = S.me.state;                                     // غير موجود = SQL 020 لم يُشغَّل بعد: يبقى كل شيء كما كان
    S.cl = {}; if (st === "new" || S.me.waiting) try { S.cl = (await rpc("ss_claim_me")) || {}; } catch (e) { /* SQL 021 غير مشغّل بعد */ }
    if (st === "new" && S.cl.open) { if (APP) try { APP.state('{"out":true}'); } catch (e) {} return AC.claimed(); }
    if (st && st !== "active") { if (APP) try { APP.state('{"out":true}'); } catch (e) {} return st === "suspended" ? AC.closed() : AC.activate(); }
    if ((S.me.ask || []).length) return AC.ask(S.me.ask);
    // المستوى: ما حددته الإدارة للقسم (levels)، أو رمز القسم، وإلا ما اختاره التلميذ عند التفعيل. all = كل المستويات
    const lv = (S.me.levels || (S.me.classes || []).map(c => { const m = /^\s*([123])\s*A/i.exec(c.cls || ""); return m ? m[1] + "AC" : ""; })).filter(x => /^[123]AC$/.test(x)).sort().pop() || null;
    let done = null; try { done = (await rpc("ss_lessons")) || {}; } catch (e) { /* يبقى التقدم في هذا الهاتف */ }
    C.init({ uid: S.user.id, auto: S.me.all ? null : lv, only: !!st && !S.me.all, own: S.me.level || (S.me.all && lv) || (S.user.user_metadata || {}).level || (AC.adm() ? "2AC" : null), done, setLevel: v => { if (st) rpc("ss_level", { p_level: v }).catch(() => {}); sb.auth.updateUser({ data: { level: v } }).then(r => { if (r.data && r.data.user) S.user = r.data.user; }).catch(() => {}); },
      push: (d, k, n) => { if (done) rpc("ss_lesson_mark", { p_lesson: d, p_step: k, p_score: n || 0 }).catch(() => {}); } });
    C.changed = route; ping();
    route();
  }
  // وقت العمل: نبضة كل دقيقة والصفحة ظاهرة أمام التلميذ
  const ping = () => { if (S.user && S.me && S.me.state === "active" && document.visibilityState === "visible") rpc("ss_ping", { p_app: !!APP }).catch(() => {}); };
  setInterval(ping, 60000);
  window.addEventListener("hashchange", () => { if (S.stale) { S.stale = false; return boot(); } if (S.me) route(); });
  boot();
})();
