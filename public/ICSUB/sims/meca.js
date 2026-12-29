// محاكاة ميكانيك النقطة. كل محاكاة: p المتغيرات، init، step، draw، read
SIMS.m1 = () => ({
  key: [['blue', '$\\vec A$'], ['red', '$\\vec B$'], ['gold', T('إسقاط $\\vec B$ على $\\vec A$')]],
  p: [{ k: 'A', l: T('طول $\\vec A$'), a: .5, b: 5, s: .1, v: 4, live: 1 }, { k: 'a', l: T('اتجاه $\\vec A$'), a: -180, b: 180, s: 1, v: 10, u: '°', live: 1 }, { k: 'B', l: T('طول $\\vec B$'), a: .5, b: 5, s: .1, v: 3, live: 1 }, { k: 'b', l: T('اتجاه $\\vec B$'), a: -180, b: 180, s: 1, v: 65, u: '°', live: 1 }],
  sc: (W, H) => Math.min(W, H) / 11.5,
  v: s => { const r = Math.PI / 180; return [s.A * Math.cos(s.a * r), s.A * Math.sin(s.a * r), s.B * Math.cos(s.b * r), s.B * Math.sin(s.b * r)]; },
  drag(s, x, y, W, H, t) { const k = this.sc(W, H), X = (x - W / 2) / k, Y = (H / 2 - y) / k, v = this.v(s); if (t === 'pointerdown') this.w = Math.hypot(X - v[0], Y - v[1]) < Math.hypot(X - v[2], Y - v[3]) ? 'a' : 'b'; const w = this.w; s[w.toUpperCase()] = Math.min(5, Math.max(.5, +Math.hypot(X, Y).toFixed(1))); s[w] = Math.round(Math.atan2(Y, X) * 180 / Math.PI); return 1; },
  draw(g, W, H, s, C) {
    const k = this.sc(W, H), O = [W / 2, H / 2], q = (x, y) => [O[0] + x * k, O[1] - y * k], [ax, ay, bx, by] = this.v(s);
    for (let i = -20; i <= 20; i++) { G.line(g, O[0] + i * k, 0, O[0] + i * k, H, C.line, i ? .6 : 1.6); G.line(g, 0, O[1] + i * k, W, O[1] + i * k, C.line, i ? .6 : 1.6); }
    const A = q(ax, ay), B = q(bx, by), S = q(ax + bx, ay + by), pr = (ax * bx + ay * by) / s.A ** 2, P = q(ax * pr, ay * pr);
    g.beginPath(); g.moveTo(...O); g.lineTo(...A); g.lineTo(...S); g.lineTo(...B); g.fillStyle = C.gold; g.globalAlpha = .18; g.fill(); g.globalAlpha = 1;
    G.line(g, ...A, ...S, C.mut, 1.5, [5, 5]); G.line(g, ...B, ...S, C.mut, 1.5, [5, 5]); G.line(g, ...B, ...P, C.gold, 2, [4, 4]); G.line(g, ...O, ...P, C.gold, 8);
    G.arrow(g, ...O, ...A, C.blue, 'A', 4); G.arrow(g, ...O, ...B, C.red, 'B', 4); G.arrow(g, ...O, ...S, C.mut, 'A+B', 2);
  },
  read(s) { const [ax, ay, bx, by] = this.v(s), d = ax * bx + ay * by, z = ax * by - ay * bx, t = Math.atan2(z, d) * 180 / Math.PI; return [[T('الزاوية من $\\vec A$ إلى $\\vec B$'), t.toFixed(0) + '°'], ['$\\vec A\\cdot\\vec B$', d.toFixed(2)], ['$(\\vec A\\wedge\\vec B)_z$', z.toFixed(2)], [T('مساحة متوازي الأضلاع'), Math.abs(z).toFixed(2)], ['$\\|\\vec A+\\vec B\\|$', Math.hypot(ax + bx, ay + by).toFixed(2)]]; }
});

