// محاكاة الجبر. النصوص: TT('العربية ¦ الفرنسية')
{
const W1 = Math.PI / 180, gcd = (a, b) => b ? gcd(b, a % b) : Math.abs(a);
// معلم متعامد وحدته متساوية، مركزه وسط الرسم
const plane = (g, W, H, C, n) => { const k = Math.min(W, H) / n, q = p => [W / 2 + p[0] * k, H / 2 - p[1] * k]; for (let i = -Math.ceil(W / 2 / k); i <= W / 2 / k; i++) G.line(g, W / 2 + i * k, 0, W / 2 + i * k, H, C.line, i ? .7 : 1.8); for (let i = -Math.ceil(H / 2 / k); i <= H / 2 / k; i++) G.line(g, 0, H / 2 + i * k, W, H / 2 + i * k, C.line, i ? .7 : 1.8); return { k, q }; };
const at = (x, y, W, H, n) => { const k = Math.min(W, H) / n; return [(x - W / 2) / k, (H / 2 - y) / k]; };
const arr = (g, q, a, b, c, s, w = 4) => G.arrow(g, ...q(a), ...q(b), c, s, w);
const poly = (g, pts, c, o = .2) => { g.beginPath(); pts.forEach(p => g.lineTo(...p)); g.closePath(); g.fillStyle = c; g.globalAlpha = o; g.fill(); g.globalAlpha = 1; };
const far = (q, v) => { const n = Math.hypot(...v) || 1, f = 40 / n; return [...q([-v[0] * f, -v[1] * f]), ...q([v[0] * f, v[1] * f])]; };
const nb = x => String(+x.toFixed(2));

SIMS.a1 = () => {
  const X = [['A∩B', (a, b) => a && b], ['A∪B', (a, b) => a || b], ['A∖B', (a, b) => a && !b], ['A Δ B', (a, b) => a !== b], ['∁(A∪B)', (a, b) => !(a || b)], ['∁A ∩ ∁B', (a, b) => !a && !b], ['A∪(B∩C)', (a, b, c) => a || (b && c)], ['(A∪B)∩(A∪C)', (a, b, c) => (a || b) && (a || c)], ['(A∪B)∩C', (a, b, c) => (a || b) && c], ['∁(A∩B)', (a, b) => !(a && b)], ['∁A ∪ ∁B', (a, b) => !a || !b]], o = X.map(x => '\u2066' + x[0] + '\u2069'); // عزل الاتجاه داخل القائمة
  const same = s => Array.from({ length: 8 }, (_, i) => [i & 1, i & 2, i & 4].map(Boolean)).every(v => X[s.u][1](...v) === X[s.v][1](...v));
  return {
    p: [{ k: 'u', l: TT('العبارة الأولى ¦ Première expression'), o, v: 4, live: 1 }, { k: 'v', l: TT('العبارة الثانية ¦ Seconde expression'), o, v: 5, live: 1 }], r: .55, rm: 1.5,
    draw(g, W, H, s, C) {
      const two = W >= 560, w = two ? W / 2 : W, h = two ? H : H / 2, z = Math.min(w, h * 1.05);
      [s.u, s.v].forEach((e, i) => {
        const ox = two ? i * w : 0, oy = two ? 0 : i * h, cx = ox + w / 2, cy = oy + h / 2 + 12, r = z * .235, K = [[cx - r * .62, cy - r * .42], [cx + r * .62, cy - r * .42], [cx, cy + r * .62]], bx = [cx - z * .46, cy - z * .4, z * .92, z * .78].map(Math.round), f = X[e][1], col = i ? C.gold : C.acc, st = 1;
        g.fillStyle = col; g.globalAlpha = .55;
        for (let y = bx[1]; y < bx[1] + bx[3]; y += st) { let x0 = null; for (let x = bx[0]; x <= bx[0] + bx[2]; x += st) { const on = x < bx[0] + bx[2] - st && f(...K.map(c => (x - c[0]) ** 2 + (y - c[1]) ** 2 < r * r)); if (on && x0 === null) x0 = x; if (!on && x0 !== null) { g.fillRect(x0, y, x - x0, st); x0 = null; } } }
        g.globalAlpha = 1; g.strokeStyle = C.mut; g.lineWidth = 1.5; g.strokeRect(...bx); g.strokeStyle = C.ink; g.lineWidth = 2; K.forEach(c => { g.beginPath(); g.arc(...c, r, 0, 7); g.stroke(); });
        G.text(g, 'A', K[0][0] - r * .55, K[0][1] - r * .5, C.ink, 'center', 17); G.text(g, 'B', K[1][0] + r * .55, K[1][1] - r * .5, C.ink, 'center', 17); G.text(g, 'C', K[2][0], K[2][1] + r * .68, C.ink, 'center', 17); G.text(g, X[e][0], cx, bx[1] - 14, C.ink, 'center', 17);
      });
    },
    read: s => [[same(s) ? TT('<b>المجموعتان متساويتان</b> مهما كانت $A$ و $B$ و $C$. ¦ <b>Les deux ensembles sont égaux</b>, quels que soient $A$, $B$ et $C$.') : TT('<b>المجموعتان مختلفتان</b> عمومًا: توجد منطقة ملوّنة في رسم دون الآخر. ¦ <b>Les deux ensembles sont différents</b> en général : une zone est colorée sur un dessin et pas sur l’autre.')]]
  };
};

SIMS.a2 = () => ({
  p: [{ k: 'n', l: TT('عناصر $E$: $n$ ¦ Éléments de $E$ : $n$'), a: 1, b: 8, s: 1, v: 5, live: 1 }, { k: 'm', l: TT('عناصر $F$: $m$ ¦ Éléments de $F$ : $m$'), a: 1, b: 8, s: 1, v: 5, live: 1 }, { k: 'a', l: '$a$', a: 0, b: 7, s: 1, v: 2, live: 1 }, { k: 'b', l: '$b$', a: 0, b: 7, s: 1, v: 1, live: 1 }], rm: 1.05,
  im: s => { const c = Array(s.m).fill(0); for (let i = 0; i < s.n; i++) c[(s.a * i + s.b) % s.m]++; return c; },
  draw(g, W, H, s, C) {
    const c = this.im(s), x1 = W * .22, x2 = W * .78, y = (i, n) => H / 2 + 10 + (i - (n - 1) / 2) * Math.min(H * .105, 52), rx = Math.min(W * .13, 70);
    [[x1, 'E'], [x2, 'F']].forEach(([x, t]) => { g.beginPath(); g.ellipse(x, H / 2 + 10, rx, H * .43, 0, 0, 7); g.fillStyle = C.soft; g.fill(); g.strokeStyle = C.mut; g.lineWidth = 1.5; g.stroke(); G.text(g, t, x + (t === 'E' ? -1 : 1) * rx * 1.1, 18, C.ink, 'center', 18); });
    for (let i = 0; i < s.n; i++) { const j = (s.a * i + s.b) % s.m; G.arrow(g, x1 + 12, y(i, s.n), x2 - 13, y(j, s.m), c[j] > 1 ? C.red : C.acc, '', 2.2); }
    for (let i = 0; i < s.n; i++) { G.dot(g, x1, y(i, s.n), 7, C.ink); G.text(g, String(i), x1 - 20, y(i, s.n), C.ink, 'center', 15); }
    for (let j = 0; j < s.m; j++) { const k = c[j] > 1 ? C.red : c[j] ? C.acc : C.mut; if (c[j]) G.dot(g, x2, y(j, s.m), 7, k); else { g.strokeStyle = k; g.lineWidth = 2; g.beginPath(); g.arc(x2, y(j, s.m), 6, 0, 7); g.stroke(); } G.text(g, String(j), x2 + 20, y(j, s.m), k, 'center', 15); }
  },
  read(s) { const c = this.im(s), i = c.every(x => x < 2), j = c.every(x => x), y = TT('نعم ¦ oui'), n = TT('لا ¦ non'); return [[TT('تباين؟ ¦ Injective ?'), i ? y : n], [TT('شمول؟ ¦ Surjective ?'), j ? y : n], [TT('تقابل؟ ¦ Bijective ?'), i && j ? y : n], [TT('عناصر الصورة ¦ Éléments de l’image'), c.filter(x => x).length + ' / ' + s.m]]; }
});

SIMS.a3 = () => ({
  key: [['blue', '$z_1$'], ['red', '$z_2$'], ['gold', TT('الجداء أو الجذور ¦ Produit ou racines')]],
  p: [{ k: 'c', l: TT('العملية ¦ Opération'), o: [TT('الجداء ¦ Produit') + ' z₁z₂', TT('الجذور النونية لـ ¦ Racines n-ièmes de') + ' z₁'], v: 0, live: 1 }, { k: 'r', l: '$|z_1|$', a: .2, b: 3, s: .1, v: 1.5, live: 1 }, { k: 'h', l: '$\\arg z_1$', a: 0, b: 360, s: 1, v: 40, u: '°', live: 1 }, { k: 'q', l: '$|z_2|$', a: .2, b: 3, s: .1, v: 1.4, live: 1 }, { k: 'k', l: '$\\arg z_2$', a: 0, b: 360, s: 1, v: 65, u: '°', live: 1 }, { k: 'n', l: '$n$', a: 2, b: 9, s: 1, v: 3, live: 1 }],
  w: s => s.c ? 6.6 : 7 + Math.max(0, s.r * s.q - 3.2) * 2.05, e: (r, h) => [r * Math.cos(h * W1), r * Math.sin(h * W1)],
  drag(s, x, y, W, H, t) { const p = at(x, y, W, H, this.w(s)), d = (r, h) => { const e = this.e(r, h); return Math.hypot(p[0] - e[0], p[1] - e[1]); }; if (t === 'pointerdown') this.f = s.c || d(s.r, s.h) < d(s.q, s.k) ? 'rh' : 'qk'; const f = this.f; s[f[0]] = Math.min(3, Math.max(.2, +Math.hypot(...p).toFixed(1))); s[f[1]] = Math.round((Math.atan2(p[1], p[0]) / W1 + 360) % 360); return 1; },
  draw(g, W, H, s, C) {
    const { k, q } = plane(g, W, H, C, this.w(s)), O = [0, 0], z = this.e(s.r, s.h); G.text(g, 'Re', W - 14, H / 2 - 12, C.mut, 'right'); G.text(g, 'Im', W / 2 + 10, 14, C.mut);
    g.setLineDash([5, 5]); g.strokeStyle = C.mut; g.lineWidth = 1.5; g.beginPath(); g.arc(W / 2, H / 2, k, 0, 7); g.stroke(); g.setLineDash([]);
    if (s.c) { const R = s.r ** (1 / s.n), v = Array.from({ length: s.n }, (_, i) => this.e(R, (s.h + 360 * i) / s.n)); poly(g, v.map(q), C.gold, .22); G.path(g, [...v, v[0]].map(q), C.gold, 2); v.forEach((p, i) => { G.dot(g, ...q(p), 7, C.gold); const t = this.e(R + .34, (s.h + 360 * i) / s.n); G.text(g, String(i), ...q(t), C.ink, 'center', 15); }); }
    else { arr(g, q, O, this.e(s.r * s.q, s.h + s.k), C.gold, 'z₁z₂', 5); arr(g, q, O, this.e(s.q, s.k), C.red, 'z₂'); }
    arr(g, q, O, z, C.blue, 'z₁');
  },
  read(s) { const f = z => nb(z[0]) + (z[1] < -.005 ? ' − ' : ' + ') + nb(Math.abs(z[1])) + 'i', z = this.e(s.r, s.h); return s.c ? [['$z_1$', f(z)], [TT('معيار كل جذر ¦ Module de chaque racine'), nb(s.r ** (1 / s.n))], [TT('الزاوية بين جذرين متتاليين ¦ Angle entre deux racines'), nb(360 / s.n) + '°'], [TT('الجذر رقم 0 ¦ Racine n° 0'), f(this.e(s.r ** (1 / s.n), s.h / s.n))]] : [['$z_1$', f(z)], ['$z_2$', f(this.e(s.q, s.k))], ['$z_1z_2$', f(this.e(s.r * s.q, s.h + s.k))], ['$|z_1z_2|$', nb(s.r * s.q)], ['$\\arg(z_1z_2)$', (s.h + s.k) % 360 + '°']]; }
});

SIMS.a4 = () => ({
  p: [{ k: 'a', l: '$a$', a: 1, b: 120, s: 1, v: 84, live: 1 }, { k: 'b', l: '$b$', a: 1, b: 120, s: 1, v: 66, live: 1 }], r: .62, rm: .9,
  e(s) { let [a, b] = [Math.max(s.a, s.b), Math.min(s.a, s.b)], u = [1, 0], v = [0, 1]; const o = []; while (b) { const q = a / b | 0; o.push([a, b, q, a % b]); [u, v] = [v, [u[0] - q * v[0], u[1] - q * v[1]]]; [a, b] = [b, a % b]; } return { o, d: a, u: s.a >= s.b ? u : [u[1], u[0]] }; },
  draw(g, W, H, s, C) {
    const { o } = this.e(s), a = o[0][0], b = o[0][1], k = Math.min((W - 24) / a, (H - 24) / b), c = [C.blue, C.red, C.gold, C.acc, C.mut]; let x = (W - a * k) / 2, y = (H - b * k) / 2, w = a, h = b;
    o.forEach(([, m, q], i) => { for (let j = 0; j < q; j++) { g.fillStyle = c[i % 5]; g.globalAlpha = .32; g.fillRect(x, y, m * k, m * k); g.globalAlpha = 1; g.strokeStyle = c[i % 5]; g.lineWidth = 1.5; g.strokeRect(x, y, m * k, m * k); if (m * k > 24) G.text(g, String(m), x + m * k / 2, y + m * k / 2, C.ink, 'center', 15); if (w >= h) { x += m * k; w -= m; } else { y += m * k; h -= m; } } });
  },
  read(s) { const { o, d, u } = this.e(s), S = x => x < 0 ? `(${x})` : x; return [['$\\mathrm{pgcd}(a,b)$', d], ['$\\mathrm{ppcm}(a,b)$', s.a * s.b / d], [TT('عدد القسمات ¦ Nombre de divisions'), o.length], [`$$${o.map(([a, b, q, r]) => `${a}=${q}\\times${b}+${r}`).reduce((t, x, i) => t + (i ? i % 2 ? '\\qquad ' : '\\\\ ' : '') + x, '\\begin{gathered}')}\\end{gathered}$$`], [`${TT('بيزو: ¦ Bézout :')} $${s.a}\\times${S(u[0])}+${s.b}\\times${S(u[1])}=${d}$`]]; }
});

SIMS.a5 = () => ({
  p: [{ k: 'c', l: TT('القانون ¦ Loi'), o: [TT('الجمع: نضيف g ¦ Addition : on ajoute g'), TT('الضرب: نضرب في g ¦ Produit : on multiplie par g')], v: 0 }, { k: 'n', l: '$n$', a: 2, b: 24, s: 1, v: 12 }, { k: 'g', l: '$g$', a: 1, b: 23, s: 1, v: 8 }],
  fix(s) { s.g = Math.min(s.g, s.n - 1); s.g = Math.max(1, s.g); },
  orb(s) { const o = [s.c ? 1 % s.n : 0]; for (;;) { const x = s.c ? o.at(-1) * s.g % s.n : (o.at(-1) + s.g) % s.n; if (o.includes(x)) return { o, back: x }; o.push(x); } },
  init(s) { s.t = 0; }, step(s, dt) { s.t += dt * 1.6; if (s.t > this.orb(s).o.length + 1.5) s.t = 0; }, rm: 1,
  draw(g, W, H, s, C) {
    const { o, back } = this.orb(s), r = Math.min(W, H) * .39, P = i => { const a = 2 * Math.PI * i / s.n - Math.PI / 2; return [W / 2 + r * Math.cos(a), H / 2 + r * Math.sin(a), a]; }, seq = [...o, back], full = s.t === 0 ? o.length : s.t;
    g.strokeStyle = C.line; g.lineWidth = 2; g.beginPath(); g.arc(W / 2, H / 2, r, 0, 7); g.stroke();
    for (let i = 0; i < o.length && i < full; i++) { const a = P(seq[i]), b = P(seq[i + 1]), f = Math.min(1, full - i); if (seq[i] === seq[i + 1]) { g.strokeStyle = C.acc; g.lineWidth = 2.5; g.beginPath(); g.arc(W / 2 + r * .86 * Math.cos(a[2]), H / 2 + r * .86 * Math.sin(a[2]), r * .13, 0, 7 * f); g.stroke(); } else G.arrow(g, a[0], a[1], a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, C.acc, '', 2.5); }
    for (let i = 0; i < s.n; i++) { const p = P(i), on = o.indexOf(i), v = on >= 0 && on <= full; G.dot(g, p[0], p[1], 8, v ? C.acc : C.line); G.text(g, String(i), W / 2 + (r + 22) * Math.cos(p[2]), H / 2 + (r + 22) * Math.sin(p[2]), on >= 0 ? C.ink : C.mut, 'center', 14, on >= 0 ? 700 : 400); }
  },
  read(s) {
    const { o, back } = this.orb(s), inv = gcd(s.g, s.n) === 1; let f = 0; for (let i = 1; i <= s.n; i++) f += gcd(i, s.n) === 1;
    if (s.c && !inv) return [['$\\mathrm{pgcd}(g,n)$', gcd(s.g, s.n)], [TT('$\\bar g$ غير قابل للقلب بترديد $n$، فلا يعود المسار إلى 1: لا نتكلم عن زمرة هنا. ¦ $\\bar g$ n’est pas inversible modulo $n$ : le trajet ne revient pas à 1, et on ne peut pas parler de groupe ici.')]];
    return [[TT('رتبة $\\bar g$ ¦ Ordre de $\\bar g$'), o.length], [TT('عدد عناصر الزمرة ¦ Éléments du groupe'), s.c ? f : s.n], [TT('مولّد؟ ¦ Générateur ?'), o.length === (s.c ? f : s.n) ? TT('نعم ¦ oui') : TT('لا ¦ non')], [`${TT('العناصر المولّدة: ¦ Éléments engendrés :')} $\\{${[...o].sort((a, b) => a - b).join(',')}\\}$`]];
  }
});

SIMS.a6 = () => ({
  p: [{ k: 'a', l: TT('الجذر $a$ ¦ Racine $a$'), a: -3, b: 3, s: .1, v: -1, live: 1 }, { k: 'm', l: TT('رتبته $m$ ¦ Son ordre $m$'), a: 1, b: 4, s: 1, v: 2, live: 1 }, { k: 'b', l: TT('الجذر $b$ ¦ Racine $b$'), a: -3, b: 3, s: .1, v: 1.5, live: 1 }, { k: 'k', l: TT('رتبته $k$ ¦ Son ordre $k$'), a: 1, b: 3, s: 1, v: 1, live: 1 }], rm: 1,
  f: (s, x) => (x - s.a) ** s.m * (x - s.b) ** s.k,
  co(s) { let c = [1]; for (const [r, n] of [[s.a, s.m], [s.b, s.k]]) for (let i = 0; i < n; i++) { const d = Array(c.length + 1).fill(0); c.forEach((v, j) => { d[j] += v; d[j + 1] -= r * v; }); c = d; } return c; },
  draw(g, W, H, s, C) {
    const lo = Math.min(s.a, s.b) - 1.2, hi = Math.max(s.a, s.b) + 1.2; let M = 1.5; if (Math.abs(s.a - s.b) > .05) for (let i = 1; i < 60; i++) M = Math.max(M, 1.5 * Math.abs(this.f(s, s.a + (s.b - s.a) * i / 60)));
    const A = G.axes(g, C, { x: 46, y: 16, w: W - 66, h: H - 48, x0: lo, x1: hi, y0: -M, y1: M, xl: 'x', yl: 'P(x)' }); G.line(g, A.X(lo), A.Y(0), A.X(hi), A.Y(0), C.ink, 1.6);
    A.fn(x => this.f(s, x), C.acc, 3.5); const one = Math.abs(s.a - s.b) < .05; [[s.a, one ? s.m + s.k : s.m, one ? 'a = b' : 'a'], ...(one ? [] : [[s.b, s.k, 'b']])].forEach(([x, n, t]) => { const c = n % 2 ? C.blue : C.red; G.dot(g, A.X(x), A.Y(0), 7, c); G.text(g, t, A.X(x), A.Y(0) + 20, c, 'center', 15); });
  },
  read(s) { const c = this.co(s), n = c.length - 1, one = Math.abs(s.a - s.b) < .05, w = m => m % 2 ? TT('يعبر المحور ¦ traverse l’axe') : TT('يلمس دون عبور ¦ touche sans traverser'); let t = ''; c.forEach((v, i) => { v = +v.toFixed(2); if (!v) return; const d = n - i, a = Math.abs(v); t += (t ? v < 0 ? '-' : '+' : v < 0 ? '-' : '') + (a === 1 && d ? '' : a) + (d ? 'X' + (d > 1 ? `^{${d}}` : '') : ''); }); return [...(one ? [[TT('عند $a=b$ ¦ En $a=b$'), w(s.m + s.k)]] : [[TT('عند $a$ ¦ En $a$'), w(s.m)], [TT('عند $b$ ¦ En $b$'), w(s.k)]]), [TT('الدرجة ¦ Degré'), n], [TT('مجموع الجذور مع رتبها ¦ Somme des racines avec ordres'), nb(s.m * s.a + s.k * s.b)], [`$$P=${t}$$`]]; }
});

SIMS.a7 = () => ({
  key: [['blue', '$\\lambda u$'], ['red', '$\\mu v$'], ['gold', '$w=\\lambda u+\\mu v$']],
  p: [{ k: 'a', l: TT('اتجاه $u$ ¦ Direction de $u$'), a: 0, b: 360, s: 1, v: 15, u: '°', live: 1 }, { k: 'b', l: TT('اتجاه $v$ ¦ Direction de $v$'), a: 0, b: 360, s: 1, v: 80, u: '°', live: 1 }, { k: 'l', l: '$\\lambda$', a: -4, b: 4, s: .1, v: 1.5, live: 1 }, { k: 'm', l: '$\\mu$', a: -4, b: 4, s: .1, v: 1, live: 1 }],
  uv: s => [[1.2 * Math.cos(s.a * W1), 1.2 * Math.sin(s.a * W1)], [.9 * Math.cos(s.b * W1), .9 * Math.sin(s.b * W1)]],
  det(s) { const [u, v] = this.uv(s); return u[0] * v[1] - u[1] * v[0]; },
  drag(s, x, y, W, H) { const p = at(x, y, W, H, 8), [u, v] = this.uv(s), d = this.det(s), c = z => +Math.min(4, Math.max(-4, z)).toFixed(1); if (Math.abs(d) < 1e-9) { s.l = c((p[0] * u[0] + p[1] * u[1]) / 1.44); s.m = 0; } else { s.l = c((p[0] * v[1] - p[1] * v[0]) / d); s.m = c((u[0] * p[1] - u[1] * p[0]) / d); } return 1; },
  draw(g, W, H, s, C) {
    const { q } = plane(g, W, H, C, 8), [u, v] = this.uv(s), f = (l, m) => [l * u[0] + m * v[0], l * u[1] + m * v[1]], O = [0, 0], w = f(s.l, s.m), U = f(s.l, 0), dep = Math.abs(this.det(s)) < 1e-9;
    if (dep) G.line(g, ...far(q, u), C.gold, 9); g.globalAlpha = .5; for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) { const p = q(f(i, j)); if (p[0] > 0 && p[0] < W && p[1] > 0 && p[1] < H) G.dot(g, ...p, 2.6, C.acc); } g.globalAlpha = 1;
    if (!dep) { poly(g, [O, U, w, f(0, s.m)].map(q), C.gold, .16); G.line(g, ...q(f(0, s.m)), ...q(w), C.mut, 1.5, [5, 5]); }
    arr(g, q, O, w, C.gold, 'w', 5); arr(g, q, O, U, C.blue, '', 4); arr(g, q, U, w, C.red, '', 4); arr(g, q, O, u, C.blue, 'u', 2); arr(g, q, O, v, C.red, 'v', 2);
  },
  read(s) { const d = this.det(s), z = Math.abs(d) < 1e-9, [u, v] = this.uv(s); return [['$\\lambda$', nb(s.l)], ['$\\mu$', nb(s.m)], ['$w$', `(${nb(s.l * u[0] + s.m * v[0])}, ${nb(s.l * u[1] + s.m * v[1])})`], ['$\\dim\\mathrm{Vect}(u,v)$', z ? 1 : 2], [z ? TT('الأسرة <b>مقيدة</b>: لا نصل إلا إلى نقط المستقيم. ¦ La famille est <b>liée</b> : on n’atteint que les points de la droite.') : TT('الأسرة <b>حرة</b>، فهي أساس للمستوى: كل $w$ له زوج $(\\lambda,\\mu)$ وحيد. ¦ La famille est <b>libre</b>, c’est donc une base du plan : chaque $w$ a un unique couple $(\\lambda,\\mu)$.')]]; }
});

