/* fichier généré par tools/student_fr.py : ne pas modifier ici */

(function () {
  "use strict";
  const $ = id => document.getElementById(id), app = $("app"), cfg = window.IC || {};
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = v => v == null ? "—" : String(Math.round(+v * 100) / 100).replace(".", ",");
  const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Casablanca" });
  const dfmt = d => d ? new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : "";
  if (!window.supabase || !cfg.SUPABASE_URL) { app.innerHTML = '<div class="msg err">Impossible de charger la page. Réessaie dans un moment.</div>'; return; }
  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "ic-student-auth" } });  
  const C = window.COURS, ic = C.ic;
  const S = { les: null, user: null, me: null, prac: null, exams: {}, genTried: false, day: "" };
 
  const APP = window.ICApp || null;
  function appState() {
    if (!APP) return;
    try {
      const pr = S.prac || {}, items = pr.items || [], tot = Math.min(5, items.length), done = pr.done_today || [];
      const left = items.slice(0, 5).filter(x => !done.includes(x.qk)).length;
      APP.state(JSON.stringify({ date: today(), total: tot, left, pending: pr.pending || 0, streak: (S.me && S.me.streak) || 0 }));
    } catch (e) {  }
  }
  const ST = { ok: ["#1F9D5B", "#E6F4EC", "✓"], part: ["#C98A00", "#FFF4DC", "◐"], bad: ["#D2261C", "#FDECEA", "✗"], blank: ["#D2261C", "#FDECEA", "∅"] };
 
  const SUP = {"0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻"};
  const clean = t => String(t || "").replace(/\{,\}/g, ",").replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, "($1)/($2)").replace(/\\sqrt\{([^{}]*)\}/g, "√($1)")
    .replace(/\^\{?(-?\d{1,2})\}?/g, (m, d) => d.split("").map(c => SUP[c] || c).join("")).replace(/\\(times|cdot)/g, "×").replace(/\\div/g, "÷").replace(/\\(approx|simeq)/g, "≈")
    .replace(/\\(leq|le)\b/g, "≤").replace(/\\(geq|ge)\b/g, "≥").replace(/\\neq/g, "≠").replace(/\\pi/g, "π").replace(/\\(left|right)/g, "").replace(/\\(cos|sin|tan|ln|log|exp|lim)/g, "$1").replace(/\\[a-z]+/gi, "").replace(/[${}]/g, "").replace(/\s{2,}/g, " ").trim();
  const nT = n => n === 1 ? "un exercice" : n === 2 ? "deux exercices" : n + " exercices";
  const tabs = (on, wide) => { $("tabs").hidden = !on; document.body.classList.toggle("out", !on); C.leave(); app.className = wide ? "wrap" : "wrap nar"; document.querySelectorAll("#tabs a").forEach(a => { const v = a.dataset.t === on; a.classList.toggle("on", v); if (v) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); }); };
  const lock = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 11h12v9H6zM9 11V8a3 3 0 016 0v3"/></svg>', info = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.1"/></svg>';
  const back = (h, l) => `<a class="back" href="${h}" aria-label="${l || "Retour"}">${ic("bk")}</a>`;
  const msg = (id, kind, text) => { const m = $(id); if (!m) return; m.className = "msg " + kind; m.textContent = text; m.hidden = !text; };
  async function rpc(fn, args) { const r = await sb.rpc(fn, args || {}); if (r.error) throw r.error; return r.data; }
  const errText = e => /ss off/.test(e && e.message) ? "L’espace élève est en pause. Réessaie plus tard." : /JWT|session/i.test(e && e.message) ? "Ta session a expiré. Connecte-toi de nouveau." : "Connexion impossible. Vérifie Internet, puis réessaie.";

  
  function authView(mode) {
    tabs(null); mode = mode || "in";
    app.innerHTML = `<div class="top"><a class="logo" href="/"><i>iC</i><b>iCorrected</b></a>${LBT()}</div>
      <div class="card" style="display:flex;flex-direction:column;gap:14px">
        <div><h2>Espace élève</h2><p class="lead">Des cours de maths en vidéo, des exercices, et tes contrôles corrigés question par question.</p></div>
        ${mode === "forgot" ? "" : `<div class="tabs"><button type="button" data-m="in" class="${mode === "in" ? "on" : ""}">Connexion</button><button type="button" data-m="up" class="${mode === "up" ? "on" : ""}">Nouveau compte</button></div>`}
        <div id="am" class="msg" hidden></div>
        ${mode === "up" ? `<div class="f"><label for="aN">Ton prénom</label><input class="in" id="aN" autocomplete="given-name" maxlength="40"></div>` : ""}
        <div class="f"><label for="aE">Adresse e-mail</label><input class="in" id="aE" type="email" dir="ltr" autocomplete="email"></div>
        ${mode === "forgot" ? `<div id="fStep2" hidden style="display:flex;flex-direction:column;gap:12px"><div class="f"><label for="aC">Le code reçu par e-mail (6 chiffres)</label><input class="in" id="aC" inputmode="numeric" dir="ltr" maxlength="6"></div>
            <div class="f"><label for="aP">Nouveau mot de passe</label><input class="in" id="aP" type="password" dir="ltr" autocomplete="new-password"></div></div>`
          : `<div class="f"><label for="aP">Mot de passe</label><input class="in" id="aP" type="password" dir="ltr" autocomplete="${mode === "up" ? "new-password" : "current-password"}"></div>`}
        ${mode === "up" ? `<label style="display:flex;gap:8px;font-size:13px;color:var(--mut);align-items:flex-start"><input type="checkbox" id="aT" style="margin-top:5px"> <span>J’ai lu les <a href="/legal/terms/" target="_blank" rel="noopener">conditions</a> et la <a href="/legal/privacy/" target="_blank" rel="noopener">politique de confidentialité</a>, et j’ai prévenu mes parents.</span></label>` : ""}
        <button class="btn" type="button" id="aGo">${mode === "in" ? "Se connecter" : mode === "up" ? "Créer mon compte" : "Envoyer le code"}</button>
        ${mode === "in" ? `<button class="link" type="button" id="aF">Mot de passe oublié ?</button>` : mode === "forgot" ? `<button class="link" type="button" data-m="in">Retour à la connexion</button>` : ""}
      </div>
      <div class="safe">${lock} <span>Toi seul(e) vois tes notes. Ni ton nom ni l’image de ta copie ne sont publiés : seulement ce que l’IA a lu de tes réponses, et la remarque de ton professeur.</span></div>`;
    document.querySelectorAll("[data-m]").forEach(b => b.onclick = () => authView(b.dataset.m));
    if ($("aF")) $("aF").onclick = () => authView("forgot");
    $("aGo").onclick = async () => {
      const em = $("aE").value.trim().toLowerCase(), pw = $("aP") ? $("aP").value : "", go = $("aGo");
      if (!/^\S+@\S+\.\S+$/.test(em)) return msg("am", "err", "Écris ton adresse e-mail complète.");
      go.disabled = true;
      try {
        if (mode === "in") {
          const r = await sb.auth.signInWithPassword({ email: em, password: pw });
          if (r.error) return msg("am", "err", /confirm/i.test(r.error.message) ? "Confirme d’abord ton e-mail : ouvre le message reçu et appuie sur le lien." : "E-mail ou mot de passe incorrect.");
          return boot();
        }
        if (mode === "up") {
          const nm = $("aN").value.trim();
          if (!nm) return msg("am", "err", "Écris ton prénom.");
          if (pw.length < 8) return msg("am", "err", "Le mot de passe doit avoir au moins 8 caractères.");
          if (!$("aT").checked) return msg("am", "err", "Accepte d’abord les conditions.");
          const r = await sb.auth.signUp({ email: em, password: pw, options: { data: { full_name: nm, role: "student" }, emailRedirectTo: location.origin + "/student/" } });
          if (r.error) return msg("am", "err", /registered|exists/i.test(r.error.message) ? "Cet e-mail a déjà un compte. Connecte-toi, ou choisis « Mot de passe oublié ? »." : "Impossible de créer le compte. Réessaie dans un moment.");
          if (r.data && r.data.session) return boot();
          return msg("am", "ok", "Nous t’avons envoyé un e-mail de confirmation. Ouvre-le, appuie sur le lien, puis reviens te connecter.");
        }
       
        if ($("fStep2").hidden) {
          await sb.auth.resetPasswordForEmail(em);
          $("fStep2").hidden = false; go.textContent = "Enregistrer le mot de passe"; return msg("am", "info", "Si cet e-mail a un compte, il reçoit un code de 6 chiffres. Écris-le ici avec un nouveau mot de passe.");
        }
        if (pw.length < 8) return msg("am", "err", "Le mot de passe doit avoir au moins 8 caractères.");
        const v = await sb.auth.verifyOtp({ email: em, token: $("aC").value.trim(), type: "recovery" });
        if (v.error) return msg("am", "err", "Le code est faux ou expiré. Demande un nouveau code.");
        const u = await sb.auth.updateUser({ password: pw });
        if (u.error) return msg("am", "err", "Mot de passe non enregistré. Choisis-en un plus solide, puis réessaie.");
        return boot();
      } catch (e) { msg("am", "err", "Connexion impossible. Vérifie Internet, puis réessaie."); }
      finally { go.disabled = false; }
    };
  }

  
  function linkView() {
    tabs("me");
    const days = Array.from({ length: 31 }, (_, i) => i + 1), MO = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
    const y0 = new Date().getFullYear(), years = Array.from({ length: 18 }, (_, i) => y0 - 8 - i);
    app.innerHTML = `<div class="top">${back("#home")}<div><h1>Lier ma classe</h1></div></div>
      <div class="card" style="display:flex;flex-direction:column;gap:16px">
        <div><h2>Lie ton compte à ta classe</h2><p class="lead">Une seule fois. Le code d’activation est sur le petit papier que ton professeur t’a donné.</p></div>
        <div id="lm" class="msg" hidden></div>
        <div class="f"><label for="lM">Code Massar</label><input class="in" id="lM" dir="ltr" autocomplete="off" autocapitalize="characters" maxlength="14" placeholder="J135022817"></div>
        <div class="f"><label>Date de naissance</label><div class="frow">
          <select class="in" id="lD"><option value="">Jour</option>${days.map(d => `<option>${d}</option>`).join("")}</select>
          <select class="in" id="lMo" style="flex:1.6"><option value="">Mois</option>${MO.map((m, i) => `<option value="${i + 1}">${m}</option>`).join("")}</select>
          <select class="in" id="lY" style="flex:1.2"><option value="">Année</option>${years.map(y => `<option>${y}</option>`).join("")}</select></div></div>
        <div class="f"><label>Code d’activation <span style="color:var(--mut);font-weight:400">(6 caractères)</span></label><div class="codes" id="lC">${"<input maxlength='1' autocomplete='off' autocapitalize='characters' inputmode='text'>".repeat(6)}</div></div>
        <button class="btn" type="button" id="lGo">Lier mon compte à ma classe</button>
        <div class="safe">${lock} <span>Après la liaison, le code n’appartient qu’à ton compte. Tu l’as perdu ? Demande un nouveau code à ton professeur. Après 5 essais faux, attends 15 minutes.</span></div>
      </div>`;
    const ins = [...document.querySelectorAll("#lC input")];
    ins.forEach((el, i) => {
      el.oninput = () => { el.value = el.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(-1); if (el.value && ins[i + 1]) ins[i + 1].focus(); };
      el.onkeydown = e => { if (e.key === "Backspace" && !el.value && ins[i - 1]) ins[i - 1].focus(); };
      el.onpaste = e => { const t = (e.clipboardData.getData("text") || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6); if (!t) return; e.preventDefault(); t.split("").forEach((c, k) => { if (ins[k]) ins[k].value = c; }); (ins[t.length] || ins[5]).focus(); };
    });
    $("lGo").onclick = async () => {
      const m = $("lM").value.trim(), code = ins.map(x => x.value).join(""), d = $("lD").value, mo = $("lMo").value, y = $("lY").value;
      if (m.length < 6) return msg("lm", "err", "Écris ton code Massar complet, comme sur ton papier.");
      if (!d || !mo || !y) return msg("lm", "err", "Choisis le jour, le mois et l’année de naissance.");
      if (code.length !== 6) return msg("lm", "err", "Écris le code d’activation complet (6 caractères).");
      const dob = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      $("lGo").disabled = true;
      try {
        const r = await rpc("ss_link", { p_massar: m, p_dob: dob, p_code: code });
        if (!r || !r.ok) {
          const E = { "no match": "Les informations ne correspondent pas. Vérifie le code Massar, la date de naissance et le code d’activation sur ton papier.", locked: "Trop d’essais. Attends 15 minutes, puis réessaie.", taken: "Ce code est lié à un autre compte. Demande un nouveau code à ton professeur." };
          return msg("lm", "err", E[r && r.err] || "La liaison a échoué. Réessaie.");
        }
        S.me = null; location.hash = "#home"; boot();
      } catch (e) { msg("lm", "err", /admin account/.test(e.message) ? "Ce compte est celui d’un professeur. Crée un compte élève avec un autre e-mail." : errText(e)); }
      finally { if ($("lGo")) $("lGo").disabled = false; }
    };
  }

  
  const ringCls = (t, mx) => t == null ? "n" : (+t / (+mx || 20)) >= 0.5 ? "" : "r";
  function examCard(x) {
    const marks = x.marks || [], col = { ok: "#1F9D5B", part: "#F4B740", bad: "#D2261C", blank: "#D2261C" };
    return `<a class="ex" href="#exam/${x.id}"><div class="ring ${x.absent ? "n" : ringCls(x.total, x.max)}" style="font-size:${String(num(x.total)).length > 3 ? 26 : 32}px">${x.absent ? "Abs" : esc(num(x.total))}</div>
      <div class="t"><b>${esc(x.title)}</b><small>${esc(x.subject || "")}${x.given ? " · " + dfmt(x.given) : ""}${x.mean != null ? " · moyenne de la classe " + num(x.mean) : ""}</small>
      ${marks.length ? `<div class="qb">${marks.map(s => `<i style="background:${col[s] || "#E8E2D7"}"></i>`).join("")}</div>` : ""}</div>${ic("go")}</a>`;
  }
  function chart(ex) {
    const pts = ex.filter(x => x.total != null && !x.absent).slice(0, 6).reverse();
    if (pts.length < 2) return "";
    const W = 330, H = 110, X = i => 20 + i * (W - 40) / (pts.length - 1), Y = v => H - 10 - (v / 20) * (H - 20);
    const g = (x) => 20 * (+x.total) / (+x.max || 20), m = (x) => x.mean != null ? 20 * (+x.mean) / (+x.max || 20) : null;
    const line = pts.map((x, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(g(x)).toFixed(1)}`).join(" ");
    const mline = pts.every(x => m(x) != null) ? pts.map((x, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(m(x)).toFixed(1)}`).join(" ") : "";
    const d = g(pts[pts.length - 1]) - g(pts[0]);
    return `<div class="card"><div class="sec" style="margin-bottom:6px"><b style="font:500 15.5px 'Readex Pro'">Mes progrès</b><small style="color:${d >= 0 ? "var(--ok)" : "var(--red)"};font-weight:500">${d >= 0 ? "↑ +" : "↓ "}${num(d)} depuis le premier contrôle</small></div>
      <svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}"><line x1="0" y1="${Y(10)}" x2="${W}" y2="${Y(10)}" stroke="#E8E2D7" stroke-dasharray="4 5"/>
      ${mline ? `<path d="${mline}" fill="none" stroke="#A39A8F" stroke-width="2" stroke-dasharray="3 5"/>` : ""}<path d="${line}" fill="none" stroke="#D2261C" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      ${pts.map((x, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(g(x)).toFixed(1)}" r="${i === pts.length - 1 ? 6 : 4.5}" fill="${i === pts.length - 1 ? "#D2261C" : "#FFFEFB"}" stroke="#D2261C" stroke-width="2.5"/>`).join("")}</svg>
      <div style="display:flex;gap:14px;font-size:11.5px;color:var(--mut)"><span>━ Ma note (sur 20)</span>${mline ? "<span>┅ Moyenne de la classe</span>" : ""}</div></div>`;
  }
  const linkCard = () => `<div class="lkc"><b style="font:700 21px 'Reem Kufi'">Ton professeur corrige avec iCorrected ?</b><span class="mut">Lie ton compte à ta classe pour voir tes contrôles corrigés et des exercices tirés de tes erreurs. Il te faut le code d’activation donné par ton professeur.</span><a class="btn ghost" href="#link">${ic("link")}Lier mon compte à ma classe</a></div>`;
  async function homeView() {
    tabs("home", true);
    const me = S.me, nm = ((S.user.user_metadata || {}).full_name || S.user.email.split("@")[0]).trim(), lk = me.linked;
    if (lk && !S.prac) { app.innerHTML = '<div class="spin"></div>'; await loadPractice(); if ((location.hash || "#home") !== "#home") return; }
    const pr = S.prac || { items: [], done_today: [], pending: 0 }, its = (pr.items || []).slice(0, 5), tot = its.length, left = its.filter(x => !(pr.done_today || []).includes(x.qk)).length;
    const sub = [C.levelName(), (me.classes || []).map(c => c.cls).join(", ")].filter(Boolean).join(" · ");
   
    const day = tot && left ? ["#practice", "Exercice du jour", `${nT(left)} sur tes erreurs${me.streak ? ` · ${me.streak === 1 ? "1 jour" : me.streak === 2 ? "2 jours de suite" : me.streak + (me.streak > 10 ? " jours de suite" : " jours de suite")}` : ""}`]
      : C.has() ? [C.link("quiz", C.next()), tot ? "Exercices du jour terminés. Bravo !" : "Exercices de ton cours", "5 questions qui changent à chaque fois"] : null;
    const last = me.exams[0], wr = last ? (last.marks || []).filter(x => x !== "ok").length : 0;
    app.innerHTML = `<div class="top"><div class="av">${esc(nm.slice(0, 1))}</div><div><h1>Bonjour ${esc(nm)}</h1><small>${esc(sub)}</small></div>${LBT()}</div>
      <div class="hg">${C.card()}<div class="col2" style="display:flex;flex-direction:column;gap:18px">
        ${day ? `<a class="card row" id="hP" href="${day[0]}"><span class="back" style="background:var(--paper2);border:0">${ic("pen")}</span><div><b>${day[1]}</b><br><span class="mut">${day[2]}</span></div>${ic("go")}</a>` : ""}
        ${!lk ? linkCard() : last ? `<div><div class="sec" style="margin-bottom:10px"><b>Dernier contrôle</b>${wr && !last.absent ? `<small>${wr === 1 ? "question à revoir" : wr === 2 ? "questions à revoir" : wr + (wr > 10 ? " questions à revoir" : " questions à revoir")}</small>` : ""}</div>${examCard(last)}</div>` : `<div class="card empty">Ton professeur n’a pas encore publié de contrôle. Tes résultats apparaîtront ici.</div>`}
      </div></div>${lk ? chart(me.exams) : ""}`;
    C.bindLv();
    if (pr.pending && !S.genTried) genTemplates();
  }
  function examsView() {
    tabs("exams");
    app.innerHTML = `<div class="top"><div><h1>Mes contrôles</h1><small>Résultats et erreurs publiés par ton professeur</small></div></div>${!S.me.linked ? linkCard() : S.me.exams.length ? S.me.exams.map(examCard).join("") : `<div class="card empty">Ton professeur n’a pas encore publié de contrôle.</div>`}`;
  }
 
  function acts(i) {
    const d = C.match(i.t), b = d ? `<a class="btn sm dark" href="${C.link("summary", d)}">${ic("les")}Revoir ce cours</a>` : "", a = i.k ? `<a class="btn sm ${d ? "ghost" : "dark"}" href="#practice">${ic("pen")}S’entraîner</a>` : "";
    return b || a ? `<div class="acts">${b}${a}</div>` : "";
  }
  async function examView(id) {
    tabs("exams"); app.innerHTML = '<div class="spin"></div>';
    let x; try { x = S.exams[id] || (S.exams[id] = await rpc("ss_exam", { p_id: +id })); } catch (e) { app.innerHTML = `<div class="top">${back("#exams", "Retour à mes contrôles")}</div><div class="msg err">Contrôle introuvable.</div>`; return; }
    const its = x.items || [], c = k => its.filter(i => i.s === k).length, wrong = its.filter(i => i.s !== "ok");
    const draw = all => {
      const list = all ? its : wrong;
      $("qs").innerHTML = list.length ? list.map(i => { const s = ST[i.s] || ST.bad; return `<div class="q" style="border-inline-start-color:${s[0]}">
        <div class="h"><span>${i.ex && !String(i.t || "").startsWith(i.ex) ? esc(i.ex) : ""}</span><b style="color:${s[0]}">${num(i.p)} / ${num(i.m)}</b></div>
        <div class="qt">${esc(i.t || "")}</div>
        ${i.r ? `<div class="rd"><small>Ce que tu as écrit (lu sur ta copie)</small><p>${esc(clean(i.r))}</p></div>` : i.s === "blank" ? `<div class="rd"><small>Ce que tu as écrit</small><p style="font:500 14px 'Readex Pro';color:var(--mut)">Tu n’as pas répondu à cette question.</p></div>` : ""}
        ${i.n ? `<div class="nt"><i style="background:${s[1]};color:${s[0]}">${s[2]}</i><span dir="auto" style="flex:1">${esc(clean(i.n))}</span></div>` : ""}
        ${i.s !== "ok" ? acts(i) : ""}</div>`; }).join("")
        : `<div class="card empty">${all ? "Pas de détail des questions pour ce contrôle." : "Aucune erreur. Bravo !"}</div>`;
    };
    app.innerHTML = `<div class="top">${back("#exams", "Retour à mes contrôles")}<div style="flex:1"><h1>${esc(x.title)}</h1><small>${esc(x.subject || "")}${x.given ? " · " + dfmt(x.given) : ""}</small></div></div>
      <div class="card" style="display:flex;align-items:center;gap:16px"><div class="ring ${x.absent ? "n" : ringCls(x.total, x.max)}" style="width:90px;height:90px;font-size:42px">${x.absent ? "Abs" : esc(num(x.total))}</div>
        <div style="flex:1;display:flex;flex-direction:column;gap:8px"><small style="color:var(--mut)">sur ${num(x.max)}${x.mean != null ? " · moyenne de la classe " + num(x.mean) : ""}${x.best != null ? " · meilleure note " + num(x.best) : ""}</small>
        <div class="chips">${c("ok") ? `<span class="chip" style="background:#E6F4EC;color:#1F7A48">✓ ${c("ok")} juste${c("ok") > 1 ? "s" : ""}</span>` : ""}${c("part") ? `<span class="chip" style="background:#FFF4DC;color:#8A5E00">◐ ${c("part")} partielle${c("part") > 1 ? "s" : ""}</span>` : ""}${c("bad") + c("blank") ? `<span class="chip" style="background:#FDECEA;color:#B3241B">✗ ${c("bad") + c("blank")} fausse${c("bad") + c("blank") > 1 ? "s" : ""}</span>` : ""}</div></div></div>
      ${x.absent ? `<div class="msg info">Ton professeur t’a noté absent(e) à ce contrôle.</div>` : `<div class="tabs"><button type="button" data-a="1">Toutes les questions</button><button type="button" data-a="0" class="on">Mes erreurs (${wrong.length})</button></div><div id="qs" style="display:flex;flex-direction:column;gap:12px"></div>`}
      <div class="safe">${info} <span>Ta copie a été lue automatiquement. Si tu vois une erreur de lecture ou de note, parles-en à ton professeur : c’est lui qui décide.</span></div>`;
    if (!x.absent) { draw(false); document.querySelectorAll("[data-a]").forEach(b => b.onclick = () => { document.querySelectorAll("[data-a]").forEach(z => z.classList.toggle("on", z === b)); draw(b.dataset.a === "1"); }); }
  }

  
  async function loadPractice() { try { S.prac = await rpc("ss_practice_today"); appState(); } catch (e) { S.prac = { items: [], pending: 0, done_today: [] }; } return S.prac; }
  async function genTemplates() {         
    S.genTried = true;
    try { const s = (await sb.auth.getSession()).data.session; if (!s) return;
      const r = await fetch(cfg.SUPABASE_URL + "/functions/v1/ss-tpl", { method: "POST", headers: { authorization: "Bearer " + s.access_token, apikey: cfg.SUPABASE_KEY, "content-type": "application/json" }, body: "{}" });
      if (r.ok && (await r.json()).made) { await loadPractice(); if ((location.hash || "#home") === "#home") homeView(); }
    } catch (e) {  }
  }
  async function practiceView() {
    tabs("home"); app.innerHTML = '<div class="spin"></div>';
    const pr = await loadPractice(), list = (pr.items || []).slice(0, 5), uid = S.user.id;
    if (!list.length) { app.innerHTML = `<div class="top">${back("#home")}<div><h1>Exercices du jour</h1></div></div><div class="card empty">${pr.pending ? "Tes exercices se préparent à partir de tes erreurs… Reviens dans un moment." : "Pas d’exercice pour l’instant : aucune erreur dans les contrôles publiés, ou aucun contrôle publié."}</div>`; if (pr.pending && !S.genTried) genTemplates(); return; }
    let i = Math.max(0, list.findIndex(x => !(pr.done_today || []).includes(x.qk))); if (i < 0 || (pr.done_today || []).includes(list[i].qk)) i = 0;
    const show = () => {
      const it = list[i]; let inst;
      try { inst = window.ICTPL.make(it.tpl, uid + "|" + today() + "|" + it.qk); } catch (e) { i = (i + 1) % list.length; return show(); }
      const txt = it.tpl.answer == null, done = new Set(pr.done_today || []);
      app.innerHTML = `<div class="top">${back("#home")}<div class="prog">${list.map((x, k) => `<i class="${done.has(x.qk) ? "d" : k === i ? "c" : ""}"></i>`).join("")}</div><b style="color:var(--mut);font-size:13px" dir="ltr">${i + 1} / ${list.length}</b></div>
        <span class="chip" style="align-self:flex-start;background:#fff;border:1px solid var(--line);color:var(--mut)">Ton erreur dans : ${esc(it.exam)}</span>
        <div class="card" style="display:flex;flex-direction:column;gap:12px;padding:22px 20px"><div class="pq ${/[a-z]{4,}/i.test(inst.q.replace(/[{}]/g, "")) && inst.q.length > 26 ? "txt" : ""}">${esc(inst.q)}</div><small style="color:var(--mut);text-align:center">Choisis la bonne réponse</small></div>
        <div class="opts">${inst.choices.map((c, k) => `<button type="button" class="opt ${txt ? "txt" : ""}" data-k="${k}">${esc(c)}</button>`).join("")}</div>
        <div id="fb"></div><button class="btn" type="button" id="nx" disabled>Choisis une réponse</button>
        <small style="text-align:center;color:#8A8178">Les nombres changent chaque matin : inutile d’apprendre les réponses par cœur.</small>`;
      let first = true;
      document.querySelectorAll("[data-k]").forEach(b => b.onclick = async () => {
        const k = +b.dataset.k, good = k === inst.correct;
        document.querySelectorAll("[data-k]").forEach(z => z.classList.remove("good", "bad")); b.classList.add(good ? "good" : "bad");
        $("fb").innerHTML = good ? `<div class="msg ok"><b>Bravo ! ✓</b><div dir="auto">${esc(inst.explain || "")}</div></div>` : `<div class="msg err"><b>Pas encore.</b> ${first ? "Essaie encore une fois." : `<div dir="auto">${esc(inst.explain || "")}</div>`}</div>`;
        if (first) { first = false; try { await rpc("ss_practice_done", { p_qk: it.qk, p_ok: good }); if (good) { (pr.done_today = pr.done_today || []).push(it.qk); appState(); } } catch (e) {} }
        if (good) { $("nx").disabled = false; $("nx").textContent = i < list.length - 1 ? "Exercice suivant" : "Terminer"; }
      });
      $("nx").onclick = () => { if (i < list.length - 1) { i++; show(); } else { S.me = null; location.hash = "#home"; boot(); } };
    };
    show();
  }

  
  function meView() {
    tabs("me");
    const own = !C.fromClass(), cl = (S.me.classes || []).map(c => c.cls).join(", ");
    app.innerHTML = `<div class="top"><div><h1>Mon compte</h1></div>${LBT()}</div>
      <div class="card" style="display:flex;flex-direction:column;gap:18px"><div class="row">${ic("me")}<div><span class="mut">E-mail</span><br><b dir="ltr" style="word-break:break-all">${esc(S.user.email)}</b></div></div>
        <div class="row">${ic("link")}<div>${S.me.linked ? `<b>Lié à ta classe</b><br><span class="mut">${esc(cl)}. Tes résultats arrivent dès leur publication.</span>` : `<b>Pas lié à une classe</b><br><span class="mut">Les cours sont ouverts. Pour voir tes contrôles, lie ton compte à ta classe.</span>`}</div></div>
        ${own ? "" : `<div class="row">${ic("les")}<div><b>Ton niveau : ${C.levelName()}</b><br><span class="mut">Il vient du code de ta classe.</span></div></div>`}</div>
      ${own ? `<div class="lkc"><b>Ton niveau au collège</b><div class="lvl" role="group" aria-label="Niveau">${[["1AC", "1re"], ["2AC", "2e"], ["3AC", "3e"]].map(([k, t]) => `<button type="button" data-own="${k}" aria-pressed="${k === C.level()}">${t}</button>`).join("")}</div></div>` : ""}
      <a class="btn ghost" id="mL" href="#link">${ic("link")}${S.me.linked ? "Lier une autre classe ou un autre professeur" : "Lier mon compte à ma classe"}</a>
      <button class="btn ghost" type="button" id="mO" style="color:var(--red)">Se déconnecter</button>
      ${S.me.linked ? `<div class="safe">${info}<span>Un autre professeur corrige avec iCorrected ? Demande-lui son code d’activation, puis « Lier une autre classe ou un autre professeur ».</span></div>` : ""}`;
    C.bindLv();
    $("mO").onclick = async () => { await sb.auth.signOut(); S.user = S.me = S.prac = null; S.exams = {}; if (APP) try { APP.state('{"out":true}'); } catch (e) {} authView("in"); };
    if (APP) remCard();
  }
 
  function remCard() {
    let r = {}; try { r = JSON.parse(APP.reminder() || "{}"); } catch (e) {}
    const hrs = Array.from({ length: 15 }, (_, i) => i + 8), cur = `${r.h == null ? 18 : r.h}:${r.m || 0}`;
    const box = document.createElement("div"); box.className = "card"; box.id = "mRem";
    box.style.cssText = "display:flex;flex-direction:column;gap:12px";
    box.innerHTML = `<label style="display:flex;align-items:center;gap:12px;cursor:pointer"><span style="flex:1"><b style="display:block">Rappel de l’exercice du jour</b><small style="color:var(--mut)">Une seule notification par jour, aucune si tu as fini tes exercices.</small></span>
        <input type="checkbox" id="rOn" ${r.on !== false ? "checked" : ""} style="width:22px;height:22px;accent-color:#D2261C"></label>
      <div class="f" ${r.on === false ? "hidden" : ""} id="rT"><label for="rH">Heure</label><select class="in" id="rH">${hrs.flatMap(h => [0, 30].map(m => `<option value="${h}:${m}" ${`${h}:${m}` === cur ? "selected" : ""}>${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}</option>`)).join("")}</select></div>
      ${r.on !== false && r.allowed === false ? `<div class="msg err">Les notifications de cette application sont bloquées dans les réglages du téléphone. Appuie encore sur l’interrupteur pour ouvrir les réglages et les activer.</div>` : ""}`;
    app.insertBefore(box, $("mL"));
    const save = () => { const [h, m] = $("rH").value.split(":").map(Number); try { APP.setReminder($("rOn").checked, h, m); } catch (e) {} meView(); };
    $("rOn").onchange = save; $("rH").onchange = save;
  }
 
  window.onAppBack = () => {
    const h = location.hash || "#home";
    if (!S.me || h === "#home") return "exit";
    location.hash = /^#exam\//.test(h) ? "#exams" : /^#lesson-/.test(h) ? "#lessons" : h === "#link" && S.me.linked ? "#me" : "#home"; return true;
  };
 
  window.onAppResume = () => { if (S.user && S.day && S.day !== today()) { S.me = S.prac = null; S.exams = {}; if (!/^#lesson-/.test(location.hash)) boot(); else S.stale = true; } };

  
  function route() {
    if (!S.user || !S.me) return;
    const h = location.hash || "#home", m = /^#exam\/(\d+)$/.exec(h);
    if (/^#lesson-/.test(h)) { $("tabs").hidden = true; document.body.classList.remove("out"); if (C.open(h.slice(1))) return; }
    if (m) return examView(m[1]);
    if (h === "#lessons") { tabs("lessons", true); C.showList(); }
    else ({ "#exams": examsView, "#practice": S.me.linked ? practiceView : homeView, "#me": meView, "#link": linkView }[h] || homeView)();
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  async function boot() {
    app.innerHTML = '<div class="spin"></div>';
    const s = (await sb.auth.getSession()).data.session;
    if (!s) { if (APP) try { APP.state('{"out":true}'); } catch (e) {} return authView("in"); }
    S.user = s.user; S.day = today();
    try { await rpc("ss_hello"); } catch (e) {  }
    try { S.me = await rpc("ss_me"); } catch (e) { app.innerHTML = `<div class="top"><a class="logo" href="/"><i>iC</i><b>iCorrected</b></a></div><div class="msg err">${esc(/Could not find|does not exist/.test(e.message) ? "L’espace élève ouvre bientôt." : errText(e))}</div>`; return; }
    if (S.me.on === false) { app.innerHTML = `<div class="top"><a class="logo" href="/"><i>iC</i><b>iCorrected</b></a></div><div class="msg info">L’espace élève est en pause. Réessaie plus tard.</div>`; return; }
   
    const lv = (S.me.classes || []).map(c => /^\s*([123])\s*A/i.exec(c.cls || "")).filter(Boolean)[0];
    let done = null; try { done = (await rpc("ss_lessons")) || {}; } catch (e) {  }
    C.init({ uid: S.user.id, auto: lv ? lv[1] + "AC" : null, own: (S.user.user_metadata || {}).level, done, setLevel: v => { sb.auth.updateUser({ data: { level: v } }).then(r => { if (r.data && r.data.user) S.user = r.data.user; }).catch(() => {}); },
      push: (d, k, n) => { if (done) rpc("ss_lesson_mark", { p_lesson: d, p_step: k, p_score: n || 0 }).catch(() => {}); } });
    C.changed = route;
    route();
  }
  window.addEventListener("hashchange", () => { if (S.stale) { S.stale = false; return boot(); } if (S.me) route(); });
  boot();
})();