SIMS.m2 = () => ({
  key: [['blue', T('السرعة $\\vec v$')], ['red', T('التسارع $\\vec a$')], ['gold', T('القاعدة المتحركة')]],
  p: [{ k: 'c', l: T('المسار'), o: [T('دائرة منتظمة'), T('دائرة متسارعة'), T('حلزون أرخميدس'), T('إهليلج')], v: 2 }, { k: 'b', l: T('القاعدة'), o: [T('قطبية (e_r , e_θ)'), T('فريني (T , N)')], v: 0, live: 1 }, { k: 'w', l: T('السرعة الزاوية $\\omega$'), a: .3, b: 2, s: .1, v: 1, u: 'rad/s' }],
  pos(s, t) { let r = 2, th = s.w * t; if (s.c === 1) th = s.w * t * t * .12 + .3 * t; if (s.c === 2) r = .4 + .28 * t; if (s.c === 3) return [2.6 * Math.cos(th), 1.4 * Math.sin(th)]; return [r * Math.cos(th), r * Math.sin(th)]; },
  init(s) { s.t = 0; s.tr = []; },
  step(s, dt) { s.t += dt; s.tr.push(this.pos(s, s.t)); const max = [1e9, 10, 9, 1e9][s.c]; if (s.t > max) this.init(s); if (s.tr.length > 900) s.tr.shift(); },
  k(s) { const h = 1e-3, p = this.pos(s, s.t), a = this.pos(s, s.t - h), b = this.pos(s, s.t + h), v = [(b[0] - a[0]) / 2 / h, (b[1] - a[1]) / 2 / h], c = [(a[0] + b[0] - 2 * p[0]) / h / h, (a[1] + b[1] - 2 * p[1]) / h / h], r = Math.hypot(...p), V = Math.hypot(...v), e1 = s.b ? [v[0] / V, v[1] / V] : [p[0] / r, p[1] / r], cr = v[0] * c[1] - v[1] * c[0], sg = s.b ? Math.sign(cr) || 1 : 1, e2 = [-e1[1] * sg, e1[0] * sg]; return { p, v, c, r, V, e1, e2, cr, d: (u, w) => u[0] * w[0] + u[1] * w[1] }; },
  draw(g, W, H, s, C) {
    const k = Math.min(W / 7.4, H / 6.8), q = p => [W / 2 + p[0] * k, H / 2 - p[1] * k], z = this.k(s), P = q(z.p), ar = (v, f, c, l, w) => G.arrow(g, ...P, P[0] + v[0] * f, P[1] - v[1] * f, c, l, w), m = (v, max, f) => Math.min(f, max / (Math.hypot(...v) || 1));
    G.line(g, 0, H / 2, W, H / 2, C.line, 1.5); G.line(g, W / 2, 0, W / 2, H, C.line, 1.5); G.path(g, s.tr.map(q), C.mut, 2); G.line(g, W / 2, H / 2, ...P, C.ink, 1.5, [5, 4]);
    if (s.b) { const R = z.V ** 3 / Math.abs(z.cr); if (R * k < W) { const c = q([z.p[0] + z.e2[0] * R, z.p[1] + z.e2[1] * R]); g.strokeStyle = C.gold; g.setLineDash([3, 6]); g.lineWidth = 1.5; g.beginPath(); g.arc(...c, R * k, 0, 7); g.stroke(); g.setLineDash([]); G.dot(g, ...c, 4, C.gold); } }
    ar(z.e1, 46, C.gold, s.b ? 'T' : 'er', 3); ar(z.e2, 46, C.gold, s.b ? 'N' : 'eθ', 3); ar(z.v, m(z.v, k * 2.2, k * .55), C.blue, 'v', 4); ar(z.c, m(z.c, k * 2.2, k * .4), C.red, 'a', 4); G.dot(g, ...P, 8, C.ink); G.text(g, 'O', W / 2 - 12, H / 2 + 13, C.mut);
  },
  read(s) { const z = this.k(s), f = x => (Math.abs(x) < 5e-3 ? 0 : x).toFixed(2); return s.b ? [['$v$', f(z.V) + ' m/s'], ['$a_T=\\dot v$', f(z.d(z.c, z.e1))], ['$a_N=v^2/\\rho$', f(z.d(z.c, z.e2))], [T('نصف قطر الانحناء $\\rho$'), f(z.V ** 3 / Math.abs(z.cr)) + ' m'], ['$\\|\\vec a\\|$', f(Math.hypot(...z.c)) + ' m/s²']] : [['$r$', f(z.r) + ' m'], ['$v_r=\\dot r$', f(z.d(z.v, z.e1))], ['$v_\\theta=r\\dot\\theta$', f(z.d(z.v, z.e2))], ['$a_r=\\ddot r-r\\dot\\theta^2$', f(z.d(z.c, z.e1))], ['$a_\\theta=r\\ddot\\theta+2\\dot r\\dot\\theta$', f(z.d(z.c, z.e2))]]; }
});