SIMS.a8 = () => ({
  key: [['blue', '$f(e_1)$'], ['red', '$f(e_2)$'], ['gold', TT('صورة مربع الوحدة ¦ Image du carré unité')]],
  p: [{ k: 'a', l: TT('$a$: أفقية $f(e_1)$ ¦ $a$ : abscisse de $f(e_1)$'), a: -2, b: 2, s: .25, v: 1 }, { k: 'c', l: TT('$c$: رأسية $f(e_1)$ ¦ $c$ : ordonnée de $f(e_1)$'), a: -2, b: 2, s: .25, v: .5 }, { k: 'b', l: TT('$b$: أفقية $f(e_2)$ ¦ $b$ : abscisse de $f(e_2)$'), a: -2, b: 2, s: .25, v: -.5 }, { k: 'd', l: TT('$d$: رأسية $f(e_2)$ ¦ $d$ : ordonnée de $f(e_2)$'), a: -2, b: 2, s: .25, v: 1.5 }],
  init(s) { s.t = 0; }, step(s, dt) { s.t = Math.min(1, s.t + dt * .55); },
  draw(g, W, H, s, C) {
    const { q } = plane(g, W, H, C, 7), t = s.t ? s.t * s.t * (3 - 2 * s.t) : 1, m = (x, y) => x + (y - x) * t, A = [m(1, s.a), m(0, s.b), m(0, s.c), m(1, s.d)], f = (x, y) => [A[0] * x + A[1] * y, A[2] * x + A[3] * y], n = 9, zero = !s.a && !s.b && !s.c && !s.d;
    g.globalAlpha = .55; for (let i = -n; i <= n; i++) { G.line(g, ...q(f(i, -n)), ...q(f(i, n)), C.acc, i ? 1 : 2); G.line(g, ...q(f(-n, i)), ...q(f(n, i)), C.acc, i ? 1 : 2); } g.globalAlpha = 1;
    if (s.a * s.d === s.b * s.c && !zero) G.line(g, ...far(q, s.a || s.b ? [-s.b, s.a] : [-s.d, s.c]), C.ink, 2.5, [8, 7]);
    poly(g, [f(0, 0), f(1, 0), f(1, 1), f(0, 1)].map(q), C.gold, .45); arr(g, q, [0, 0], f(1, 0), C.blue, 'e₁'); arr(g, q, [0, 0], f(0, 1), C.red, 'e₂');
  },
  read(s) { const d = s.a * s.d - s.b * s.c, r = d ? 2 : s.a || s.b || s.c || s.d ? 1 : 0; return [[`$A=\\begin{pmatrix}${s.a}&${s.b}\\\\${s.c}&${s.d}\\end{pmatrix}$`, ''], [TT('المحدد: مساحة المربع بعد التحويل ¦ Déterminant : aire du carré transformé'), nb(d)], [TT('الرتبة ¦ Rang'), r], [TT('بعد النواة ¦ Dimension du noyau'), 2 - r], [r === 2 ? TT('$f$ تقابل: لا شيء يُسحق غير 0. ¦ $f$ est bijective : seul 0 est écrasé sur 0.') : r ? TT('الخط الأسود المتقطع هو $\\ker f$. كل نقطة منه تذهب إلى 0. ¦ La droite noire en pointillés est $\\ker f$ : tous ses points vont sur 0.') : TT('التطبيق المنعدم: النواة هي المستوى كله. ¦ Application nulle : le noyau est le plan entier.')]]; }
});

