// Projeyi Excel sayfalarına çevirir. İstatistikler canlı formüldür; yalnız tur hizalama ofsetleri uygulamadan sayı olarak gelir.
import { analyseX, xsOf, keyOf, byOrder, P95, OWN_S_MIN_N } from './calc.js';
import { buildXlsx, col } from './xlsx.js';

const c = (v, s = 'num', f) => ({ v: v ?? '', s, f });
const H = a => a.map(v => ({ v, s: 'head' }));
const two = n => String(n).padStart(2, '0');
export const stamp = t => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`; };
const kF = (uA, uc, nu) => `TINV(${P95},IF(${uA}=0,1000000,MAX(1,INT(MIN(1000000,${nu}*(${uc}/${uA})^4)))))`;

export function reportSheets(p, png) {
  const an = xsOf(p).map(x => analyseX(p, x)), D = 'Özet!$B$7', TOL = 'Özet!$B$8';
  /* Ham veri */
  const raw = [H(['#', 'x (mm)', 'Başl. açı (°)', 'Bitiş açı (°)', 'Tur no', 'Başlangıç (µm)', 'Min (µm)', 'Max (µm)', 'Fark R (µm)', 'Tur ofseti (µm)', 'Hizalı başl.', 'Hizalı min', 'Hizalı max', 'Zaman', 'Not'])];
  const rawRow = (r, off) => { const n = raw.length + 1, al = off != null, s = al && r.start != null;
    raw.push([c(n - 1, 'int'), c(r.x, 'x'), c(r.a0, 'x'), c(r.a1, 'x'), c(r.g, 'int'), c(r.start, 'input'), c(r.min, 'input'), c(r.max, 'input'), c(r.max - r.min, 'num', `H${n}-G${n}`),
      al ? c(off, 'ofs') : null, s ? c(r.start - off, 'num', `F${n}-J${n}`) : null, al ? c(r.min - off, 'num', `G${n}-J${n}`) : null, al ? c(r.max - off, 'num', `H${n}-J${n}`) : null, c(stamp(r.t), 'cell'), c(r.note, 'cell')]); return n; };
  /* Bölge istatistiği */
  const st = [H(['x (mm)', 'Bölge', 'Başl. (°)', 'Bitiş (°)', 'n', 'Ort. R', 's (R)', 'En küçük R', 'En büyük R', 'Kullanılan s', 'Serb. der. ν', 'u_A', 'u_B', 'u_c', 'k', 'U', 'n (hizalı)', 'Ort. max (hizalı)', 'Ort. min (hizalı)', 'KT (R)', 'KT (hizalı)'])];
  const ec = [H(['x (mm)', 'Açı (°)', 'Okuma (hizalı)', 'cos θ', 'sin θ', 'Uydurulan', 'Kalıntı'])];
  const oz = [], pos = {}, block = new Map();
  an.forEach((a, xi) => {
    const s0 = st.length + 1, s1 = st.length + a.sectors.length, rg = q => `$${q}$${s0}:$${q}$${s1}`;
    for (const s of a.sectors) {
      const ns = s.rows.map(r => rawRow(r, a.offsets.get(r.g))), f = q => `'Ham Veri'!$${q}$${ns[0]}:$${q}$${ns.at(-1)}`, n = st.length + 1, u = s.unc;
      const dq = v => v.length ? v.reduce((t, w) => t + (w - v.reduce((q, z) => q + z, 0) / v.length) ** 2, 0) : 0;
      pos[a.x + '|' + s.key] = n;
      const pn = `(SUM(${rg('E')})-ROWS(${rg('E')}))`;
      st.push([c(a.x, 'x'), c(`${s.a0}–${s.a1}°`, 'center'), c(s.a0, 'x'), c(s.a1, 'x'), c(s.n, 'int', `COUNT(${f('I')})`), c(s.meanR, 'key', `AVERAGE(${f('I')})`), c(s.sR, 'num', `IF(E${n}<2,"",STDEV(${f('I')}))`),
        c(s.lo, 'num', `MIN(${f('I')})`), c(s.hi, 'num', `MAX(${f('I')})`), c(s.sUsed, 'num', `IF(E${n}>=${OWN_S_MIN_N},G${n},IF(${pn}>0,SQRT(SUM(${rg('T')})/${pn}),""))`),
        c(s.nu, 'int', `IF(E${n}>=${OWN_S_MIN_N},E${n}-1,${pn})`), c(u?.uA, 'num', `IF(J${n}="","",J${n}/SQRT(E${n}))`), c(p.d / Math.sqrt(6), 'num', `${D}/SQRT(6)`), c(u?.uc, 'num', `IF(L${n}="","",SQRT(L${n}^2+M${n}^2))`),
        c(u?.k, 'num', `IF(L${n}="","",${kF('L' + n, 'N' + n, 'K' + n)})`), c(u?.U, 'key', `IF(L${n}="","",O${n}*N${n})`), c(s.nAl, 'int', `COUNT(${f('M')})`),
        s.nAl ? c(s.M, 'num', `AVERAGE(${f('M')})`) : null, s.nAl ? c(s.m, 'num', `AVERAGE(${f('L')})`) : null, c(dq(s.R), 'ofs', `DEVSQ(${f('I')})`), s.nAl ? c(dq(s.mins) + dq(s.maxs), 'ofs', `DEVSQ(${f('L')})+DEVSQ(${f('M')})`) : null]);
    }
    /* Eksantriklik */
    const F = a.fit, er = xi + 2, e0 = ec.length + 1, e1 = ec.length + a.pts.length;
    if (F) for (const q of a.pts) { const n = ec.length + 1, t = q.ang * Math.PI / 180, fit = F.a0 + F.a * Math.cos(t) + F.b * Math.sin(t);
      ec.push([c(a.x, 'x'), c(q.ang, 'x'), c(q.v, 'num', `AVERAGEIFS('Ham Veri'!$K:$K,'Ham Veri'!$B:$B,A${n},'Ham Veri'!$C:$C,B${n})`), c(Math.cos(t), 'num', `COS(RADIANS(B${n}))`), c(Math.sin(t), 'num', `SIN(RADIANS(B${n}))`), c(fit, 'num', `$J$${er}+$K$${er}*D${n}+$L$${er}*E${n}`), c(q.v - fit, 'num', `C${n}-F${n}`)]); }
    /* Özet */
    const n = 11 + xi, S = q => `'Bölge İstatistiği'!${rg(q)}`, mi = (q, fn) => `INDEX(${S('Q')},MATCH(${fn}(${S(q)}),${S(q)},0))`, LE = i => `INDEX(LINEST($C$${e0}:$C$${e1},$D$${e0}:$E$${e1}),1,${i})`;
    block.set(a.x, { s0, s1, lin: F && [c(a.x, 'x'), c(F.a0, 'num', LE(3)), c(F.a, 'num', LE(2)), c(F.b, 'num', LE(1))] });
    const sumR = a.sectors.reduce((t, s) => t + s.meanR, 0) / a.sectors.length, E = q => `Eksantriklik!$${q}$${er}`;
    oz.push([c(a.x, 'x'), c(a.n, 'int', `SUM(${S('E')})`), c(a.cov, 'x'), c(a.tir, 'key', `MAX(${S('R')})-MIN(${S('S')})`),
      c(a.U, 'key', `IF(N${n}="","",${kF('O' + n, 'P' + n, 'M' + n)}*P${n})`),
      c(a.verdict, 'center', `IF(${TOL}="","—",IF(D${n}-N(E${n})>${TOL},IF(E${n}="","Aşıyor (U yok)","Aşıyor"),IF(C${n}<360,"Eksik tur",IF(E${n}="","Uygun (U yok)",IF(D${n}+E${n}<=${TOL},"Uygun","Sınırda")))))`),
      c(sumR, 'num', `AVERAGE(${S('F')})`), c(Math.max(...a.sectors.map(s => s.meanR)), 'num', `MAX(${S('F')})`),
      F ? c(F.e, 'key', `SQRT(${E('K')}^2+${E('L')}^2)`) : c('', 'cell'), F ? c(F.phase, 'num', F.e < 1e-9 ? undefined : `MOD(DEGREES(ATAN2(${E('K')},${E('L')})),360)`) : c('', 'cell'),
      F ? c(F.form, 'num', `MAX(Eksantriklik!$G$${e0}:$G$${e1})-MIN(Eksantriklik!$G$${e0}:$G$${e1})`) : c('', 'cell'), c(a.drift, 'num'),
      c(a.nuA, 'int', `2*SUM(${S('Q')})-2*COUNT(${S('R')})-${a.fitted}`), c(a.sA, 'ofs', `IF(M${n}>0,SQRT(SUM(${S('U')})/M${n}),"")`),
      c(a.unc?.uA, 'ofs', `IF(N${n}="","",N${n}*SQRT(1/${mi('R', 'MAX')}+1/${mi('S', 'MIN')}))`), c(a.unc?.uc, 'ofs', `IF(N${n}="","",SQRT(O${n}^2+${D}^2/6))`), c(p.tol, 'ofs', `IF(${TOL}="","",${TOL})`), c(p.diam?.[a.x], 'x')]);
  });
  const ex = p.readings.filter(r => r.ex).sort((a, b) => a.x - b.x || byOrder(a, b));
  if (ex.length) { raw.push([], [{ v: 'Hariç tutulan ölçümler (hesaba girmez)', s: 'label' }]); ex.forEach(r => rawRow(r, null)); }
  ec[0] = [...ec[0], null, ...H(['x (mm)', 'a₀', 'a (cos)', 'b (sin)'])];
  an.forEach((a, i) => { const l = block.get(a.x).lin; if (l) { const r = ec[i + 1] ??= []; l.forEach((v, j) => r[8 + j] = v); } });

  const last = 10 + an.length, info = (l, v, s = 'inputText') => [{ v: l, s: 'label' }, { v: v ?? '', s }];
  const summary = { name: 'Özet', grid: false, cols: [30, 12, 12, 12, 12, 18, 12, 12, 14, 14, 14, 14, 9, 9, 9, 9, 10, 11], freeze: [10, 1], heights: { 0: 26, 9: 46 },
    rows: [[{ v: 'Şaft salgı ölçüm raporu: ' + p.name, s: 'title' }], info('Parça no', p.partNo), info('Ölçen', p.operator), info('Rapor tarihi', stamp(Date.now())), info('Referans / yataklama', p.setup), info('Not', p.note),
      info('Saat çözünürlüğü (µm)', p.d, 'input'), info('TIR toleransı (µm)', p.tol, 'input'), [],
      H(['x (mm)', 'Ölçüm sayısı', 'Kapsama (°)', 'TIR (µm)', 'U (TIR) (µm)', 'Durum', 'Ort. bölge farkı', 'En büyük bölge farkı', 'Eksen kaçıklığı e', 'Yüksek nokta (°)', 'Kalan form (µm)', 'Kapanış kayması', 'ν', 's', 'u_A', 'u_c', 'Tolerans', 'Nominal çap (mm)']), ...oz],
    cf: [{ ref: `F11:F${last}`, rules: [['Uygun', 'good'], ['Aşıyor', 'bad'], ['Sınırda', 'warn'], ['Eksik', 'warn']] }] };

  const secs = [...new Map(an.flatMap(a => a.sectors).map(s => [s.key, s])).values()].sort((a, b) => a.a0 - b.a0 || a.a1 - b.a1);
  const heat = { name: 'Isı Haritası', cols: [12, ...secs.map(() => 11)], freeze: [2, 1], rows: [[{ v: 'Ortalama bölge farkı R (µm): satır x, sütun açı', s: 'label' }], H(['x (mm)', ...secs.map(s => `${s.a0}–${s.a1}°`)]),
    ...an.map(a => [c(a.x, 'x'), ...secs.map(s => { const n = pos[a.x + '|' + s.key]; return n ? c(a.sectors.find(q => q.key === s.key).meanR, 'num', `'Bölge İstatistiği'!F${n}`) : c('', 'cell'); })])], cf: [{ ref: `B3:${col(secs.length)}${an.length + 2}`, scale: true }] };

  const R = (sh, q, a, b, v) => ({ f: `'${sh}'!$${q}$${a}:$${q}$${b}`, v }), O = (q, v) => R('Özet', q, 11, last, v);
  const charts = [{ title: `Toplam salgı (TIR) – x${p.tol != null ? ' ve tolerans' : ''} (hata çubuğu ±U)`, at: [0, 1, 18, 19], min0: true, xTitle: 'x (mm)', yTitle: 'TIR (µm)', cat: O('A', an.map(a => a.x)),
    series: [{ name: 'TIR', color: '257DE0', val: O('D', an.map(a => a.tir)), err: O('E', an.map(a => a.U)) }, ...(p.tol != null ? [{ name: 'Tolerans', color: '666666', dash: 1, line: 1, val: O('Q', an.map(() => p.tol)) }] : [])] }];
  an.forEach((a, i) => { const { s0, s1 } = block.get(a.x), B = (q, v) => R('Bölge İstatistiği', q, s0, s1, v), r = 20 + i * 19, S = a.sectors, cat = B('B', S.map(s => `${s.a0}–${s.a1}°`));
    charts.push({ title: `x = ${a.x} mm: bölge farkı R (±U)`, at: [0, r, 6, r + 18], min0: true, xTitle: 'Açı bölgesi', yTitle: 'R (µm)', cat, series: [{ name: 'Ortalama R', color: '257DE0', val: B('F', S.map(s => s.meanR)), err: B('P', S.map(s => s.unc?.U)) }] },
      { title: `x = ${a.x} mm: standart sapma s`, at: [6, r, 12, r + 18], min0: true, xTitle: 'Açı bölgesi', yTitle: 's (µm)', cat, series: [{ name: 's', color: '257DE0', val: B('G', S.map(s => s.sR)) }] },
      { title: `x = ${a.x} mm: polar profil (µm)`, at: [12, r, 18, r + 18], type: 'radar', cat, series: [{ name: 'Max', color: '257DE0', val: B('R', S.map(s => s.M)) }, { name: 'Min', color: 'F47230', val: B('S', S.map(s => s.m)) }] }); });

  const about = ['Bu dosya nasıl okunur?', 'Sarı hücreler girdidir: Ham Veri sayfasındaki okumaları veya Özet sayfasındaki çözünürlük ve toleransı değiştirirsen istatistikler ve grafikler güncellenir.',
    'R = max − min. Bölge farkıdır; saatin sıfırından etkilenmez, bu yüzden farklı x ve farklı sıfırlar arasında karşılaştırılabilir.',
    'TIR = en büyük hizalı max − en küçük hizalı min. Yalnız aynı x içinde hesaplanır. Kapsama 360° değilse gerçek TIR daha büyük olabilir.',
    'Her x kendi içinde tek saat sıfırıyla ölçülmüş sayılır ve turların ortalaması alınır. Turlar arasındaki toplu kayma (saatin sıfırı değişse bile) ortak ölçülen bölgelerden en küçük karelerle giderilir. Tur ofsetleri uygulamada hesaplanmış sabit sayılardır.',
    `u_A = s/√n. Bölgede en az ${OWN_S_MIN_N} tekrar varsa bölgenin kendi s değeri, yoksa o x'teki tüm tekrarların havuzlanmış s değeri kullanılır.`,
    'u_B = d/√6: iki okumanın farkında saat çözünürlüğü d. Saatin kalibrasyon hatası ve düzenek etkileri dahil değildir.',
    'U = k·√(u_A² + u_B²). k, Student-t dağılımından yaklaşık %95 güven için (Welch–Satterthwaite serbestlik derecesi); çok tekrarda 2 olur. Hiç tekrar yoksa U boş kalır.',
    'Eksen kaçıklığı: r(θ) = a₀ + a·cosθ + b·sinθ uydurulur, e = √(a² + b²). Kaçıklığın TIR payı 2e kadardır. En az 4 başlangıç okuması ve noktalar arasında en çok 120° boşluk gerekir.',
    'Kalan form: kaçıklık çıkarıldıktan sonra başlangıç noktalarında kalan en büyük fark. Kapanış kayması: tur sonunda 0° okumasının tur başına göre değişimi.'];
  return [summary, { name: 'Bölge İstatistiği', cols: [9, 12, 9, 9, 7, 9, 9, 10, 10, 11, 9, 9, 9, 9, 9, 9, 9, 11, 11, 9, 9], freeze: [1, 2], heights: { 0: 34 }, rows: st },
    { name: 'Grafikler', grid: false, rows: [[{ v: 'Grafikler', s: 'title' }]], charts }, ...(png ? [{ name: '3B Görünüm', grid: false, rows: [[{ v: '3B görünüm (sapmalar abartılıdır)', s: 'title' }], [{ v: 'Dolu bantlar ölçülen x konumlarıdır, renk ortalama R (koyu = büyük). Aradaki soluk yüzey tahmindir. Turuncu çizgi kesit merkezlerini, kesikli çizgi dönme eksenini gösterir.', s: 'muted' }]], images: [{ at: [0, 3], w: 980, h: 532, data: png, alt: 'Şaftın 3B görünümü' }] }] : []), heat, { name: 'Eksantriklik', cols: [9, 9, 14, 9, 9, 11, 10, 4, 9, 10, 10, 10], freeze: [1, 0], rows: ec },
    { name: 'Ham Veri', cols: [6, 9, 11, 11, 8, 13, 10, 10, 11, 13, 11, 11, 11, 17, 30], freeze: [1, 2], heights: { 0: 34 }, rows: raw },
    { name: 'Açıklama', grid: false, cols: [120], rows: about.map((v, i) => [{ v, s: i ? 'wrap' : 'title' }]), heights: Object.fromEntries(about.map((t, i) => [i, i ? 18 * Math.ceil(t.length / 115) : 26])) }];
}
export const makeXlsx = (p, png) => buildXlsx(reportSheets(p, png));