SIMS.m3 = () => ({
  key: [['blue', T('السرعة')], ['red', T('قوة كوريوليس')], ['gold', T('القوة الطاردة المركزية')]],
  p: [{ k: 'w', l: T('دوران القرص $\\omega$'), a: -2, b: 2, s: .1, v: 1, u: 'rad/s' }, { k: 'v', l: T('السرعة في المرجع الثابت $v_a$'), a: .2, b: 2, s: .1, v: .8, u: 'm/s' }, { k: 'a', l: T('اتجاه القذف'), a: 0, b: 360, s: 5, v: 0, u: '°' }, { k: 'd', l: T('البعد الابتدائي عن المركز'), a: 0, b: 1.5, s: .1, v: 0, u: 'm' }],
  init(s) { s.t = 0; s.A = []; s.B = []; s.pause = 0; },
  at(s, t) { const r = s.a * Math.PI / 180, x = s.d + s.v * Math.cos(r) * t, y = s.v * Math.sin(r) * t, c = Math.cos(s.w * t), n = Math.sin(s.w * t); return { a: [x, y], b: [x * c + y * n, -x * n + y * c] }; },
  step(s, dt) { const p = this.at(s, s.t + dt); if (Math.hypot(...p.a) > 2) { if ((s.pause += dt) > 1.6) this.init(s); return; } s.t += dt; s.A.push(p.a); s.B.push(p.b); },
  vr(s) { const h = 1e-3, p = this.at(s, s.t - h).b, q = this.at(s, s.t + h).b; return [(q[0] - p[0]) / 2 / h, (q[1] - p[1]) / 2 / h]; },
  draw(g, W, H, s, C) {
    const nar = W < 560, k = nar ? Math.min(W / 4.6, H / 9.6) : Math.min(W / 10.5, H / 5.4), cs = nar ? [[W / 2, H * .27], [W / 2, H * .77]] : [[W * .26, H * .53], [W * .74, H * .53]], P = this.at(s, s.t), v = this.vr(s);
    [T('المرجع الثابت (absolu)'), T('المرجع الدوّار (relatif)')].forEach((t, i) => {
      const [x, y] = cs[i], q = p => [x + p[0] * k, y - p[1] * k], ph = i ? 0 : s.w * s.t; G.text(g, t, x, y - 2.2 * k - 6, C.ink, 'center', 14);
      g.fillStyle = C.soft; g.strokeStyle = C.mut; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 2 * k, 0, 7); g.fill(); g.stroke();
      for (let j = 0; j < 6; j++) { const a = ph + j * Math.PI / 3; G.line(g, x, y, ...q([2 * Math.cos(a), 2 * Math.sin(a)]), j ? C.line : C.gold, j ? 1.5 : 3); }
      G.path(g, (i ? s.B : s.A).map(q), C.acc, 3); const p = q(i ? P.b : P.a), u = i ? v : [s.v * Math.cos(s.a * Math.PI / 180), s.v * Math.sin(s.a * Math.PI / 180)];
      if (i) { G.arrow(g, ...p, p[0] + s.w * s.w * P.b[0] * k * .22, p[1] - s.w * s.w * P.b[1] * k * .22, C.gold, 'Fe'); G.arrow(g, ...p, p[0] + 2 * s.w * v[1] * k * .22, p[1] + 2 * s.w * v[0] * k * .22, C.red, 'Fc'); }
      G.arrow(g, ...p, p[0] + u[0] * k * .45, p[1] - u[1] * k * .45, C.blue, 'v'); G.dot(g, ...p, 7, C.ink);
    });
  },
  read(s) { const v = this.vr(s), V = Math.hypot(...v), r = Math.hypot(...this.at(s, s.t).b); return [[T('$v_a$ (ثابتة)'), s.v.toFixed(2) + ' m/s'], ['$v_r$', V.toFixed(2) + ' m/s'], ['$v_e=\\omega r$', Math.abs(s.w * r).toFixed(2) + ' m/s'], ['$a_e=\\omega^2 r$', (s.w ** 2 * r).toFixed(2) + ' m/s²'], ['$a_c=2\\omega v_r$', Math.abs(2 * s.w * V).toFixed(2) + ' m/s²']]; }
});

