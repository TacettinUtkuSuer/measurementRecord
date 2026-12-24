// Veri yapısı: şaft → bölümler → x konumları. Eski (bölümsüz) kayıtlar tek bölüme çevrilir.
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const newSection = name => ({ id: uid(), name, readings: [], closures: [], diam: {}, cur: null });
const FIELDS = ['readings', 'closures', 'diam', 'cur'];
export const activeSection = p => p.sections.find(s => s.id === p.sec) ?? p.sections[0];
export const countOf = p => p.sections.reduce((t, s) => t + s.readings.length, 0);

/** p.readings, p.closures, p.diam ve p.cur seçili bölümü gösterir (JSON'a yazılmaz, veri yalnız sections içindedir). */
export function attach(p) {
  if (!p.sections?.length) {
    const s = newSection('Bölüm 1'); for (const k of FIELDS) if (p[k] != null) s[k] = p[k];
    p.sections = [s]; p.sec = s.id;
  }
  for (const k of FIELDS) { delete p[k]; Object.defineProperty(p, k, { configurable: true, enumerable: false, get: () => activeSection(p)[k], set: v => { activeSection(p)[k] = v; } }); }
  return p;
}

/** Bir x'i tüm ölçümleriyle başka bölüme taşır. */
export function moveX(from, to, x) {
  if (from === to || to.readings.some(r => r.x === x)) return false;
  for (const k of ['readings', 'closures']) { to[k].push(...from[k].filter(r => r.x === x)); from[k] = from[k].filter(r => r.x !== x); }
  if (from.diam?.[x]) { (to.diam ??= {})[x] = from.diam[x]; delete from.diam[x]; }
  for (const s of [from, to]) if (s === from ? s.cur?.x === x : !s.cur) { const l = s.readings.at(-1); s.cur = l ? { x: l.x, a0: 0, g: Math.max(...s.readings.filter(r => r.x === l.x).map(r => r.g)) } : null; }
  return true;
}

/** Bölümdeki tüm x'lerden aynı değeri çıkarır (ölçüm, kapanış, çap ve konum birlikte). */
export function subtractX(s, v) {
  const f = x => Math.round((x - v) * 1e6) / 1e6;
  for (const r of [...s.readings, ...s.closures]) r.x = f(r.x);
  s.diam = Object.fromEntries(Object.entries(s.diam ?? {}).map(([x, d]) => [f(+x), d]));
  if (s.cur) s.cur.x = f(s.cur.x);
}
