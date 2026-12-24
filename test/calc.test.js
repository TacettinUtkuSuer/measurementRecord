import test from 'node:test'; import assert from 'node:assert/strict';
import { turnFor, analyseX, sectorsOf, tinv, fitEccentricity, checkReading, coverage, outlierIndex, verdict } from '../js/calc.js';
import { makeXlsx } from '../js/report.js'; import { profileOf, buildScene } from '../js/view3d.js'; import { subtractX, attach, moveX, newSection } from '../js/store.js'; import { shift, reportSheets } from '../js/report.js'; import { demoShaft, demoProject } from '../js/demo.js';
const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);
let id = 0; const R = (a0, a1, min, max, g = 1, start = null, x = 1) => ({ id: ++id, x, a0, a1, g, start, min, max, t: id, ex: false });
const P = readings => ({ d: 1, tol: null, readings, closures: [] });

test('t tablosu', () => { near(tinv(.05, 1), 12.706); near(tinv(.05, 10), 2.228); near(tinv(.05, 100), 1.984); near(tinv(.0455, 1e7), 2); });
test('bölge adımı 360 bölmese de turu kapatır', () => { assert.deepEqual(sectorsOf(100).at(-1), [300, 360]); assert.equal(sectorsOf(45).length, 8); assert.equal(coverage(sectorsOf(70).map(([a0, a1]) => ({ a0, a1 }))), 360); });
test('TIR bölge farkından ayrı hesaplanır', () => { const a = analyseX(P([R(0, 180, 20, 40), R(180, 360, 35, 60)]), 1); assert.equal(a.tir, 40); assert.equal(a.sectors[0].meanR, 20); assert.equal(a.U, null); });
test('karışık sıra ve farklı sıfırlar ortak noktadan hizalanır', () => {
  const a = analyseX(P([R(240, 360, 5, 15, 2), R(0, 120, 0, 10), R(120, 240, 110, 130, 2), R(120, 240, 10, 30)]), 1);
  assert.equal(a.cov, 360); near(a.offsets.get(2), 100); near(a.tir, 125); });
test('bir x tek sıfır sayılır; tur ortasında kayma uyarılır', () => {
  const ok = analyseX(P([R(0, 180, 0, 10), R(180, 360, 5, 15, 2)]), 1); assert.equal(ok.cov, 360); assert.equal(ok.tir, 15); assert.equal(ok.mismatch, null);
  assert.ok(analyseX(P([R(0, 180, 0, 10), R(180, 360, 500, 510)]), 1).mismatch); });
test('tam tur bitince yeni tur açılır, sıfırı farklı turların ortalaması doğru kalır', () => {
  const p = P([R(0, 180, 0, 10), R(180, 360, 5, 30)]); assert.equal(turnFor(p, 1, 1, 0, false), 2); assert.equal(turnFor(p, 1, 1, 180, false), 1); assert.equal(turnFor(p, 1, 1, 0, true), 1);
  p.readings.push(R(0, 180, 200, 210, 2), R(180, 360, 205, 230, 2)); const a = analyseX(p, 1); near(a.tir, 30); near(a.sA, 0); });
