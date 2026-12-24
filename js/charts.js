// SVG grafikler. Metin her zaman metin rengindedir; seri rengi yalnız işarettedir.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const fmt = (v, n = 2) => v == null || !isFinite(v) ? '—' : (Object.is(+v.toFixed(n), -0) ? 0 : +v.toFixed(n)).toLocaleString('tr-TR', { maximumFractionDigits: n }).replace('-', '−');
const tip = s => ` data-tip="${esc(s)}" tabindex="0"`;
function ticks(lo, hi, n = 5) {
  const raw = (hi - lo) / n || 1, p = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 5, 10].find(m => m * p >= raw) * p, out = [];
  for (let v = Math.floor(lo / st) * st; v < hi + st * 0.999; v += st) out.push(+v.toFixed(8));
  return out;
}

/** Sütun + hata çubuğu (+ tekil noktalar, eşik çizgisi). items: {label,v,err,dots,tip} */
export function columns(items, { ref, refName, xTitle, yTitle = 'µm', wide } = {}) {
  const W = wide ? 640 : 380, H = 230, L = 38, B = 42, T = 26;
  const top = Math.max(1e-6, ref ?? 0, ...items.flatMap(i => [i.v + Math.min(i.err ?? 0, i.v * 1.5 + 5), ...(i.dots ?? [])]));
  const tk = ticks(0, top), max = tk.at(-1), y = v => T + (H - T - B) * (1 - Math.min(v, max * 1.04) / max), bw = (W - L - 6) / items.length, w = Math.min(24, bw * 0.55);
  const every = Math.ceil(items.length * 46 / (W - L)), hi = items.reduce((b, i, k) => i.v > items[b].v ? k : b, 0);
  let s = tk.map(t => `<line x1="${L}" x2="${W}" y1="${y(t)}" y2="${y(t)}" stroke="var(--grid)"/><text x="${L - 5}" y="${y(t) + 4}" text-anchor="end">${fmt(t)}</text>`).join('');
  items.forEach((it, i) => {
    const cx = L + bw * (i + .5), x = cx - w / 2, yy = y(it.v), h = y(0) - yy, r = Math.min(4, h, w / 2);
    s += `<g${tip(it.tip)}><rect x="${cx - bw / 2}" y="${T}" width="${bw}" height="${H - T - B}" fill="transparent"/><path d="M${x},${y(0)}v${-(h - r)}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}v${h - r}z" fill="var(--s1)"/>`;
    if (it.err != null) { const a = y(it.v + it.err), b = y(Math.max(0, it.v - it.err)); s += `<path d="M${cx},${a}V${b}M${cx - 5},${a}h10M${cx - 5},${b}h10" stroke="var(--ink)" stroke-width="1.5" fill="none"/>`; }
    (it.dots ?? []).forEach((d, k, all) => { const dup = all.slice(0, k).filter(v => v === d).length; s += `<circle cx="${cx + w / 2 + 6 + Math.min(dup, 2) * 4}" cy="${y(d)}" r="4" fill="var(--s2)" stroke="var(--card)" stroke-width="1.5"/>`; });
    s += '</g>';
    if (i === hi) s += `<text class="v" x="${cx - w / 2 - 3}" y="${yy + 4}" text-anchor="end">${fmt(it.v, 1)}</text>`;
    if (i % every === 0) s += `<text x="${cx}" y="${H - B + 15}" text-anchor="middle">${esc(it.label)}</text>`;
  });
  if (ref != null) s += `<line x1="${L}" x2="${W}" y1="${y(ref)}" y2="${y(ref)}" stroke="var(--ink2)" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${W}" y="${y(ref) - 5}" text-anchor="end">${esc(refName)} ${fmt(ref)}</text>`;
  return `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(xTitle)} – ${esc(yTitle)} grafiği">${s}<text x="2" y="10">${esc(yTitle)}</text><text x="${(W + L) / 2}" y="${H - 6}" text-anchor="middle">${esc(xTitle)}</text></svg>`;
}

