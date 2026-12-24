// PDF ölçüm raporu: 1. sayfa sonuç ve karar, sonra bölüm bölüm görseller, en sonda kısa sayısal ek.
import { Pdf } from './pdf.js';
import { reportData, tr } from './insight.js';

const NAVY = '#0e3d7e', BLUE = '#257de0', PALE = '#a9cbf4', ORANGE = '#f47230', INK = '#191919', GREY = '#5d6166', HAIR = '#dfe3e8', SOFT = '#f3f6fa';
const TONE = { good: ['#006c10', '#ddf3e0'], bad: ['#a31d1e', '#fbe0e0'], warn: ['#7a5200', '#fdf0cf'], none: [NAVY, SOFT] };
export const tone = v => /^(Aşıyor|UYGUN DEĞİL)/.test(v) ? 'bad' : /^(Uygun|UYGUN)/.test(v) ? 'good' : /^(Sınırda|SINIRDA|Eksik|EKSİK)/.test(v) ? 'warn' : 'none';
const L = 42, R = 553, FW = R - L, BOTTOM = 790;
function ticks(max, k = 4) { const raw = max / k || 1, p = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 2.5, 5, 10].find(m => m * p >= raw - 1e-12) * p, out = []; for (let v = 0; v < max + st * .999; v += st) out.push(+v.toFixed(8)); return out; }

/** Sütun grafik: ±U çubuğu, isteğe bağlı tekil noktalar ve tolerans çizgisi. items: {label, sub, v, err, dots, over} */
function bars(d, x, y, w, h, items, { tol, unit, max: fix } = {}) {
  const x0 = x + 26, y1 = y + h - 24, y0 = y + 12, top = fix ?? Math.max(1e-6, tol ?? 0, ...items.flatMap(i => [i.v + (i.err ?? 0), ...(i.dots ?? [])])), tk = ticks(top), Y = v => y1 - (y1 - y0) * v / tk.at(-1);
  for (const t of tk) { d.line(x0, Y(t), x + w, Y(t), t ? HAIR : '#9aa3ad', .5); d.text(tr(t, Number.isInteger(t) ? 0 : 1), x0 - 4, Y(t) + 2.6, { s: 7, c: GREY, al: 'r' }); }
  d.text(unit, x, y + 3, { s: 7, c: GREY });
  const bw = (w - 26) / items.length, cw = Math.min(28, bw * .5), every = Math.ceil(items.reduce((m, i) => Math.max(m, d.width(i.label, 7)), 0) * 1.12 / bw), hi = items.reduce((b, i, k) => i.v > items[b].v ? k : b, 0);
  items.forEach((it, i) => { const c = x0 + bw * (i + .5);
    d.rect(c - cw / 2, Y(it.v), cw, y1 - Y(it.v), it.over ? '#c9413f' : BLUE);
    for (const v of it.dots ?? []) d.circle(c + cw / 2 + 4, Y(v), 1.7, { fill: ORANGE });
    if (it.err != null) { const a = Y(it.v + it.err), b = Y(Math.max(0, it.v - it.err)); d.line(c, a, c, b, INK, .8).line(c - 3, a, c + 3, a, INK, .8).line(c - 3, b, c + 3, b, INK, .8); }
    if (!it.dots && bw > 22 || i === hi) { const t = tr(it.v), inY = Y(Math.max(0, it.v - (it.err ?? 0))) + 9, inside = !it.dots && inY < y1 - 3 && d.width(t, 7.5, 1) < cw - 1; d.text(t, c, inside ? inY : Y(it.v + (it.err ?? 0)) - 3.5, { s: 7.5, b: 1, al: 'c', c: inside ? '#ffffff' : INK }); }
    if (i % every === 0) { d.text(it.label, c, y1 + 9, { s: 7, c: GREY, al: 'c' }); if (it.sub) d.text(it.sub, c, y1 + 18, { s: 7, b: 1, al: 'c', max: bw * every - 2 }); } });
  if (tol != null) { d.line(x0, Y(tol), x + w, Y(tol), '#a31d1e', 1, '5 3'); const t = `Tolerans ${tr(tol, tol % 1 ? 1 : 0)} µm`, tw = d.width(t, 7.5, 1); d.rect(x + w - tw - 4, Y(tol) - 10.5, tw + 4, 9, '#ffffff').text(t, x + w, Y(tol) - 3.5, { s: 7.5, b: 1, c: '#a31d1e', al: 'r' }); }
}