test('hariç tutulan ölçüm hesaba girmez', () => { const p = P([R(0, 360, 0, 10), R(0, 360, 0, 99)]); p.readings[1].ex = true; assert.equal(analyseX(p, 1).tir, 10); });
test('belirsizlik elle hesapla uyuşur', () => { const u = analyseX(P([R(0, 360, 0, 10), R(0, 360, 0, 12), R(0, 360, 0, 14)]), 1).sectors[0].unc; near(u.uA, 2 / Math.sqrt(3)); near(u.uB, 1 / Math.sqrt(6)); near(u.uc, 1.2247); });
test('eksen kaçıklığı geri bulunur', () => { const f = fitEccentricity(sectorsOf(45).map(([a]) => ({ ang: a, v: 7 + 5 * Math.cos((a - 60) * Math.PI / 180) }))); near(f.e, 5); near(f.phase, 60); near(f.form, 0); assert.equal(fitEccentricity([0, 45, 90, 135].map(ang => ({ ang, v: 1 }))), null); });
test('giriş kontrolleri', () => { const p = P([R(0, 45, 0, 10)]); assert.ok(checkReading(p, R(45, 90, 1, 5, 1, 9)).error); assert.ok(checkReading(p, R(45, 90, 50, 60)).warn); assert.ok(checkReading(p, R(0, 45, 50, 60)).warn); assert.deepEqual(checkReading(p, R(45, 90, 9, 20)), {}); });
test('3B profil başlangıç okumalarından geçer', () => { const p = demoProject('d', 0), a = analyseX(p, 50), f = profileOf(a); for (const q of a.pts) near(f.f(q.ang), q.v - a.fit.a0); near(f.center[0], a.fit.a); });
test('aykırı değer', () => { assert.equal(outlierIndex([20, 21, 20, 19, 20, 45], 1), 5); assert.equal(outlierIndex([20, 20, 20, 21], 1), -1); });
test('karar kuralı', () => { const v = o => verdict({ cov: 360, tol: 40, ...o }); assert.equal(v({ tir: 30, U: 3 }), 'Uygun'); assert.equal(v({ tir: 39, U: 3 }), 'Sınırda'); assert.equal(v({ tir: 50, U: 3 }), 'Aşıyor'); assert.equal(v({ tir: 30, U: 3, cov: 90 }), 'Eksik tur'); });
test('xlsx üretilir', () => { const b = makeXlsx(demoProject('d', 0)); assert.equal(String.fromCharCode(b[0], b[1]), 'PK'); });
test('3B eşit aralık uzak x konumlarını eşit dizer', () => { const an = [0, 10, 500].map(x => analyseX(P([R(0, 360, 0, 10, 1, null, x)]), x)), sc = buildScene({}, an, true); near(sc.sx(10), 0); near(sc.sx(500), -sc.sx(0)); near(sc.sx(500), sc.len / 2); });
test('eski kayıt tek bölüme çevrilir, veri kaybolmaz', () => { const r = [R(0, 360, 0, 10)], p = attach({ id: 'a', d: 1, readings: r, closures: [], cur: { x: 1, a0: 0, g: 1 } }); assert.equal(p.readings, r); const q = attach(JSON.parse(JSON.stringify(p))); assert.equal(q.sections.length, 1); assert.equal(q.readings.length, 1); assert.equal(q.cur.x, 1); assert.ok(!('readings' in JSON.parse(JSON.stringify(p)))); });
test('x bölümler arasında taşınır, çakışan x taşınmaz', () => { const a = { ...newSection('A'), readings: [R(0, 360, 0, 10), R(0, 360, 0, 9, 1, null, 7)], diam: { 7: 30 }, cur: { x: 7, a0: 0, g: 1 } }, b = newSection('B'); assert.ok(moveX(a, b, 7)); assert.equal(b.readings.length, 1); assert.equal(b.diam[7], 30); assert.equal(a.cur.x, 1); assert.equal(b.cur.x, 7); b.readings.push(R(0, 360, 0, 1)); assert.equal(moveX(a, b, 1), false); assert.equal(a.readings.length, 1); });
test('Excel başvuruları bölüm sütunu için kayar', () => { assert.equal(shift("MOD(DEGREES(ATAN2(X!$K$2,Z9)),360)+SUM('Ham Veri'!$K:$K)"), "MOD(DEGREES(ATAN2(X!$L$2,AA9)),360)+SUM('Ham Veri'!$L:$L)"); const s = reportSheets(demoShaft('d')); assert.equal(s[0].rows.length, 15); assert.equal(s[0].rows[13][0].v, 'Yatak B'); });
test('x değerleri topluca kayar, sonuç değişmez', () => { const s = { ...newSection('A'), readings: [R(0, 360, 0, 10, 1, 3, 101), R(0, 360, 2, 9, 1, null, 125.1)], closures: [{ x: 101, g: 1, v: 3, t: 1e9 }], diam: { 101: 20 }, cur: { x: 101, a0: 0, g: 1 }, d: 1 }; const t = analyseX(s, 101).tir; subtractX(s, 100); assert.deepEqual(s.readings.map(r => r.x), [1, 25.1]); assert.equal(s.closures[0].x, 1); assert.deepEqual(s.diam, { 1: 20 }); assert.equal(s.cur.x, 1); assert.equal(analyseX(s, 1).tir, t); assert.equal(analyseX(s, 1).drift, 0); });
