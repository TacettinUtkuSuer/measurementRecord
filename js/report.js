// Projeyi Excel sayfalarına çevirir. İstatistikler canlı formüldür; yalnız tur hizalama ofsetleri uygulamadan sayı olarak gelir.
import { byOrder, P95, OWN_S_MIN_N } from './calc.js';
import { buildXlsx, col } from './xlsx.js';
import { reportData } from './insight.js';

const c = (v, s = 'num', f) => ({ v: v ?? '', s, f });
const H = a => a.map(v => ({ v, s: 'head' }));
const two = n => String(n).padStart(2, '0');
export const stamp = t => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`; };
const kF = (uA, uc, nu) => `TINV(${P95},IF(${uA}=0,1000000,MAX(1,INT(MIN(1000000,${nu}*(${uc}/${uA})^4)+0.000001))))`;

/* Tablolar bölüm sütunu olmadan kurulur; en sona doğru başa "Bölüm" sütunu eklenir ve tüm başvurular bir sütun kaydırılır. */
const next1 = q => { let n = 0; for (const ch of q) n = n * 26 + ch.charCodeAt(0) - 64; return col(n); };
export const shift = f => f.replace(/(?<![A-Za-z])(\$?)([A-Z]{1,2})(\$?)(\d+)(?![\d(])/g, (_, a, q, b, n) => a + next1(q) + b + n)
  .replace(/\$([A-Z]{1,2}):\$([A-Z]{1,2})(?![A-Z$\d])/g, (_, a, b) => `$${next1(a)}:$${next1(b)}`).replaceAll('#SECCOL', '$A:$A').replaceAll('#SEC', '$A');
const mark = (sec, row) => Object.assign(row, { sec });
const addSection = sh => { sh.rows = sh.rows.map(r => { if (!r || r.plain) return r; const h = Array.from(r).find(q => q)?.s === 'head';
    return [h ? { v: 'Bölüm', s: 'head' } : r.sec != null ? { v: r.sec, s: 'cell' } : null, ...Array.from(r)].map(q => q?.f ? { ...q, f: shift(q.f) } : q); });
  if (sh.freeze) sh.freeze = [sh.freeze[0], sh.freeze[1] + 1]; for (const q of sh.cf ?? []) q.ref = shift(q.ref); return sh; };

const polarRange = S => { const lo = Math.min(...S.map(s => s.m)), hi = Math.max(...S.map(s => s.M)), d = hi - lo || 1; return [Math.floor(lo - .8 * d), Math.ceil(hi + .1 * d)]; };
export function reportSheets(p, pngs = []) {
  const RD = reportData(p), { an, many } = RD, D = 'Rapor!$A$8', TOL = 'Rapor!$E$8';
  /* Ham veri */
  const raw = [H(['#', 'x (mm)', 'Başl. açı (°)', 'Bitiş açı (°)', 'Tur no', 'Başlangıç (µm)', 'Min (µm)', 'Max (µm)', 'Fark R (µm)', 'Tur ofseti (µm)', 'Hizalı başl.', 'Hizalı min', 'Hizalı max', 'Zaman', 'Not'])];
  const rawRow = (r, off, sec) => { const n = raw.length + 1, al = off != null, s = al && r.start != null;
    raw.push(mark(sec, [c(n - 1, 'int'), c(r.x, 'x'), c(r.a0, 'x'), c(r.a1, 'x'), c(r.g, 'int'), c(r.start, 'input'), c(r.min, 'input'), c(r.max, 'input'), c(r.max - r.min, 'num', `H${n}-G${n}`),
      al ? c(off, 'ofs') : null, s ? c(r.start - off, 'num', `F${n}-J${n}`) : null, al ? c(r.min - off, 'num', `G${n}-J${n}`) : null, al ? c(r.max - off, 'num', `H${n}-J${n}`) : null, c(stamp(r.t), 'cell'), c(r.note, 'cell')])); return n; };
  /* Bölge istatistiği */
  const st = [H(['x (mm)', 'Bölge', 'Başl. (°)', 'Bitiş (°)', 'n', 'Ort. R', 's (R)', 'En küçük R', 'En büyük R', 'Kullanılan s', 'Serb. der. ν', 'u_A', 'u_B', 'u_c', 'k', 'U', 'n (hizalı)', 'Ort. max (hizalı)', 'Ort. min (hizalı)', 'KT (R)', 'KT (hizalı)', 'R + U'])];
  const ec = [H(['x (mm)', 'Açı (°)', 'Okuma (hizalı)', 'cos θ', 'sin θ', 'Uydurulan', 'Kalıntı'])];
  const oz = [], pos = {}, block = new Map();
  an.forEach((a, xi) => {
    const s0 = st.length + 1, s1 = st.length + a.sectors.length, rg = q => `$${q}$${s0}:$${q}$${s1}`;
    for (const s of a.sectors) {
      const ns = s.rows.map(r => rawRow(r, a.offsets.get(r.g), a.sec)), f = q => `'Ham Veri'!$${q}$${ns[0]}:$${q}$${ns.at(-1)}`, n = st.length + 1, u = s.unc;
      const dq = v => v.length ? v.reduce((t, w) => t + (w - v.reduce((q, z) => q + z, 0) / v.length) ** 2, 0) : 0;
      pos[a.k + '|' + s.key] = n;
      const pn = `(SUM(${rg('E')})-ROWS(${rg('E')}))`;
      st.push(mark(a.sec, [c(a.x, 'x'), c(`${s.a0}–${s.a1}°`, 'center'), c(s.a0, 'x'), c(s.a1, 'x'), c(s.n, 'int', `COUNT(${f('I')})`), c(s.meanR, 'key', `AVERAGE(${f('I')})`), c(s.sR, 'num', `IF(E${n}<2,"",STDEV(${f('I')}))`),
        c(s.lo, 'num', `MIN(${f('I')})`), c(s.hi, 'num', `MAX(${f('I')})`), c(s.sUsed, 'num', `IF(E${n}>=${OWN_S_MIN_N},G${n},IF(${pn}>0,SQRT(SUM(${rg('T')})/${pn}),""))`),
        c(s.nu, 'int', `IF(E${n}>=${OWN_S_MIN_N},E${n}-1,${pn})`), c(u?.uA, 'num', `IF(J${n}="","",J${n}/SQRT(E${n}))`), c(p.d / Math.sqrt(6), 'num', `${D}/SQRT(6)`), c(u?.uc, 'num', `IF(L${n}="","",SQRT(L${n}^2+M${n}^2))`),
        c(u?.k, 'num', `IF(L${n}="","",${kF('L' + n, 'N' + n, 'K' + n)})`), c(u?.U, 'key', `IF(L${n}="","",O${n}*N${n})`), c(s.nAl, 'int', `COUNT(${f('M')})`),
        s.nAl ? c(s.M, 'num', `AVERAGE(${f('M')})`) : null, s.nAl ? c(s.m, 'num', `AVERAGE(${f('L')})`) : null, c(dq(s.R), 'ofs', `DEVSQ(${f('I')})`), s.nAl ? c(dq(s.mins) + dq(s.maxs), 'ofs', `DEVSQ(${f('L')})+DEVSQ(${f('M')})`) : null, c(s.meanR + (u?.U ?? 0), 'ofs', `F${n}+N(P${n})`)]));
    }
    /* Eksantriklik */
    const F = a.fit, er = xi + 2, e0 = ec.length + 1, e1 = ec.length + a.pts.length;
    if (F) for (const q of a.pts) { const n = ec.length + 1, t = q.ang * Math.PI / 180, fit = F.a0 + F.a * Math.cos(t) + F.b * Math.sin(t);
      ec.push(mark(a.sec, [c(a.x, 'x'), c(q.ang, 'x'), c(q.v, 'num', `AVERAGEIFS('Ham Veri'!$K:$K,'Ham Veri'!$B:$B,A${n},'Ham Veri'!$C:$C,B${n},'Ham Veri'!#SECCOL,#SEC${n})`), c(Math.cos(t), 'num', `COS(RADIANS(B${n}))`), c(Math.sin(t), 'num', `SIN(RADIANS(B${n}))`), c(fit, 'num', `$J$${er}+$K$${er}*D${n}+$L$${er}*E${n}`), c(q.v - fit, 'num', `C${n}-F${n}`)])); }
    /* Hesap */
    const n = 2 + xi, S = q => `'Bölge Detayı'!${rg(q)}`, mi = (q, fn) => `INDEX(${S('Q')},MATCH(${fn}(${S(q)}),${S(q)},0))`, LE = i => `INDEX(LINEST($C$${e0}:$C$${e1},$D$${e0}:$E$${e1}),1,${i})`;
    block.set(a.k, { s0, s1, lin: F && [c(a.sec, 'cell'), c(a.x, 'x'), c(F.a0, 'num', LE(3)), c(F.a, 'num', LE(2)), c(F.b, 'num', LE(1))] });
    const sumR = a.sectors.reduce((t, s) => t + s.meanR, 0) / a.sectors.length, E = q => `Eksantriklik!$${q}$${er}`;
    oz.push(mark(a.sec, [c(a.x, 'x'), c(a.n, 'int', `SUM(${S('E')})`), c(a.cov, 'x'), c(a.tir, 'key', `MAX(${S('R')})-MIN(${S('S')})`),
      c(a.U, 'key', `IF(N${n}="","",${kF('O' + n, 'P' + n, 'M' + n)}*P${n})`),
      c(a.verdict, 'center', `IF(${TOL}="","—",IF(D${n}-N(E${n})>${TOL},IF(E${n}="","Aşıyor (U yok)","Aşıyor"),IF(C${n}<360,"Eksik tur",IF(E${n}="","Uygun (U yok)",IF(D${n}+E${n}<=${TOL},"Uygun","Sınırda")))))`),
      c(sumR, 'num', `AVERAGE(${S('F')})`), c(Math.max(...a.sectors.map(s => s.meanR)), 'num', `MAX(${S('F')})`),
      F ? c(F.e, 'key', `SQRT(${E('K')}^2+${E('L')}^2)`) : c('', 'cell'), F ? c(F.phase, 'num', F.e < 1e-9 ? undefined : `MOD(DEGREES(ATAN2(${E('K')},${E('L')})),360)`) : c('', 'cell'),
      F ? c(F.form, 'num', `MAX(Eksantriklik!$G$${e0}:$G$${e1})-MIN(Eksantriklik!$G$${e0}:$G$${e1})`) : c('', 'cell'), c(a.drift, 'num'),
      c(a.nuA, 'int', `2*SUM(${S('Q')})-2*COUNT(${S('R')})-${a.fitted}`), c(a.sA, 'ofs', `IF(M${n}>0,SQRT(SUM(${S('U')})/M${n}),"")`),
      c(a.unc?.uA, 'ofs', `IF(N${n}="","",N${n}*SQRT(1/${mi('R', 'MAX')}+1/${mi('S', 'MIN')}))`), c(a.unc?.uc, 'ofs', `IF(N${n}="","",SQRT(O${n}^2+${D}^2/6))`), c(p.tol, 'ofs', `IF(${TOL}="","",${TOL})`), c(a.dia, 'x'), c((many ? a.sec + ' · ' : '') + 'x=' + String(a.x).replace('.', ','), 'cell'), c(a.tir + (a.U ?? 0), 'ofs', `D${n}+N(E${n})`)]));
  });
  const ex = (p.sections ?? [p]).flatMap(s => s.readings.filter(r => r.ex).sort((a, b) => a.x - b.x || byOrder(a, b)).map(r => [r, p.sections ? s.name : 'Bölüm 1']));
  if (ex.length) { raw.push([], Object.assign([{ v: 'Hariç tutulan ölçümler (hesaba girmez)', s: 'label' }], { plain: 1 })); ex.forEach(([r, s]) => rawRow(r, null, s)); }
  ec[0] = [...ec[0], ...H(['Bölüm', 'x (mm)', 'a₀', 'a (cos)', 'b (sin)'])];
  an.forEach((a, i) => { const l = block.get(a.k).lin; if (l) { const r = ec[i + 1] ??= []; l.forEach((v, j) => r[7 + j] = v); } });

  /* Rapor sayfası */
  const last = 1 + an.length, plain = r => Object.assign(r, { plain: 1 }), fillRow = (v, s, n = 8) => plain([v, ...Array(n - 1).fill({ v: '', s })]), T0 = 16, T1 = T0 + an.length - 1, W = RD.worst, ix = an.indexOf(W);
  const pick = q => `INDEX(${q}${T0}:${q}${T1},MATCH(MAX(C${T0}:C${T1}),C${T0}:C${T1},0))`, F = `F${T0}:F${T1}`, no = v => v == null || v === '' ? '—' : v, meta = (l1, v1, l2, v2, s = 'mv') => plain([c(l1, 'ml'), c(v1, s), { v: '', s: 'mv' }, null, c(l2, 'ml'), c(v2, s), { v: '', s: 'mv' }]);
  const state = a => a.verdict === '—' && a.cov < 360 ? 'Eksik tur' : a.verdict;
  const rep = [fillRow({ v: 'ŞAFT SALGI ÖLÇÜM RAPORU', s: 'band' }, 'band'), fillRow({ v: p.name + (p.partNo ? '  ·  Parça no ' + p.partNo : ''), s: 'bandSub' }, 'bandSub'), fillRow({ v: '', s: 'accent' }, 'accent'), [],
    meta('Ölçen', no(p.operator), 'Rapor tarihi', RD.today), meta('Yataklama', no(p.setup), 'Ölçüm tarihi', RD.measured), meta('Not', no(p.note), 'Ölçüm sayısı', `${RD.count} okuma, ${an.length} konum`), meta('Çözünürlük (µm)', p.d, 'TIR toleransı (µm)', p.tol, 'mi'), [],
    plain(['Sonuç', '', 'En büyük salgı (TIR)', '', 'Yeri', '', 'Tolerans kullanımı', ''].map(v => ({ v, s: 'kl' }))),
    plain([c(RD.overall, 'kv', `IF(F8="",IF(COUNTIF(${F},"Eksik*")>0,"EKSİK TUR","TOLERANS YOK"),IF(COUNTIF(${F},"Aşıyor*")>0,"UYGUN DEĞİL",IF(COUNTIF(${F},"Eksik*")>0,"EKSİK TUR",IF(COUNTIF(${F},"Sınırda*")>0,"SINIRDA",IF(COUNTIF(${F},"*(U yok)")>0,"UYGUN (U yok)","UYGUN")))))`), c('', 'kv'),
      c(W?.tir, 'kv', `MAX(C${T0}:C${T1})`), c('', 'kv'), c(W ? `x = ${W.x} mm` : '', 'kv', `"x = "&${pick('B')}&" mm"`), c('', 'kv'), c(W && p.tol != null ? W.tir / p.tol : '—', 'kp', `IF(F8="","—",C11/F8)`), c('', 'kp')]),
    plain([c('TIR + U ≤ tolerans', 'ks'), c('', 'ks'), c(W?.U ?? 'Belirsizlik için tekrar yok', 'ks', `IF(ISNUMBER(${pick('D')}),${pick('D')},"Belirsizlik için tekrar yok")`), c('', 'ks'), c(W?.sec, 'ks', pick('A')), c('', 'ks'), c('En büyük TIR / tolerans', 'ks'), c('', 'ks')]), [],
    fillRow({ v: 'Sonuçlar', s: 'sec' }, 'sec'), plain([['Bölüm', 'headL'], ['x (mm)', 'headR'], ['TIR (µm)', 'headR'], ['±U (µm)', 'headR'], ['Tolerans (µm)', 'headR'], ['Durum', 'head'], ['Kaçıklık e (µm)', 'headR'], ['Yüksek nokta', 'headR']].map(([v, s]) => ({ v, s }))),
    ...an.map((a, i) => { const n = i + 2, dash = q => `IF(Hesap!${q}${n}="","—",Hesap!${q}${n})`; return plain([c(a.sec, 'tl', `Hesap!A${n}`), c(a.x, 'tx', `Hesap!B${n}`), c(a.tir, 'tb', `Hesap!E${n}`), c(no(a.U), 'tn', dash('F')), c(no(p.tol), 'tn', 'IF($F$8="","—",$F$8)'), c(state(a), 'tc', `IF(AND(Hesap!G${n}="—",Hesap!D${n}<360),"Eksik tur",Hesap!G${n})`), c(no(a.fit?.e), 'tn', dash('J')), c(no(a.fit && a.fit.e > 1e-9 ? a.fit.phase : null), 'td', dash('K'))]); }), [],
    fillRow({ v: 'Konuma göre toplam salgı', s: 'sec' }, 'sec')], chartRow = rep.length, tall = {};
  rep.push(...Array.from({ length: 16 }, () => []), fillRow({ v: 'Değerlendirme', s: 'sec' }, 'sec')); const merges = ['A1:H1', 'A2:H2', 'B5:D5', 'F5:H5', 'B6:D6', 'F6:H6', 'B7:D7', 'F7:H7'];
  for (const r of [10, 11, 12]) for (const q of ['A:B', 'C:D', 'E:F', 'G:H']) merges.push(q.split(':').map(k => k + r).join(':'));
  for (const t of RD.notes) { rep.push(fillRow({ v: '•  ' + t, s: 'note' }, 'note')); merges.push(`A${rep.length}:H${rep.length}`); tall[rep.length - 1] = 17 * Math.ceil(t.length / 98) + 3; }
  rep.push(fillRow({ v: 'Değerlendirme, raporun oluşturulduğu andaki verilere göredir. U: yaklaşık %95 güven; komparatörün kalibrasyon belirsizliği dahil değildir.', s: 'small' }, 'small')); merges.push(`A${rep.length}:H${rep.length}`); tall[rep.length - 1] = 16;
  rep.push([], [], plain([c('Ölçen', 'sign'), c('', 'sign'), null, c('Kontrol eden', 'sign'), c('', 'sign'), null, c('Tarih / imza', 'sign'), c('', 'sign')])); tall[rep.length - 3] = 26;
  const report = { name: 'Rapor', grid: false, portrait: 1, cols: [19, 11, 13, 11, 18, 15, 16, 14], heights: { 0: 38, 1: 22, 2: 4, 9: 18, 10: 30, 11: 18, 13: 24, 14: 24, [T1 + 1]: 24, [chartRow + 16]: 24, ...Object.fromEntries(an.map((_, i) => [T0 - 1 + i, 20])), ...tall }, rows: rep, merges,
    cf: [{ ref: `F${T0}:F${T1}`, rules: [['Uygun', 'good'], ['Aşıyor', 'bad'], ['Sınırda', 'warn'], ['Eksik', 'warn']] }, { ref: 'A11:B11', rules: [['UYGUN DEĞİL', 'bad'], ['UYGUN', 'good'], ['SINIRDA', 'warn'], ['EKSİK', 'warn']] }],
    charts: an.length ? [{ title: `TIR${p.tol != null ? ' ve tolerans' : ''} (hata çubuğu ±U)`, at: [0, chartRow, 8, chartRow + 15], min0: true, gap: 140, yTitle: 'TIR (µm)', cat: { f: `Hesap!$T$2:$T$${last}`, v: an.map(a => (many ? a.sec + ' · ' : '') + 'x=' + String(a.x).replace('.', ',')) },
      series: [{ name: 'TIR', color: '257DE0', labels: 1, val: { f: `Hesap!$E$2:$E$${last}`, v: an.map(a => a.tir) }, err: { f: `Hesap!$F$2:$F$${last}`, v: an.map(a => a.U) } }, ...(p.tol != null ? [{ name: 'Tolerans', color: 'A31D1E', dash: 1, line: 1, val: { f: `Hesap!$R$2:$R$${last}`, v: an.map(() => p.tol) } }] : []), { name: 'TIR + U', color: 'FFFFFF', line: 1, ghost: 1, val: { f: `Hesap!$U$2:$U$${last}`, v: an.map(a => a.tir + (a.U ?? 0)) } }] }] : [] };
  const calc = { name: 'Hesap', hidden: 1, cols: Array(21).fill(13), freeze: [1, 1], rows: [H(['x (mm)', 'Ölçüm sayısı', 'Kapsama (°)', 'TIR', 'U (TIR)', 'Durum', 'Ort. bölge farkı', 'En büyük bölge farkı', 'Kaçıklık e', 'Yüksek nokta (°)', 'Kalan form', 'Kapanış kayması', 'ν', 's', 'u_A', 'u_c', 'Tolerans', 'Nominal çap (mm)', 'Etiket', 'TIR + U']), ...oz] };

  const secs = [...new Map(an.flatMap(a => a.sectors).map(s => [s.key, s])).values()].sort((a, b) => a.a0 - b.a0 || a.a1 - b.a1);
  const heat = { name: 'Isı Haritası', cols: [16, 12, ...secs.map(() => 11)], freeze: [2, 1], rows: [plain([{ v: 'Ortalama bölge farkı R (µm): satır x, sütun açı. Koyu renk büyük salgı.', s: 'label' }]), H(['x (mm)', ...secs.map(s => `${s.a0}–${s.a1}°`)]),
    ...an.map(a => mark(a.sec, [c(a.x, 'x'), ...secs.map(s => { const n = pos[a.k + '|' + s.key]; return n ? c(a.sectors.find(q => q.key === s.key).meanR, 'num', `'Bölge Detayı'!F${n}`) : c('', 'cell'); })]))], cf: [{ ref: `B3:${col(secs.length)}${an.length + 2}`, scale: true }] };

  /* Grafikler: her bölüm yeni sayfada; üstte 3B, altında x başına R ve polar */
  const R = (sh, q, a, b, v) => ({ f: `'${sh}'!` + shift(`$${q}$${a}:$${q}$${b}`), v }), charts = [], images = [], gr = [], breaks = [], gm = [];
  for (const g of RD.groups) {
    if (gr.length) breaks.push(gr.length); const title = many ? 'Bölüm: ' + g.name : 'Ölçüm ayrıntıları', im = pngs.find(q => q.name === g.name);
    gr.push(fillRow({ v: title, s: 'sec' }, 'sec', 12)); gm.push(gr.length - 1);
    if (im) { images.push({ at: [2, gr.length], w: 590, h: 320, data: im.data, alt: '3B görünüm: ' + g.name }); gr.push(...Array.from({ length: 17 }, () => []), plain([{ v: '3B görünüm, sapmalar abartılıdır. Renkli halkalar ölçülen kesitlerdir (koyu = büyük R), soluk yüzey tahmindir. Turuncu çizgi: kesit merkezleri.', s: 'ml' }])); }
    g.an.forEach((a, i) => { const { s0, s1 } = block.get(a.k), B = (q, v) => R('Bölge Detayı', q, s0, s1, v), S = a.sectors, cat = B('B', S.map(s => `${s.a0}–${s.a1}°`)), X = `x = ${String(a.x).replace('.', ',')} mm`;
      if (i && i % 3 === 0) breaks.push(gr.length); const r = gr.length;
      charts.push({ title: `${X}: bölge farkı R (±U)`, at: [0, r, 7, r + 14], min0: true, xTitle: 'Açı bölgesi', yTitle: 'R (µm)', cat, series: [{ name: 'Ortalama R', color: '257DE0', val: B('F', S.map(s => s.meanR)), err: B('P', S.map(s => s.unc?.U)) }, { name: 'R + U', color: 'FFFFFF', line: 1, ghost: 1, val: B('V', S.map(s => s.meanR + (s.unc?.U ?? 0))) }] },
        { title: `${X}: polar profil`, range: polarRange(S), at: [7, r, 12, r + 14], type: 'radar', cat, series: [{ name: 'Max', color: '257DE0', val: B('R', S.map(s => s.M)) }, { name: 'Min', color: 'F47230', val: B('S', S.map(s => s.m)) }] });
      gr.push(...Array.from({ length: 14 }, () => [])); });
  }

  const about = ['Bu dosya nasıl okunur?', 'Sarı hücreler girdidir: Ham Veri sayfasındaki okumaları veya Rapor sayfasındaki çözünürlük ve toleransı değiştirirsen sonuçlar ve grafikler güncellenir. Değerlendirme metni ve 3B resim sabittir. Ara hesaplar gizli Hesap ve Eksantriklik sayfalarındadır (sayfa sekmesine sağ tık → Göster).',
    'R = max − min. Bölge farkıdır; saatin sıfırından etkilenmez, bu yüzden farklı x ve farklı sıfırlar arasında karşılaştırılabilir.',
    'TIR = en büyük hizalı max − en küçük hizalı min. Yalnız aynı x içinde hesaplanır. Kapsama 360° değilse gerçek TIR daha büyük olabilir.',
    'Her x kendi içinde tek saat sıfırıyla ölçülmüş sayılır ve turların ortalaması alınır. Turlar arasındaki toplu kayma (saatin sıfırı değişse bile) ortak ölçülen bölgelerden en küçük karelerle giderilir. Tur ofsetleri uygulamada hesaplanmış sabit sayılardır.',
    `u_A = s/√n. Bölgede en az ${OWN_S_MIN_N} tekrar varsa bölgenin kendi s değeri, yoksa o x'teki tüm tekrarların havuzlanmış s değeri kullanılır.`,
    'u_B = d/√6: iki okumanın farkında saat çözünürlüğü d. Saatin kalibrasyon hatası ve düzenek etkileri dahil değildir.',
    'U = k·√(u_A² + u_B²). k, Student-t dağılımından yaklaşık %95 güven için (Welch–Satterthwaite serbestlik derecesi); çok tekrarda 2 olur. Hiç tekrar yoksa U boş kalır.',
    'Eksen kaçıklığı: r(θ) = a₀ + a·cosθ + b·sinθ uydurulur, e = √(a² + b²). Kaçıklığın TIR payı 2e kadardır. En az 4 başlangıç okuması ve noktalar arasında en çok 120° boşluk gerekir.',
    'Kalan form: kaçıklık çıkarıldıktan sonra başlangıç noktalarında kalan en büyük fark. Kapanış kayması: tur sonunda 0° okumasının tur başına göre değişimi.'];
  return [report, { name: 'Grafikler', grid: false, portrait: 1, cols: Array(12).fill(9.5), heights: Object.fromEntries(gm.map(r => [r, 24])), rows: gr, charts, images, breaks }, addSection(heat),
    addSection({ name: 'Bölge Detayı', cols: [20, 9, 13, 9, 9, 7, 10, 10, 12, 12, 11, 9, 9, 9, 9, 9, 10, 9, 11, 11, 9, 9, 9], hide: [3, 4, 10, 11, 12, 13, 14, 15, 17, 18, 19, 20, 21, 22], portrait: 1, freeze: [1, 2], heights: { 0: 34 }, rows: st }),
    addSection({ name: 'Ham Veri', cols: [20, 6, 9, 11, 11, 8, 13, 10, 10, 11, 13, 11, 11, 11, 17, 30], hide: [10, 11, 12, 13], freeze: [1, 2], heights: { 0: 34 }, rows: raw }),
    { name: 'Açıklama', grid: false, portrait: 1, cols: [110], rows: about.map((v, i) => [{ v, s: i ? 'wrap' : 'title' }]), heights: Object.fromEntries(about.map((t, i) => [i, i ? 17 * Math.ceil(t.length / 100) + 5 : 28])) },
    addSection(calc), addSection({ name: 'Eksantriklik', hidden: 1, cols: [16, 9, 9, 14, 9, 9, 11, 10, 16, 9, 10, 10, 10], freeze: [1, 0], rows: ec })];
}
export const makeXlsx = (p, pngs) => buildXlsx(reportSheets(p, pngs));
