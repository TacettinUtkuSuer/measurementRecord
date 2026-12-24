// Excel ve PDF raporlarının ortak özeti: sonuç, en kötü yer ve kısa yorumlar.
import { analyseX, xsOf } from './calc.js';

export const tr = (v, n = 1) => v == null || !isFinite(v) ? '—' : v.toLocaleString('tr-TR', { minimumFractionDigits: n, maximumFractionDigits: n }).replace('-', '−');
const xt = x => x.toLocaleString('tr-TR', { maximumFractionDigits: 3 }).replace('-', '−');
const day = t => new Date(t).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' });

export function reportData(p) {
  const secs = p.sections ?? [{ name: 'Bölüm 1', readings: p.readings, closures: p.closures, diam: p.diam }];
  const an = secs.flatMap((s, si) => { const v = { readings: s.readings, closures: s.closures, d: p.d, tol: p.tol }; return xsOf(v).map(x => ({ ...analyseX(v, x), si, k: si + '|' + x, sec: s.name, dia: s.diam?.[x] })); });
  const groups = [...new Set(an.map(a => a.si))].map(si => ({ si, name: secs[si].name, section: secs[si], an: an.filter(a => a.si === si) })), many = groups.length > 1;
  const loc = a => (many ? a.sec + ', ' : '') + `x = ${xt(a.x)} mm`, worst = an.reduce((b, a) => !b || a.tir > b.tir ? a : b, null);
  const times = secs.flatMap(s => s.readings.filter(r => !r.ex).map(r => r.t)), t0 = times.length ? day(Math.min(...times)) : '—', t1 = times.length ? day(Math.max(...times)) : '—';
  return { p, an, groups, many, loc, xt, worst, overall: overall(p, an), notes: notes(p, an, groups, loc, worst), measured: t0 === t1 ? t0 : `${t0} – ${t1}`, today: day(Date.now()), count: times.length };
}

export function overall(p, an) {
  if (p.tol == null) return an.some(a => a.cov < 360) ? 'EKSİK TUR' : 'TOLERANS YOK';
  const has = s => an.some(a => a.verdict.startsWith(s));
  return has('Aşıyor') ? 'UYGUN DEĞİL' : has('Eksik') ? 'EKSİK TUR' : has('Sınırda') ? 'SINIRDA' : an.some(a => a.U == null) ? 'UYGUN (U yok)' : 'UYGUN';
}

/** Yalnız karar için işe yarayan cümleler; her şey yolundaysa kısa kalır. */
function notes(p, an, groups, loc, worst) {
  if (!worst) return [];
  const out = [`En büyük toplam salgı ${loc(worst)} konumunda: ${worst.cov < 360 ? 'en az ' : ''}${tr(worst.tir)} µm${p.tol != null ? ` (toleransın %${Math.round(worst.tir / p.tol * 100)} kadarı)` : ''}.`];
  for (const g of groups.slice(0, 4)) {
    const a = g.an.reduce((b, q) => q.tir > b.tir ? q : b); if (!a.fit || !(a.tir > 0) || a.cov < 360) continue;
    const share = 2 * a.fit.e / a.tir, head = `${loc(a)}: `, val = `2e = ${tr(2 * a.fit.e)} µm, TIR = ${tr(a.tir)} µm`;
    out.push(head + (share >= .7 ? `salgının ana kaynağı büyük olasılıkla eksen kaçıklığı (${val}). Yüksek nokta ${tr(a.fit.phase, 0)}° yönünde.` : share <= .4 ? `salgının ana kaynağı büyük olasılıkla yüzey/form hatası, kaçıklık payı düşük (${val}).` : `salgıda hem eksen kaçıklığı hem form hatası etkili (${val}).`));
  }
  const list = f => an.filter(f).map(loc).join('; '), part = list(a => a.cov < 360), rep = list(a => a.cov >= 360 && a.U == null), shift = list(a => a.mismatch || a.drift != null && Math.abs(a.drift) > 2 * p.d), odd = list(a => a.sectors.some(s => s.outlier));
  if (part) out.push(`Tur tamamlanmadı, gerçek salgı daha büyük olabilir: ${part}.`);
  if (rep) out.push(`Tekrar ölçüm yok, belirsizlik hesaplanamadı: ${rep}.`);
  if (shift) out.push(`Saat tur sırasında kaymış olabilir, tekrar ölçüm önerilir: ${shift}.`);
  if (odd) out.push(`Aykırı görünen okuma var, kontrol edilmeli: ${odd}.`);
  return out;
}
