// محاكاة الترموديناميك
const RG = 8.314;
// أسطوانة ومكبس أفقي: f نسبة الحجم (0..1)، T للون، P للقوة
function piston(g, C, x, y, w, h, f, hot, P = 0) {
  const X = x + w * f * .82; g.globalAlpha = .15 + .5 * Math.max(0, Math.min(1, hot)); g.fillStyle = C.red; g.fillRect(x, y, X - x, h); g.globalAlpha = 1; g.fillStyle = C.mut; g.fillRect(X, y + 2, 12, h - 4); g.fillRect(X, y + h / 2 - 4, w * .16, 8);
  G.path(g, [[x + w * .84, y], [x, y], [x, y + h], [x + w * .84, y + h]], C.ink, 4); if (P) G.arrow(g, X + 14 + w * .16 + 46 * Math.min(1, P), y + h / 2, X + 14 + w * .16, y + h / 2, C.acc, '');
}

SIMS.t1 = () => ({ rm: 1.4,
  key: [['red', T('سريعة')], ['blue', T('بطيئة')], ['gold', T('توزيع ماكسويل النظري')]],
  p: [{ k: 'N', l: T('عدد الجزيئات $N$'), a: 20, b: 400, s: 10, v: 200 }, { k: 'T', l: T('درجة الحرارة $T$'), a: 100, b: 900, s: 10, v: 300, u: 'K', live: 1 }, { k: 'V', l: T('الحجم (نسبة)'), a: .3, b: 1, s: .05, v: 1, live: 1 }],
  // وحدات: v_rms ثنائي البعد = 0.35·√(T/300) عرض صندوق في الثانية لكل محور
  sg: s => .22 * Math.sqrt(s.T / 300),
  init(s) { const n = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2832 * Math.random()); s.P = Array.from({ length: s.N }, () => [Math.random() * s.V, Math.random() * .7, n(), n()]); let q = 0; s.P.forEach(p => q += p[2] ** 2 + p[3] ** 2); q = Math.sqrt(2 * s.N / q); s.P.forEach(p => { p[2] *= q; p[3] *= q; }); s.J = 0; s.tm = 0; s.pm = 0; s.h = []; },
  step(s, dt) { const k = this.sg(s); for (const p of s.P) { p[0] += p[2] * k * dt; p[1] += p[3] * k * dt; if (p[0] < 0) { p[0] = -p[0]; p[2] = -p[2]; s.J += 2 * Math.abs(p[2]) * k; } if (p[0] > s.V) { p[0] = Math.max(0, 2 * s.V - p[0]); p[2] = -Math.abs(p[2]); s.J += 2 * Math.abs(p[2]) * k; } if (p[1] < 0) { p[1] = -p[1]; p[3] = -p[3]; s.J += 2 * Math.abs(p[3]) * k; } if (p[1] > .7) { p[1] = 1.4 - p[1]; p[3] = -p[3]; s.J += 2 * Math.abs(p[3]) * k; } } s.tm += dt; if (s.tm > .5) { s.h.push(s.J / s.tm / (2 * (s.V + .7))); if (s.h.length > 8) s.h.shift(); s.pm = s.h.reduce((a, b) => a + b) / s.h.length; s.J = 0; s.tm = 0; } },
  th: s => s.N * (.22 ** 2 * s.T / 300) / (.7 * s.V),
  draw(g, W, H, s, C) {
    const nar = W < 560, w = nar ? W - 24 : W * .58, h = w * .7 > H - 30 || nar ? (nar ? H * .55 : H - 30) : w * .7, x0 = 12, y0 = 14, k = this.sg(s);
    G.path(g, [[x0 + w, y0], [x0, y0], [x0, y0 + h], [x0 + w, y0 + h]], C.ink, 4); g.fillStyle = C.mut; g.fillRect(x0 + w * s.V, y0 + 2, 10, h - 4);
    for (const p of s.P) G.dot(g, x0 + 4 + p[0] * (w - 6), y0 + 5 + p[1] / .7 * (h - 10), 4, Math.hypot(p[2], p[3]) * k > .32 ? C.red : C.blue);
    const A = G.axes(g, C, nar ? { x: 34, y: y0 + h + 14, w: W - 50, h: H - h - 52, x0: 0, x1: 1.4, y0: 0, y1: 5, xl: 'v', yl: 'f(v)' } : { x: W * .58 + 52, y: 14, w: W * .42 - 68, h: H - 44, x0: 0, x1: 1.4, y0: 0, y1: 5, xl: 'v', yl: 'f(v)' }), b = .07, c = Array(20).fill(0); s.P.forEach(p => { const i = Math.hypot(p[2], p[3]) * k / b | 0; if (i < 20) c[i]++; });
    A.clip(() => c.forEach((n, i) => { const v = n / s.N / b; g.fillStyle = (i + .5) * b > .32 ? C.red : C.blue; g.globalAlpha = .55; g.fillRect(A.X(i * b) + 1, A.Y(v), A.X(b) - A.X(0) - 2, A.Y(0) - A.Y(v)); g.globalAlpha = 1; })); A.fn(v => v / k / k * Math.exp(-v * v / 2 / k / k), C.gold, 3);
  },
  read(s) { const u = .22 ** 2 * 200 / .7; return [[T('الضغط المقيس من الصدمات'), s.pm ? (s.pm / u).toFixed(2) : '…'], [T('الضغط النظري $NkT/V$'), (this.th(s) / u).toFixed(2)], ['$T$', s.T + ' K'], ['$\\langle E_c\\rangle\\propto T$', (s.T / 300).toFixed(2)], [T('السرعة التربيعية $\\propto\\sqrt T$'), Math.sqrt(s.T / 300).toFixed(2)]]; }
});