SIMS.m4 = () => ({
  key: [['blue', T('مع احتكاك الهواء $-k\\vec v$')], ['mut', T('في الفراغ')]],
  p: [{ k: 'v', l: T('السرعة الابتدائية $v_0$'), a: 5, b: 40, s: 1, v: 25, u: 'm/s' }, { k: 'a', l: T('زاوية القذف $\\alpha$'), a: 5, b: 85, s: 1, v: 45, u: '°' }, { k: 'k', l: T('معامل الاحتكاك $k/m$'), a: 0, b: 1, s: .02, v: .2, u: 's⁻¹' }, { k: 'g', l: T('الجاذبية $g$'), a: 1.6, b: 25, s: .1, v: 9.8, u: 'm/s²' }],
  // حل تحليلي للحالتين
  at(s, t, k = s.k) { const r = s.a * Math.PI / 180, vx = s.v * Math.cos(r), vy = s.v * Math.sin(r); if (k < 1e-6) return [vx * t, vy * t - s.g * t * t / 2, vx, vy - s.g * t]; const e = Math.exp(-k * t), L = s.g / k; return [vx / k * (1 - e), (vy + L) / k * (1 - e) - L * t, vx * e, (vy + L) * e - L]; },
  tf(s, k) { let a = 1e-3, b = 2 * s.v / s.g + .1; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; this.at(s, m, k)[1] > 0 ? a = m : b = m; } return a; },
  init(s) { s.t = 0; s.h = 0; s.T = this.tf(s); s.T0 = this.tf(s, 0); s.X0 = this.at(s, s.T0, 0)[0]; let y = 0; for (let i = 0; i <= 200; i++) y = Math.max(y, this.at(s, s.T * i / 200)[1]); s.Y = y; },
  step(s, dt) { s.t += dt * Math.max(1, s.T0 / 5); if (s.t > s.T0 + .8 * Math.max(1, s.T0 / 5)) s.t = 0; },
  draw(g, W, H, s, C) {
    const Y0 = (s.v * Math.sin(s.a * Math.PI / 180)) ** 2 / 2 / s.g, sc = Math.max(s.X0 * 1.12 / (W - 64), Y0 * 1.2 / (H - 56)), A = G.axes(g, C, { x: 44, y: 14, w: W - 60, h: H - 48, x0: 0, x1: (W - 60) * sc, y0: 0, y1: (H - 48) * sc, xl: 'x (m)', yl: 'y (m)' }), P = (k, T) => Array.from({ length: 81 }, (_, i) => this.at(s, T * i / 80, k));
    A.pts(P(0, s.T0), C.mut, 2, [6, 5]); A.pts(P(s.k, s.T), C.blue, 3);
    const o = this.at(s, Math.min(s.t, s.T0), 0), p = this.at(s, Math.min(s.t, s.T)), x = A.X(p[0]), y = A.Y(p[1]); G.dot(g, A.X(o[0]), A.Y(o[1]), 6, C.mut); const f = 60 / s.v;
    if (s.t < s.T) { G.arrow(g, x, y, x + p[2] * f, y - p[3] * f, C.blue, 'v'); G.arrow(g, x, y, x, y + 46, C.red, 'P'); G.arrow(g, x, y, x - p[2] * s.k * f / s.g * 7, y + p[3] * s.k * f / s.g * 7, C.gold, 'f'); } G.dot(g, x, y, 8, C.ink);
  },
  read: s => { const p = SIMS.m4().at(s, Math.min(s.t, s.T)); return [[T('المدى مع الاحتكاك'), SIMS.m4().at(s, s.T)[0].toFixed(1) + ' m'], [T('المدى في الفراغ'), s.X0.toFixed(1) + ' m'], [T('أقصى ارتفاع'), s.Y.toFixed(1) + ' m'], [T('زمن الطيران'), s.T.toFixed(2) + ' s'], [T('السرعة الآن'), Math.hypot(p[2], p[3]).toFixed(1) + ' m/s'], [T('السرعة الحدية $mg/k$'), s.k ? (s.g / s.k).toFixed(1) + ' m/s' : '∞']]; }
});