/** Polar profil: min–max bandı ve kaçıklık eğrisi; merkez oku yüksek noktayı gösterir. */
function polar(d, cx, cy, rad, a) {
  const S = a.sectors, lo = Math.min(...S.map(s => s.m)), hi = Math.max(...S.map(s => s.M)), r = v => rad * (.42 + .58 * (v - lo) / (hi - lo || 1)), P = (q, g) => { const t = (g - 90) * Math.PI / 180; return [cx + q * Math.cos(t), cy + q * Math.sin(t)]; };
  for (const v of [lo, (lo + hi) / 2, hi]) d.circle(cx, cy, r(v), { stroke: HAIR, w: .5 });
  for (let g = 0; g < 360; g += 90) { const [x, y] = P(rad + 9, g), [p, q] = P(rad, g); d.line(cx, cy, p, q, HAIR, .5).text(g + '°', x, y + 2.5, { s: 7, c: GREY, al: 'c' }); }
  for (const s of S) { const k = Math.max(2, Math.ceil((s.a1 - s.a0) / 4)), arc = (q, rev) => Array.from({ length: k + 1 }, (_, i) => P(q, s.a0 + (s.a1 - s.a0) * (rev ? k - i : i) / k)); d.path([...arc(Math.max(r(s.M), r(s.m) + 1)), ...arc(r(s.m), 1)], { fill: PALE, stroke: '#ffffff', w: .8, close: 1 }); }
  if (!a.fit) return; const f = a.fit;
  d.path(Array.from({ length: 73 }, (_, i) => { const t = i * 5 * Math.PI / 180; return P(Math.max(2, r(f.a0 + f.a * Math.cos(t) + f.b * Math.sin(t))), i * 5); }), { stroke: ORANGE, w: 1.4, close: 1 });
  if (f.e > 1e-9) { const e = P(rad * .3, f.phase), q = [-150, 150].map(o => { const t = (f.phase + o - 90) * Math.PI / 180; return [e[0] + 5 * Math.cos(t), e[1] + 5 * Math.sin(t)]; }); d.line(cx, cy, ...e, ORANGE, 1.4).path([e, ...q], { fill: ORANGE, close: 1 }); }
}