const VW = { P: (v, t) => 8 * t / (3 * v - 1) - 3 / v / v,
  // ضغط التوازن بقاعدة المساحتين المتساويتين لماكسويل
  sat(t) { const D = v => -24 * t / (3 * v - 1) ** 2 + 6 / v ** 3, bi = (f, a, b) => { const sa = f(a) > 0; for (let i = 0; i < 70; i++) { const m = (a + b) / 2; (f(m) > 0) === sa ? a = m : b = m; } return (a + b) / 2; }; let a = bi(D, .34, 1), b = 1; for (b = 1.0001; D(b) > 0 && b < 60; b *= 1.02); const Pm = VW.P(b, t), Pn = Math.max(1e-6, VW.P(a, t)); const vl = p => bi(v => VW.P(v, t) - p, .3334, a), vg = p => bi(v => VW.P(v, t) - p, b, 9 * t / p + 10), ar = p => { const l = vl(p), q = vg(p), F = v => 8 * t / 3 * Math.log(3 * v - 1) + 3 / v; return F(q) - F(l) - p * (q - l); }; const p = bi(ar, Pn * 1.0001, Pm * .9999); return { p, l: vl(p), g: vg(p) }; } };
SIMS.t2 = () => ({
  key: [['red', T('فان در فالس')], ['blue', T('غاز مثالي')], ['gold', T('حالة التوازن (هضبة التميّع)')]],
  p: [{ k: 't', l: T('درجة الحرارة المختزلة $T/T_c$'), a: .85, b: 1.6, s: .01, v: .92, live: 1 }, { k: 'v', l: T('الحجم المختزل $V/V_c$'), a: .4, b: 5, s: .02, v: 1.6, live: 1 }],
  draw(g, W, H, s, C) {
    const A = G.axes(g, C, { x: 40, y: 14, w: W - 58, h: H - 46, x0: 0.3, x1: 5, y0: 0, y1: 2.4, xl: 'V / Vc', yl: 'P / Pc' });
    const L = [], Rr = []; for (let t = .8; t < .9995; t += .01) { const q = VW.sat(t); L.push([q.l, q.p]); Rr.unshift([q.g, q.p]); } A.pts([...L, [1, 1], ...Rr], C.mut, 1.5, [4, 4]);
    [1, 1.15, 1.3].forEach(t => A.fn(v => VW.P(v, t), C.line, 2, [], .36)); A.fn(v => 8 * s.t / 3 / v, C.blue, 2, [7, 5], .36); A.fn(v => VW.P(v, s.t), C.red, 3, [], .36);
    let p = VW.P(s.v, s.t); if (s.t < 1) { const q = VW.sat(s.t); A.pts([[q.l, q.p], [q.g, q.p]], C.gold, 5); if (s.v > q.l && s.v < q.g) p = q.p; } G.dot(g, A.X(1), A.Y(1), 5, C.ink); G.text(g, 'C', A.X(1) + 9, A.Y(1) - 10, C.ink); G.dot(g, A.X(s.v), A.Y(p), 8, C.ink);
  },
  read(s) { const i = 8 * s.t / 3 / s.v; let p = VW.P(s.v, s.t), st = s.t >= 1 ? T('مائع فوق حرج') : T('غاز'), x = '—'; if (s.t < 1) { const q = VW.sat(s.t); if (s.v <= q.l) st = T('سائل'); else if (s.v < q.g) { st = T('سائل + بخار'); p = q.p; x = ((s.v - q.l) / (q.g - q.l) * 100).toFixed(0) + ' %'; } } return [[T('الحالة'), st], [T('$P/P_c$ (التوازن)'), p.toFixed(3)], [T('$P/P_c$ لغاز مثالي'), i.toFixed(3)], [T('معامل الانضغاط $Z=PV/nRT$'), (p * s.v * 3 / 8 / s.t).toFixed(3)], [T('نسبة البخار $x_v$'), x]]; }
});

