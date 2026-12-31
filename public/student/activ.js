/* تفعيل حساب التلميذ (30 دجنبر 2026، SQL 020): رمز البريد (6 أرقام) + رمز مسار + تاريخ الازدياد + المستوى، ثم «هل هذا أستاذك؟».
   ملف واحد للغتين: النصوص عبر X(عربي، فرنسي). لا يُفتح شيء من الفضاء قبل ss_me.state = active. */
(function () {
  "use strict";
  const FR = window.LNG === "fr", X = (a, f) => FR ? f : a, PK = "ic-st-pend";
  const pend = { get() { try { const p = JSON.parse(localStorage.getItem(PK) || "null"); return p && Date.now() - p.at < 86400000 ? p.e : ""; } catch (e) { return ""; } }, set(e) { try { e ? localStorage.setItem(PK, JSON.stringify({ e, at: Date.now() })) : localStorage.removeItem(PK); } catch (x) {} } };
  const MO = X(["يناير", "فبراير", "مارس", "أبريل", "ماي", "يونيو", "يوليوز", "غشت", "شتنبر", "أكتوبر", "نونبر", "دجنبر"], ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]);
  const LV = [["1AC", X("الأولى", "1re année")], ["2AC", X("الثانية", "2e année")], ["3AC", X("الثالثة", "3e année")]];
  window.ACTIV = function (c) {
    const { $, app, sb, esc, msg, rpc, tabs, lock, info, S } = c;
    const top = () => `<div class="top"><a class="logo" href="/"><i>iC</i><b>iCorrected</b></a>${window.LBT()}</div>`;
    const out = async () => { pend.set(""); await sb.auth.signOut().catch(() => {}); S.user = S.me = S.prac = null; S.exams = {}; c.login(); };

    /* mail = حساب جديد لم يُؤكَّد بريده (لا جلسة). old = أُرسل الرمز من قبل. وإلا فالجلسة مفتوحة والرمز يُرسل بطلب من التلميذ */
    function activate(mail, old) {
      tabs(null);
      const me = S.me || {}, fresh = !!mail, em = mail || S.user.email; let ver = !fresh && !!me.code_ok, sent = fresh, lv = "", wait = 0;
      const y0 = new Date().getFullYear(), opt = l => l.map(v => `<option>${v}</option>`).join("");
      app.innerHTML = `${top()}<div class="card act">
        <div><h2>${X("فعّل حسابك", "Active ton compte")}</h2><p class="lead">${me.reset ? X("أُلغي تفعيل هذا الحساب لحمايته. فعّله من جديد برمز جديد وكلمة سر جديدة.", "Ce compte a été désactivé pour le protéger. Active-le de nouveau avec un nouveau code et un nouveau mot de passe.") : X("مرة واحدة فقط. بعدها تدخل ببريدك وكلمة السر.", "Une seule fois. Ensuite, tu te connectes avec ton e-mail et ton mot de passe.")}</p></div>
        ${(S.cl || {}).lost ? `<div class="msg err">${X("قرّر أستاذك أن رمز مسار الذي استعملته ليس لك، فأُغلق الحساب عنه نهائيًا. فعّل حسابك برمز مسار الخاص بك. إن كان في الأمر خطأ فكلّم أستاذك.", "Ton professeur a décidé que le code Massar utilisé n’est pas le tien : ce compte ne peut plus l’utiliser. Active ton compte avec ton propre code Massar. En cas d’erreur, parle à ton professeur.")}</div>` : ""}
        <ol class="acs"><li><b>${X("رمز التفعيل", "Code d’activation")}</b>
          <div id="cOk" class="msg ok" ${ver ? "" : "hidden"}>${X("تحققنا من بريدك.", "Ton adresse e-mail est vérifiée.")}</div>
          <div id="cBox" ${ver ? "hidden" : ""}><p class="mut" id="cTx">${fresh ? X("أرسلنا رمزًا من 6 أرقام إلى", "Nous avons envoyé un code à 6 chiffres à") : X("نرسل لك رمزًا من 6 أرقام إلى", "Nous envoyons un code à 6 chiffres à")} <bdi dir="ltr">${esc(em)}</bdi>. ${X("لم تجده؟ ابحث في الرسائل غير المرغوب فيها.", "Introuvable ? Regarde dans les courriers indésirables.")}</p>
            <div class="codes" id="lC" ${sent ? "" : "hidden"}>${`<input maxlength="1" inputmode="numeric" autocomplete="one-time-code" aria-label="${X("رقم من الرمز", "chiffre du code")}">`.repeat(6)}</div>
            <button class="${sent ? "link" : "btn ghost"}" type="button" id="cGo">${sent ? X("أرسل رمزًا جديدًا", "Envoyer un nouveau code") : X("أرسل لي الرمز", "Envoyez-moi le code")}</button></div></li>
          ${me.pw ? `<li><b><label for="aP">${X("كلمة سر جديدة", "Nouveau mot de passe")}</label></b><input class="in" id="aP" type="password" dir="ltr" autocomplete="new-password"><span class="mut">${X("8 أحرف على الأقل، ومختلفة عن القديمة.", "8 caractères au moins, différent de l’ancien.")}</span></li>` : ""}
          <li><b><label for="lM">${X("رمز مسار", "Code Massar")}</label></b><input class="in" id="lM" dir="ltr" autocomplete="off" autocapitalize="characters" maxlength="14"><span class="mut">${X("حرف ثم 9 أرقام. تجده في ورقة نقطك أو عند الإدارة.", "Une lettre puis 9 chiffres. Il est sur ton relevé de notes, ou à l’administration.")}</span></li>
          <li><b>${X("تاريخ الازدياد", "Date de naissance")}</b><div class="dob">
            <select class="in" id="lD" aria-label="${X("اليوم", "Jour")}"><option value="">${X("اليوم", "Jour")}</option>${opt(Array.from({ length: 31 }, (_, i) => i + 1))}</select>
            <select class="in" id="lMo" aria-label="${X("الشهر", "Mois")}"><option value="">${X("الشهر", "Mois")}</option>${MO.map((m, i) => `<option value="${i + 1}">${m}</option>`).join("")}</select>
            <select class="in" id="lY" aria-label="${X("السنة", "Année")}"><option value="">${X("السنة", "Année")}</option>${opt(Array.from({ length: 18 }, (_, i) => y0 - 8 - i))}</select></div></li>
          <li><b>${X("مستواك في الإعدادي", "Ton niveau au collège")}</b><div class="lvl" id="lL" role="group" aria-label="${X("المستوى", "Niveau")}">${LV.map(([k, t]) => `<button type="button" data-k="${k}" aria-pressed="false">${t}</button>`).join("")}</div>
            <label class="mut" for="lK">${X("قسمك (اختياري)", "Ta classe (facultatif)")}</label><input class="in" id="lK" maxlength="20" dir="ltr" autocomplete="off" placeholder="2APIC-3"></li></ol>
        <div id="lm" class="msg" role="status" hidden></div>
        <div class="clm" id="cl" hidden><b>${X("هل هذا رمزك أنت؟", "C’est bien ton code ?")}</b><span class="mut">${X("ربما استعمله تلميذ آخر قبلك. أخبر أستاذك: يرى اسمك وجزءًا من بريدك وبيانات الحساب الآخر، ثم يقرر من هو صاحب الرمز. تتوقف النقط عن الحسابين حتى يقرر، ومن استعمل رمزًا ليس له يُمنع منه نهائيًا.", "Un autre élève l’a peut-être utilisé avant toi. Préviens ton professeur : il verra ton nom, une partie de ton e-mail et les données de l’autre compte, puis il décidera. Les notes sont bloquées pour les deux comptes en attendant, et celui qui a pris le code d’un autre ne pourra plus jamais l’utiliser.")}</span><button class="btn" type="button" id="clGo">${X("هذا رمزي أنا، أخبر أستاذي", "Prévenir mon professeur")}</button></div>
        <button class="btn" type="button" id="lGo">${X("فعّل حسابي", "Activer mon compte")}</button>
        <button class="link" type="button" id="lO">${fresh ? X("العودة إلى الدخول", "Retour à la connexion") : X("تسجيل الخروج", "Se déconnecter")}</button></div>
        <div class="safe">${info}<span>${X("إن كان أستاذك يستعمل iCorrected، يرى أوقات دخولك وما أنجزته من دروس وتمارين، بعد أن تؤكّد أنه أستاذك. لا نحفظ رمز مسار ولا تاريخ ازديادك كما كتبتهما، بل بصمة لا تُقرأ.", "Si ton professeur utilise iCorrected, il voit tes heures de connexion et les cours et exercices que tu as faits, une fois que tu as confirmé que c’est ton professeur. Nous ne gardons ni ton code Massar ni ta date de naissance en clair, seulement une empreinte illisible.")}</span></div>`;
      const ins = [...document.querySelectorAll("#lC input")], put = t => { t = t.replace(/\D/g, "").slice(0, 6); t.split("").forEach((d, k) => { ins[k].value = d; }); (ins[t.length] || ins[5]).focus(); };
      ins.forEach((el, i) => {
        el.oninput = () => { const v = el.value.replace(/\D/g, ""); if (v.length > 1) return put(v); el.value = v; if (v && ins[i + 1]) ins[i + 1].focus(); };
        el.onkeydown = e => { if (e.key === "Backspace" && !el.value && ins[i - 1]) ins[i - 1].focus(); };
        el.onpaste = e => { const t = (e.clipboardData || {}).getData ? e.clipboardData.getData("text") : ""; if (/\d/.test(t)) { e.preventDefault(); put(t); } };
      });
      const L = $("lL"); L.onclick = e => { const b = e.target.closest("[data-k]"); if (!b) return; lv = b.dataset.k; L.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); };
      const cg = $("cGo"), again = X("أرسل رمزًا جديدًا", "Envoyer un nouveau code");
      const hold = () => { wait = 60; cg.disabled = true; const t = setInterval(() => { if (!cg.isConnected) return clearInterval(t); wait--; cg.textContent = wait > 0 ? `${again} (${wait})` : again; if (wait <= 0) { cg.disabled = false; clearInterval(t); } }, 1000); };
      if (fresh && !old) hold();
      cg.onclick = async () => {
        cg.disabled = true;
        let r; try { r = fresh ? await sb.auth.resend({ type: "signup", email: em, options: { emailRedirectTo: location.origin + "/student/" } }) : await sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin + "/student/" }); } catch (e) { r = { error: e }; }
        if (r.error) { cg.disabled = false; return msg("lm", "err", /rate|seconds|429/i.test(r.error.message + r.error.status) ? X("طلبت رموزًا كثيرة. انتظر قليلًا ثم أعد المحاولة.", "Trop de demandes. Attends un peu puis réessaie.") : X("تعذّر إرسال الرمز. تحقق من الإنترنت ثم أعد المحاولة.", "Envoi impossible. Vérifie ta connexion puis réessaie.")); }
        $("lC").hidden = false; cg.className = "link"; sent = true; ins.forEach(x => { x.value = ""; }); ins[0].focus(); hold();
        msg("lm", "ok", X("أرسلنا الرمز. افتح بريدك واكتبه هنا.", "Code envoyé. Ouvre ta boîte mail et recopie-le ici."));
      };
      $("lO").onclick = out;
      const E = { massar: X("رمز مسار غير صحيح. اكتبه كاملًا: حرف ثم 9 أرقام.", "Code Massar incorrect. Écris-le en entier : une lettre puis 9 chiffres."), dob: X("تاريخ الازدياد غير صحيح.", "Date de naissance incorrecte."), level: X("اختر مستواك.", "Choisis ton niveau."),
        "no match": X("تاريخ الازدياد لا يوافق رمز مسار. تحقق منهما كما في وثائقك المدرسية.", "La date de naissance ne correspond pas au code Massar. Vérifie-les sur tes documents scolaires."),
        taken: X("لهذا الرمز حساب مفعّل من قبل. إن كان حسابك فادخل ببريده.", "Ce code Massar a déjà un compte activé. Si c’est le tien, connecte-toi avec son e-mail."),
        blocked: X("قرّر أستاذك أن رمز مسار هذا ليس لك. استعمل رمزك الخاص، أو كلّم أستاذك إن كان في الأمر خطأ.", "Ton professeur a décidé que ce code Massar n’est pas le tien. Utilise ton propre code, ou parle à ton professeur en cas d’erreur."),
        free: X("أصبح هذا الرمز متاحًا. اضغط «فعّل حسابي».", "Ce code est de nouveau libre. Appuie sur « Activer mon compte »."),
        locked: X("محاولات كثيرة. انتظر 15 دقيقة ثم أعد المحاولة.", "Trop d’essais. Attends 15 minutes puis réessaie."), password: X("اختر كلمة سر مختلفة عن القديمة.", "Choisis un mot de passe différent de l’ancien."), code: X("اطلب رمزًا جديدًا واكتبه.", "Demande un nouveau code et recopie-le.") };
      const clm = on => { $("cl").hidden = !on; $("lGo").style.display = on ? "none" : ""; };           // زر واحد في كل مرة
      const args = () => ({ p_massar: $("lM").value.replace(/\s/g, "").toUpperCase(), p_dob: `${$("lY").value}-${$("lMo").value.padStart(2, "0")}-${$("lD").value.padStart(2, "0")}`, p_level: lv, p_cls: $("lK").value.trim() || null });
      ["lM", "lD", "lMo", "lY"].forEach(i => $(i).addEventListener("input", () => { clm(false); }));      // رمز آخر: لا يبقى زر الطلب
      $("clGo").onclick = async () => {
        const b = $("clGo"); b.disabled = true;
        try {
          const r = await rpc("ss_claim", args());
          if (r && (r.ok || r.err === "claim")) { S.me = null; return c.boot(); }
          if (r && r.err === "suspended") return closed();
          clm(false); msg("lm", "err", E[r && r.err] || X("تعذّر الإرسال. أعد المحاولة.", "Envoi impossible. Réessaie."));
        } catch (e) { msg("lm", "err", c.errText(e)); }
        finally { if (b.isConnected) b.disabled = false; }
      };
      $("lGo").onclick = async () => {
        clm(false);
        const code = ins.map(x => x.value).join(""), pw = me.pw ? $("aP").value : "", ms = $("lM").value.replace(/\s/g, "").toUpperCase(), d = $("lD").value, mo = $("lMo").value, y = $("lY").value, bad = t => msg("lm", "err", t);
        if (!ver && !sent) return bad(X("اضغط أولًا على «أرسل لي الرمز».", "Appuie d’abord sur « Envoyez-moi le code »."));
        if (!ver && code.length !== 6) return bad(X("اكتب رمز التفعيل كاملًا (6 أرقام).", "Écris le code d’activation en entier (6 chiffres)."));
        if (me.pw && pw.length < 8) return bad(X("كلمة السر الجديدة 8 أحرف على الأقل.", "Le nouveau mot de passe : 8 caractères au moins."));
        if (!/^[A-Z]{1,2}\d{7,10}$/.test(ms)) return bad(E.massar);
        if (!d || !mo || !y || new Date(y, mo - 1, d).getDate() !== +d) return bad(X("اختر يوم الازدياد وشهره وسنته.", "Choisis le jour, le mois et l’année de naissance."));
        if (!lv) return bad(E.level);
        const go = $("lGo"), t0 = go.textContent; go.disabled = true; go.textContent = X("لحظة…", "Un instant…");
        try {
          if (!ver) {
            const v = await sb.auth.verifyOtp({ email: em, token: code, type: fresh ? "signup" : "recovery" });
            if (v.error) return bad(/fetch|network/i.test(v.error.message) ? X("تعذّر الاتصال. تحقق من الإنترنت ثم أعد المحاولة.", "Connexion impossible. Vérifie Internet puis réessaie.") : X("الرمز غير صحيح أو انتهت صلاحيته. اطلب رمزًا جديدًا.", "Code incorrect ou expiré. Demande un nouveau code."));
            ver = true; S.user = v.data.user; pend.set(""); $("cBox").hidden = true; $("cOk").hidden = false;
          }
          if (me.pw) { const u = await sb.auth.updateUser({ password: pw }); if (u.error) return bad(E.password); me.pw = false; $("aP").disabled = true; }
          const r = await rpc("ss_activate", args());
          if (r && r.ok) { S.me = null; location.hash = "#home"; return c.boot(); }
          if (r && r.err === "suspended") return closed();
          if (r && r.err === "code") { ver = false; $("cOk").hidden = true; $("cBox").hidden = false; }
          if (r && r.err === "claim") { S.me = null; return c.boot(); }
          if (r && r.err === "taken") clm(true);
          bad(E[r && r.err] || X("تعذّر التفعيل. أعد المحاولة.", "Activation impossible. Réessaie."));
        } catch (e) { bad(/admin account/.test(e.message) ? X("هذا حساب أستاذ. افتح حساب تلميذ ببريد آخر.", "C’est un compte professeur. Crée un compte élève avec un autre e-mail.") : c.errText(e)); }
        finally { if (go.isConnected) { go.disabled = false; go.textContent = t0; } }
      };
    }

    /* لا يرى الأستاذ شيئًا قبل هذا الجواب */
    function ask(l) {
      tabs(null); const a = l[0];
      app.innerHTML = `${top()}<div class="card act"><div><h2>${X("هل هذا قسمك؟", "C’est bien ta classe ?")}</h2><p class="lead">${X("وجدناك في لائحة هذا الأستاذ:", "Nous t’avons trouvé dans la liste de ce professeur :")}</p></div>
        <div class="who"><b>${esc(a.name)}</b><span>${X("القسم", "Classe")} <bdi dir="ltr">${esc(a.cls)}</bdi></span></div>
        <div id="lm" class="msg" role="status" hidden></div>
        <button class="btn" type="button" data-y="1">${X("نعم، هذا أستاذي", "Oui, c’est mon professeur")}</button><button class="btn ghost" type="button" data-y="0">${X("لا، لا أعرفه", "Non, je ne le connais pas")}</button>
        <div class="safe">${lock}<span>${X("إن قلت نعم، يرى هذا الأستاذ اسمك وأوقات دخولك وما أنجزته من دروس وتمارين. وتظهر لك نقطك بعد أن يوافق.", "Si tu réponds oui, ce professeur verra ton nom, tes heures de connexion et les cours et exercices faits. Tes notes apparaîtront après son accord.")}</span></div></div>`;
      app.querySelectorAll("[data-y]").forEach(b => b.onclick = async () => { app.querySelectorAll("[data-y]").forEach(x => { x.disabled = true; }); try { await rpc("ss_confirm", { p_teacher: a.t, p_yes: b.dataset.y === "1" }); S.me = null; c.boot(); } catch (e) { msg("lm", "err", c.errText(e)); app.querySelectorAll("[data-y]").forEach(x => { x.disabled = false; }); } });
    }

    /* طلب «هذا رمزي أنا» ينتظر القرار (SQL 021) */
    function claimed() {
      tabs(null); const t = (S.cl || {}).teacher;
      app.innerHTML = `${top()}<div class="card act"><div><h2>${t ? X("أخبرنا أستاذك", "Ton professeur est prévenu") : X("أخبرنا إدارة iCorrected", "L’équipe iCorrected est prévenue")}</h2><p class="lead">${t ? X("حسابان يطلبان رمز مسار نفسه. كلّم أستاذك في القسم: يختار صاحب الرمز من موقعه، فيُفتح حسابك مباشرة.", "Deux comptes demandent le même code Massar. Parle à ton professeur en classe : il choisit le bon élève sur son site et ton compte s’ouvre aussitôt.") : X("حسابان يطلبان رمز مسار نفسه، ولا أستاذ مرتبط بالحساب الآخر بعد. نتحقق نحن من الأمر. للسؤال راسلنا على support@icorrected.ma.", "Deux comptes demandent le même code Massar, et aucun professeur n’est encore lié à l’autre compte. Nous vérifions. Une question ? Écris à support@icorrected.ma.")}</p></div>
        <div class="safe">${lock}<span>${X("حتى يُتخذ القرار، لا تظهر النقط في أي من الحسابين.", "En attendant la décision, aucune note n’est visible dans les deux comptes.")}</span></div>
        <button class="btn" type="button" id="clR">${X("تحقق الآن", "Vérifier maintenant")}</button><button class="link" type="button" id="lO">${X("تسجيل الخروج", "Se déconnecter")}</button></div>`;
      $("clR").onclick = () => { S.me = null; c.boot(); }; $("lO").onclick = out;
    }

    function closed() {
      tabs(null);
      app.innerHTML = `${top()}<div class="card act"><div><h2>${X("هذا الحساب متوقف", "Ce compte est suspendu")}</h2><p class="lead">${X("أخبر أستاذك، أو راسلنا على", "Préviens ton professeur, ou écris-nous à")} <bdi dir="ltr">support@icorrected.ma</bdi>.</p></div><button class="btn ghost" type="button" id="lO">${X("تسجيل الخروج", "Se déconnecter")}</button></div>`;
      $("lO").onclick = out;
    }

    /* بطاقة الرئيسية والفروض لمن لا تظهر نقطه بعد */
    const adm = () => !!(S.me && S.me.all && !S.me.linked);                 // حساب الإدارة: معاينة بلا تفعيل
    const hello = () => adm() ? X("مرحبًا بالمدير", "Bonjour, directeur") : "";
    const role = () => adm() ? `<b>${X("حساب الإدارة", "Compte administrateur")}</b><br><span class="mut">${X("ترى دروس كل المستويات، بلا تفعيل ولا رمز.", "Vous voyez les cours de tous les niveaux, sans activation ni code.")}</span>` : "";
    const card = () => { if (adm()) return `<div class="lkc"><b style="font:700 21px 'Reem Kufi'">${X("أنت تعاين فضاء التلميذ", "Vous visitez l’espace élève")}</b><span class="mut">${X("هذا حساب الإدارة: كل المستويات مفتوحة لك، ولا تُطلب منك بيانات التلميذ. لتجرّب التفعيل كما يراه التلميذ، ادخل بحساب تلميذ.", "Ceci est le compte administrateur : tous les niveaux sont ouverts et aucune donnée d’élève n’est demandée. Pour tester l’activation, connectez-vous avec un compte élève.")}</span><a class="btn ghost" href="/admin/">${X("لوحة الإدارة", "Tableau de bord")}</a></div>`;
      if ((S.cl || {}).hold) return `<div class="lkc"><b style="font:700 21px 'Reem Kufi'">${X("نقطك متوقفة مؤقتًا", "Tes notes sont bloquées pour l’instant")}</b><span class="mut">${X("حساب آخر يقول إن رمز مسار هذا له. كلّم أستاذك في القسم ليؤكد أنك صاحبه، فتعود نقطك. دروسك مفتوحة كالمعتاد.", "Un autre compte dit que ce code Massar est le sien. Parle à ton professeur en classe pour qu’il confirme que c’est bien toi : tes notes reviendront. Tes cours restent ouverts.")}</span></div>`;
      const w = S.me.waiting, k = (S.me.classes || []).find(x => !x.ok) || {};
      return `<div class="lkc"><b style="font:700 21px 'Reem Kufi'">${w ? X("ننتظر موافقة أستاذك", "En attente de l’accord de ton professeur") : X("نقطك تظهر هنا", "Tes notes apparaîtront ici")}</b><span class="mut">${w ? X(`أستاذك ${esc(k.teacher || "")} يوافق على حسابك من موقعه، ثم تظهر فروضك المصحَّحة. ذكّره إن تأخر.`, `Ton professeur ${esc(k.teacher || "")} valide ton compte sur son site, puis tes contrôles corrigés apparaissent. Rappelle-le-lui si besoin.`) : X("عندما يضيف أستاذك قسمك في iCorrected يصلك هنا سؤال لتأكيده. لا تحتاج إلى فعل أي شيء الآن.", "Quand ton professeur ajoutera ta classe dans iCorrected, une question de confirmation s’affichera ici. Tu n’as rien à faire pour l’instant.")}</span></div>`; };
    return { activate, ask, closed, claimed, card, pend, adm, hello, role };
  };
})();