SIMS.m5 = () => ({
  key: [['ink', T('الطاقة الكامنة $E_p(x)$')], ['gold', T('الطاقة الميكانيكية $E_m$')], ['blue', '$E_c$'], ['red', T('القوة $F=-dE_p/dx$')]],
  p: [{ k: 'c', l: T('شكل $E_p(x)$'), o: [T('بئر توافقية'), T('بئران (وضعا توازن)'), T('نواس'), T('رابطة جزيئية (Morse)')], v: 1 }, { k: 'E', l: T('الطاقة الميكانيكية $E_m$'), a: .1, b: 6, s: .1, v: 1.5, u: 'J' }, { k: 'f', l: T('الاحتكاك'), a: 0, b: .5, s: .02, v: 0, u: 'kg/s', live: 1 }],
  U: [x => .5 * x * x, x => .25 * (x * x - 4) ** 2 * .5, x => 2 * (1 - Math.cos(x)), x => 4 * (1 - Math.exp(-.8 * (x + 2))) ** 2],
  D(s, x) { const h = 1e-4; return (this.U[s.c](x + h) - this.U[s.c](x - h)) / 2 / h; },
  init(s) { const x0 = [0, 2, 0, -2][s.c]; s.x = x0; s.v = Math.sqrt(2 * s.E); s.lost = 0; },
  step(s, dt) { const n = 20, h = dt / n; for (let i = 0; i < n; i++) { let a = -this.D(s, s.x) - s.f * s.v; s.v += a * h / 2; s.x += s.v * h; a = -this.D(s, s.x) - s.f * s.v; s.v += a * h / 2; } if (Math.abs(s.x) > 6) this.init(s); },
  draw(g, W, H, s, C) {
    const U = this.U[s.c], u = U(s.x), k = s.v ** 2 / 2, E = u + k, bw = W < 560 ? 60 : 110, A = G.axes(g, C, { x: 36, y: 14, w: W - 56 - bw, h: H - 44, x0: -5, x1: 5, y0: 0, y1: 7, xl: 'x (m)', yl: 'E (J)' });
    A.clip(() => { g.fillStyle = C.red; g.globalAlpha = .12; for (let i = 0, a = -1; i <= 400; i++) { const out = i < 400 && U(-5 + i / 40) > E; if (out && a < 0) a = i; if (!out && a >= 0) { g.fillRect(A.X(-5 + a / 40), 0, A.X((i - a) / 40) - A.X(0), H); a = -1; } } g.globalAlpha = 1; });
    A.fn(U, C.ink, 3); A.fn(() => E, C.gold, 2.5, [7, 5]); const x = A.X(s.x), y = A.Y(u); G.line(g, x, y, x, A.Y(E), C.blue, 4); const F = -this.D(s, s.x); G.arrow(g, x, y - 10, x + Math.max(-90, Math.min(90, F * 22)), y - 10, C.red, 'F'); G.dot(g, x, y - 8, 8, C.ink);
    const bx = W - bw, w = bw / 2 - 12, b = (i, v, c, t) => { const hh = (H - 44) * v / 7; g.fillStyle = c; g.fillRect(bx + i * (w + 8), 14 + H - 44 - hh, w, hh); G.text(g, t, bx + i * (w + 8) + w / 2, H - 16, C.ink, 'center', 13); }; b(0, u, C.mut, 'Ep'); b(1, k, C.blue, 'Ec');
  },
  read(s) { const u = this.U[s.c](s.x), k = s.v ** 2 / 2, E = u + k; return [['$x$', s.x.toFixed(2) + ' m'], ['$E_p$', u.toFixed(2) + ' J'], ['$E_c$', k.toFixed(2) + ' J'], ['$E_m$', E.toFixed(2) + ' J'], [T('طبيعة الحركة'), [T('حالة مرتبطة'), E < 2 ? T('محصور في بئر واحدة') : T('يعبر الحاجز'), E < 4 ? T('تذبذب') : T('دوران كامل'), E < 4 ? T('حالة مرتبطة') : T('تفكك الرابطة')][s.c]]]; }
});