SIMS.t3 = () => ({
  key: [['red', T('المسار $A\\to B$')], ['gold', T('المساحة هي $|W|$')]],
  p: [{ k: 'c', l: T('الطريق'), o: [T('ثابت الحجم ثم ثابت الضغط'), T('ثابت الضغط ثم ثابت الحجم'), T('خط مستقيم'), T('منحنى مقعّر')], v: 1 }, { k: 'V', l: T('الحجم النهائي $V_B$'), a: 5, b: 40, s: 1, v: 30, u: 'L' }, { k: 'P', l: T('الضغط النهائي $P_B$'), a: 1, b: 5, s: .1, v: 2, u: 'bar' }],
  pt(s, z) { const a = [10, 4], b = [s.V, s.P], m = (u, v, q) => u + (v - u) * q; if (s.c < 2) { const h = z < .5, q = h ? 2 * z : 2 * z - 1; return s.c ? (h ? [m(a[0], b[0], q), a[1]] : [b[0], m(a[1], b[1], q)]) : (h ? [a[0], m(a[1], b[1], q)] : [m(a[0], b[0], q), b[1]]); } const v = m(a[0], b[0], z), l = m(a[1], b[1], z); return [v, s.c === 2 ? l : l * (1 - .45 * Math.sin(Math.PI * z))]; },
  W(s, z) { let w = 0, p = this.pt(s, 0); for (let i = 1; i <= 200; i++) { const q = this.pt(s, z * i / 200); w -= (p[1] + q[1]) / 2 * (q[0] - p[0]) * 100; p = q; } return w; },
  init(s) { s.z = 0; s.hold = 0; }, step(s, dt) { if (s.z >= 1) { if ((s.hold += dt) > 2.5) this.init(s); } else s.z = Math.min(1, s.z + dt / 4); },
  draw(g, W, H, s, C) {
    const A = G.axes(g, C, { x: 36, y: 14, w: W - 54, h: H - 128, x0: 0, x1: 42, y0: 0, y1: 5.6, xl: 'V (L)', yl: 'P (bar)' }), P = z => Array.from({ length: 101 }, (_, i) => this.pt(s, z * i / 100)), q = P(s.z), e = this.pt(s, s.z);
    [10 * 4, s.V * s.P].forEach(k => A.fn(v => k / v, C.line, 2, [4, 4], 3)); A.clip(() => { g.beginPath(); g.moveTo(A.X(10), A.Y(0)); q.forEach(p => g.lineTo(A.X(p[0]), A.Y(p[1]))); g.lineTo(A.X(e[0]), A.Y(0)); g.fillStyle = C.gold; g.globalAlpha = .35; g.fill(); g.globalAlpha = 1; });
    A.pts(P(1), C.mut, 1.5, [5, 5]); A.pts(q, C.red, 3.5); [[10, 4, 'A'], [s.V, s.P, 'B']].forEach(p => { G.dot(g, A.X(p[0]), A.Y(p[1]), 5, C.ink); G.text(g, p[2], A.X(p[0]) + 9, A.Y(p[1]) - 11, C.ink); }); G.dot(g, A.X(e[0]), A.Y(e[1]), 8, C.red);
    piston(g, C, 36, H - 76, W - 100, 60, e[0] / 42, (e[0] * e[1] - 10) / 120, e[1] / 5);
  },
  read(s) { const e = this.pt(s, s.z), w = this.W(s, s.z), U = 1.5 * (e[0] * e[1] - 40) * 100, f = x => (Math.abs(x) < .5 ? 0 : x / 1000).toFixed(2) + ' kJ'; return [[T('العمل المستقبَل $W$'), f(w)], ['$\\Delta U=\\frac32\\Delta(PV)$', f(U)], [T('الحرارة $Q=\\Delta U-W$'), f(U - w)], ['$T/T_A$', (e[0] * e[1] / 40).toFixed(2)]]; }
});

