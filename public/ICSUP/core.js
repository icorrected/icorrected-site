// نواة التطبيق: تسجيل الوحدات، كتابة الرياضيات، أدوات الرسم
const PACK = { ar: [], fr: [] };
const SIMS = {};
const MODULE = m => PACK.ar.push(m), MODULE_FR = m => PACK.fr.push(m);

// اللغة الحالية، و T يعطي النص بها (الترجمة في content/fr/ui.js)
let LANG = 'ar';
try { LANG = localStorage.getItem('ic-sup-lang') === 'fr' ? 'fr' : 'ar'; } catch { }
const T = s => LANG === 'fr' ? UI_FR[s] ?? s : s;

// $...$ داخل السطر، $$...$$ معادلة، $$!...$$ معادلة أساسية مبرزة
const tex = (s, d) => katex.renderToString(s, { displayMode: d, throwOnError: false, strict: false });
const M = s => s
  .replace(/\$\$(!?)([\s\S]+?)\$\$/g, (_, k, x) => `<div class="eq${k ? ' key' : ''}" tabindex="0">${tex(x, true)}</div>`)
  .replace(/\$([^$]+?)\$(\s?(?:[A-Z]{1,2}|[A-Za-z]{1,4}|k[WJ]h?)(?:\/[A-Za-z0-9]+)*(?:\s(?:SI))?(?![A-Za-z\u0621-\u06ff'’]))?/g, (_, x, u) => u ? `<bdi>${tex(x, false)}${u}</bdi>` : tex(x, false)); // العدد ووحدته كتلة واحدة

// وحدة مكتوبة باللغتين معًا: «العربية ¦ الفرنسية» داخل كل نص. انظر content/algebre.js
const BI = make => ['ar', 'fr'].forEach((l, i) => {
  const E = (s, ...v) => `$$${String.raw(s, ...v)}$$`, _ = (s, ...v) => { const p = String.raw(s, ...v).split('¦'); return (p[i] ?? p[0]).trim(); }, li = (t, a) => `<${t}>${a.map(x => `<li>${x}</li>`).join('')}</${t}>`;
  PACK[l].push(make({ _, P: (s, ...v) => `<p>${_(s, ...v)}</p>`, K: (s, ...v) => `$$!${String.raw(s, ...v)}$$`, E, U: (...a) => li('ul', a), O: (...a) => li('ol', a) }));
});
const TT = s => { const p = s.split(' ¦ '); return LANG === 'fr' ? p[1] ?? p[0] : p[0]; };

// أعداد عشوائية وتقريب للتمارين
const R = (a, b, st = 1) => +(a + st * Math.floor(Math.random() * ((b - a) / st + 1.0001))).toFixed(6);
const N = (x, n = 3) => { if (x === 0) return '0'; const a = Math.abs(x); if (!isFinite(x)) return '∞'; if (a >= 1e5 || a < 1e-3) { const e = Math.floor(Math.log10(a)); return (x / 10 ** e).toFixed(Math.max(0, n - 1)) + '×10^' + e; } return String(+x.toPrecision(Math.max(n, Math.ceil(Math.log10(a + 1))))); };
// النص نفسه بصيغة LaTeX
const L = (x, n = 3) => N(x, n).replace(/×10\^(-?\d+)/, '\\times10^{$1}');

// رسوم SVG للشرح
const V = {
  svg: (w, h, b) => `<svg viewBox="0 0 ${w} ${h}" role="img" style="color:var(--ink)">${b}</svg>`,
  t: (x, y, s, c = 'currentColor', a = 'middle', z = 16) => `<text x="${x}" y="${y}" fill="${c}" font-size="${z}" text-anchor="${a}" font-family="'Readex Pro',Tahoma,sans-serif">${s}</text>`,
  l: (x, y, X, Y, c = 'currentColor', w = 2, d = '') => `<line x1="${x}" y1="${y}" x2="${X}" y2="${Y}" stroke="${c}" stroke-width="${w}" stroke-dasharray="${d}" stroke-linecap="round"/>`,
  a(x, y, X, Y, c = 'currentColor', s = '', dx = 12, dy = -8) { const k = Math.atan2(Y - y, X - x), p = q => `${X - 12 * Math.cos(k + q)},${Y - 12 * Math.sin(k + q)}`; return V.l(x, y, X - 6 * Math.cos(k), Y - 6 * Math.sin(k), c, 3) + `<polygon points="${X},${Y} ${p(.42)} ${p(-.42)}" fill="${c}"/>` + (s ? V.t(X + dx, Y + dy, s, c, 'middle', 18) : ''); },
  c: (x, y, r, f = 'currentColor', s = 'none') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${s}" stroke-width="2"/>`,
  p: (d, c = 'currentColor', f = 'none', w = 2.5, ds = '') => `<path d="${d}" stroke="${c}" fill="${f}" stroke-width="${w}" stroke-dasharray="${ds}" stroke-linejoin="round"/>`,
  f: (fn, a, b, X, Y, n = 80) => Array.from({ length: n + 1 }, (_, i) => { const x = a + (b - a) * i / n; return (i ? 'L' : 'M') + X(x).toFixed(1) + ' ' + Y(fn(x)).toFixed(1); }).join('')
};

// أدوات الرسم على canvas
const G = {
  line(g, x, y, X, Y, c, w = 2, d = []) { g.save(); g.strokeStyle = c; g.lineWidth = w; g.setLineDash(d); g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); g.restore(); },
  arrow(g, x, y, X, Y, c, s, w = 3) { const l = Math.hypot(X - x, Y - y); if (l < 3) return; const k = Math.atan2(Y - y, X - x), h = Math.min(13, l * .6); G.line(g, x, y, X - h * .7 * Math.cos(k), Y - h * .7 * Math.sin(k), c, w); g.fillStyle = c; g.beginPath(); g.moveTo(X, Y); g.lineTo(X - h * Math.cos(k + .42), Y - h * Math.sin(k + .42)); g.lineTo(X - h * Math.cos(k - .42), Y - h * Math.sin(k - .42)); g.fill(); if (s) G.text(g, s, X + 13 * Math.cos(k), Y + 13 * Math.sin(k), c, 'center'); },
  text(g, s, x, y, c, al = 'left', z = 14, b = 600) { g.fillStyle = c; g.font = `${b} ${z}px 'Readex Pro',Tahoma,sans-serif`; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(s, x, y); },
  dot(g, x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); },
  path(g, pts, c, w = 2.5, d = []) { if (pts.length < 2) return; g.save(); g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'round'; g.setLineDash(d); g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); g.restore(); },
  // معلم بياني داخل المستطيل x,y,w,h
  axes(g, C, { x, y, w, h, x0, x1, y0, y1, xl = '', yl = '' }) {
    const X = v => x + (v - x0) / (x1 - x0) * w, Y = v => y + h - (v - y0) / (y1 - y0) * h;
    const tick = (a, b) => { const s = (b - a) / 4, p = 10 ** Math.floor(Math.log10(s)), q = [1, 2, 5, 10].find(k => k * p >= s) * p, o = []; for (let v = Math.ceil(a / q) * q; v <= b + 1e-9; v += q) o.push(+v.toPrecision(6)); return o; };
    tick(x0, x1).forEach(v => { G.line(g, X(v), y, X(v), y + h, C.line, 1); G.text(g, String(v), X(v), y + h + 12, C.mut, 'center', 12, 400); });
    tick(y0, y1).forEach(v => { G.line(g, x, Y(v), x + w, Y(v), C.line, 1); G.text(g, String(v), x - 6, Y(v), C.mut, 'right', 12, 400); });
    G.line(g, x, y, x, y + h, C.ink, 1.5); G.line(g, x, y + h, x + w, y + h, C.ink, 1.5);
    G.text(g, xl, x + w, y + h - 11, C.ink, 'right', 13); G.text(g, yl, x + 7, y + 5, C.ink, 'left', 13);
    const clip = f => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); f(); g.restore(); };
    return { X, Y, clip, fn: (f, c, wd = 2.5, d = [], a = x0, b = x1) => clip(() => G.path(g, Array.from({ length: 161 }, (_, i) => { const u = a + (b - a) * i / 160; return [X(u), Y(f(u))]; }).filter(p => isFinite(p[1])), c, wd, d)), pts: (p, c, wd = 2.5, d = []) => clip(() => G.path(g, p.map(q => [X(q[0]), Y(q[1])]), c, wd, d)) };
  },
  spring(g, x, y, X, c, n = 11) { const p = [[x, y], [x + 10, y]], l = X - x - 20; for (let i = 0; i < n; i++) p.push([x + 10 + l * (i + .5) / n, y + (i % 2 ? 9 : -9)]); p.push([X - 10, y], [X, y]); G.path(g, p, c, 2.5); }
};
