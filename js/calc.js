// Saf hesap katmanı: DOM yok, Node ile test edilebilir. Tüm değerler µm, açılar derece.
export const P95 = 0.0455;          // k → 2 (yaklaşık %95,45)
export const OWN_S_MIN_N = 5;       // bu kadar tekrar varsa bölgenin kendi s'i, yoksa havuzlanmış s
const NU_INF = 1e6;

export const round = (v, n = 6) => Math.round(v * 10 ** n) / 10 ** n;
export const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
export const devsq = a => { const m = mean(a); return a.reduce((s, v) => s + (v - m) ** 2, 0); };
export const sd = a => a.length < 2 ? null : Math.sqrt(devsq(a) / (a.length - 1));

export function sectorsOf(step) {
  const out = [];
  for (let a = 0; a < 360 - 1e-9; a = round(a + step, 4)) out.push([a, Math.min(360, round(a + step, 4))]);
  return out;
}
export const keyOf = r => r.a0 + '-' + r.a1;

/* ---- Student-t ---- */
function lgamma(x) {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x, t = x + 5.5, s = 1.000000000190015;
  t -= (x + 0.5) * Math.log(t);
  for (const k of c) s += k / ++y;
  return -t + Math.log(2.5066282746310005 * s / x);
}
function betacf(a, b, x) {
  let c = 1, d = 1 - (a + b) * x / (a + 1); d = 1 / (Math.abs(d) < 1e-300 ? 1e-300 : d);
  let h = d;
  for (let m = 1; m < 1000; m++) {
    for (const aa of [m * (b - m) * x / ((a + 2 * m - 1) * (a + 2 * m)), -(a + m) * (a + b + m) * x / ((a + 2 * m) * (a + 2 * m + 1))]) {
      d = 1 + aa * d; d = 1 / (Math.abs(d) < 1e-300 ? 1e-300 : d);
      c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300;
      h *= d * c;
    }
    if (Math.abs(d * c - 1) < 1e-14) break;
  }
  return h;
}
function betai(a, b, x) {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const f = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? f * betacf(a, b, x) / a : 1 - f * betacf(b, a, 1 - x) / b;
}
/** İki kuyruklu t kritik değeri (Excel TINV ile aynı). */
export function tinv(p, nu) {
  nu = Math.max(1, Math.floor(nu));
  if (nu >= 1e5) return 2.0000024;
  let lo = 0, hi = 1e4;
  for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; betai(nu / 2, 0.5, nu / (nu + m * m)) > p ? lo = m : hi = m; }
  return (lo + hi) / 2;
}

/** Genişletilmiş belirsizlik: uA'nın serbestlik derecesi nu, uB'ninki sonsuz (Welch–Satterthwaite). */
export function expand(uA, uB, nu) {
  const uc = Math.hypot(uA, uB);
  const nuEff = uA > 0 ? Math.max(1, Math.floor(Math.min(NU_INF, nu * (uc / uA) ** 4) + 1e-6)) : NU_INF;
  const k = tinv(P95, nuEff);
  return { uA, uB, uc, nuEff, k, U: k * uc };
}

/** Grubbs testi (%5, iki yönlü); çözünürlük seviyesindeki farkları aykırı saymaz. */
export function outlierIndex(a, d) {
  const n = a.length; if (n < 4) return -1;
  const s = sd(a), m = mean(a); if (!s) return -1;
  let i = 0; a.forEach((v, j) => { if (Math.abs(v - m) > Math.abs(a[i] - m)) i = j; });
  const t = tinv(0.05 / n, n - 2), crit = (n - 1) / Math.sqrt(n) * Math.sqrt(t * t / (n - 2 + t * t));
  return Math.abs(a[i] - m) / s > crit && Math.abs(a[i] - m) > 2 * d ? i : -1;
}

function solve(A, b) {
  const n = b.length; A = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-10) return null;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k]; }
  }
  return A.map((r, i) => r[n] / r[i]);
}

export function coverage(list) {
  const iv = list.map(r => [r.a0, r.a1]).sort((p, q) => p[0] - q[0]);
  let sum = 0, end = 0;
  for (const [a, b] of iv) { if (b > end) { sum += b - Math.max(a, end); end = b; } }
  return round(sum, 4);
}

const nodesOf = r => {
  const n = [['m' + keyOf(r), r.min], ['M' + keyOf(r), r.max]];
  if (r.start != null) n.push(['s' + (r.a0 % 360), r.start]);
  return n;
};