SIMS.t4 = () => ({
  key: [['blue', T('متساوي الحرارة')], ['red', T('أديباتي عكوس')], ['gold', T('متساوي الضغط')], ['ok', T('متساوي الحجم')]],
  p: [{ k: 'c', l: T('التحوّل'), o: [T('متساوي الحرارة (isotherme)'), T('أديباتي عكوس (adiabatique)'), T('متساوي الضغط (isobare)'), T('متساوي الحجم (isochore)')], v: 1 }, { k: 'r', l: T('النسبة $V_f/V_i$ (أو $P_f/P_i$ عند ثبات الحجم)'), a: .3, b: 3, s: .05, v: 2.5 }, { k: 'g', l: '$\\gamma=C_p/C_v$', a: 1.1, b: 1.67, s: .01, v: 1.4 }],
  // 1 mol عند 300 K
  at(s, z) { const r = Math.pow(s.r, z); return [[r, 1 / r], [r, Math.pow(r, -s.g)], [r, 1], [1, r]][s.c]; },
  init(s) { s.z = 0; s.hold = 0; }, step(s, dt) { if (s.z >= 1) { if ((s.hold += dt) > 2.5) this.init(s); } else s.z = Math.min(1, s.z + dt / 3); },
  draw(g, W, H, s, C) {
    const A = G.axes(g, C, { x: 36, y: 14, w: W - 54, h: H - 128, x0: 0, x1: 3.2, y0: 0, y1: 3.2, xl: 'V / Vi', yl: 'P / Pi' }), c = [C.blue, C.red, C.gold, C.ok], e = this.at(s, s.z);
    A.fn(v => 1 / v, C.blue, 1.5, [5, 5], .2); A.fn(v => Math.pow(v, -s.g), C.red, 1.5, [5, 5], .2); A.fn(() => 1, C.gold, 1.5, [5, 5]); A.pts([[1, 0], [1, 3.2]], C.ok, 1.5, [5, 5]);
    const q = Array.from({ length: 80 }, (_, i) => this.at(s, s.z * i / 79)); A.clip(() => { g.beginPath(); g.moveTo(A.X(1), A.Y(0)); q.forEach(p => g.lineTo(A.X(p[0]), A.Y(p[1]))); g.lineTo(A.X(e[0]), A.Y(0)); g.fillStyle = c[s.c]; g.globalAlpha = .2; g.fill(); g.globalAlpha = 1; }); A.pts(q, c[s.c], 4); G.dot(g, A.X(1), A.Y(1), 5, C.ink); G.dot(g, A.X(e[0]), A.Y(e[1]), 8, c[s.c]);
    piston(g, C, 36, H - 76, W - 100, 60, Math.min(1, e[0] / 3.2), (e[0] * e[1] - .4) / 2, Math.min(1, e[1] / 3));
  },
  read(s) { const e = this.at(s, s.z), T = 300 * e[0] * e[1], cv = RG / (s.g - 1), U = cv * (T - 300), w = [-RG * 300 * Math.log(e[0]), U, -RG * (T - 300), 0][s.c], f = x => (Math.abs(x) < .5 ? 0 : x / 1000).toFixed(2) + ' kJ'; return [['$T$', T.toFixed(0) + ' K'], ['$W$', f(w)], ['$Q$', f(U - w)], ['$\\Delta U$', f(U)], ['$\\Delta H$', f(s.g * U)], ['$P/P_i$', e[1].toFixed(2)]]; }
});