SIMS.m6 = () => ({
  key: [['blue', T('السرعة')], ['red', T('قوة الجاذبية')], ['gold', T('مساحات في أزمنة متساوية')]],
  p: [{ k: 'v', l: T('السرعة الابتدائية بوحدة السرعة الدائرية $v_c$'), a: .5, b: 1.6, s: .01, v: 1.2 }, { k: 'z', l: T('سرعة العرض'), a: .5, b: 3, s: .5, v: 1.5, live: 1 }],
  // GM=1 , r0=1
  init(s) { s.r = [1, 0]; s.u = [0, s.v]; s.t = 0; s.tr = []; s.sec = []; s.cur = []; s.n = 0; const E = s.v ** 2 / 2 - 1; s.E = E; s.L = s.v; s.e = Math.abs(s.v ** 2 - 1); s.a = E < -1e-9 ? -1 / 2 / E : Infinity; s.T = 2 * Math.PI * s.a ** 1.5; s.ds = isFinite(s.T) ? s.T / 10 : 1; },
  step(s, dt) { const n = 60, h = dt * s.z / n, ac = r => { const d = Math.hypot(...r) ** 3; return [-r[0] / d, -r[1] / d]; }; if (Math.hypot(...s.r) > 9) return this.init(s); for (let i = 0; i < n; i++) { let a = ac(s.r); s.u[0] += a[0] * h / 2; s.u[1] += a[1] * h / 2; s.r[0] += s.u[0] * h; s.r[1] += s.u[1] * h; a = ac(s.r); s.u[0] += a[0] * h / 2; s.u[1] += a[1] * h / 2; } s.t += dt * s.z; s.tr.push([...s.r]); if (s.tr.length > 1500) s.tr.shift(); const j = Math.floor(s.t / s.ds); if (j !== s.n) { if (s.cur.length > 1) s.sec.push([...s.cur, [...s.r]]); if (s.sec.length > 10) s.sec.shift(); s.cur = []; s.n = j; } s.cur.push([...s.r]); },
  draw(g, W, H, s, C) {
    const b = isFinite(s.a) ? s.a * Math.sqrt(1 - s.e ** 2) : 3.2, ap = isFinite(s.a) ? (s.v >= 1 ? s.a * (1 + s.e) : 1) : 5, pe = isFinite(s.a) ? 2 * s.a - ap : 1, k = Math.min(W / (ap + Math.max(pe, 1) + .7), H / (2 * b + .5)), right = s.v >= 1 ? 1 : 1, left = isFinite(s.a) ? 2 * s.a - 1 : 5, O = [W / 2 + (left - right) / 2 * k, H / 2], q = p => [O[0] + p[0] * k, O[1] - p[1] * k];
    [...s.sec].forEach((S, i) => { g.beginPath(); g.moveTo(...O); S.forEach(p => g.lineTo(...q(p))); g.fillStyle = C.gold; g.globalAlpha = i % 2 ? .16 : .36; g.fill(); }); g.globalAlpha = 1;
    G.path(g, s.tr.map(q), C.mut, 2); G.dot(g, ...O, 13, C.gold); const P = q(s.r), d = Math.hypot(...s.r), f = Math.min(60, 40 / d / d); G.line(g, ...O, ...P, C.line, 1.5);
    G.arrow(g, ...P, P[0] - s.r[0] / d * f, P[1] + s.r[1] / d * f, C.red, 'F'); G.arrow(g, ...P, P[0] + s.u[0] * 48, P[1] - s.u[1] * 48, C.blue, 'v'); G.dot(g, ...P, 7, C.ink);
  },
  read: s => [[T('المسار'), s.e < .005 ? T('دائرة') : s.E < -1e-3 ? T('إهليلج') : s.E < 1e-2 ? T('قطع مكافئ') : T('قطع زائد')], [T('الانحراف $e$'), s.e.toFixed(3)], ['$E_m/m$', s.E.toFixed(3)], ['$r$', Math.hypot(...s.r).toFixed(2)], ['$v$', Math.hypot(...s.u).toFixed(2)], ['$L/m=r^2\\dot\\theta$', (s.r[0] * s.u[1] - s.r[1] * s.u[0]).toFixed(3)], [T('الدور $T/T_c$'), isFinite(s.a) ? (s.a ** 1.5).toFixed(2) : '∞']]
});