/**
 * Turları ortak ölçülen noktalardan hizalar:  okuma = ofset(tur) + profil(nokta).
 * Kural: bir x kendi içinde tek saat sıfırıyla ölçülür. Ortak noktası olmayan turlar bu yüzden aynı sıfırda sayılır (ofset 0).
 */
export function align(list) {
  const parent = {}, find = a => parent[a] === a ? a : (parent[a] = find(parent[a]));
  const add = a => { if (!(a in parent)) parent[a] = a; };
  for (const r of list) for (const [n] of nodesOf(r)) { const g = 'g' + r.g; add(g); add('n' + n); parent[find(g)] = find('n' + n); }
  const comps = {}, offsets = new Map();
  for (const r of list) (comps[find('g' + r.g)] ??= []).push(r);
  for (const used of Object.values(comps)) {
    const gs = [...new Set(used.map(r => r.g))].sort((a, b) => a - b), ix = new Map(gs.map((g, i) => [g, i]));
    const G = gs.length, L = gs.map(() => Array(G).fill(0)), rhs = Array(G).fill(0), byNode = {};
    for (const r of used) for (const [n, v] of nodesOf(r)) (byNode[n] ??= []).push([ix.get(r.g), v]);
    for (const obs of Object.values(byNode)) {
      const m = mean(obs.map(o => o[1]));
      for (const [i, v] of obs) { L[i][i]++; rhs[i] += v - m; for (const [j] of obs) L[i][j] -= 1 / obs.length; }
    }
    const sol = G > 1 ? solve(L.slice(1).map(r => r.slice(1)), rhs.slice(1)) : [];
    gs.forEach((g, i) => offsets.set(g, i ? round(sol[i - 1], 9) : 0));
  }
  return { offsets, used: list, fitted: offsets.size - Object.keys(comps).length };   // fitted: kestirilen ofset sayısı
}

/** r(θ)=a0+a·cosθ+b·sinθ en küçük kareler; noktalar turu yeterince kapsamıyorsa null. */
export function fitEccentricity(pts) {
  if (pts.length < 4) return null;
  const s = [...pts].sort((p, q) => p.ang - q.ang);
  const gap = Math.max(...s.map((p, i) => (i + 1 < s.length ? s[i + 1].ang : s[0].ang + 360) - p.ang));
  if (gap > 120 + 1e-9) return null;
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], y = [0, 0, 0];
  for (const p of s) {
    const t = p.ang * Math.PI / 180, f = [1, Math.cos(t), Math.sin(t)];
    f.forEach((u, i) => { y[i] += u * p.v; f.forEach((w, j) => A[i][j] += u * w); });
  }
  const c = solve(A, y); if (!c) return null;
  const [a0, a, b] = c, res = s.map(p => { const t = p.ang * Math.PI / 180; return p.v - a0 - a * Math.cos(t) - b * Math.sin(t); });
  const e = Math.hypot(a, b);
  return { a0, a, b, e, phase: e < 1e-9 ? 0 : (Math.atan2(b, a) * 180 / Math.PI + 360) % 360, form: Math.max(...res) - Math.min(...res) };
}

export function verdict({ tir, U, cov, tol }) {
  if (tir == null || tol == null) return '—';
  if (tir - (U ?? 0) > tol) return U == null ? 'Aşıyor (U yok)' : 'Aşıyor';
  if (cov < 360) return 'Eksik tur';
  if (U == null) return 'Uygun (U yok)';
  return tir + U <= tol ? 'Uygun' : 'Sınırda';
}

export const byOrder = (p, q) => p.a0 - q.a0 || p.a1 - q.a1 || p.t - q.t;