SIMS.t5 = () => ({ rm: 1.4,
  key: [['red', T('الجسم الساخن: $T_1$ و $\\Delta S_1$')], ['blue', T('الجسم البارد: $T_2$ و $\\Delta S_2$')], ['gold', T('الأنتروبيا المتولّدة $S_c$')]],
  p: [{ k: 'a', l: T('درجة الحرارة $T_1$'), a: 300, b: 900, s: 10, v: 700, u: 'K' }, { k: 'b', l: T('درجة الحرارة $T_2$'), a: 100, b: 900, s: 10, v: 300, u: 'K' }, { k: 'c', l: T('السعة الحرارية $C_1$'), a: 100, b: 2000, s: 100, v: 1000, u: 'J/K' }, { k: 'd', l: T('السعة الحرارية $C_2$'), a: 100, b: 2000, s: 100, v: 1000, u: 'J/K' }],
  init(s) { s.t = 0; s.f = (s.c * s.a + s.d * s.b) / (s.c + s.d); },
  at(s, t) { const e = Math.exp(-t / 2.5), x = s.f + (s.a - s.f) * e, y = s.f + (s.b - s.f) * e, p = s.c * Math.log(x / s.a), q = s.d * Math.log(y / s.b); return [x, y, p, q, p + q]; },
  step(s, dt) { s.t += dt; if (s.t > 15) s.t = 0; },
  draw(g, W, H, s, C) {
    const z = this.at(s, s.t), h = 74, w = (W - 90) / 2, b = (x, T, t) => { const c = Math.min(1, Math.max(0, (T - 100) / 800)); g.fillStyle = C.blue; g.fillRect(x, 12, w, h); g.globalAlpha = c; g.fillStyle = C.red; g.fillRect(x, 12, w, h); g.globalAlpha = 1; G.text(g, `${t} = ${T.toFixed(0)} K`, x + w / 2, 12 + h / 2, C.bg, 'center', 16); }; b(16, z[0], 'T1'); b(74 + w, z[1], 'T2'); const d = Math.sign(z[0] - z[1]) * Math.min(1, Math.abs(z[0] - z[1]) / 200) * 22, m = W / 2; G.arrow(g, m - d, 12 + h / 2, m + d, 12 + h / 2, C.gold, '', 5); G.text(g, 'Q', m, 26, C.gold, 'center');
    const nar = W < 560, P = i => Array.from({ length: 101 }, (_, k) => { const t = s.t * k / 100; return [t, this.at(s, t)[i]]; }), hh = nar ? (H - h - 88) / 2 : H - h - 64, E = this.at(s, 15), mn = Math.min(E[2], E[3]) * 1.15, mx = Math.max(E[2], E[3]) * 1.15 || 1;
    const A = G.axes(g, C, { x: 44, y: h + 28, w: nar ? W - 60 : W / 2 - 66, h: hh, x0: 0, x1: 15, y0: Math.min(s.a, s.b) - 40, y1: Math.max(s.a, s.b) + 40, xl: 't', yl: 'T (K)' }), B = G.axes(g, C, { x: nar ? 44 : W / 2 + 46, y: nar ? h + 62 + hh : h + 28, w: nar ? W - 60 : W / 2 - 62, h: hh, x0: 0, x1: 15, y0: mn || -1, y1: mx, xl: 't', yl: 'ΔS (J/K)' });
    A.pts(P(0), C.red, 3); A.pts(P(1), C.blue, 3); B.pts([[0, 0], [15, 0]], C.mut, 1.5); B.pts(P(2), C.red, 3); B.pts(P(3), C.blue, 3); B.pts(P(4), C.gold, 4);
  },
  read(s) { const z = this.at(s, s.t); return [[T('$T_f$ المتوقعة'), s.f.toFixed(1) + ' K'], ['$\\Delta S_1$', z[2].toFixed(1) + ' J/K'], ['$\\Delta S_2$', z[3].toFixed(1) + ' J/K'], ['$S_c=\\Delta S_1+\\Delta S_2\\ge0$', Math.max(0, z[4]).toFixed(1) + ' J/K'], [T('الحرارة المنتقلة'), (s.c * (s.a - z[0]) / 1000).toFixed(1) + ' kJ']]; }
});