SIMS.m7 = () => ({ rm: 1.3,
  key: [['blue', T('الحركة $x(t)$')], ['red', T('منحنى الرنين $X_m(\\omega)$')]],
  p: [{ k: 'k', l: T('صلابة النابض $k$'), a: 5, b: 60, s: 1, v: 20, u: 'N/m' }, { k: 'm', l: T('الكتلة $m$'), a: .5, b: 3, s: .1, v: 1, u: 'kg' }, { k: 'h', l: T('معامل الاحتكاك $h$'), a: 0, b: 15, s: .1, v: .6, u: 'kg/s' }, { k: 'F', l: T('سعة القوة المحرّضة $F_0$'), a: 0, b: 10, s: .5, v: 0, u: 'N' }, { k: 'w', l: T('نبض التحريض $\\omega$'), a: .5, b: 12, s: .1, v: 4.5, u: 'rad/s', live: 1 }],
  init(s) { s.x = s.F ? 0 : 1; s.v = 0; s.t = 0; s.ph = 0; s.tr = [[0, s.x]]; s.w0 = Math.sqrt(s.k / s.m); s.l = s.h / 2 / s.m; },
  amp: (s, w) => s.F / s.m / Math.sqrt((s.w0 ** 2 - w * w) ** 2 + (s.h / s.m * w) ** 2),
  step(s, dt) { const n = 30, h = dt / n; for (let i = 0; i < n; i++) { s.ph += s.w * h; s.v += ((-s.k * s.x - s.h * s.v + s.F * Math.cos(s.ph)) / s.m) * h; s.x += s.v * h; } s.t += dt; s.tr.push([s.t, s.x]); if (s.tr.length > 1300) s.tr.shift(); },
  draw(g, W, H, s, C) {
    const y = 48, mid = W * .5, sc = Math.min(W * .3, 170), M = Math.max(1, ...s.tr.slice(-500).map(p => Math.abs(p[1]))), px = mid + s.x / M * sc * .8; g.fillStyle = C.mut; g.fillRect(8, 14, 8, 68); G.line(g, 8, 82, W - 8, 82, C.mut, 2); G.spring(g, 16, y + 6, px - 24, C.ink); g.fillStyle = C.acc; g.fillRect(px - 24, 30, 48, 51); G.text(g, 'm', px, 56, C.bg, 'center'); G.line(g, mid, 76, mid, 90, C.gold, 3); if (s.F) { const f = Math.cos(s.ph) * 44; G.arrow(g, px, 22, px + f, 22, C.red, 'F'); }
    const nar = W < 560, t1 = Math.max(10, s.t), pw = nar || !s.F ? W - 60 : W * .56, ph = nar && s.F ? (H - 160) / 2 : H - 140, A = G.axes(g, C, { x: 42, y: 106, w: pw - 4, h: ph, x0: t1 - 10, x1: t1, y0: -M * 1.15, y1: M * 1.15, xl: 't (s)', yl: 'x (m)' });
    if (!s.F && s.l < s.w0) { A.fn(t => Math.exp(-s.l * t), C.gold, 1.5, [5, 5]); A.fn(t => -Math.exp(-s.l * t), C.gold, 1.5, [5, 5]); } A.pts(s.tr, C.blue, 3);
    if (s.F) { let mx = 0; for (let w = .5; w < 12; w += .05) mx = Math.max(mx, this.amp(s, w)); mx = Math.min(mx, s.F / s.k * 12); const B = G.axes(g, C, nar ? { x: 42, y: 142 + ph, w: W - 64, h: ph - 6, x0: 0, x1: 12, y0: 0, y1: mx * 1.1, xl: 'ω (rad/s)', yl: 'Xm (m)' } : { x: W * .56 + 48, y: 106, w: W * .44 - 64, h: ph, x0: 0, x1: 12, y0: 0, y1: mx * 1.1, xl: 'ω (rad/s)', yl: 'Xm (m)' }); B.fn(w => this.amp(s, w), C.red, 3); B.clip(() => { G.line(g, B.X(s.w0), 0, B.X(s.w0), H, C.gold, 1.5, [4, 4]); G.dot(g, B.X(s.w), B.Y(Math.min(mx * 1.08, this.amp(s, s.w))), 7, C.ink); }); }
  },
  read(s) { const d = s.l < s.w0 - 1e-3, Q = s.l ? s.w0 / 2 / s.l : Infinity; return [['$\\omega_0$', s.w0.toFixed(2) + ' rad/s'], ['$\\lambda=h/2m$', s.l.toFixed(2) + ' s⁻¹'], [T('النظام'), !s.l ? T('توافقي') : d ? T('شبه دوري') : s.l < s.w0 + 1e-3 ? T('حرج') : T('لا دوري')], [T('شبه النبض'), d ? Math.sqrt(s.w0 ** 2 - s.l ** 2).toFixed(2) + ' rad/s' : '—'], [T('معامل الجودة $Q$'), isFinite(Q) ? Q.toFixed(2) : '∞'], ...(s.F ? [[T('السعة الدائمة $X_m$'), N(this.amp(s, s.w)) + ' m']] : [])]; }
});

