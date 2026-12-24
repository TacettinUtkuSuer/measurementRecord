// Bağımlılıksız 3B şaft: canvas 2D üzerinde boyacı algoritması. Sapmalar abartılır; ölçülen x'ler dolu bant, araları soluk tahmindir.
import { fitEccentricity } from './calc.js';

const NA = 48, rad = g => g * Math.PI / 180;
export const LIGHT = { bg: '#ffffff', ink: '#191919', ink2: '#5d6166', mid: '#9aa3ad', empty: '#d5dae0', lo: [204, 227, 253], hi: [14, 61, 126], axis: '#f47230' };
export const DARK = { bg: '#191919', ink: '#efefef', ink2: '#a3a3a3', mid: '#77808a', empty: '#3a3f45', lo: [35, 62, 97], hi: [157, 200, 247], axis: '#e76624' };

/** Başlangıç okumalarından (yoksa bölge ortalarından) açıya bağlı sapma fonksiyonu, µm. */
export function profileOf(a) {
  let pts = a.pts, fit = a.fit, measured = !!fit;
  if (!fit) { pts = a.sectors.filter(s => s.M != null).map(s => ({ ang: (s.a0 + s.a1) / 2, v: (s.m + s.M) / 2 })).sort((p, q) => p.ang - q.ang); fit = a.cov >= 360 ? fitEccentricity(pts) : null; }
  if (!fit) return { f: () => 0, center: null, measured: false };
  const base = g => fit.a * Math.cos(rad(g)) + fit.b * Math.sin(rad(g)), res = pts.map(p => ({ ang: p.ang, r: p.v - fit.a0 - base(p.ang) }));
  const f = g => { let i = res.findIndex(p => p.ang > g); const q = i < 0 ? { ...res[0], ang: res[0].ang + 360 } : res[i], p = i <= 0 ? (i < 0 ? res.at(-1) : { ...res.at(-1), ang: res.at(-1).ang - 360 }) : res[i - 1]; const t = (g - p.ang) / (q.ang - p.ang || 1); return base(g) + p.r + (q.r - p.r) * t; };
  return { f, center: measured ? [fit.a, fit.b] : null, measured };
}