SIMS.t6 = () => ({ rm: 1.4,
  key: [['red', T('استقبال حرارة من الساخن')], ['blue', T('تبادل حرارة مع البارد')], ['gold', T('المساحة = العمل في الدورة')]],
  p: [{ k: 'c', l: T('الآلة'), o: [T('محرك كارنو'), T('محرك أوتو (بنزين)'), T('مبرّد كارنو')], v: 0 }, { k: 'h', l: T('الحرارة العليا $T_c$'), a: 350, b: 1500, s: 10, v: 600, u: 'K' }, { k: 'f', l: T('الحرارة الدنيا $T_f$'), a: 200, b: 340, s: 5, v: 300, u: 'K' }, { k: 'a', l: T('نسبة الانضغاط (أوتو) أو نسبة التمدد'), a: 1.5, b: 12, s: .5, v: 3 }],
  // 1 mol غاز ثنائي الذرة. كل حالة [V, T] بوحدة V1=1
  init(s) { const y = 1.4; let v; s.bad = 0;
    if (s.c === 1) { const T2 = s.f * Math.pow(s.a, y - 1); s.bad = T2 >= s.h; v = [[s.a, s.f], [1, T2], [1, s.h], [s.a, s.h * Math.pow(s.a, 1 - y)]]; s.ty = 'svsv'; s.Q = [0, 2.5 * RG * (s.h - T2), 0, 2.5 * RG * (s.f - v[3][1])]; s.cl = [0, 1, 0, 2]; }
    else { const k = Math.pow(s.h / s.f, 1 / (y - 1)); v = [[1, s.h], [s.a, s.h], [s.a * k, s.f], [k, s.f]]; s.ty = 'tsts'; s.Q = [RG * s.h * Math.log(s.a), 0, -RG * s.f * Math.log(s.a), 0]; s.cl = [1, 0, 2, 0]; }
    s.v = v; s.z = 0; s.pt = Array.from({ length: 161 }, (_, i) => this.at(s, i / 40)); },
  at(s, z) { const i = Math.min(3, z | 0), q = z - i, a = s.v[i], b = s.v[(i + 1) % 4], ty = s.ty[i]; let V, T; if (ty === 'v') { V = a[0]; T = a[1] + (b[1] - a[1]) * q; } else { V = a[0] * Math.pow(b[0] / a[0], q); T = ty === 't' ? a[1] : a[1] * Math.pow(V / a[0], -.4); } return [V, T, T / V, 2.5 * RG * Math.log(T / s.v[0][1]) + RG * Math.log(V / s.v[0][0]), i]; },
  step(s, dt) { s.z = (s.z + (s.c === 2 ? -1 : 1) * dt * .55 + 4) % 4; },
  draw(g, W, H, s, C) {
    if (s.bad) { G.text(g, T('T₂ > Tc: ارفع Tc أو اخفض نسبة الانضغاط'), W / 2, H / 2, C.red, 'center', 15); return; }
    const nar = W < 560, e = this.at(s, s.z), Vm = Math.max(...s.v.map(v => v[0])), Pm = Math.max(...s.pt.map(p => p[2])), S = s.pt.map(p => p[3]), S0 = Math.min(...S), S1 = Math.max(...S), Tm = Math.max(...s.v.map(v => v[1])), lg = s.c !== 1 && Vm > 14, col = [C.mut, C.red, C.blue], hh = nar ? (H - 156) / 2 : H - 124;
    const fx = v => lg ? Math.log10(v) : v, fy = p => lg ? Math.log10(p / Pm * 1000) : p / Pm;
    const A = G.axes(g, C, { x: 40, y: 14, w: nar ? W - 56 : W / 2 - 60, h: hh, x0: 0, x1: fx(Vm) * 1.08, y0: 0, y1: lg ? 3.2 : 1.1, xl: lg ? 'log V' : 'V / Vmin', yl: lg ? 'log P' : 'P / Pmax' }), B = G.axes(g, C, { x: nar ? 40 : W / 2 + 40, y: nar ? hh + 50 : 14, w: nar ? W - 56 : W / 2 - 56, h: hh, x0: S0 - (S1 - S0) * .15, x1: S1 + (S1 - S0) * .15, y0: 0, y1: Tm * 1.15, xl: 'S − S₁ (J/K)', yl: 'T (K)' });
    [[A, p => [fx(p[0]), fy(p[2])]], [B, p => [p[3], p[1]]]].forEach(([X, f]) => { X.clip(() => { g.beginPath(); s.pt.forEach(p => { const q = f(p); g.lineTo(X.X(q[0]), X.Y(q[1])); }); g.fillStyle = C.gold; g.globalAlpha = .28; g.fill(); g.globalAlpha = 1; }); for (let i = 0; i < 4; i++) X.pts(s.pt.slice(i * 40, i * 40 + 41).map(f), col[s.cl[i]], 3.5); s.v.forEach((v, i) => { const q = f(this.at(s, i)); G.text(g, String(i + 1), X.X(q[0]) + 9, X.Y(q[1]) - 9, C.ink, 'center', 13); }); const q = f(e); G.dot(g, X.X(q[0]), X.Y(q[1]), 8, C.ink); });
    piston(g, C, 40, H - 72, W - 110, 56, .12 + .86 * fx(e[0]) / (fx(Vm) || 1), (e[1] - s.f * .8) / Tm, e[2] / Pm);
  },
  read(s) { if (s.bad) return [['', '—']]; const q = s.Q[s.c === 1 ? 1 : 0], f = s.Q[s.c === 1 ? 3 : 2], w = q + f, k = x => (x / 1000).toFixed(2) + ' kJ'; return s.c === 2 ? [[T('$Q_f$ المسحوبة من البارد'), k(-f)], [T('$W$ المستقبَل'), k(w)], [T('$Q_c$ إلى الساخن'), k(-q)], [T('الفعالية $e=\\frac{T_f}{T_c-T_f}$'), (-f / w).toFixed(2)]] : [['$Q_c$', k(q)], ['$Q_f$', k(f)], [T('$W$ الناتج'), k(w)], [T('المردود $\\eta$'), (w / q * 100).toFixed(1) + ' %'], [T('مردود كارنو بين $T_f$ و $T_c$'), ((1 - s.f / s.h) * 100).toFixed(1) + ' %']]; }
});

