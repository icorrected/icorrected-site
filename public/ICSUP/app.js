{
  const app = document.getElementById('app'), $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
  const KEY = 'ic-sup-v1', STAGES = () => [['c', T('بناء المفهوم')], ['s', T('المحاكاة')], ['f', T('الملخص')], ['q', T('التمارين')]];
  const SLUG = { c: '', s: '-sim', f: '-fiche', q: '-exos' };
  let st = { done: {}, last: '' };
  try { st = Object.assign(st, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { } };
  const mark = (id, k, v = 1) => { const d = st.done[id] ??= {}; d[k] = Math.max(d[k] || 0, v); save(); $(`.tabs [data-k=${k}]`)?.classList.add('y'); };
  let MODULES, all;
  const nm = x => LANG === 'fr' ? x.fr : x.ar;
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const fr = s => LANG === 'fr' ? '' : `<span class="fr">${s}</span>`;

  const colors = el => { const p = document.createElement('i'); el.append(p); const o = {}; for (const k of ['ink', 'mut', 'line', 'soft', 'bg', 'red', 'blue', 'gold', 'ok', 'acc']) { p.style.color = `var(--${k})`; o[k] = getComputedStyle(p).color; } p.remove(); return o; };
  // حلقة رسم تتوقف وحدها عند مغادرة الصفحة أو خروج الرسم من الشاشة
  function loop(cv, ratio, frame) {
    let W, H, g = cv.getContext('2d'), t0 = 0, seen = true;
    const fit = () => { const r = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = ratio ? Math.round(Math.max(250, Math.min(560, W * ratio(W)))) : cv.clientHeight; if (ratio) cv.style.height = H + 'px'; const w = W * r | 0, h = H * r | 0; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } g.setTransform(r, 0, 0, r, 0, 0); g.direction = 'ltr'; };
    const io = new IntersectionObserver(e => seen = e[0].isIntersecting); io.observe(cv);
    const tick = t => { if (!cv.isConnected) return io.disconnect(); requestAnimationFrame(tick); if (!seen) return; const dt = Math.min(.05, (t - t0) / 1000 || 0); t0 = t; fit(); if (W < 10) return; g.clearRect(0, 0, W, H); frame(g, W, H, dt); };
    requestAnimationFrame(tick);
  }

  function chapterList(m) {
    return `<ol class="chs">${m.ch.map((c, i) => { const d = st.done[c.id] || {}; return `<li><a href="#${c.id}"><i>${i + 1}</i><span><b>${nm(c)}</b>${LANG === 'fr' ? '' : `<small class="fr">${c.fr}</small>`}</span><span class="dots" title="${T('المراحل المنجزة')}">${STAGES().map(([k]) => `<s class="${d[k] ? 'y' : ''}"></s>`).join('')}</span></a></li>`; }).join('')}</ol>`;
  }

  function home() {
    const last = all.find(c => c.id === st.last);
    app.innerHTML = `<section class="hero">${MODULES.map(m => `<div class="pan" data-m="${m.id}"><canvas data-h="${m.id}" aria-hidden="true"></canvas><h2>${nm(m)}</h2><p>${fr(m.fr)}${LANG === 'fr' ? '' : '<br>'}${m.tag}</p><a class="btn" href="#${m.ch[0].id}">${T('ابدأ الفصل الأول')}</a></div>`).join('')}</section>
    <div class="wrap intro"><div><h1>${T('الفيزياء والرياضيات للسنة الأولى الجامعية')}</h1><p>${T('في كل فصل تبني المفهوم خطوة بخطوة، ثم تجرّبه في محاكاة، ثم تراجع ملخصه، ثم تحل تمارينه. الشرح بالعربية والمصطلحات بالفرنسية.')}</p></div>${last ? `<a class="btn" data-m="${last.m.id}" href="#${last.id}">${T('أكمل:')} ${nm(last)}</a>` : ''}</div>
    ${[[T('الفيزياء'), m => m.id !== 'alg'], [T('الرياضيات'), m => m.id === 'alg']].map(([t, f]) => { const g = MODULES.filter(f); return `<section class="wrap grp"><h2>${t}</h2><div class="cols${g.length === 1 ? ' one' : ''}">${g.map(m => `<section data-m="${m.id}"><h3>${nm(m)}</h3>${chapterList(m)}</section>`).join('')}</div></section>`; }).join('')}
    <section class="next"><div class="wrap"><h2>${T('وحدات قادمة')}</h2><ul>${[[T('الكهرباء الساكنة والمغناطيسية'), 'Électrostatique et magnétostatique'], [T('البصريات الهندسية'), 'Optique géométrique'], [T('ميكانيك الجسم الصلب'), 'Mécanique du solide'], [T('الاهتزازات والأمواج'), 'Vibrations et ondes'], [T('الدارات الكهربائية'), 'Électrocinétique'], [T('التحليل الرياضي'), 'Analyse']].map(x => `<li><b>${x[0]}</b>${LANG === 'fr' ? '' : '<br>' + fr(x[1])}</li>`).join('')}</ul></div></section>`;
    $$('[data-h]').forEach(cv => { const f = HERO[cv.dataset.h](); if (calm) for (let i = 0; i < 200; i++) f.step(.03); loop(cv, null, (g, W, H, dt) => { if (!calm) f.step(dt); f.draw(g, W, H); }); });
  }

  const HERO = {
    meca() { // مدار كبلر مع المساحات المتساوية
      const e = .55, tr = []; let Mn = 0;
      const pos = M => { let E = M; for (let i = 0; i < 8; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); return [Math.cos(E) - e, Math.sqrt(1 - e * e) * Math.sin(E)]; };
      return { step(dt) { Mn += dt * .8; }, draw(g, W, H) {
        const a = Math.min(W / 2.25, H / 1.85), cx = W / 2 + a * e, cy = H / 2, P = M => { const p = pos(M); return [cx + p[0] * a, cy - p[1] * a]; };
        for (let k = 0; k < 8; k++) { g.beginPath(); g.moveTo(cx, cy); for (let i = 0; i <= 14; i++) g.lineTo(...P((k + i / 14) * Math.PI / 4)); g.fillStyle = k % 2 ? 'rgba(255,255,255,.07)' : 'rgba(255,255,255,.19)'; g.fill(); }
        g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); for (let i = 0; i <= 120; i++) g.lineTo(...P(i * Math.PI / 60)); g.stroke();
        const p = P(Mn), q = P(Mn + .01), d = Math.hypot(q[0] - p[0], q[1] - p[1]), l = d * 22;
        G.line(g, cx, cy, p[0], p[1], 'rgba(255,255,255,.75)', 1.5); G.dot(g, cx, cy, a * .085, '#F4B740');
        G.arrow(g, p[0], p[1], p[0] + (q[0] - p[0]) / d * l, p[1] + (q[1] - p[1]) / d * l, '#F4B740', 'v'); G.dot(g, p[0], p[1], a * .045, '#fff');
      } };
    },
    thermo() { // غاز ومكبس
      let t = 0; const P = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), a: Math.random() * 6.3 }));
      const L0 = () => .62 + .24 * Math.sin(t * .8);
      return { step(dt) { t += dt; const v = .5 * Math.pow(.62 / L0(), .9); for (const p of P) { p.x += Math.cos(p.a) * v * dt; p.y += Math.sin(p.a) * v * dt * 1.6; if (p.x < 0 || p.x > 1) { p.a = Math.PI - p.a; p.x = Math.min(1, Math.max(0, p.x)); } if (p.y < 0 || p.y > 1) { p.a = -p.a; p.y = Math.min(1, Math.max(0, p.y)); } } },
        draw(g, W, H) {
          const h = Math.min(H * .7, W * .5), x = W * .05, y = (H - h) / 2, w = W * .9, l = L0(), px = x + w * .82 * l, hot = (.86 - l) / .48;
          g.fillStyle = `rgba(255,${190 - 60 * hot | 0},${110 - 60 * hot | 0},${.22 + .4 * hot})`; g.fillRect(x, y, px - x, h);
          for (const p of P) G.dot(g, x + 7 + p.x * (px - x - 14), y + 7 + p.y * (h - 14), 4, '#fff');
          g.fillStyle = '#F4B740'; g.fillRect(px, y + 2, 18, h - 4); g.fillRect(px, y + h / 2 - 6, x + w - px, 12);
          G.path(g, [[x + w * .86, y], [x, y], [x, y + h], [x + w * .86, y + h]], '#fff', 5);
        } };
    },
    alg() { // شبكة تتحول بتطبيق خطي
      let t = 0; const e = x => x * x * (3 - 2 * x), K = [[1, 0, 0, 1], [1, .7, 0, 1], [.8, -.6, .6, .8], [1.3, .5, .3, .8], [-.4, .9, 1, .3]];
      return { step(dt) { t += dt * .38; }, draw(g, W, H) {
        const i = Math.floor(t) % K.length, f = e(Math.min(1, (t % 1) * 1.7)), A = K[i].map((v, j) => v + (K[(i + 1) % K.length][j] - v) * f), k = Math.min(W, H) / 5, q = (x, y) => [W / 2 + (A[0] * x + A[1] * y) * k, H / 2 - (A[2] * x + A[3] * y) * k];
        for (let j = -9; j <= 9; j++) { const c = `rgba(255,255,255,${j ? .28 : .75})`; G.line(g, ...q(j, -9), ...q(j, 9), c, j ? 1.2 : 2); G.line(g, ...q(-9, j), ...q(9, j), c, j ? 1.2 : 2); }
        g.beginPath(); [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(p => g.lineTo(...q(...p))); g.fillStyle = 'rgba(244,183,64,.45)'; g.fill();
        G.arrow(g, ...q(0, 0), ...q(1, 0), '#fff', 'e₁', 4.5); G.arrow(g, ...q(0, 0), ...q(0, 1), '#F4B740', 'e₂', 4.5);
      } };
    }
  };

  function moduleView(m) {
    app.innerHTML = `<div data-m="${m.id}"><div class="band"><div class="wrap"><h1>${nm(m)}</h1><p>${fr(m.fr)}</p><p>${m.about}</p></div></div><div class="wrap page">${chapterList(m)}</div></div>`;
  }

  const qcm = (q, i) => `<div class="qz" data-q="${i}"><p>${M(q[0])}</p><div class="opts">${q[1].map((o, j) => `<button data-o="${j}">${M(o)}</button>`).join('')}</div><div class="fb" aria-live="polite"></div></div>`;
  function bindQcm(el, qs, done) {
    $$('.qz[data-q]', el).forEach(b => { const q = qs[b.dataset.q]; b.onclick = e => { const t = e.target.closest('[data-o]'); if (!t || t.disabled) return; const ok = +t.dataset.o === q[2]; $$('button', b).forEach((x, j) => { x.disabled = true; if (j === q[2]) x.className = 'good'; }); if (!ok) t.className = 'bad'; $('.fb', b).innerHTML = `<b class="${ok ? 'g' : 'b'}">${ok ? T('صحيح.') : T('ليس بعد.')}</b> ` + M(q[3]); done?.(ok); }; });
  }

  function chapter(c, k) {
    st.last = c.id; save();
    const d = st.done[c.id] || {}, i = all.findIndex(x => x.id === c.id), nx = all[i + 1];
    app.innerHTML = `<div data-m="${c.m.id}"><div class="band"><div class="wrap"><a href="#${c.m.id}">${nm(c.m)}${T('، الفصل')} ${c.n}</a><h1>${nm(c)}</h1><p>${fr(c.fr)}</p></div></div>
    <div class="tabs"><div class="wrap" role="navigation" aria-label="${T('مراحل الفصل')}">${STAGES().map(([q, t]) => `<a data-k="${q}" class="${q === k ? 'on' : ''} ${d[q] ? 'y' : ''}" href="#${c.id}${SLUG[q]}">${t}</a>`).join('')}</div></div><div class="wrap" id="body"></div></div>`;
    const b = $('#body');
    if (k === 'c') {
      const qs = c.steps.map(s => s.q);
      b.innerHTML = `<div class="lesson"><div><div class="obj"><h3>${T('ماذا ستتقن؟')}</h3><ul>${c.obj.map(o => `<li>${M(o)}</li>`).join('')}</ul></div>
      ${c.steps.map((s, j) => `<section class="step" id="e${j}"><h2>${M(s.t)}</h2>${s.w ? `<div class="why"><p>${M(s.w)}</p></div>` : ''}${M(s.b)}${s.fig ? `<figure class="fig">${s.fig[0]}<figcaption>${M(s.fig[1])}</figcaption></figure>` : ''}${s.d ? `<details><summary>${T('البرهان خطوة بخطوة')}</summary>${M(s.d)}</details>` : ''}${s.x ? `<details open><summary>${T('مثال تطبيقي')}</summary>${M(s.x)}</details>` : ''}${s.q ? qcm(s.q, j) : ''}</section>`).join('')}
      <a class="btn" id="nxt" href="#${c.id}-sim">${T('فهمت المفهوم، إلى المحاكاة')}</a></div>
      <aside class="side"><b>${T('خطوات الفصل')}</b>${c.steps.map((s, j) => `<a href="#${c.id}" data-go="e${j}">${M(s.t)}</a>`).join('')}</aside></div>`;
      bindQcm(b, qs); $('#nxt').onclick = () => mark(c.id, 'c');
      $$('[data-go]').forEach(a => a.onclick = e => { e.preventDefault(); const t = $('#' + a.dataset.go); scrollTo({ top: t.getBoundingClientRect().top + scrollY - 120, behavior: calm ? 'auto' : 'smooth' }); });
    }
    if (k === 's') {
      b.innerHTML = `<div class="page"><h2>${M(c.sim.t)}</h2><p>${M(c.sim.b)}</p><div class="sim" id="sim"></div><h2>${T('تجارب موجّهة')}</h2><p>${T('توقّع الجواب أولاً، ثم طبّق الإعدادات وراقب، ثم افتح التفسير.')}</p><div class="mis">${c.sim.m.map((x, j) => `<div><h3>${M(x[0])}</h3><p>${M(x[1])}</p><button class="btn alt" data-set="${j}">${T('طبّق الإعدادات')}</button><details><summary>${T('التفسير')}</summary>${M(x[3])}</details></div>`).join('')}</div><p></p><a class="btn" id="nxt" href="#${c.id}-fiche">${T('إلى الملخص')}</a></div>`;
      const s = mountSim($('#sim'), c.id); $('#nxt').onclick = () => mark(c.id, 's');
      $$('[data-set]').forEach(x => x.onclick = () => { s.set(c.sim.m[x.dataset.set][2]); $('#sim').scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' }); });
    }
    if (k === 'f') {
      b.innerHTML = `<div class="page"><h2>${T('الصيغ الأساسية')}</h2><div class="sheet">${c.f.map(x => `<div><small>${M(x[0])}</small>${M('$$' + x[1] + '$$')}</div>`).join('')}</div><h2>${T('أخطاء شائعة')}</h2><div class="step"><ul>${c.w.map(x => `<li>${M(x)}</li>`).join('')}</ul></div><h2>${T('المصطلحات')}</h2><table class="lex"><tbody>${c.g.map(x => `<tr><td>${x[0]}</td><td>${x[1]}</td></tr>`).join('')}</tbody></table><p></p><a class="btn" id="nxt" href="#${c.id}-exos">${T('إلى التمارين')}</a></div>`;
      $('#nxt').onclick = () => mark(c.id, 'f');
    }
    if (k === 'q') {
      b.innerHTML = `<div class="page"><h2>${T('أسئلة الفهم')}</h2><p id="sc">${d.q ? `${T('أفضل نتيجة سابقة:')} <bdi>${Math.round(d.q * 100)}%</bdi>` : T('أجب عن كل الأسئلة لتحفظ نتيجتك.')}</p>${c.qcm.map(qcm).join('')}
      <h2>${T('تطبيقات عددية')}</h2><p>${c.m.exact ? T('القيم تتغير في كل مرة. كل الأجوبة أعداد صحيحة.') : `${T('القيم تتغير في كل مرة. يُقبل فارق')} <bdi>3%</bdi>.`}</p>${c.num.map((_, j) => `<form class="qz" data-n="${j}"></form>`).join('')}
      <h2>${T('مسألة محلولة')}</h2><div class="step"><h3>${M(c.pb.t)}</h3>${M(c.pb.q)}<p>${T('حاول كل سؤال على ورقة قبل فتح حله.')}</p>${c.pb.s.map(x => `<details><summary>${M(x[0])}</summary>${M(x[1])}</details>`).join('')}</div>
      <div class="go"><a class="btn alt" href="#${c.id}">${T('مراجعة المفهوم')}</a>${nx ? `<a class="btn" data-m="${nx.m.id}" href="#${nx.id}">${T('الفصل التالي:')} ${nm(nx)}</a>` : `<a class="btn" href="#home">${T('إلى الرئيسية')}</a>`}</div></div>`;
      let n = 0, g = 0; bindQcm(b, c.qcm, ok => { n++; g += ok; $('#sc').textContent = `${T('النتيجة:')} ${g} ${T('من')} ${n}`; if (n === c.qcm.length) mark(c.id, 'q', Math.max(.01, g / n)); });
      $$('[data-n]').forEach(f => { const mk = c.num[f.dataset.n]; let x; const draw = () => { x = mk(); f.innerHTML = `<p>${M(x.q)}</p><div class="num"><input id="n-${c.id}-${f.dataset.n}" inputmode="text" autocomplete="off" aria-label="${T('الجواب')}"> <bdi>${M(x.u ? `$\\mathrm{${x.u}}$` : '')}</bdi><button class="btn">${T('تحقّق')}</button><button type="button" class="btn alt" data-new>${T('قيم جديدة')}</button></div><div class="fb" aria-live="polite"></div>`; $('[data-new]', f).onclick = draw; };
        f.onsubmit = e => { e.preventDefault(); const raw = $('input', f).value.replace(/[٠-٩]/g, z => z.charCodeAt(0) - 1632).replace(/[,٫]/, '.').replace(/\s|−/g, z => z === '−' ? '-' : '').replace(/[x×*]10\^?/i, 'e'); const v = Number(raw), fb = $('.fb', f); if (!raw || !isFinite(v)) { fb.innerHTML = `${T('اكتب عددًا، مثل')} <bdi>3.5</bdi> ${T('أو')} <bdi>2e-3</bdi>.`; return; } const ok = Math.abs(v - x.a) <= (c.m.exact ? 1e-9 : Math.abs(x.a) * .03 + 1e-12); fb.innerHTML = `<b class="${ok ? 'g' : 'b'}">${ok ? T('صحيح.') : T('راجع الحساب.')}</b> ${ok ? '' : T('أعد المحاولة أو افتح الحل.')}<details ${ok ? 'open' : ''}><summary>${T('الحل')}</summary>${M(x.s)}<p>${T('الجواب:')} ${M(c.m.exact ? `$${x.a}$` : `$${L(x.a)}\\ \\mathrm{${x.u}}$`)}</p></details>`; };
        draw(); });
    }
  }

  function mountSim(el, id) {
    const S = SIMS[id](), s = {}; let run = !calm;
    S.p.forEach(p => s[p.k] = p.v);
    el.innerHTML = `<div>${S.key ? `<div class="key2" style="padding:12px 18px 0">${S.key.map(k => `<span style="--k:var(--${k[0]})">${M(k[1])}</span>`).join('')}</div>` : ''}<canvas role="img" aria-label="${T('محاكاة تفاعلية')}"></canvas></div><div class="ctl">${S.p.map(p => p.o ? `<label for="p-${p.k}">${M(p.l)}<select id="p-${p.k}">${p.o.map((o, i) => `<option value="${i}">${o}</option>`).join('')}</select></label>` : `<label for="p-${p.k}">${M(p.l)}<output id="o-${p.k}"></output><input type="range" id="p-${p.k}" min="${p.a}" max="${p.b}" step="${p.s}"></label>`).join('')}<div class="go">${S.step ? '<button class="btn" id="pp"></button>' : ''}<button class="btn alt" id="rs">${T('إعادة')}</button></div></div><div class="rd"></div>`;
    const sync = () => S.p.forEach(p => { $('#p-' + p.k).value = s[p.k]; if (!p.o) $('#o-' + p.k).textContent = `${+(+s[p.k]).toFixed(4)} ${p.u || ''}`; });
    const pp = $('#pp'), lab = () => { if (pp) pp.textContent = run ? T('إيقاف') : T('تشغيل'); };
    const change = p => { S.fix?.(s, p); sync(); if (!p?.live) S.init?.(s); };
    S.p.forEach(p => $('#p-' + p.k).oninput = e => { s[p.k] = +e.target.value; change(p); });
    if (pp) pp.onclick = () => { run = !run; lab(); };
    $('#rs').onclick = () => { S.init?.(s); if (!S.step) { S.p.forEach(p => s[p.k] = p.v); change(); } };
    change(); lab();
    const cv = $('canvas', el), rd = $('.rd', el); let C, tc = 0, tr = 0, last = '';
    if (S.drag) { let on = 0; const go = e => { const r = cv.getBoundingClientRect(); return S.drag(s, e.clientX - r.left, e.clientY - r.top, r.width, r.height, e.type); }; cv.onpointerdown = e => { on = go(e); if (on) { cv.setPointerCapture(e.pointerId); sync(); } }; cv.onpointermove = e => { if (on) { go(e); sync(); } }; cv.onpointerup = cv.onpointercancel = () => on = 0; cv.style.touchAction = 'none'; cv.style.cursor = 'grab'; }
    loop(cv, w => w < 560 ? (S.rm || .95) : (S.r || .6), (g, W, H, dt) => {
      if (!C || (tc += dt) > .6) { C = colors(el); tc = 0; }
      if (run && S.step) S.step(s, dt); S.draw(g, W, H, s, C);
      if ((tr += dt) > .12 || !last) { tr = 0; const h = S.read(s).map(r => r.length === 1 ? `<div class="full">${M(r[0])}</div>` : `<div>${M(r[0])}<b>${r[1]}</b></div>`).join(''); if (h !== last) rd.innerHTML = last = h; }
    });
    return { set(o) { Object.assign(s, o); change(); run = !calm || run; lab(); } };
  }

  function sheets(kind) {
    const F = kind === 'formules';
    app.innerHTML = `<div class="wrap page"><h1>${F ? T('كل الصيغ') : T('معجم المصطلحات')}</h1><p>${F ? T('صيغ كل الفصول في صفحة واحدة.') : T('المصطلح الفرنسي كما يرد في الامتحان، ومعناه بالعربية.')}</p><input class="find" id="find" type="search" placeholder="${F ? T('ابحث، مثلا: كارنو أو') + ' Clapeyron' : T('ابحث بالفرنسية أو بالعربية')}" aria-label="${T('بحث')}"><div id="res"></div></div>`;
    const norm = x => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u0652]/g, '').replace(/[أإآ]/g, 'ا'), draw = q => { q = norm(q);
      $('#res').innerHTML = all.map(c => { const head = norm(c.ar + ' ' + c.fr), it = (F ? c.f : c.g).filter(x => !q || head.includes(q) || norm(x[0] + ' ' + (F ? '' : x[1])).includes(q)); return it.length ? `<section data-m="${c.m.id}"><h2><a href="#${c.id}" style="text-decoration:none">${nm(c)}</a></h2>${F ? `<div class="sheet">${it.map(x => `<div><small>${M(x[0])}</small>${M('$$' + x[1] + '$$')}</div>`).join('')}</div>` : `<table class="lex" style="margin:10px 0 30px"><tbody>${it.map(x => `<tr><td>${x[0]}</td><td>${x[1]}</td></tr>`).join('')}</tbody></table>`}</section>` : ''; }).join('') || `<p>${T('لا نتيجة. جرّب كلمة أقصر.')}</p>`; };
    $('#find').oninput = e => draw(e.target.value); draw('');
  }

  let first = true;
  function route() {
    const h = location.hash.slice(1), [id, sub] = h.split('-'), c = all.find(x => x.id === id), m = MODULES.find(x => x.id === h);
    if (c) chapter(c, (STAGES().find(([k]) => SLUG[k] === (sub ? '-' + sub : '')) || ['c'])[0]); else if (m) moduleView(m); else if (h === 'formules' || h === 'lexique') sheets(h); else home();
    $$('.top nav a').forEach(a => a.classList.toggle('on', a.hash.slice(1) === (c ? c.m.id : h)));
    if (!first) scrollTo(0, 0); first = false;
  }
  // تغيير اللغة يعيد رسم الصفحة نفسها في مكانها
  function setLang(l) {
    LANG = l; MODULES = PACK[l]; all = MODULES.flatMap(m => m.ch.map((c, i) => ({ ...c, m, n: i + 1 })));
    const h = document.documentElement; h.lang = l; h.dir = l === 'fr' ? 'ltr' : 'rtl';
    try { localStorage.setItem('ic-sup-lang', l); } catch { }
    $$('[data-t]').forEach(a => a.textContent = T(a.dataset.t)); $('.brand').setAttribute('aria-label', T('الصفحة الرئيسية'));
    const b = $('#lang'); b.innerHTML = l === 'fr' ? '<span>العربية</span><i>ع</i>' : '<span>Français</span><i>FR</i>'; b.title = l === 'fr' ? 'العربية' : 'Français'; b.lang = l === 'fr' ? 'ar' : 'fr';
    const y = scrollY; route(); if (y) scrollTo(0, y);
  }
  $('#lang').onclick = () => setLang(LANG === 'fr' ? 'ar' : 'fr');
  addEventListener('hashchange', route); setLang(LANG);
}