const pol = (c, r, a) => { const t = (a - 90) * Math.PI / 180; return [c + r * Math.cos(t), c + r * Math.sin(t)].map(v => +v.toFixed(2)); };
export function ring(c, r0, r1, a0, a1) {
  if (a1 - a0 >= 359.99) a1 = a0 + 359.99;
  const f = +(a1 - a0 > 180);
  return `M${pol(c, r1, a0)}A${r1},${r1} 0 ${f} 1 ${pol(c, r1, a1)}L${pol(c, r0, a1)}A${r0},${r0} 0 ${f} 0 ${pol(c, r0, a0)}Z`;
}

/** Büyütülmüş polar profil: her bölgede hizalı min–max bandı, başlangıç okumaları ve uydurulan kaçıklık eğrisi. */
export function polar(a) {
  const S = a.sectors.filter(s => s.M != null), lo = Math.min(...S.map(s => s.m)), hi = Math.max(...S.map(s => s.M)), span = hi - lo || 1;
  const C = 160, r = v => 50 + 80 * (v - lo) / span;
  let s = [lo, (lo + hi) / 2, hi].map(v => `<circle cx="${C}" cy="${C}" r="${r(v)}" fill="none" stroke="var(--grid)"/>`).join('');
  for (let g = 0; g < 360; g += 45) { const [x, y] = pol(C, 146, g), [p, q] = pol(C, 134, g); s += `<line x1="${C}" y1="${C}" x2="${p}" y2="${q}" stroke="var(--grid)"/><text x="${x}" y="${y + 4}" text-anchor="middle">${g}°</text>`; }
  for (const q of S) s += `<path d="${ring(C, r(q.m), Math.max(r(q.M), r(q.m) + 1.5), q.a0, q.a1)}" fill="var(--s1)" fill-opacity=".55" stroke="var(--card)" stroke-width="2"${tip(`${q.a0}–${q.a1}°\nEn küçük: ${fmt(q.m)} µm\nEn büyük: ${fmt(q.M)} µm`)}/>`;
  if (a.fit) { const f = a.fit, pts = Array.from({ length: 91 }, (_, i) => { const g = i * 4, t = g * Math.PI / 180; return pol(C, Math.max(4, r(f.a0 + f.a * Math.cos(t) + f.b * Math.sin(t))), g); }); s += `<path d="M${pts.join('L')}" fill="none" stroke="var(--s2)" stroke-width="2"/>`; }
  for (const p of a.pts) { const [x, y] = pol(C, r(p.v), p.ang); s += `<circle cx="${x}" cy="${y}" r="4.5" fill="var(--ink)" stroke="var(--card)" stroke-width="2"${tip(`${p.ang}° başlangıç okuması\n${fmt(p.v)} µm`)}/>`; }
  s += `<text class="v" x="${C}" y="${C - r(hi) + 11}" text-anchor="middle">${fmt(hi, 1)}</text><text class="v" x="${C}" y="${C - r(lo) + 12}" text-anchor="middle">${fmt(lo, 1)}</text>`;
  return `<svg class="ch" viewBox="0 0 320 320" style="max-width:400px;margin:auto" role="img" aria-label="Polar profil">${s}</svg>`;
}

export function heat(an) {
  const secs = [...new Map(an.flatMap(a => a.sectors).map(s => [s.key, s])).values()].sort((p, q) => p.a0 - q.a0 || p.a1 - q.a1), all = an.flatMap(a => a.sectors.map(s => s.meanR)), lo = Math.min(...all), hi = Math.max(...all);
  return `<div class="scroll"><table class="heat"><tr><th>x (mm)</th>${secs.map(s => `<th>${s.a0}–${s.a1}°</th>`).join('')}</tr>${an.map(a => `<tr><td><b>${fmt(a.x, 3)}</b></td>${secs.map(k => { const s = a.sectors.find(q => q.key === k.key); if (!s) return '<td>·</td>';
    const t = hi > lo ? (s.meanR - lo) / (hi - lo) : 0; return `<td style="background:color-mix(in srgb,rgb(var(--h1)) ${Math.round(t * 100)}%,rgb(var(--h0)));color:${t > .55 ? 'var(--hot,#fff)' : 'var(--ink)'}"${tip(`x = ${fmt(a.x, 3)} mm, ${s.a0}–${s.a1}°\nOrt. R: ${fmt(s.meanR)} µm (n=${s.n})`)}>${fmt(s.meanR, 1)}</td>`; }).join('')}</tr>`).join('')}</table></div>`;
}