SIMS.t7 = () => ({
  p: [{ k: 'c', l: T('الدالة الترموديناميكية'), o: [T('الطاقة الداخلية U'), T('الأنثالبي H'), T('الطاقة الحرة F'), T('الأنثالبي الحر G')], v: 2, live: 1 }],
  I: [{ e: 'U', d: 'U=Q+W', df: 'dU=T\\,dS-P\\,dV', a: ['T=\\left(\\frac{\\partial U}{\\partial S}\\right)_V', '-P=\\left(\\frac{\\partial U}{\\partial V}\\right)_S'], m: '\\left(\\frac{\\partial T}{\\partial V}\\right)_S=-\\left(\\frac{\\partial P}{\\partial S}\\right)_V', n: ['S', 'V'], u: T('تتناقص نحو التوازن عندما يثبت $S$ و $V$. في تحوّل ثابت الحجم $\\Delta U=Q_v$.') }, { e: 'H', df: 'dH=T\\,dS+V\\,dP', a: ['T=\\left(\\frac{\\partial H}{\\partial S}\\right)_P', 'V=\\left(\\frac{\\partial H}{\\partial P}\\right)_S'], m: '\\left(\\frac{\\partial T}{\\partial P}\\right)_S=\\left(\\frac{\\partial V}{\\partial S}\\right)_P', n: ['S', 'P'], u: T('مناسبة للتحولات عند ضغط ثابت: $\\Delta H=Q_p$.') }, { e: 'F', df: 'dF=-S\\,dT-P\\,dV', a: ['-S=\\left(\\frac{\\partial F}{\\partial T}\\right)_V', '-P=\\left(\\frac{\\partial F}{\\partial V}\\right)_T'], m: '\\left(\\frac{\\partial S}{\\partial V}\\right)_T=\\left(\\frac{\\partial P}{\\partial T}\\right)_V', n: ['T', 'V'], u: T('عند حرارة ثابتة، أقصى عمل يمكن استخراجه هو $-\\Delta F$. تبلغ $F$ قيمتها الدنيا عند التوازن إذا ثبت $T$ و $V$.') }, { e: 'G', df: 'dG=-S\\,dT+V\\,dP', a: ['-S=\\left(\\frac{\\partial G}{\\partial T}\\right)_P', 'V=\\left(\\frac{\\partial G}{\\partial P}\\right)_T'], m: '-\\left(\\frac{\\partial S}{\\partial P}\\right)_T=\\left(\\frac{\\partial V}{\\partial T}\\right)_P', n: ['T', 'P'], u: T('تبلغ $G$ قيمتها الدنيا عند التوازن إذا ثبت $T$ و $P$، ولذلك تحكم تغيرات الحالة والتفاعلات الكيميائية.') }],
  // المربع: V F T / U G / S H P
  xy(W, H) { const a = Math.min(W, H) * .36, x = W / 2, y = H / 2; return { V: [x - a, y - a], F: [x, y - a], T: [x + a, y - a], U: [x - a, y], G: [x + a, y], S: [x - a, y + a], H: [x, y + a], P: [x + a, y + a] }; },
  drag(s, x, y, W, H, t) { if (t !== 'pointerdown') return 1; const q = this.xy(W, H); let b = 1e9; ['U', 'H', 'F', 'G'].forEach((k, i) => { const d = Math.hypot(x - q[k][0], y - q[k][1]); if (d < b) { b = d; s.c = i; } }); return 1; },
  draw(g, W, H, s, C) {
    const q = this.xy(W, H), I = this.I[s.c]; G.path(g, [q.V, q.T, q.P, q.S, q.V], C.mut, 3); const op = { S: 'T', V: 'P', T: 'S', P: 'V' };
    const ar = (a, b) => { const A = q[a], B = q[b], on = I.n.includes(a) || I.n.includes(b), d = Math.hypot(B[0] - A[0], B[1] - A[1]), u = [(B[0] - A[0]) / d, (B[1] - A[1]) / d]; G.arrow(g, A[0] + u[0] * 30, A[1] + u[1] * 30, B[0] - u[0] * 30, B[1] - u[1] * 30, on ? C.gold : C.line, '', 3); }; ar('S', 'T'); ar('P', 'V');
    for (const k in q) { const f = 'UHFG'.includes(k), sel = k === I.e, n = I.n.includes(k); G.dot(g, ...q[k], f ? 27 : 23, sel ? C.red : n ? C.blue : C.soft); G.text(g, k, ...q[k], sel || n ? C.bg : C.ink, 'center', f ? 22 : 19, 700); }
  },
  read(s) { const I = this.I[s.c]; return [['$$' + I.df + '$$'], ['$$' + I.a.join('\\qquad ') + '$$'], [T('علاقة ماكسويل: $$') + I.m + '$$'], [I.u]]; }
});