/** even: ölçülen x'leri gerçek mesafe yerine eşit aralıkla dizer. */
export function buildScene(p, an, even = false) {
  const diam = p.diam ?? {}, x0 = an[0].x, x1 = an.at(-1).x, L = x1 - x0 || 20;
  const known = an.filter(a => diam[a.x] > 0), near = x => known.reduce((b, a) => !b || Math.abs(a.x - x) < Math.abs(b.x - x) ? a : b, null);
  const secs = an.map(a => { const n = near(a.x), pr = profileOf(a); return { a, x: a.x, r: n ? diam[n.x] / 2 : L * 0.16, dev: Array.from({ length: NA }, (_, i) => pr.f(i * 360 / NA)), center: pr.center, measured: pr.measured }; });
  const rMax = Math.max(...secs.map(s => s.r)), rMin = Math.min(...secs.map(s => s.r)), len = Math.min(Math.max(even ? rMax * 1.6 * (an.length - 1) : L, rMax * 2.5), rMax * 11), kx = len / L, n1 = an.length - 1;
  const all = an.flatMap(a => a.sectors.map(s => s.meanR)), amp = Math.max(0, ...secs.flatMap(s => s.dev.map(Math.abs)));
  return { secs, len, squeezed: !even && known.length > 0 && Math.abs(kx - 1) > 0.01, sx: even && n1 ? x => (an.findIndex(a => a.x === x) / n1 - .5) * len : x => (x - (x0 + x1) / 2) * kx, rMax, w: len * 0.022, lo: Math.min(...all), hi: Math.max(...all), hasDiam: known.length > 0,
    auto: amp > 0 ? rMin * 0.3 / (amp / 1000) : 0, noDir: secs.filter(s => !s.measured).map(s => s.x) };
}

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
/** Sahneyi çizer; dokunma için ekrandaki ölçülmüş yüzleri (önden arkaya) döner. */
export function draw(ctx, W, H, sc, view, T) {
  const { yaw, pitch, zoom, ex } = view, k = sc.auto * ex / 1000, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const R = sc.rMax * 1.45, S = zoom * Math.min(W * 0.9 / (sc.len * Math.abs(cy) + 2 * R * Math.abs(sy) + sc.w * 4), H * 0.98 / (2 * R + sc.len * Math.abs(sy * sp)));
  const pr = (x, y, z) => { const X = x * cy + z * sy, Z = -x * sy + z * cy; return [W / 2 + X * S, H / 2 - (y * cp - Z * sp) * S, y * sp + Z * cp]; };
  const ringAt = (x, r, dev) => dev.map((d, i) => { const g = rad(i * 360 / NA), q = r + d * k; return pr(x, q * Math.cos(g), q * Math.sin(g)); });
  const strips = [], faces = [];
  sc.secs.forEach((s, i) => {
    const x = sc.sx(s.x); strips.push([ringAt(x - sc.w, s.r, s.dev), ringAt(x + sc.w, s.r, s.dev), s]);
    const n = sc.secs[i + 1]; if (!n) return;
    const a = x + sc.w, b = sc.sx(n.x) - sc.w; if (b <= a) return;
    const at = (t, r) => ringAt(a + (b - a) * t, r, s.dev.map((d, j) => d + (n.dev[j] - d) * t));
    const rings = [at(0, s.r), at(.25, s.r), at(.5, s.r), ...(s.r !== n.r ? [at(.5, n.r)] : []), at(.75, n.r), at(1, n.r)];
    for (let j = 1; j < rings.length; j++) strips.push([rings[j - 1], rings[j], null]);
  });
  for (const [A, B, s] of strips) for (let i = 0; i < NA; i++) {
    const j = (i + 1) % NA, q = [A[i], B[i], B[j], A[j]], z = (q[0][2] + q[1][2] + q[2][2] + q[3][2]) / 4, g = (i + .5) * 360 / NA;
    const sec = s && s.a.sectors.filter(v => v.a0 <= g && g < v.a1).sort((u, v) => v.n - u.n)[0];
    // yüzey ışığı: normal yönü ≈ radyal
    const c = rad(g), nz = Math.cos(c) * sp + Math.sin(c) * cy * cp, lit = .72 + .28 * Math.max(0, nz * .6 + Math.cos(c) * .5);
    faces.push({ q, z, s, sec, lit });
  }
  faces.sort((a, b) => a.z - b.z);
  ctx.fillStyle = T.bg; ctx.fillRect(0, 0, W, H); ctx.lineJoin = 'round';
  for (const f of faces) {
    ctx.beginPath(); f.q.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath();
    if (f.sec) { const c = mix(T.lo, T.hi, sc.hi > sc.lo ? (f.sec.meanR - sc.lo) / (sc.hi - sc.lo) : .4).map(v => Math.round(v * f.lit)); ctx.globalAlpha = 1; ctx.fillStyle = ctx.strokeStyle = `rgb(${c})`; ctx.lineWidth = .7; ctx.fill(); ctx.stroke(); }
    else { ctx.globalAlpha = f.s ? .85 : .1 + .22 * (f.lit - .72) / .28; ctx.fillStyle = f.s ? T.empty : T.mid; ctx.fill(); }
  }
  ctx.globalAlpha = 1;
  const u = Math.max(1, W / 700), font = `${Math.round(12 * u)}px system-ui,sans-serif`; ctx.font = font; ctx.lineCap = 'round';
  const line = (pts, c, w, dash = []) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.setLineDash(dash); ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); ctx.setLineDash([]); };
  const text = (t, x, y, c = T.ink, al = 'center') => { ctx.textAlign = al; ctx.textBaseline = 'middle'; ctx.lineWidth = 3 * u; ctx.strokeStyle = T.bg; ctx.strokeText(t, x, y); ctx.fillStyle = c; ctx.fillText(t, x, y); };
  const E = sc.len / 2 + sc.w * 3; line([pr(-E, 0, 0), pr(E, 0, 0)], T.ink2, 1.3 * u, [6 * u, 4 * u]);
  // 0° işareti
  const zero = sc.secs.map(s => pr(sc.sx(s.x), s.r + s.dev[0] * k, 0)); line(zero, T.ink, 1.5 * u);
  const f0 = pr(sc.sx(sc.secs[0].x) - sc.w * 2, sc.secs[0].r + sc.secs[0].dev[0] * k, 0); text('0°', f0[0] - 4 * u, f0[1], T.ink, 'right');
  const cs = sc.secs.filter(s => s.center).map(s => pr(sc.sx(s.x), s.center[0] * k, s.center[1] * k)); if (cs.length > 1) line(cs, T.axis, 2.5 * u);
  for (const c of cs) { ctx.beginPath(); ctx.arc(c[0], c[1], 4.5 * u, 0, 7); ctx.fillStyle = T.axis; ctx.fill(); ctx.strokeStyle = T.bg; ctx.lineWidth = 1.5 * u; ctx.stroke(); }
  let lastX = -1e9; sc.secs.forEach(s => { const q = ringAt(sc.sx(s.x), s.r, s.dev), b = q.reduce((m, p) => p[1] > m[1] ? p : m), t = String(s.x).replace('.', ','); if (Math.abs(b[0] - lastX) < 30 * u) return; lastX = b[0]; text((s === sc.secs[0] ? 'x=' : '') + t, b[0], b[1] + 12 * u); });
  return faces.filter(f => f.s).reverse();
}
export const HOME = { yaw: -0.55, pitch: 0.42, zoom: 1, ex: 1 };

