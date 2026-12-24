// Örnek proje: tekrar üretilebilir sahte ölçümler (gerçek veri değildir).
import { sectorsOf } from './calc.js';
export function demoShaft(id) {
  const { readings, closures, diam, cur, ...p } = demoProject(id + 'a'), b = demoProject(id + 'b', Date.now() - 18e5, 23, [[1, 5, 200, 3], [15, 7, 215, 3]]);
  return { ...p, id, sec: id + 'A', sections: [{ id: id + 'A', name: 'Yatak A', readings, closures, diam, cur }, { id: id + 'B', name: 'Yatak B', readings: b.readings, closures: b.closures, diam: { 1: 25, 15: 25 }, cur: { x: 15, a0: 0, g: 3 } }] };
}
export function demoProject(id, t0 = Date.now() - 36e5, seed = 7, plan = [[1, 9, 60, 4], [25, 13, 75, 3], [50, 17, 90, 3]]) {
  const rnd = () => ((seed = seed * 16807 % 2147483647) / 2147483647 - 0.5) * 2;
  const p = { id, name: 'ÖRNEK şaft', partNo: 'ORN-001', operator: '', setup: 'İki V-blok', note: 'Uygulamanın ürettiği sahte veri', step: 45, d: 1, tol: 40, readings: [], closures: [], diam: { 1: 20, 25: 30, 50: 24 } };
  let n = 0;
  for (const [x, e, ph, turns] of plan) {
    const f = a => e * Math.cos((a - ph) * Math.PI / 180) + 2.5 * Math.cos(3 * a * Math.PI / 180);
    for (let g = 1; g <= turns; g++) {
      const zero = Math.round(rnd() * 15), rd = v => Math.round(v + zero + rnd() * 1.4);
      for (const [a0, a1] of sectorsOf(45)) {
        const v = Array.from({ length: 46 }, (_, i) => f(a0 + (a1 - a0) * i / 45)), s = rd(v[0]);
        p.readings.push({ id: id + '-' + n, x, a0, a1, g, start: s, min: Math.min(s, rd(Math.min(...v))), max: Math.max(s, rd(Math.max(...v))), t: t0 + n++ * 2e4, ex: false, note: '' });
      }
      p.closures.push({ x, g, v: p.readings.at(-8).start + Math.round(rnd()), t: t0 + n * 2e4 - 1e4 });
    }
  }
  p.cur = { x: 50, a0: 0, g: 3 };
  return p;
}