SIMS.t8 = () => ({ rm: 1.4,
  key: [['red', T('درجة الحرارة')], ['blue', T('سائل')], ['gold', T('هضبة تغيّر الحالة')]],
  p: [{ k: 'm', l: T('كتلة الماء $m$'), a: .1, b: 2, s: .1, v: .5, u: 'kg' }, { k: 'w', l: T('قدرة التسخين'), a: .5, b: 5, s: .1, v: 2, u: 'kW' }, { k: 'p', l: T('الضغط $P$'), a: .1, b: 10, s: .1, v: 1, u: 'bar' }],
  // L ثابتة تقريبا في علاقة كلابيرون
  Tb: p => 1 / (1 / 373.15 - 8.314 / (2.257e6 * .018) * Math.log(p / 1.013)) - 273.15,
  init(s) { s.b = this.Tb(s.p); const m = s.m, E = [m * 2.09 * 20, m * 334, m * 4.18 * s.b, m * 2257, m * 2 * 40]; s.E = E; s.C = E.reduce((a, e) => (a.push(a.at(-1) + e), a), [0]); s.q = 0; s.sp = s.C[5] / 14; },
  at(s, q) { let i = 0; while (i < 4 && q > s.C[i + 1]) i++; const f = Math.min(1, (q - s.C[i]) / s.E[i]); return { i, f, T: [-20 + 20 * f, 0, s.b * f, s.b, s.b + 40 * f][i] }; },
  step(s, dt) { s.q += s.sp * dt; if (s.q > s.C[5] * 1.08) s.q = 0; },
  draw(g, W, H, s, C) {
    const nar = W < 560, q = Math.min(s.q, s.C[5]), z = this.at(s, q), k = 60 * s.w, pts = [[0, -20], [s.C[1], 0], [s.C[2], 0], [s.C[3], s.b], [s.C[4], s.b], [s.C[5], s.b + 40]].map(p => [p[0] / k, p[1]]), hh = nar ? (H - 176) / 2 : H - 150;
    const A = G.axes(g, C, { x: 42, y: 14, w: nar ? W - 58 : W * .56 - 56, h: hh, x0: 0, x1: s.C[5] / k, y0: -30, y1: s.b + 50, xl: 't (min)', yl: 'θ (°C)' }); A.pts(pts, C.mut, 1.5, [5, 5]); A.pts([...pts.filter(p => p[0] < q / k), [q / k, z.T]], C.red, 3.5); [[1, 2], [3, 4]].forEach(([a, b]) => { if (q > s.C[a]) A.pts([pts[a], [Math.min(pts[b][0], q / k), pts[a][1]]], C.gold, 6); }); G.dot(g, A.X(q / k), A.Y(z.T), 8, C.ink);
    const B = G.axes(g, C, { x: nar ? 42 : W * .56 + 40, y: nar ? hh + 48 : 14, w: nar ? W - 58 : W * .44 - 56, h: hh, x0: -20, x1: 220, y0: -1, y1: 1.1, xl: 'θ (°C)', yl: 'log P (bar)' }); B.pts([[0, -1], [0, 1.1]], C.blue, 3); B.pts(Array.from({ length: 60 }, (_, i) => { const l = -1 + i * 2.1 / 59; return [this.Tb(10 ** l), l]; }), C.red, 3); G.text(g, 'S', B.X(-10), B.Y(.6), C.ink, 'center'); G.text(g, 'L', B.X(50), B.Y(.5), C.ink, 'center'); G.text(g, 'V', B.X(160), B.Y(-.5), C.ink, 'center'); const y = Math.log10(s.p); B.pts([[-20, y], [220, y]], C.mut, 1.5, [4, 4]); G.dot(g, B.X(z.T), B.Y(y), 8, C.ink);
    const x0 = 42, w = W - 66, y0 = H - 96, h = 80, fr = [[1, 0, 0], [1 - z.f, z.f, 0], [0, 1, 0], [0, 1 - z.f, z.f], [0, 0, 1]][z.i]; let x = x0; [[fr[0], C.line, T('جليد')], [fr[1], C.blue, T('سائل')], [fr[2], C.soft, T('بخار')]].forEach(([f, c, t]) => { g.fillStyle = c; g.fillRect(x, y0 + 30, w * f, 34); if (f > .12) G.text(g, `${(f * 100).toFixed(0)}% ${t}`, x + w * f / 2, y0 + 47, c === C.blue ? C.bg : C.ink, 'center', 13); x += w * f; }); g.strokeStyle = C.ink; g.lineWidth = 2; g.strokeRect(x0, y0 + 30, w, 34);
  },
  read(s) { const z = this.at(s, Math.min(s.q, s.C[5])); return [[T('الطور'), [T('صلب'), T('انصهار'), T('سائل'), T('تبخّر'), T('بخار')][z.i]], [T('درجة الحرارة'), z.T.toFixed(1) + ' °C'], [T('درجة الغليان عند $P$'), s.b.toFixed(1) + ' °C'], [T('الطاقة المستهلكة'), (Math.min(s.q, s.C[5])).toFixed(0) + ' kJ'], [T('الزمن'), (Math.min(s.q, s.C[5]) / s.w / 60).toFixed(1) + ' min']]; }
});