SIMS.a9 = () => {
  const F = (n, d = 1) => { const k = gcd(n, d) || 1, s = d < 0 ? -1 : 1; return [s * n / k, s * d / k]; }, mul = (x, y) => F(x[0] * y[0], x[1] * y[1]), sub = (x, y) => F(x[0] * y[1] - y[0] * x[1], x[1] * y[1]), S = x => (x[0] < 0 ? '−' : '') + Math.abs(x[0]) + (x[1] > 1 ? '/' + x[1] : ''), T1 = x => (x[0] < 0 ? '-' : '') + (x[1] > 1 ? `\\tfrac{${Math.abs(x[0])}}{${x[1]}}` : Math.abs(x[0]));
  const Y = [[[1, 1, 1, 6], [2, -1, 1, 3], [1, 2, -1, 2]], [[1, 1, 1, 2], [1, -1, 2, 1], [2, 0, 3, 5]], [[1, 1, 1, 2], [1, -1, 2, 1], [2, 0, 3, 3]], [[0, 1, 1, 5], [1, 0, 1, 4], [1, 1, 0, 3]]];
  // كل المراحل حتى الشكل المختزل
  const run = Y0 => { let M = Y0.map(r => r.map(x => F(x))), r = 0; const st = [{ M, op: '', p: null, l: [] }], add = (op, p, l) => st.push({ M: M = M.map(x => [...x]), op, p, l });
    const pv = []; for (let c = 0; c < 3 && r < 3; c++) { const i = [0, 1, 2].find(i => i >= r && M[i][c][0]); if (i === undefined) continue; if (i !== r) { M = [...M]; [M[i], M[r]] = [M[r], M[i]]; add(`L${r + 1} ↔ L${i + 1}`, [r, c], [r, i]); } for (let k = r + 1; k < 3; k++) if (M[k][c][0]) { const f = F(M[k][c][0] * M[r][c][1], M[k][c][1] * M[r][c][0]), n = f[0] < 0; M = [...M]; M[k] = M[k].map((x, j) => sub(x, mul(f, M[r][j]))); const a = S([Math.abs(f[0]), f[1]]); add(`L${k + 1} ← L${k + 1} ${n ? '+' : '−'} ${a === '1' ? '' : a + ' '}L${r + 1}`, [r, c], [k]); } pv.push([r, c]); r++; }
    const bad = M.some(x => !x[0][0] && !x[1][0] && !x[2][0] && x[3][0]);
    if (!bad) for (const [i, c] of pv.reverse()) { if (M[i][c][0] !== M[i][c][1]) { const v = M[i][c], f = F(v[1], v[0]); M = [...M]; M[i] = M[i].map(x => mul(x, f)); add(`L${i + 1} ← ${f[1] > 1 || f[0] < 0 ? `(${S(f)})` : S(f)} L${i + 1}`, [i, c], [i]); } for (let k = i - 1; k >= 0; k--) if (M[k][c][0]) { const f = M[k][c], n = f[0] < 0; M = [...M]; M[k] = M[k].map((x, j) => sub(x, mul(f, M[i][j]))); const a = S([Math.abs(f[0]), f[1]]); add(`L${k + 1} ← L${k + 1} ${n ? '+' : '−'} ${a === '1' ? '' : a + ' '}L${i + 1}`, [i, c], [k]); } }
    return { st, bad, rg: pv.length, M }; };
  const all = Y.map(run);
  return {
    p: [{ k: 'c', l: TT('النظم ¦ Système'), o: [TT('حل وحيد ¦ Solution unique'), TT('بلا حل ¦ Sans solution'), TT('ما لا نهاية من الحلول ¦ Infinité de solutions'), TT('محور أول منعدم ¦ Premier pivot nul')], v: 0 }, { k: 'k', l: TT('الخطوة ¦ Étape'), a: 0, b: 12, s: 1, v: 0, live: 1 }], r: .5, rm: .8,
    fix(s, p) { if (p?.k === 'c') s.k = 0; s.k = Math.min(s.k, all[s.c].st.length - 1); },
    draw(g, W, H, s, C) {
      const { st } = all[s.c], { M, op, p, l } = st[s.k], w = Math.min(W * .92, 520), x0 = (W - w) / 2, cw = w / 4.6, rh = Math.min(H * .2, 74), y0 = H * .56 - rh, X = j => x0 + cw * (j + .62) + (j === 3 ? cw * .3 : 0), z = Math.min(26, W / 17);
      G.text(g, op || TT('المصفوفة الموسّعة (A|B) ¦ Matrice augmentée (A|B)'), W / 2, H * .13, op ? C.acc : C.mut, 'center', op ? Math.min(24, W / 16) : 16);
      ['x', 'y', 'z', ''].forEach((t, j) => G.text(g, t, X(j), y0 - rh * .72, C.mut, 'center', 16, 400));
      l.forEach(i => { g.fillStyle = C.soft; g.fillRect(x0, y0 + (i - .45) * rh, w, rh * .9); });
      M.forEach((r, i) => r.forEach((v, j) => G.text(g, S(v), X(j), y0 + i * rh, v[0] ? j === 3 ? C.blue : C.ink : C.mut, 'center', z)));
      if (p) { g.strokeStyle = C.acc; g.lineWidth = 3; g.strokeRect(X(p[1]) - cw * .42, y0 + (p[0] - .4) * rh, cw * .84, rh * .8); }
      const a = y0 - rh * .5, b = y0 + rh * 2.5; G.line(g, (X(2) + X(3)) / 2, a, (X(2) + X(3)) / 2, b, C.mut, 1.5, [5, 5]); G.path(g, [[x0 + 8, a], [x0, a], [x0, b], [x0 + 8, b]], C.ink, 2.5); G.path(g, [[x0 + w - 8, a], [x0 + w, a], [x0 + w, b], [x0 + w - 8, b]], C.ink, 2.5);
    },
    read(s) { const { st, bad, rg, M } = all[s.c], v = ['x', 'y', 'z'], eq = st[s.k].M.map(r => { let t = ''; r.slice(0, 3).forEach((c, j) => { if (!c[0]) return; const a = [Math.abs(c[0]), c[1]]; t += (t ? c[0] < 0 ? '-' : '+' : c[0] < 0 ? '-' : '') + (a[0] === 1 && a[1] === 1 ? '' : T1(a)) + v[j]; }); return (t || '0') + '=' + T1(r[3]); }).join('\\\\'), end = s.k === st.length - 1;
      return [[`$$\\begin{cases}${eq}\\end{cases}$$`], [TT('الخطوة ¦ Étape'), `${s.k} / ${st.length - 1}`], [TT('رتبة $A$ ¦ Rang de $A$'), end ? rg : '…'], [TT('رتبة $(A|B)$ ¦ Rang de $(A|B)$'), end ? rg + (bad ? 1 : 0) : '…'], [!end ? TT('أكمل الخطوات لمعرفة النتيجة. ¦ Continuez jusqu’à la dernière étape pour conclure.') : bad ? TT('سطر من الشكل $0=c$ مع $c\\ne0$: <b>لا حل</b>. ¦ Une ligne $0=c$ avec $c\\ne0$ : <b>aucune solution</b>.') : rg === 3 ? `${TT('<b>حل وحيد</b>: ¦ <b>Une unique solution</b> :')} $(x,y,z)=(${M.map(r => T1(r[3])).join(',\\,')})$` : TT('$z$ حر: <b>ما لا نهاية من الحلول</b>، بوسيط واحد. ¦ $z$ est libre : <b>une infinité de solutions</b>, à un paramètre.')]]; }
  };
};