SIMS.m8 = () => ({
  key: [['blue', T('العربة 1')], ['red', T('العربة 2')], ['gold', T('مركز الكتلة G')]],
  p: [{ k: 'a', l: T('الكتلة $m_1$'), a: .5, b: 5, s: .5, v: 1, u: 'kg' }, { k: 'b', l: T('الكتلة $m_2$'), a: .5, b: 5, s: .5, v: 1, u: 'kg' }, { k: 'u', l: T('السرعة $v_1$'), a: 0, b: 4, s: .1, v: 2, u: 'm/s' }, { k: 'w', l: T('السرعة $v_2$'), a: -4, b: 2, s: .1, v: 0, u: 'm/s' }, { k: 'e', l: T('معامل الارتداد $e$'), a: 0, b: 1, s: .05, v: 1 }],
  init(s) { s.x = [-3, 1]; s.v = [s.u, s.w]; s.t = 0; s.hit = 0; s.G = (s.a * s.u + s.b * s.w) / (s.a + s.b); s.f = [s.G + s.e * s.b * (s.w - s.u) / (s.a + s.b), s.G + s.e * s.a * (s.u - s.w) / (s.a + s.b)]; },
  sz: m => .35 + .13 * m,
  step(s, dt) { s.t += dt; s.x[0] += s.v[0] * dt; s.x[1] += s.v[1] * dt; const g = (this.sz(s.a) + this.sz(s.b)) / 2; if (!s.hit && s.x[1] - s.x[0] <= g && s.u > s.w) { s.hit = 1; s.x[1] = s.x[0] + g; s.v = [...s.f]; } if (s.t > 9 || s.x.every(x => Math.abs(x) > 5.5)) this.init(s); },
  draw(g, W, H, s, C) {
    const k = W / 10, X = x => W / 2 + x * k, y = H * .46; G.line(g, 0, y, W, y, C.mut, 3);
    [0, 1].forEach(i => { const z = this.sz(i ? s.b : s.a), w = z * k, h = w * .75, x = X(s.x[i]); g.fillStyle = i ? C.red : C.blue; g.fillRect(x - w / 2, y - h - 7, w, h); G.dot(g, x - w * .28, y - 6, 6, C.ink); G.dot(g, x + w * .28, y - 6, 6, C.ink); G.arrow(g, x, y - h - 20, x + s.v[i] * k * .4, y - h - 20, C.ink, ''); });
    const xg = (s.a * s.x[0] + s.b * s.x[1]) / (s.a + s.b); G.line(g, X(xg), y - 34, X(xg), y + 14, C.gold, 2, [3, 3]); G.dot(g, X(xg), y + 14, 6, C.gold); G.text(g, 'G', X(xg) + 10, y + 16, C.gold);
    const bar = (yy, t, vals, tot) => { const w0 = W - 100, x0 = 50, S = w0 / 2 / (tot || 1); G.text(g, t, 8, yy + 9, C.ink); if (t === 'p') { let x = W / 2; G.line(g, x, yy - 4, x, yy + 24, C.mut, 1); vals.forEach((v, i) => { g.fillStyle = i ? C.red : C.blue; g.fillRect(Math.min(x, x + v * S), yy + i * 10, Math.abs(v * S), 9); }); G.line(g, W / 2 + (vals[0] + vals[1]) * S, yy - 5, W / 2 + (vals[0] + vals[1]) * S, yy + 25, C.gold, 4); } else { let x = x0; vals.forEach((v, i) => { g.fillStyle = [C.blue, C.red, C.line][i]; g.fillRect(x, yy, v * 2 * S, 18); x += v * 2 * S; }); } };
    const E0 = (s.a * s.u ** 2 + s.b * s.w ** 2) / 2, e = [s.a * s.v[0] ** 2 / 2, s.b * s.v[1] ** 2 / 2]; bar(H * .64, 'p', [s.a * s.v[0], s.b * s.v[1]], Math.max(s.a * s.u, s.b * Math.abs(s.w), Math.abs(s.a * s.f[0]), Math.abs(s.b * s.f[1])) * 1.1); bar(H * .82, 'Ec', [...e, Math.max(0, E0 - e[0] - e[1])], E0);
  },
  read(s) { const E0 = (s.a * s.u ** 2 + s.b * s.w ** 2) / 2, E = (s.a * s.v[0] ** 2 + s.b * s.v[1] ** 2) / 2; return [[T("$v_1'$ بعد التصادم"), s.f[0].toFixed(2) + ' m/s'], [T("$v_2'$ بعد التصادم"), s.f[1].toFixed(2) + ' m/s'], [T('كمية الحركة الكلية'), (s.a * s.v[0] + s.b * s.v[1]).toFixed(2) + ' kg·m/s'], ['$v_G$', s.G.toFixed(2) + ' m/s'], [T('$E_c$ الآن'), E.toFixed(2) + ' J'], [T('$E_c$ الضائعة'), Math.max(0, E0 - E).toFixed(2) + ' J']]; }
});