/** image(group) → {data, w, h} (JPEG) ya da null */
export function makePdf(p, fonts, image = () => null) {
  const D = reportData(p), d = new Pdf(fonts, `Şaft salgı ölçüm raporu – ${p.name}`); let y = 0;
  const pill = (t, x, yy, al = 'l') => { const [c, bg] = TONE[tone(t)], w = d.width(t, 7.5, 1) + 10; d.rect(al === 'r' ? x - w : x, yy - 8.5, w, 12.5, bg).text(t, al === 'r' ? x - w / 2 : x + w / 2, yy, { s: 7.5, b: 1, c, al: 'c' }); };
  const newPage = () => { d.page().rect(0, 0, d.W, 30, NAVY).text('Şaft salgı ölçüm raporu', L, 19, { s: 9, b: 1, c: '#ffffff' }).text(p.name, R, 19, { s: 9, c: '#ffffff', al: 'r', max: 260 }); y = 56; };
  const need = h => { if (y + h > BOTTOM) { newPage(); return true; } };
  const heading = t => { need(60); d.text(t, L, y, { s: 12, b: 1, c: NAVY }).line(L, y + 6, R, y + 6, NAVY, .9); y += 22; };
  const table = (cols, rows, rh = 17) => {
    const head = () => { d.rect(L, y - 3, FW, 18, NAVY); cols.forEach(c => d.text(c.t, c.x, y + 9, { s: 7.5, b: 1, c: '#ffffff', al: c.al })); y += 15; };
    head(); rows.forEach((r, i) => { if (need(rh)) head(); if (i % 2) d.rect(L, y, FW, rh, SOFT); cols.forEach((c, j) => { const v = r[j]; c.pill ? (v === '—' ? d.text(v, c.x, y + rh * .68, { s: 8.5, al: c.al }) : pill(v, c.x, y + rh * .68, c.al)) : d.text(v, c.x, y + rh * .68, { s: 8.5, b: c.b, al: c.al, max: c.max }); }); y += rh; });
    d.line(L, y, R, y, NAVY, .6); y += 16;
  };

  /* 1. sayfa */
  d.page().rect(0, 0, d.W, 84, NAVY).rect(0, 84, d.W, 3, ORANGE).text('ŞAFT SALGI ÖLÇÜM RAPORU', L, 40, { s: 19, b: 1, c: '#ffffff' }).text(p.name + (p.partNo ? `  ·  Parça no ${p.partNo}` : ''), L, 61, { s: 11, c: '#dce9fa', max: 360 }).text('Rapor tarihi', R, 36, { s: 7.5, c: '#dce9fa', al: 'r' }).text(D.today, R, 50, { s: 11, b: 1, c: '#ffffff', al: 'r' });
  y = 108;
  const meta = [['Ölçen', p.operator || '—'], ['Ölçüm tarihi', D.measured], ['Yataklama', p.setup || '—'], ['Saat çözünürlüğü', `${tr(p.d, p.d % 1 ? 2 : 0)} µm`], ['Ölçüm sayısı', `${D.count} okuma, ${D.an.length} konum`], ['TIR toleransı', p.tol != null ? `${tr(p.tol, p.tol % 1 ? 1 : 0)} µm` : 'Belirtilmedi']];
  meta.forEach(([l, v], i) => { const x = L + (i % 3) * FW / 3, yy = y + Math.floor(i / 3) * 28; d.text(l, x, yy, { s: 7.5, c: GREY }).text(v, x, yy + 12, { s: 9.5, b: 1, max: FW / 3 - 10 }); });
  if (p.note) { d.text('Not', L, y + 56, { s: 7.5, c: GREY }).text(p.note, L, y + 68, { s: 9, max: FW }); y += 26; }
  y += 58;
  const W = D.worst, [tc, tb] = TONE[tone(D.overall)], cw = (FW - 24) / 4;
  [['Sonuç', D.overall, p.tol != null ? `Sınır: TIR ≤ ${tr(p.tol, p.tol % 1 ? 1 : 0)} µm` : 'Tolerans girilmedi', tc, tb], ['En büyük salgı (TIR)', W ? `${W.cov < 360 ? '≥ ' : ''}${tr(W.tir)} µm` : '—', W?.U != null ? `Belirsizlik ±${tr(W.U)} µm` : 'Belirsizlik yok', NAVY, SOFT], ['Yeri', W ? `x = ${D.xt(W.x)} mm` : '—', W && D.many ? W.sec : '', NAVY, SOFT], ['Tolerans kullanımı', W && p.tol != null ? `%${Math.round(W.tir / p.tol * 100)}` : '—', 'En büyük TIR / tolerans', NAVY, SOFT]]
    .forEach(([l, v, s, c, bg], i) => { const x = L + i * (cw + 8); d.rect(x, y, cw, 58, bg).rect(x, y, 3, 58, c).text(l, x + 11, y + 14, { s: 7.5, c: GREY }).text(v, x + 11, y + 34, { s: d.width(v, 15, 1) > cw - 16 ? 11 : 15, b: 1, c, max: cw - 14 }).text(s, x + 11, y + 48, { s: 7.5, c: GREY, max: cw - 14 }); });
  y += 84;
  if (W) {
    heading('Konuma göre toplam salgı');
    const it = D.an.map(a => ({ label: D.xt(a.x), sub: D.many ? a.sec : null, v: a.tir, err: a.U, over: tone(a.verdict) === 'bad' })), chunk = 14;
    bars(d, L, y - 4, FW, 176, it.length > chunk ? [...it].map(q => ({ ...q, sub: null })) : it, { tol: p.tol, unit: 'TIR (µm)' }); y += 178;
    d.text(`x konumu (mm). Siyah çubuk: ±U (yaklaşık %95 güven).${it.some(q => q.over) ? ' Kırmızı: tolerans aşıldı.' : ''}`, L, y, { s: 7.5, c: GREY }); y += 22;
    heading('Değerlendirme');
    for (const t of D.notes) { const ls = d.wrap(t, FW - 12, 9.2); need(ls.length * 12.5 + 3); d.rect(L, y - 5.5, 3.5, 3.5, ORANGE); for (const l of ls) { d.text(l, L + 11, y, { s: 9.2 }); y += 12.5; } y += 3; }
    y += 10; need(75);
    heading('Sonuç tablosu');
    table([...(D.many ? [{ t: 'Bölüm', x: L + 6, max: 118, b: 1 }] : []), { t: 'x (mm)', x: D.many ? L + 165 : L + 50, al: 'r', b: !D.many }, { t: 'TIR (µm)', x: L + 225, al: 'r', b: 1 }, { t: '±U (µm)', x: L + 280, al: 'r' }, { t: 'Kaçıklık e (µm)', x: L + 352, al: 'r' }, { t: 'Yüksek nokta', x: L + 422, al: 'r' }, { t: 'Durum', x: R - 6, al: 'r', pill: 1 }],
      D.an.map(a => [...(D.many ? [a.sec] : []), D.xt(a.x), (a.cov < 360 ? '≥ ' : '') + tr(a.tir), tr(a.U), tr(a.fit?.e), a.fit && a.fit.e > 1e-9 ? tr(a.fit.phase, 0) + '°' : '—', a.verdict === '—' && a.cov < 360 ? 'Eksik tur' : a.verdict]));
    if (y > 764) newPage(); y = Math.max(y, 748);
    ['Ölçen', 'Kontrol eden', 'Tarih / imza'].forEach((t, i) => { const x = L + i * (FW / 3); d.line(x, y + 18, x + FW / 3 - 20, y + 18, '#9aa3ad', .6).text(t, x, y + 29, { s: 7.5, c: GREY }); });

    /* Bölüm sayfaları */
    for (const g of D.groups) {
      newPage(); heading(D.many ? `Bölüm: ${g.name}` : 'Ölçüm ayrıntıları');
      const im = image(g); if (im) { const h = 196, w = h * im.w / im.h; d.jpeg(im.data, im.w, im.h, L + (FW - w) / 2, y - 12, w, h); y += h - 6; d.text('3B görünüm, sapmalar abartılıdır. Renkli halkalar ölçülen kesitlerdir (koyu = büyük R), soluk yüzey tahmindir. Turuncu çizgi: kesit merkezleri.', L, y, { s: 7.5, c: GREY }); y += 21; }
      const top = Math.max(...g.an.flatMap(a => a.sectors.flatMap(s => [s.meanR + (s.unc?.U ?? 0), ...s.R])));
      for (const a of g.an) {
        need(158); d.text(`x = ${D.xt(a.x)} mm`, L, y, { s: 11, b: 1 }).text([`TIR ${a.cov < 360 ? '≥ ' : ''}${tr(a.tir)}${a.U != null ? ` ± ${tr(a.U)}` : ''} µm`, a.fit && `kaçıklık e ${tr(a.fit.e)} µm`, a.dia && `Ø${D.xt(a.dia)} mm`].filter(Boolean).join('   ·   '), L + 78, y, { s: 9, c: GREY }); if (a.verdict !== '—') pill(a.verdict, R, y, 'r');
        d.line(L, y + 7, R, y + 7, HAIR, .7); polar(d, L + 72, y + 79, 50, a);
        bars(d, L + 170, y + 20, FW - 170, 120, a.sectors.map(s => ({ label: a.sectors.length > 8 ? `${s.a0}°` : `${s.a0}–${s.a1}°`, v: s.meanR, err: s.unc?.U, dots: s.n > 1 ? s.R : [] })), { unit: 'Bölge farkı R (µm)', max: top }); y += 158;
      }
      d.text('Sol: mavi bant min–max, turuncu eğri eksen kaçıklığı, ok yüksek nokta. Sağ: bölgeye göre R; nokta tek ölçüm, çubuk ±U.', L, Math.min(y + 2, 800), { s: 7.5, c: GREY }); y += 12;
    }
    /* Ek */
    newPage(); heading('Ek: bölge sonuçları');
    table([...(D.many ? [{ t: 'Bölüm', x: L + 6, max: 118 }] : []), { t: 'x (mm)', x: D.many ? L + 165 : L + 50, al: 'r' }, { t: 'Bölge', x: L + 245, al: 'r' }, { t: 'Tekrar n', x: L + 305, al: 'r' }, { t: 'Ort. R (µm)', x: L + 372, al: 'r', b: 1 }, { t: 's (µm)', x: L + 432, al: 'r' }, { t: '±U (µm)', x: R - 6, al: 'r' }],
      D.an.flatMap(a => a.sectors.map((s, i) => [...(D.many ? [i ? '' : a.sec] : []), i ? '' : D.xt(a.x), `${s.a0}–${s.a1}°`, String(s.n), tr(s.meanR), tr(s.sR, 2), tr(s.unc?.U)])), 13.5);
    need(100); y += 8; heading('Yöntem');
    for (const t of ['R = max − min: bir açı bölgesinde komparatörün en büyük ve en küçük okuması arasındaki fark.', 'TIR: aynı x konumunda tüm tur boyunca en büyük ve en küçük okuma arasındaki fark, tekrar turların ortalamasından.', 'U: tekrar ölçümlerin saçılması ve saat çözünürlüğünden hesaplanan genişletilmiş belirsizlik (Student-t, yaklaşık %95). Komparatörün kalibrasyon belirsizliği dahil değildir.', 'Uygun: TIR + U ≤ tolerans. Aşıyor: TIR − U > tolerans. Sınırda: ikisinin arası.'])
      for (const l of [...d.wrap(t, FW, 8.5), null]) l == null ? y += 3 : (d.text(l, L, y, { s: 8.5, c: GREY }), y += 11.5);
  }
  d.pages.forEach((pg, i) => { d.o = pg; d.line(L, 808, R, 808, HAIR, .6).text(`${p.name}${p.partNo ? ' · ' + p.partNo : ''}`, L, 820, { s: 7.5, c: GREY, max: 330 }).text(`Sayfa ${i + 1} / ${d.pages.length}`, R, 820, { s: 7.5, c: GREY, al: 'r' }); });
  return d.output();
}