SIMS.a10 = () => ({
  key: [['blue', '$x$'], ['red', '$Ax$'], ['gold', TT('الاتجاهات الذاتية ¦ Directions propres')]],
  p: [{ k: 'h', l: TT('اتجاه $x$ ¦ Direction de $x$'), a: 0, b: 360, s: 1, v: 20, u: '°', live: 1 }, ...[['a', 2], ['b', 1], ['c', 1], ['d', 2]].map(([k, v]) => ({ k, l: `$${k}$`, a: -2, b: 2, s: .25, v, live: 1 }))],
  eig(s) { const t = s.a + s.d, d = s.a * s.d - s.b * s.c, D = t * t - 4 * d; if (D < -1e-9) return null; const r = Math.sqrt(Math.max(0, D)), v = l => { const u = Math.hypot(s.b, l - s.a) > 1e-6 ? [s.b, l - s.a] : Math.hypot(l - s.d, s.c) > 1e-6 ? [l - s.d, s.c] : null; if (!u) return null; const n = Math.hypot(...u); return [u[0] / n, u[1] / n]; }; return (r < 1e-6 ? [t / 2] : [(t + r) / 2, (t - r) / 2]).map(l => [l, v(l)]); },
  x: s => [Math.cos(s.h * W1), Math.sin(s.h * W1)], ax(s, x) { return [s.a * x[0] + s.b * x[1], s.c * x[0] + s.d * x[1]]; },
  drag(s, x, y, W, H) { const p = at(x, y, W, H, 7.6); s.h = Math.round((Math.atan2(p[1], p[0]) / W1 + 360) % 360); return 1; },
  draw(g, W, H, s, C) {
    const { q } = plane(g, W, H, C, 7.6), E = this.eig(s), x = this.x(s), y = this.ax(s, x), cir = Array.from({ length: 121 }, (_, i) => [Math.cos(i * Math.PI / 60), Math.sin(i * Math.PI / 60)]);
    if (E) E.forEach(([l, v]) => { if (v) { G.line(g, ...far(q, v), C.gold, 3, [10, 6]); const k = Math.min(3.1, W / H * 3.1), f = Math.min(k / (Math.abs(v[1]) || .01), 3.1 * W / Math.min(W, H) / (Math.abs(v[0]) || .01), 3.4), sg = v[1] < 0 ? -1 : 1, p = q([v[0] * f * sg, v[1] * f * sg]); G.text(g, 'λ = ' + nb(l), p[0] + 10, p[1] + 12, C.ink, p[0] > W - 90 ? 'right' : 'left', 14); } });
    G.path(g, cir.map(q), C.blue, 1.5, [4, 4]); G.path(g, cir.map(p => q(this.ax(s, p))), C.red, 1.5, [4, 4]); arr(g, q, [0, 0], y, C.red, 'Ax', 5); arr(g, q, [0, 0], x, C.blue, 'x', 4);
  },
  read(s) { const E = this.eig(s), x = this.x(s), y = this.ax(s, x), n = Math.hypot(...y), z = (x[0] * y[1] - x[1] * y[0]), al = n < 1e-6 || Math.abs(z / n) < .02, l = x[0] * y[0] + x[1] * y[1]; return [[`$A=\\begin{pmatrix}${s.a}&${s.b}\\\\${s.c}&${s.d}\\end{pmatrix}$`, ''], ['$\\operatorname{tr}A$', nb(s.a + s.d)], ['$\\det A$', nb(s.a * s.d - s.b * s.c)], [TT('القيم الذاتية ¦ Valeurs propres'), E ? E.map(e => nb(e[0])).join(' ; ') : TT('غير حقيقية ¦ non réelles')], [TT('الزاوية من $x$ إلى $Ax$ ¦ Angle de $x$ vers $Ax$'), n < 1e-6 ? '—' : Math.round(Math.atan2(z, l) / W1) + '°'], [al ? `<b>${TT('اصطفّا. ¦ Alignés.')}</b> $x$ ${TT('متجه ذاتي تقريبًا، مع ¦ est (à la précision près) un vecteur propre, avec')} $\\lambda\\approx${nb(l)}$` : TT('غير مصطفّين: $x$ ليس متجهًا ذاتيًا. واصل التدوير. ¦ Pas alignés : $x$ n’est pas un vecteur propre. Continuez à tourner.')]]; }
});
}