/** Etkileşimli görünüm: sürükle = döndür, iki parmak = yakınlaştır, dokun = değer. onPick(face|null, clientX, clientY) */
export function mount(cv, sc, view, onPick) {
  const dark = matchMedia('(prefers-color-scheme:dark)'), ctx = cv.getContext('2d'), ptr = new Map(); let hits = [], raf = 0, moved = 0, dist = 0;
  const paint = () => { raf = 0; const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (!w) return; if (cv.width !== Math.round(w * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); } ctx.setTransform(d, 0, 0, d, 0, 0); hits = draw(ctx, w, h, sc, view, dark.matches ? DARK : LIGHT); };
  const redraw = () => { raf ||= requestAnimationFrame(paint); };
  const lim = () => { view.pitch = Math.max(-1.5, Math.min(1.5, view.pitch)); view.zoom = Math.max(.5, Math.min(6, view.zoom)); redraw(); };
  cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) moved = 0; dist = 0; };
  cv.onpointermove = e => { const o = ptr.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
    if (ptr.size === 1) { if (moved > 5) { view.yaw += dx * .009; view.pitch += dy * .009; onPick(null); } } else { const [a, b] = [...ptr.values()], n = Math.hypot(a[0] - b[0], a[1] - b[1]); if (dist) view.zoom *= n / dist; dist = n; moved = 99; } lim(); };
  cv.onpointerup = cv.onpointercancel = e => { ptr.delete(e.pointerId); dist = 0; if (e.type !== 'pointerup' || moved > 5) return; const r = cv.getBoundingClientRect(), x = e.clientX - r.x, y = e.clientY - r.y;
    const f = hits.find(({ q }) => { let c = false; for (let i = 0, j = 3; i < 4; j = i++) if ((q[i][1] > y) !== (q[j][1] > y) && x < (q[j][0] - q[i][0]) * (y - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c; }); onPick(f?.sec ? f : null, e.clientX, e.clientY); };
  cv.onkeydown = e => { const m = { ArrowLeft: ['yaw', -.12], ArrowRight: ['yaw', .12], ArrowUp: ['pitch', -.12], ArrowDown: ['pitch', .12] }[e.key]; if (m) { e.preventDefault(); view[m[0]] += m[1]; lim(); } };
  new ResizeObserver(redraw).observe(cv); paint(); return lim;
}
export function snapshot(sc, view, type = 'image/png') {
  const cv = document.createElement('canvas'); cv.width = 1400; cv.height = 760; draw(cv.getContext('2d'), 1400, 760, sc, { ...view, zoom: 1 }, LIGHT);
  return Uint8Array.from(atob(cv.toDataURL(type, .92).split(',')[1]), c => c.charCodeAt(0));
}
