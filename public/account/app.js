(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const ICL = window.ICL, T = window.ICT;
  let L = ICL.get();
  const t = (k, ...a) => { const v = (T[L] && T[L][k] != null) ? T[L][k] : T.ar[k]; return String(v == null ? k : v).replace(/\{(\d+)\}/g, (_, i) => a[i] == null ? "" : a[i]); };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const REDUCE = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  /* ---------- النصوص الثابتة تتبع اللغة ---------- */
  function applyStatic() {
    L = ICL.get(); document.title = t("title");
    document.querySelectorAll("[data-i]").forEach(e => { e.textContent = t(e.dataset.i); });
    document.querySelectorAll("[data-ih]").forEach(e => { e.innerHTML = t(e.dataset.ih); });
    document.querySelectorAll("[data-ia]").forEach(e => e.dataset.ia.split(";").forEach(p => { const [a, k] = p.split(":"); e.setAttribute(a, t(k)); }));
    document.querySelectorAll("[data-eye]").forEach(b => { const on = $(b.dataset.eye).type === "text"; b.textContent = t(on ? "hide" : "show"); });
  }
  ICL.mount($("langBox"));
  applyStatic();

  const cfg = window.IC || {};
  if (!window.supabase || !cfg.SUPABASE_URL || !cfg.SUPABASE_KEY) { $("boot").textContent = t("boot_fail"); return; }
  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  // عنوان العودة من رسائل التأكيد وإعادة كلمة السر: دائمًا النطاق الرئيسي (هو المسموح في Supabase)، حتى لو فُتحت الصفحة من www
  const ORIGIN = (/(^|\.)icorrected\.ma$/.test(location.hostname) ? "https://icorrected.ma" : location.origin) + "/account/";
  let justSignedIn = false, signing = false, curUser = null;
  /* رابط مباشر من التطبيقين: ‎#signup = حساب جديد، ‎#forgot = استعادة كلمة السر. يظهر المطلوب حتى لو كان في المتصفح حساب مفتوح */
  const intentOf = () => ({ "#signup": "up", "#forgot": "fg" })[location.hash] || "";
  let intent = intentOf();
  window.addEventListener("hashchange", () => { const i = intentOf(); if (i) { intent = i; view("guest"); tab(i, false); } });
  const EMAIL_RE = /^[^@\s]{1,64}@[^@\s]{1,190}\.[^@\s]{2,}$/;
  const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M}' .-]{1,39}$/u;

  /* ---------- رسائل الأخطاء للأستاذ ---------- */
  function human(err) {
    const m = String((err && (err.message || err.error_description)) || "").toLowerCase(), c = String((err && err.code) || "").toLowerCase(), st = err && err.status;
    if (!navigator.onLine || m.includes("failed to fetch") || m.includes("network")) return t("x_net");
    if (m.includes("invalid login") || c === "invalid_credentials") return t("x_cred");
    if (m.includes("email not confirmed") || c === "email_not_confirmed") return t("x_unconf");
    if (st === 429 || m.includes("rate limit") || c.includes("rate_limit")) return t("x_rate");
    if (m.includes("weak") || c === "weak_password") return t("x_weak");
    if (m.includes("same password") || c === "same_password") return t("x_same");
    if (m.includes("session") && m.includes("missing")) return t("x_sess");
    return t("x_gen");
  }
  function show(el, kind, text) { el.className = "msg on " + kind; el.textContent = text; }
  function hide(el) { el.className = "msg"; el.textContent = ""; }
  const busy = (btn, on) => { btn.disabled = on; btn.classList.toggle("loading", on); btn.classList.remove("done"); };
  async function okBtn(btn, ms) { btn.classList.remove("loading"); btn.classList.add("done"); await sleep(REDUCE ? 0 : (ms || 650)); btn.classList.remove("done"); btn.disabled = false; }
  function view(name) {
    ["guest", "reset", "home"].forEach(k => { $(k).hidden = k !== name; });
    $("boot").hidden = true; document.body.dataset.v = name; $("wrap").classList.toggle("wide", name === "home");
  }

  /* ---------- التبويبات ---------- */
  let tabNow = "in";
  function tab(which, focus) {
    tabNow = which; const up = which === "up", fg = which === "fg";
    $("formIn").hidden = up || fg; $("formUp").hidden = !up; $("formForgot").hidden = !fg;
    $("tabs").hidden = fg;
    $("tabIn").setAttribute("aria-selected", String(!up && !fg)); $("tabUp").setAttribute("aria-selected", String(up));
    $("gTitle").textContent = t(fg ? "fg_title" : "g_title");
    hide($("msg"));
    if (focus !== false) ($(up ? "upFn" : fg ? "fgEmail" : "inEmail")).focus();
  }
  $("tabIn").onclick = () => tab("in"); $("tabUp").onclick = () => tab("up");
  $("toForgot").onclick = () => { $("fgEmail").value = $("inEmail").value; tab("fg"); };
  $("fgBack").onclick = () => tab("in");
  document.querySelectorAll("[data-eye]").forEach(b => b.onclick = () => { const i = $(b.dataset.eye), on = i.type === "password"; i.type = on ? "text" : "password"; b.textContent = t(on ? "hide" : "show"); });

  /* ---------- قوة كلمة السر: أربع قطع ---------- */
  let mLv = 0;
  function meterDraw() {
    const segs = $("meter").children, col = ["var(--red)", "var(--red)", "#D79A12", "var(--ok)", "var(--ok)"][mLv];
    for (let i = 0; i < 4; i++) { segs[i].classList.toggle("on", i < mLv); segs[i].style.setProperty("--c", col); }
    $("meterTxt").textContent = t("m" + mLv);
  }
  $("upPass").addEventListener("input", () => {
    const v = $("upPass").value; let s = 0;
    if (v.length >= 8) s++; if (v.length >= 12) s++; if (/[a-z]/.test(v) && /[A-Z\d]/.test(v)) s++; if (/\d/.test(v) && /[^\w\s]|[A-Za-z]/.test(v)) s++;
    mLv = v ? Math.max(1, s) : 0; meterDraw();
  });
  meterDraw();

  /* ---------- الأسماء ---------- */
  const metaOf = u => (u && u.user_metadata) || {};
  const namesOf = u => { const m = metaOf(u); return { fn: String(m.first_name || "").trim(), ln: String(m.last_name || "").trim(), full: String(m.name || m.full_name || "").trim() }; };
  const fullName = u => { const n = namesOf(u); return (n.fn || n.ln) ? [n.fn, n.ln].filter(Boolean).join(" ") : n.full; };
  const cleanName = s => String(s || "").replace(/\s+/g, " ").trim();
  const nameOk = s => NAME_RE.test(s);

  /* ---------- دخول ---------- */
  $("formIn").addEventListener("submit", async e => {
    e.preventDefault(); hide($("msg"));
    const email = $("inEmail").value.trim().toLowerCase(), password = $("inPass").value;
    if (!email || !password) return show($("msg"), "err", t("v_enter"));
    if (!EMAIL_RE.test(email)) return show($("msg"), "err", t("v_mail"));
    busy($("btnIn"), true); signing = true;
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) { signing = false; busy($("btnIn"), false); return show($("msg"), "err", human(error)); }
    $("inPass").value = ""; justSignedIn = true;
    await okBtn($("btnIn"));                       /* علامة الصح ثم تنتقل البطاقة */
    signing = false; intent = ""; await render("");
  });

  /* ---------- حساب جديد ---------- */
  $("formUp").addEventListener("submit", async e => {
    e.preventDefault(); hide($("msg"));
    const fn = cleanName($("upFn").value), ln = cleanName($("upLn").value), email = $("upEmail").value.trim().toLowerCase(), p1 = $("upPass").value, p2 = $("upPass2").value;
    if (!nameOk(fn) || !nameOk(ln)) return show($("msg"), "err", t("nm_bad"));
    if (!EMAIL_RE.test(email)) return show($("msg"), "err", t("v_mail"));
    if (p1.length < 8) return show($("msg"), "err", t("v_short"));
    if (p1 !== p2) return show($("msg"), "err", t("v_match"));
    if (!$("upAgree").checked) return show($("msg"), "err", t("v_agree"));
    busy($("btnUp"), true);
    const { error } = await sb.auth.signUp({ email, password: p1, options: { emailRedirectTo: ORIGIN, data: { first_name: fn, last_name: ln, name: fn + " " + ln } } });
    if (error) { busy($("btnUp"), false); return show($("msg"), "err", human(error)); }
    await okBtn($("btnUp"), 500);
    /* رسالة واحدة في كل الحالات، حتى لا يُعرف من الصفحة هل البريد مسجّل من قبل */
    $("formUp").reset(); mLv = 0; meterDraw();
    show($("msg"), "ok", t("up_ok", email));
  });

  /* ---------- استعادة كلمة السر ---------- */
  $("formForgot").addEventListener("submit", async e => {
    e.preventDefault(); hide($("msg"));
    const email = $("fgEmail").value.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) return show($("msg"), "err", t("v_mail"));
    busy($("btnFg"), true);
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: ORIGIN });
    if (error && (error.status === 429 || !navigator.onLine)) { busy($("btnFg"), false); return show($("msg"), "err", human(error)); }
    await okBtn($("btnFg"), 500);
    show($("msg"), "ok", t("fg_ok"));
  });

  /* ---------- كلمة سر جديدة ---------- */
  $("formReset").addEventListener("submit", async e => {
    e.preventDefault(); hide($("msgR"));
    const p1 = $("rsPass").value, p2 = $("rsPass2").value;
    if (p1.length < 8) return show($("msgR"), "err", t("v_short"));
    if (p1 !== p2) return show($("msgR"), "err", t("v_match"));
    busy($("btnRs"), true);
    const { error } = await sb.auth.updateUser({ password: p1 });
    if (error) { busy($("btnRs"), false); return show($("msgR"), "err", human(error)); }
    await okBtn($("btnRs"), 500);
    $("formReset").reset(); await render(t("pw_saved"));
  });

  /* ---------- حسابي ---------- */
  const dateFmt = { ar: "ar-MA-u-nu-latn", fr: "fr-FR", en: "en-GB" };
  function homeTexts() {
    const u = curUser; if (!u) return;
    const nm = fullName(u);
    $("hGreet").innerHTML = nm ? t("hi", "<bdi>" + esc(nm) + "</bdi>") : esc(t("hi_noname"));
    const ini = nm ? nm.split(" ").filter(Boolean).slice(0, 2).map(w => Array.from(w)[0]).join("").toUpperCase() : "iC";
    $("hAvT").textContent = ini;
    $("hEmail").textContent = u.email || "—";
    $("emPend").hidden = !u.new_email; if (u.new_email) $("emPend").textContent = t("em_wait", u.new_email);
    $("hSince").textContent = u.created_at ? new Date(u.created_at).toLocaleDateString(dateFmt[L] || dateFmt.ar, { year: "numeric", month: "long", day: "numeric" }) : "—";
    $("hConf").innerHTML = u.email_confirmed_at ? `<span class="badge ok">${esc(t("conf_y"))}</span>` : `<span class="badge warn">${esc(t("conf_n"))}</span>`;
    const n = namesOf(u), has = !!(n.fn && n.ln);
    if (has && !nmEditing) { $("nmForm").hidden = true; }
    else { nmFormOpen(n, has); }
    $("nmEdit").hidden = !has || nmEditing;
    $("nmT").textContent = t(has ? "nm_t_edit" : "nm_t");
  }
  /* نموذج الاسم: يظهر لمن لا اسم له، ويُفتح بزر «تعديل الاسم» لمن له اسم (مملوءًا بما هو محفوظ) */
  let nmEditing = false;
  function nmFormOpen(n, has) {
    const f = $("nmForm"), wasHidden = f.hidden; f.hidden = false; $("nmCancel").hidden = !has;
    if (wasHidden) {
      let fn = n.fn, ln = n.ln;
      if (!fn && !ln && n.full) { const w = n.full.split(" "); fn = w[0] || ""; ln = w.slice(1).join(" "); }
      $("nmFn").value = fn; $("nmLn").value = ln;
    }
  }
  $("nmEdit").onclick = () => { nmEditing = true; hide($("msgH")); homeTexts(); $("nmFn").focus(); };
  $("nmCancel").onclick = () => { nmEditing = false; homeTexts(); }
  async function render(note) {
    const { data } = await sb.auth.getSession(), s = data && data.session;
    if (!s || intent) { view("guest"); tab(intent || "in", false); return; }
    const fresh = justSignedIn; curUser = s.user;
    /* الجلسة المخزّنة لا تتحدّث بعد تأكيد تغيير البريد، فنسأل الخادم عن المستخدم الحالي (وإن فشل السؤال نبقى على المخزّن) */
    try { const g = await sb.auth.getUser(); if (g && g.data && g.data.user) curUser = g.data.user; } catch (_) {}
    homeTexts(); hide($("msgH")); if (note) show($("msgH"), "ok", note);
    view("home"); enterAnim(fresh);
    loadTopup().then(() => { if (location.hash === "#topup") $("topCard").scrollIntoView({ block: "start" }); if (location.hash === "#subscribe" && $("subCard")) $("subCard").scrollIntoView({ block: "start" }); }).catch(() => {});
    loadProfile().catch(() => {});
    if (window.PUPILS) window.PUPILS.load(sb).catch(() => {});
    /* مدير؟ الجواب من الخادم (دالة is_admin)، وأي فشل يعني «ليس مديرًا» فلا يظهر شيء */
    $("btnAdmin").hidden = true;
    try {
      const r = await sb.rpc("is_admin");
      if (r.data === true) { $("btnAdmin").hidden = false; if (justSignedIn) { justSignedIn = false; location.replace("/admin/"); } }
    } catch (_) {}
    justSignedIn = false;
  }
  /* بطاقة الحساب تظهر في الوسط باسم الأستاذ ثم تنزاح إلى طرفها، وتظهر البطاقة الكبيرة بعدها */
  function enterAnim(fresh) {
    const a = $("acctCard"), b = $("bigCard"); if (REDUCE || !a.animate) return;
    const ease = "cubic-bezier(.2,.8,.2,1)", wide = innerWidth > 900;
    if (!fresh) { a.animate([{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 420, easing: ease }); b.animate([{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }], { duration: 520, delay: 80, easing: ease, fill: "backwards" }); return; }
    const r = a.getBoundingClientRect(), dx = wide ? (innerWidth / 2 - (r.left + r.width / 2)) : 0;
    const from = `translate(${dx}px,0) scale(1.05)`;
    a.animate([{ transform: from }, { transform: from, offset: .5, easing: ease }, { transform: "none" }], { duration: 1500, fill: "backwards" });
    b.animate([{ opacity: 0, transform: "translateY(22px)" }, { opacity: 1, transform: "none" }], { duration: 650, delay: 850, easing: ease, fill: "backwards" });
  }
  $("nmForm").addEventListener("submit", async e => {
    e.preventDefault(); hide($("msgH"));
    const fn = cleanName($("nmFn").value), ln = cleanName($("nmLn").value);
    if (!nameOk(fn) || !nameOk(ln)) return show($("msgH"), "err", t("nm_bad"));
    busy($("btnNm"), true);
    const r = await sb.auth.updateUser({ data: { first_name: fn, last_name: ln, name: fn + " " + ln } });
    if (r.error) { busy($("btnNm"), false); return show($("msgH"), "err", t("nm_fail")); }
    await okBtn($("btnNm"), 500);
    if (r.data && r.data.user) curUser = r.data.user;
    nmEditing = false; homeTexts(); show($("msgH"), "ok", t("nm_ok"));
  });

  /* ---------- تغيير البريد ----------
     لا يتغير البريد إلا بعد ضغط رابط التأكيد (يُرسل إلى العنوان الجديد، وقد يُرسل أيضًا إلى القديم حسب إعداد Supabase).
     إن كان البريد الجديد مسجّلًا لدى غيرنا نعرض الرسالة نفسها، حتى لا يُعرف من الصفحة من هو مسجّل. */
  $("emEdit").onclick = () => { hide($("msgE")); $("emForm").hidden = false; $("emEdit").hidden = true; $("emNew").value = ""; $("emPass").value = ""; $("emNew").focus(); };
  $("emCancel").onclick = () => { $("emForm").hidden = true; $("emEdit").hidden = false; $("emPass").value = ""; hide($("msgE")); };
  $("emForm").addEventListener("submit", async e => {
    e.preventDefault(); hide($("msgE"));
    const em = $("emNew").value.trim().toLowerCase();
    if (!EMAIL_RE.test(em)) return show($("msgE"), "err", t("v_mail"));
    if (curUser && em === String(curUser.email || "").toLowerCase()) return show($("msgE"), "err", t("em_same"));
    const pw = $("emPass").value;
    if (!pw) return show($("msgE"), "err", t("em_pass_need"));
    busy($("btnEm"), true);
    /* حماية الحساب: لا يُرسل رابط التغيير إلا لمن يعرف كلمة السر الحالية (من فقد بريده القديم ما زال يعرفها).
       signing=true حتى لا يعيد مستمع الدخول رسم الصفحة أثناء التحقق */
    signing = true;
    const v = await sb.auth.signInWithPassword({ email: curUser.email, password: pw });
    signing = false; $("emPass").value = "";
    if (v.error) {
      busy($("btnEm"), false);
      const vm = String(v.error.message || "").toLowerCase(), bad = String(v.error.code || "") === "invalid_credentials" || vm.includes("invalid login");
      return show($("msgE"), "err", bad ? t("em_pass_bad") : human(v.error));
    }
    const r = await sb.auth.updateUser({ email: em }, { emailRedirectTo: ORIGIN });
    const code = String((r.error && r.error.code) || "").toLowerCase(), msg = String((r.error && r.error.message) || "").toLowerCase();
    if (r.error && code !== "email_exists" && !/already.*regist/.test(msg)) {
      busy($("btnEm"), false);
      return show($("msgE"), "err", !navigator.onLine ? t("x_net") : (r.error.status === 429 ? t("x_rate") : t("em_fail")));
    }
    await okBtn($("btnEm"), 500);
    if (r.data && r.data.user) curUser = r.data.user;
    $("emForm").hidden = true; $("emEdit").hidden = false;
    homeTexts(); show($("msgE"), "ok", t("em_ok", em));
  });

  /* ---------- الرصيد والشحن ----------
     الأستاذ يختار باقة → رمز فريد (IC-XXXXXX) يكتبه في سبب التحويل → يرسل الوصل عبر واتساب → المدير يعتمد في لوحته.
     الرصيد يُضاف على الخادم وحده (دالة admin_topup_decide)، والصفحة لا تضيف شيئًا. */
  let pkSel = null, bank = {}, pkList = [], topData = null, subCfg = null, subInfo = null, subRows = [], subSel = null;
  const fmtN = n => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
  const ST = { pending: ["warn", "st_pending"], approved: ["ok", "st_approved"], rejected: ["bad", "st_rejected"], cancelled: ["mut", "st_cancelled"] };
  function copyBtn(txt) { const b = document.createElement("button"); b.type = "button"; b.textContent = t("copy");
    b.onclick = async () => { try { await navigator.clipboard.writeText(txt); b.textContent = t("copied"); } catch (_) { b.textContent = t("copy_manual"); } setTimeout(() => b.textContent = t("copy"), 1800); }; return b; }
  function cpRow(label, val) { const d = document.createElement("div"); d.innerHTML = `<small>${esc(label)}</small>`; const c = document.createElement("div"); c.className = "cp";
    const k = document.createElement("code"); k.textContent = val; c.append(k, copyBtn(val)); d.append(c); return d; }
  async function loadTopup() {
    const [w, st, mine, sbs] = await Promise.all([
      sb.from("wallets").select("balance").maybeSingle(),
      sb.from("settings").select("key,value").in("key", ["packages", "bank", "sub"]),
      sb.from("topups").select("id,code,cc,mad,months,kind,status,payer_note,admin_note,created_at").order("created_at", { ascending: false }).limit(40),
      sb.rpc("sub_status")]);
    (st.data || []).forEach(r => { if (r.key === "bank") bank = r.value || {}; if (r.key === "packages") pkList = (r.value && r.value.list) || []; if (r.key === "sub") subCfg = r.value || null; });
    const all = mine.data || [];
    subInfo = sbs && sbs.data ? sbs.data : null; subRows = all.filter(r => r.kind === "sub");
    topData = { bal: w.data ? w.data.balance : 0, rows: all.filter(r => r.kind !== "sub") };
    drawTopup(); drawSub();
  }
  /* الاشتراك: يختار الأستاذ المدة، فيحصل على رمز IC- يكتبه في سبب التحويل؛ المدير يفعّل بعد التحقق (دالة admin_topup_decide) */
  function drawSub() {
    const open = !!(bank.rib && bank.holder), c = $("subCard"); if (!c) return;
    const bundles = (subCfg && subCfg.bundles) || [], on = subCfg && subCfg.on !== false && bundles.length;
    c.hidden = !subCfg;
    const dFmt = d => new Date(d).toLocaleDateString(dateFmt[L] || dateFmt.ar, { year: "numeric", month: "long", day: "numeric" });
    let s = t("sub_none"), col = "var(--mut)";
    if (subInfo && subInfo.admin) { s = t("sub_admin"); col = "var(--ok, #1F9D5B)"; }
    else if (subInfo && subInfo.active && subInfo.until) { s = t("sub_active", dFmt(subInfo.until)); col = "var(--ok, #1F9D5B)"; }
    else if (subInfo && subInfo.until) { s = t("sub_expired", dFmt(subInfo.until)); col = "#B3241B"; }
    $("subState").textContent = s; $("subState").style.color = col;
    $("spk").innerHTML = on ? bundles.map(b => `<button type="button" data-mo="${esc(b.months)}" aria-pressed="${subSel === b.months}"><b>${esc(t("sub_mo", b.months))}</b><small>${esc(t("pk_mad", fmtN(b.mad)))}</small></button>`).join("") : "";
    document.querySelectorAll("#spk button").forEach(b => b.onclick = () => { subSel = +b.dataset.mo; document.querySelectorAll("#spk button").forEach(x => x.setAttribute("aria-pressed", String(x === b))); $("btnSub").disabled = !open; });
    $("btnSub").disabled = !open || !on || !subSel; if (!open || !on) $("btnSub").disabled = true;
    const rows = subRows; $("subMineW").hidden = !rows.length; $("subMine").innerHTML = "";
    rows.forEach(r => { const d = document.createElement("div"), s2 = ST[r.status] || ST.pending; d.className = "req";
      const day = new Date(r.created_at).toLocaleDateString(dateFmt[L] || dateFmt.ar, { year: "numeric", month: "long", day: "numeric" });
      d.innerHTML = `<div class="rq1"><b>${esc(t("sub_mo", r.months))}</b><span class="mad">· ${esc(t("pk_mad", fmtN(r.mad)))}</span><span class="badge ${s2[0]}">${esc(t(r.status === "approved" ? "st_approved_s" : s2[1]))}</span></div>
        <div class="rq2"><bdi dir="ltr">${esc(r.code)}</bdi><span>·</span><span>${esc(day)}</span></div>${r.admin_note && r.status === "rejected" ? `<div class="rqn">${esc(r.admin_note)}</div>` : ""}`;
      if (r.status === "pending") { const v = document.createElement("button"); v.type = "button"; v.className = "btn ghost"; v.innerHTML = `<span class="bt">${esc(t("how"))}</span>`; v.onclick = () => howto(r, "howtoS", "msgS"); d.append(v); }
      $("subMine").append(d); });
  }
  function drawTopup() {
    if (!topData) return;
    const open = !!(bank.rib && bank.holder);
    $("hBalV").textContent = fmtN(topData.bal) + " CC";
    $("pks").innerHTML = pkList.map(p => `<button type="button" data-cc="${esc(p.cc)}" aria-pressed="${pkSel === p.cc}"><b>${fmtN(p.cc)}</b><small>${esc(t("pk_unit", fmtN(p.mad)))}</small></button>`).join("");
    document.querySelectorAll("#pks button").forEach(b => b.onclick = () => { pkSel = +b.dataset.cc; document.querySelectorAll("#pks button").forEach(x => x.setAttribute("aria-pressed", String(x === b))); $("btnTop").disabled = !open; });
    $("topLead").textContent = open ? t("top_lead") : t("top_soon");
    if (!open) $("btnTop").disabled = true;
    const rows = topData.rows;
    $("mine").innerHTML = rows.length ? "" : `<small style="color:var(--mut)">${esc(t("mine_none"))}</small>`;
    /* كل طلب في ثلاثة أسطر: المبلغ والحالة، ثم الرمز والتاريخ، ثم زر «طريقة الدفع» (لا يتفكك في العمود الضيق) */
    rows.forEach(r => { const d = document.createElement("div"), s2 = ST[r.status] || ST.pending; d.className = "req";
      const day = new Date(r.created_at).toLocaleDateString(dateFmt[L] || dateFmt.ar, { year: "numeric", month: "long", day: "numeric" });
      d.innerHTML = `<div class="rq1"><b>${fmtN(r.cc)} CC</b><span class="mad">· ${esc(t("pk_mad", fmtN(r.mad)))}</span><span class="badge ${s2[0]}">${esc(t(s2[1]))}</span></div>
        <div class="rq2"><bdi dir="ltr">${esc(r.code)}</bdi><span>·</span><span>${esc(day)}</span></div>${r.admin_note && r.status === "rejected" ? `<div class="rqn">${esc(r.admin_note)}</div>` : ""}`;
      if (r.status === "pending") { const v = document.createElement("button"); v.type = "button"; v.className = "btn ghost"; v.innerHTML = `<span class="bt">${esc(t("how"))}</span>`; v.onclick = () => howto(r); d.append(v); }
      $("mine").append(d); });
  }
  function howto(r, hid, mid) {
    hid = hid || "howto"; mid = mid || "msgT";
    const h = $(hid); h.hidden = false; h.innerHTML = "";
    const box = document.createElement("div"); box.className = "howto";
    box.innerHTML = '<div class="step"><i>1</i><div></div></div>';
    const s1 = box.firstChild.lastChild; s1.innerHTML = t("h1_h", fmtN(r.mad));
    s1.append(cpRow(t("h_holder"), bank.holder), cpRow(t("h_rib"), bank.rib));
    if (bank.bank) s1.append(cpRow(t("h_bank"), bank.bank));
    const s2 = document.createElement("div"); s2.className = "step"; s2.innerHTML = `<i>2</i><div>${esc(t("h2"))}<div class="code">${esc(r.code)}</div></div>`; box.append(s2);
    const s3 = document.createElement("div"); s3.className = "step"; s3.innerHTML = `<i>3</i><div>${esc(t(bank.whatsapp ? "h3_wa" : "h3"))}</div>`; box.append(s3);
    if (bank.whatsapp) s3.lastChild.append(cpRow(t("h_wa"), bank.whatsapp));
    const s4 = document.createElement("div"); s4.className = "step"; s4.innerHTML = `<i>4</i><div><label for="tNote" style="margin:0 0 6px">${esc(t("h4"))}</label><textarea id="tNote" rows="4" maxlength="300" placeholder="${esc(t("h4_ph"))}">${esc(r.payer_note || "")}</textarea><span class="ncount" id="tCnt" aria-live="polite"></span>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn ghost" type="button" id="tSave" style="width:auto;padding:0 20px"><span class="bt">${esc(t("h_save"))}</span></button><button class="linkbtn" type="button" id="tCancel">${esc(t("h_cancel"))}</button></div>
      <p class="hint" style="margin:8px 0 0">${esc(t("h_note"))}</p></div>`; box.append(s4);
    h.append(box);
    const ta = $("tNote"), fit = () => { ta.style.height = "auto"; ta.style.height = Math.max(110, ta.scrollHeight + 2) + "px"; $("tCnt").textContent = ta.value.length + " / 300"; };
    ta.addEventListener("input", fit); fit();                     /* الخانة تتمدد مع النص، بلا شريط تمرير */
    $("tSave").onclick = async () => { const x = await sb.rpc("topup_note", { p_id: r.id, p_note: $("tNote").value.trim() }); x.error ? show($(mid), "err", t("t_savefail")) : show($(mid), "ok", t("t_saved")); };
    $("tCancel").onclick = async () => { const x = await sb.rpc("topup_note", { p_id: r.id, p_note: "", p_cancel: true }); if (x.error) return show($(mid), "err", t("t_cancelfail")); h.hidden = true; show($(mid), "ok", t("t_cancelled")); loadTopup(); };
    h.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  $("btnTop").onclick = async () => {
    if (!pkSel) return show($("msgT"), "err", t("t_pick"));
    busy($("btnTop"), true);
    const r = await sb.rpc("topup_request", { p_cc: pkSel, p_note: null });
    busy($("btnTop"), false);
    if (r.error) return show($("msgT"), "err", /too many/.test(r.error.message) ? t("t_many") : /bad package/.test(r.error.message) ? t("t_gone") : t("t_fail"));
    hide($("msgT")); await loadTopup(); howto(r.data);
  };
  $("btnSub").onclick = async () => {
    if (!subSel) return show($("msgS"), "err", t("sub_pick"));
    busy($("btnSub"), true);
    const r = await sb.rpc("sub_request", { p_months: subSel });
    busy($("btnSub"), false);
    if (r.error) return show($("msgS"), "err", /too many/.test(r.error.message) ? t("sub_many") : /bad package/.test(r.error.message) ? t("sub_gone") : t("sub_fail"));
    hide($("msgS")); await loadTopup(); howto(r.data, "howtoS", "msgS");
  };
  $("btnChange").onclick = () => { hide($("msgR")); view("reset"); $("rsPass").focus(); };
  $("btnOut").onclick = async () => { await sb.auth.signOut(); curUser = null; view("guest"); tab("in", false); show($("msg"), "ok", t("out_ok")); };

  /* ---------- بطاقة الأستاذ ----------
     المادة والسلك وعدد الأقسام ونوع المؤسسة والموقع (من اللوائح الرسمية) واسم المؤسسة. يحفظها الخادم بدالة profile_save، وبها تُقترح الباقة،
     ولا تُمنح هدية التسجيل في البرنامج قبل إكمالها. */
  const SUBJ_P = ["ar", "fr", "math", "sci", "hg", "islam", "art", "amz", "en"];
  const SUBJ_S = ["math", "phys", "svt", "ar", "fr", "en", "es", "amz", "hg", "islam", "phil", "info", "eco", "tech", "art", "other"];
  const LEV = ["primary", "college", "lycee"], SECT = ["public", "private"], YN = ["yes", "no"];
  const MODES_USD = { economy: 0.0063, balanced: 0.0209, precision: 0.0329 };     /* كلفة الورقة بالدولار: قياس حقيقي (7 دجنبر 2026) */
  const pf = { sub: [], tests: {}, levels: new Set(), sector: "", ryada: "" };
  const defTests = k => k === "all" ? 6 : 2;
  const nm = (dict, k) => ((T[dict][L] || T[dict].ar)[k]) || k;
  const subjName = k => nm("subj", k);
  const nFr = n => n === 1 ? t("fr1") : n === 2 ? t("fr2") : t("frn", n);
  const testsOf = p => Object.fromEntries(p.subjects.map(k => { const n = parseInt((p.tests || {})[k], 10); return [k, n >= 1 && n <= 10 ? n : defTests(k)]; }));
  let geo = null, profile = null, comList = [], schoolRows = [], grantPapers = 5, rates = null, schoolPick = null;
  const regName = g => L === "ar" ? g.ar : g.fr;
  const provName = p => L === "ar" ? p.ar + " · " + p.fr : p.fr;
  const geoName = (kind, id) => { if (!geo || !id) return ""; for (const r of geo.regions) { if (kind === "r" && r.id === id) return regName(r); for (const p of r.provs) if (kind === "p" && p.id === id) return L === "ar" ? p.ar : p.fr; } return ""; };

  function chips(box, list, dict, get, set, onChange) {
    box.innerHTML = "";
    list.forEach(k => { const b = document.createElement("button"); b.type = "button"; b.dataset.k = k; b.textContent = nm(dict, k); b.setAttribute("aria-pressed", String(get(k)));
      b.onclick = () => { set(k); box.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", String(get(x.dataset.k)))); if (onChange) onChange(); }; box.append(b); });
  }
  function drawChips() {
    chips($("pfLev"), LEV, "lev", k => pf.levels.has(k), k => {
      if (pf.levels.has(k)) pf.levels.delete(k);
      else { if (k === "primary") pf.levels.clear(); else pf.levels.delete("primary"); pf.levels.add(k); }          /* الابتدائي وحده، والإعدادي والتأهيلي معًا */
    }, () => { drawChips(); drawSubj(); clearSchool(true); fillSchools(); });
    chips($("pfSect"), SECT, "sect", k => pf.sector === k, k => { pf.sector = k; }, () => { $("pfRyWrap").hidden = pf.sector !== "public"; clearSchool(true); fillSchools(); });
    chips($("pfRy"), YN, "sect", k => pf.ryada === k, k => { pf.ryada = k; });
    $("pfRyWrap").hidden = pf.sector !== "public";
    drawSubj();
  }
  /* المواد قوائم منسدلة متسلسلة: كلما اختار مادة ظهرت تحتها قائمة جديدة (5 في الابتدائي، 3 في الإعدادي والتأهيلي).
     «جميع المواد» (الابتدائي، في القائمة الأولى فقط) تنهي السلسلة. */
  function subjList() {
    const prim = pf.levels.has("primary"); let l = prim ? SUBJ_P : SUBJ_S;
    if (!prim && !pf.levels.has("lycee")) l = l.filter(x => x !== "phil" && x !== "eco");
    return l;
  }
  function drawSubj() {
    const box = $("pfSubj"); box.innerHTML = "";
    if (!pf.levels.size) { box.innerHTML = `<div class="hint" style="margin:0">${esc(t("subj_first"))}</div>`; return; }
    const prim = pf.levels.has("primary"), max = prim ? 5 : 3, list = subjList();
    pf.sub = pf.sub.filter(v => v === "all" ? prim : list.includes(v));
    const rows = pf.sub.slice(); if (rows[0] !== "all" && rows.length < max) rows.push("");
    rows.forEach((v, i) => {
      const row = document.createElement("div"); row.className = "srow";
      const sel = document.createElement("select"); sel.id = "pfS" + i; sel.setAttribute("aria-label", i ? t("subj_more_n", i + 1) : t("subj_aria"));
      const taken = new Set(rows.filter((x, j) => j !== i && x));
      sel.innerHTML = `<option value="">${esc(i ? t("subj_more") : t("subj_pick"))}</option>` + (prim && i === 0 ? `<option value="all">${esc(t("subj_all"))}</option>` : "")
        + list.filter(x => !taken.has(x)).map(x => `<option value="${x}">${esc(subjName(x))}</option>`).join("");
      sel.value = v;
      sel.onchange = () => {
        const val = sel.value;
        if (!val) pf.sub.splice(i, 1); else if (val === "all") pf.sub = ["all"]; else pf.sub[i] = val;
        drawSubj();
      };
      row.append(sel);
      if (v) {                                                    /* عدد فروض هذه المادة في الدورة */
        const n = pf.tests[v] >= 1 ? pf.tests[v] : defTests(v); pf.tests[v] = n;
        const w = document.createElement("span"); w.className = "tn";
        w.innerHTML = `<input id="pfT${i}" type="number" inputmode="numeric" min="1" max="10" value="${n}" aria-label="${esc(t("t_aria", subjName(v)))}"><em>${esc(t(n === 1 ? "unit1" : "unitn"))}</em>`;
        const inp = w.firstChild; inp.oninput = () => { const x = parseInt(inp.value, 10); if (x >= 1 && x <= 10) pf.tests[v] = x; w.lastChild.textContent = t(pf.tests[v] === 1 ? "unit1" : "unitn"); };
        inp.onblur = () => { inp.value = pf.tests[v]; };
        row.append(w);
      }
      box.append(row);
    });
    const h = document.createElement("div"); h.className = "hint"; h.style.margin = "0";
    h.textContent = t(pf.sub[0] === "all" ? "t_hint_all" : "t_hint");
    box.append(h);
  }

  /* الجهة والمديرية والجماعة: القوائم تُبنى بلغة الصفحة وتحفظ اختيار الأستاذ عند تبديل اللغة */
  async function loadGeo() {
    if (geo) return geo;
    const r = await fetch("/data/geo.json"); geo = await r.json(); fillRegions();
    return geo;
  }
  function fillRegions() {
    if (!geo) return;
    const r = $("pfReg").value, p = $("pfProv").value, c = $("pfCom").value;
    $("pfReg").innerHTML = `<option value="">${esc(t("reg_pick"))}</option>` + geo.regions.map(g => `<option value="${g.id}">${esc(regName(g))}</option>`).join("");
    $("pfReg").value = r; fillProvs(); $("pfProv").value = p; fillComs(); $("pfCom").value = c;
  }
  function fillProvs() {
    const g = geo && geo.regions.find(x => x.id === $("pfReg").value);
    $("pfProv").disabled = !g;
    $("pfProv").innerHTML = g ? `<option value="">${esc(t("prov_pick"))}</option>` + g.provs.map(p => `<option value="${p.id}">${esc(provName(p))}</option>`).join("") : `<option value="">${esc(t("prov_first"))}</option>`;
  }
  function fillComs(loadingNow) {
    const id = $("pfProv").value; $("pfCom").disabled = !id;
    $("pfCom").innerHTML = !id ? `<option value="">${esc(t("com_first"))}</option>` : loadingNow ? `<option value="">${esc(t("loading"))}</option>` : `<option value="">${esc(t("com_all"))}</option>` + comList.map((c, i) => `<option value="${i}">${esc(c)}</option>`).join("");
  }
  function onRegion(keep) { fillProvs(); if (!keep) onProv(); }
  async function onProv(keepCom) {
    const id = $("pfProv").value; comList = []; schoolRows = [];
    fillComs(!!id); $("pfSchoolList").innerHTML = "";
    if (!id) return;
    try { const j = await (await fetch("/data/s/" + id + ".json")).json(); if ($("pfProv").value !== id) return; comList = j.c; schoolRows = j.s; } catch (_) { comList = []; schoolRows = []; }
    fillComs(false);
    if (keepCom) { const i = comList.indexOf(keepCom); if (i >= 0) $("pfCom").value = String(i); }
    fillSchools();
  }
  /* تغيير الجهة أو المديرية أو الجماعة يمسح اسم المؤسسة: لا يبقى اسم يخص مكانًا آخر */
  function clearSchool(onlyPicked) { if (onlyPicked && !schoolPick) return; $("pfSchool").value = ""; schoolPick = null; closeSchools(); }

  /* اقتراح المؤسسات: قائمة تظهر تحت الخانة (لا في شريط لوحة المفاتيح)، تُصفّى بالجماعة ونوع المؤسسة والسلك وبما يكتبه الأستاذ */
  const norm = x => String(x || "").normalize("NFD").replace(/[̀-ًͯ-ْـ]/g, "").toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/\s+/g, " ").trim();
  const schMain = r => (L === "ar" || !r[1]) ? r[0] : r[1], schSub = r => (L === "ar" || !r[1]) ? r[1] : r[0];
  let scAct = -1, scRows = [];
  function schoolRowsNow() {
    const ci = $("pfCom").value, q = norm($("pfSchool").value);
    const types = pf.sector === "private" ? ["v"] : pf.sector === "public" ? [...new Set([...pf.levels].map(l => ({ primary: "p", college: "c", lycee: "q" })[l]))] : [];
    const want = types.length ? types : (pf.sector === "private" ? ["v"] : ["p", "c", "q"]);
    return schoolRows.filter(r => want.includes(r[3]) && (ci === "" || String(r[2]) === ci) && (!q || norm(r[0]).includes(q) || norm(r[1]).includes(q)));
  }
  function drawSchools() {
    const ul = $("pfSchoolList"), inp = $("pfSchool"); if (document.activeElement !== inp) return;
    const all = schoolRowsNow(); scRows = all.slice(0, 40); scAct = -1;
    const note = !$("pfProv").value ? t("sch_first") : !all.length ? (inp.value.trim() ? t("sch_none") : t("sch_empty")) : "";
    ul.innerHTML = (note ? `<li class="note" aria-disabled="true">${esc(note)}</li>` : "") + scRows.map((r, i) => `<li role="option" id="sc${i}" data-i="${i}"><b>${esc(schMain(r))}</b>${schSub(r) ? `<small dir="auto">${esc(schSub(r))}</small>` : ""}</li>`).join("")
      + (all.length > 40 ? `<li class="note" aria-disabled="true">${esc(t("sch_more", all.length - 40))}</li>` : "");
    ul.hidden = false; inp.setAttribute("aria-expanded", "true");
  }
  function closeSchools() { $("pfSchoolList").hidden = true; $("pfSchool").setAttribute("aria-expanded", "false"); }
  function pickSchool(i) { const r = scRows[i]; if (!r) return; schoolPick = { shown: schMain(r), ar: r[0] }; $("pfSchool").value = schMain(r); closeSchools(); }
  function fillSchools() { if (!$("pfSchoolList").hidden) drawSchools(); }
  (() => {
    const inp = $("pfSchool"), ul = $("pfSchoolList");
    inp.addEventListener("focus", () => { drawSchools(); setTimeout(() => { try { inp.scrollIntoView({ block: "start", behavior: "smooth" }); } catch (_) {} }, 280); });   /* فوق لوحة المفاتيح */
    inp.addEventListener("input", () => { if (schoolPick && inp.value !== schoolPick.shown) schoolPick = null; drawSchools(); });
    inp.addEventListener("blur", () => setTimeout(closeSchools, 160));
    inp.addEventListener("keydown", e => {
      const n = scRows.length; if (ul.hidden && (e.key === "ArrowDown")) drawSchools();
      if (e.key === "ArrowDown" && n) { e.preventDefault(); scAct = (scAct + 1) % n; }
      else if (e.key === "ArrowUp" && n) { e.preventDefault(); scAct = (scAct - 1 + n) % n; }
      else if (e.key === "Enter" && scAct >= 0) { e.preventDefault(); pickSchool(scAct); return; }
      else if (e.key === "Escape") { closeSchools(); return; } else return;
      ul.querySelectorAll("li[role=option]").forEach((li, i) => li.setAttribute("aria-selected", String(i === scAct)));
      const a = $("sc" + scAct); if (a) { inp.setAttribute("aria-activedescendant", a.id); a.scrollIntoView({ block: "nearest" }); }
    });
    ul.addEventListener("pointerdown", e => { const li = e.target.closest("li[role=option]"); if (li) { e.preventDefault(); pickSchool(+li.dataset.i); } });
  })();
  $("pfReg").onchange = () => { clearSchool(false); onRegion(false); };
  $("pfProv").onchange = () => { clearSchool(false); onProv(); };
  $("pfCom").onchange = () => { clearSchool(false); fillSchools(); };

  function reco(p) {
    if (!rates) return "";
    const tests = testsOf(p), Tt = Object.values(tests).reduce((a, b) => a + b, 0), papers = p.sections * p.pupils * Tt;
    const det = p.subjects.length > 1 ? " (" + p.subjects.map(k => subjName(k) + " " + tests[k]).join(" + ") + ")" : "";
    const price = m => MODES_USD[m] * rates[m];
    const tot = m => Math.round(papers * price(m));
    const eco = papers * price("economy");
    const pk = (pkList.length ? pkList.slice().sort((a, b) => a.cc - b.cc) : []);
    const fit = pk.find(x => x.cc >= eco) || pk[pk.length - 1];
    return `<div class="reco"><b>${esc(t("r_t"))}</b><p>${t("r_line_h", p.sections, esc(t(p.sections === 1 ? "cls1" : "clsn")), p.pupils, esc(nFr(Tt)), esc(det), esc(fmtN(papers)))}</p>
      <div class="rr">${["economy", "balanced", "precision"].map(m => `<span>${esc(t("mode_" + m))}<b>≈ ${esc(fmtN(tot(m)))} ${esc(t("mad"))}</b></span>`).join("")}</div>
      ${fit ? `<p>${t("r_fit_h", esc(fmtN(fit.mad)), esc(fmtN(fit.cc)))}</p><button class="btn ghost" type="button" id="pfPick" data-cc="${esc(fit.cc)}"><span class="bt">${esc(t("r_pick"))}</span></button>` : ""}</div>`;
  }
  function summary(p) {
    const tt = testsOf(p), sj = p.subjects.map(k => subjName(k) + " (" + nFr(tt[k]) + ")").join(L === "ar" ? "، " : ", "), lv = p.levels.map(k => nm("lev", k)).join(L === "ar" ? "، " : ", ");
    const where = [geoName("r", p.region), geoName("p", p.province), p.commune].filter(Boolean).join(" · ");
    const kv = (a, b) => `<div class="kv"><span>${esc(a)}</span><b>${esc(b)}</b></div>`;
    return kv(t("s_subj"), sj) + kv(t("s_lev"), lv) + kv(t("s_sec"), t("s_secpup", p.sections, p.pupils)) + kv(t("s_sch"), (p.sector === "public" ? t("s_public") + (p.ryada ? " · " + t("s_ryada") : "") : t("s_private")) + (p.school ? " · " + p.school : "")) + (where ? kv(t("s_loc"), where) : "");
  }
  function pfTitles() {
    if (profile) { $("pfT").textContent = t("pf_t"); $("pfLead").textContent = t("pf_lead_done"); }
    else { $("pfT").textContent = t("pf_t_new"); $("pfLead").textContent = t("pf_lead_new", grantPapers); }
  }
  function showDone() {
    $("pfForm").hidden = true; $("pfDone").hidden = false; pfTitles();
    $("pfDone").innerHTML = summary(profile) + reco(profile) + `<div style="margin-top:14px"><button class="btn ghost" type="button" id="pfEdit"><span class="bt">${esc(t("pf_edit"))}</span></button></div>`;
    if ($("pfPick")) $("pfPick").onclick = () => { pkSel = +$("pfPick").dataset.cc; loadTopup().then(() => { $("topCard").scrollIntoView({ behavior: "smooth", block: "start" }); $("btnTop").disabled = !(bank.rib && bank.holder); }).catch(() => {}); };
    $("pfEdit").onclick = () => editProfile();
  }
  async function editProfile() {
    $("pfDone").hidden = true; $("pfForm").hidden = false; await loadGeo().catch(() => {});
    const p = profile;
    if (p) { pf.sub = p.subjects.slice(); pf.tests = Object.assign({}, testsOf(p)); pf.levels = new Set(p.levels); pf.sector = p.sector; pf.ryada = p.sector === "public" ? (p.ryada ? "yes" : "no") : "";
      $("pfSec").value = p.sections; $("pfPup").value = p.pupils; $("pfSchool").value = p.school || ""; schoolPick = null; drawChips();
      if (p.region) { $("pfReg").value = p.region; onRegion(true); $("pfProv").value = p.province || ""; await onProv(p.commune); } }
    else drawChips();
  }
  async function loadProfile() {
    const [pr, st, pub] = await Promise.all([sb.rpc("profile_get"), sb.from("settings").select("key,value").in("key", ["cc", "packages"]), sb.rpc("public_pricing")]);
    profile = pr.data || null; grantPapers = (pub.data && +pub.data.grant_papers) || 5;
    (st.data || []).forEach(r => { if (r.key === "packages") pkList = (r.value && r.value.list) || pkList; if (r.key === "cc") { const c = r.value || {}, b = +c.cc_per_usd || 0, m = c.modes || {}; rates = b ? { economy: +m.economy || b, balanced: +m.balanced || b, precision: +m.precision || b } : null; } });
    await loadGeo().catch(() => {});
    if (profile) return showDone();
    pfTitles(); $("pfForm").hidden = false; $("pfDone").hidden = true; drawChips(); fillRegions();
  }
  $("pfForm").addEventListener("change", () => hide($("msgP")));       /* الرسالة القديمة لا تبقى بعد أن يصحح الأستاذ */
  $("pfForm").addEventListener("submit", async e => {
    e.preventDefault(); hide($("msgP"));
    const sec = parseInt($("pfSec").value, 10), pup = parseInt($("pfPup").value, 10) || 40;
    if (!pf.sub.length) return show($("msgP"), "err", t("e_subj"));
    if (!pf.levels.size) return show($("msgP"), "err", t("e_lev"));
    if (!(sec >= 1 && sec <= 60)) return show($("msgP"), "err", t("e_sec"));
    if (!pf.sector) return show($("msgP"), "err", t("e_sect"));
    if (pf.sector === "public" && !pf.ryada) return show($("msgP"), "err", t("e_ry"));
    if (!$("pfReg").value || !$("pfProv").value) return show($("msgP"), "err", t("e_geo"));
    const com = $("pfCom").value === "" ? null : comList[+$("pfCom").value] || null;
    const typed = $("pfSchool").value.trim(), school = (schoolPick && typed === schoolPick.shown ? schoolPick.ar : typed) || null;   /* الاسم يُحفظ بالعربية دائمًا إن اختير من القائمة */
    busy($("btnPf"), true);
    const r = await sb.rpc("profile_save", { p_subjects: pf.sub.slice(), p_tests: Object.fromEntries(pf.sub.map(k => [k, pf.tests[k] >= 1 ? pf.tests[k] : defTests(k)])), p_levels: [...pf.levels], p_sections: sec, p_pupils: pup, p_sector: pf.sector,
      p_ryada: pf.sector === "public" ? pf.ryada === "yes" : null, p_region: $("pfReg").value, p_province: $("pfProv").value, p_commune: com, p_school: school });
    if (r.error) { busy($("btnPf"), false); return show($("msgP"), "err", /Could not find the function|does not exist/.test(r.error.message) ? t("e_setup") : t("e_savefail")); }
    await okBtn($("btnPf"), 500);
    profile = r.data; showDone(); show($("msgP"), "ok", t("e_saved"));
    $("profCard").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  /* ---------- تبديل اللغة ---------- */
  document.addEventListener("iclang", () => {
    applyStatic(); meterDraw();
    $("gTitle").textContent = t(tabNow === "fg" ? "fg_title" : "g_title");
    if (!$("home").hidden) {
      homeTexts(); drawTopup(); drawSub(); fillRegions();
      if (profile && !$("pfDone").hidden) showDone(); else { pfTitles(); drawChips(); }
    }
  });

  /* ---------- حالة الجلسة ---------- */
  let recovering = false;
  sb.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") { recovering = true; view("reset"); $("rsPass").focus(); return; }
    if (event === "SIGNED_IN" && session && !recovering) {
      if (signing || intent) return;                                           /* دخول بالنموذج: يعرضه النموذج نفسه بعد علامة الصح */
      const fresh = /type=(signup|email|invite)/.test(location.hash);   /* الدخول عبر رابط التأكيد */
      setTimeout(() => render(fresh ? t("confirmed") : ""), 0);
      if (location.hash) history.replaceState(null, "", location.pathname);
    }
    if (event === "USER_UPDATED" && session && curUser) { curUser = session.user; homeTexts(); }
    if (event === "SIGNED_OUT") { recovering = false; }
  });
  /* خطأ في رابط التأكيد أو الاستعادة (انتهت صلاحيته) */
  const hp = new URLSearchParams(location.hash.slice(1));
  if (hp.get("error_description")) { history.replaceState(null, "", location.pathname); view("guest"); tab("in", false); show($("msg"), "err", t("link_bad")); }
  else if (!/access_token|type=/.test(location.hash)) render("");
  setTimeout(() => { if (!$("boot").hidden) render(""); }, 4000);      /* احتياط: إن لم تصل حالة الجلسة نعرض الصفحة */
})();