export function analyseX(project, x) {
  const d = project.d, uB = d / Math.sqrt(6);
  const list = project.readings.filter(r => r.x === x && !r.ex).sort(byOrder);
  const al = align(list);
  const map = new Map();
  for (const r of list) { const k = keyOf(r); if (!map.has(k)) map.set(k, { key: k, a0: r.a0, a1: r.a1, rows: [] }); map.get(k).rows.push(r); }
  const sectors = [...map.values()];
  for (const s of sectors) {
    s.R = s.rows.map(r => round(r.max - r.min)); s.n = s.R.length; s.meanR = mean(s.R); s.sR = sd(s.R);
    s.lo = Math.min(...s.R); s.hi = Math.max(...s.R);
    const o = outlierIndex(s.R, d); s.outlier = o < 0 ? null : s.rows[o].id;
    const u = s.rows; s.nAl = u.length;
    s.mins = u.map(r => r.min - al.offsets.get(r.g)); s.maxs = u.map(r => r.max - al.offsets.get(r.g));
    s.m = u.length ? mean(s.mins) : null; s.M = u.length ? mean(s.maxs) : null;
  }
  const nuP = list.length - sectors.length, sP = nuP > 0 ? Math.sqrt(sectors.reduce((q, s) => q + devsq(s.R), 0) / nuP) : null;
  for (const s of sectors) {
    const own = s.n >= OWN_S_MIN_N;
    s.sUsed = own ? s.sR : sP; s.nu = own ? s.n - 1 : nuP;
    s.unc = s.sUsed == null ? null : expand(s.sUsed / Math.sqrt(s.n), uB, s.nu);
  }
  const out = { x, n: list.length, sectors, offsets: al.offsets, fitted: al.fitted, mismatch: null,
    cov: coverage(al.used), sP, tir: null, U: null, sA: null, nuA: 0, fit: null, pts: [] };
  const A = sectors.filter(s => s.nAl);
  if (A.length) {
    const p = A.reduce((b, s) => s.M > b.M ? s : b), q = A.reduce((b, s) => s.m < b.m ? s : b);
    out.tir = p.M - q.m;
    out.nuA = A.reduce((t, s) => t + 2 * (s.nAl - 1), 0) - al.fitted;
    if (out.nuA > 0) {
      out.sA = Math.sqrt(A.reduce((t, s) => t + devsq(s.mins) + devsq(s.maxs), 0) / out.nuA);
      out.unc = expand(out.sA * Math.sqrt(1 / p.nAl + 1 / q.nAl), uB, out.nuA); out.U = out.unc.U;
    }
  }
  const pm = new Map();
  for (const r of al.used) if (r.start != null) { const a = r.a0 % 360; (pm.get(a) ?? pm.set(a, []).get(a)).push(r.start - al.offsets.get(r.g)); }
  out.pts = [...pm].map(([ang, v]) => ({ ang, v: mean(v) })).sort((p, q) => p.ang - q.ang);
  out.fit = fitEccentricity(out.pts);
  for (const p of A) for (const q of A) if (p !== q && !out.mismatch && touching(p, q) && p.m > q.M + 2 * d) out.mismatch = [q, p];
  out.drift = null;
  for (const c of project.closures.filter(c => c.x === x)) {
    const s = list.filter(r => r.g === c.g && r.a0 === 0 && r.start != null && r.t < c.t).sort((a, b) => a.t - b.t)[0];
    if (s && (out.drift == null || Math.abs(c.v - s.start) > Math.abs(out.drift))) out.drift = round(c.v - s.start);
  }
  out.verdict = verdict({ tir: out.tir, U: out.U, cov: out.cov, tol: project.tol });
  return out;
}

export const xsOf = p => [...new Set(p.readings.filter(r => !r.ex).map(r => r.x))].sort((a, b) => a - b);

/** Aynı bölgeyi veya bir sınır noktasını paylaşan iki aralık (hizalı) örtüşmek zorundadır. */
const touching = (p, q) => p.a0 === q.a0 && p.a1 === q.a1 || p.a1 % 360 === q.a0 % 360 || q.a1 % 360 === p.a0 % 360;

/** Sıradaki okumanın tur numarası: tamamlanmış tur 0°'den yeniden başlıyorsa yeni tur açılır. */
export function turnFor(project, x, g, a0, stay) {
  const all = project.readings.filter(r => r.x === x && !r.ex), done = coverage(all.filter(r => r.g === g)) >= 360;
  return done && a0 === 0 && !stay ? Math.max(...project.readings.filter(r => r.x === x).map(r => r.g)) + 1 : g;
}

export function checkReading(project, r) {
  if (r.start != null && (r.start < r.min || r.start > r.max)) return { error: `Başlangıç okuması (${r.start}) iki uç değerin (${r.min} ve ${r.max}) arasında olmalı: ölçüm o noktadan başlıyor.` };
  const list = [...project.readings.filter(o => o.id !== r.id && !o.ex && o.x === r.x), r], { offsets } = align(list), tol = 2 * project.d, off = offsets.get(r.g);
  for (const o of list) if (o !== r && touching(o, r)) {
    const k = off - offsets.get(o.g);
    if (r.min - k > o.max + tol || r.max - k < o.min - tol) return { warn: `${o.a0}–${o.a1}° bölgesiyle (${round(o.min + k, 1)} … ${round(o.max + k, 1)}) uyuşmuyor. Yanlış yazılmış ya da saat oynamış olabilir.` };
  }
  return {};
}
