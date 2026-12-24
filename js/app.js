import { analyseX, xsOf, sectorsOf, checkReading, turnFor, coverage, round } from './calc.js';
import { buildScene, mount, snapshot, HOME } from './view3d.js';
import { makeXlsx, stamp } from './report.js';
import { uid, newSection, attach, activeSection, countOf, moveX, subtractX } from './store.js';
import { makePdf } from './pdfreport.js';
import { parseFont } from './pdf.js';
import { demoShaft } from './demo.js';
import { esc, fmt, columns, polar, heat, ring } from './charts.js';

const $ = s => document.querySelector(s), KEY = 'saft-salgi-v1';
const newProject = name => attach({ id: uid(), name, partNo: '', operator: '', setup: '', note: '', step: 45, d: 1, tol: null });
let db, P, tab = 'olc', resX = null, closing = null, filterX = null, toastT, draft = {}, field = null, view = { ...HOME }, scene = null, repaint = null, cut = { from: null, to: null, even: false };

function load() { try { db = JSON.parse(localStorage.getItem(KEY)); } catch { db = null; } db ??= { projects: [], active: null, stay: false }; db.projects.forEach(attach); P = db.projects.find(p => p.id === db.active) ?? db.projects[0] ?? null; }
function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); return true; } catch { toast('Kayıt başarısız: tarayıcı depolaması dolu veya kapalı. JSON yedeği al!'); return false; } }
export function num(s) { s = String(s ?? '').trim().replace(/[−–]/g, '-').replace(',', '.'); return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? +s : null; }
const show = v => v == null ? '' : String(v).replace('.', ',');

function toast(text, undo) {
  const t = $('#toast'); t.innerHTML = `${undo ? '<button>Geri al</button>' : ''}<span>${esc(text)}</span>`; t.classList.add('show');
  if (undo) t.querySelector('button').onclick = () => { t.classList.remove('show'); undo(); };
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), undo ? 7000 : 4000);
}
/** Değişikliği uygular, kaydeder ve tek dokunuşla geri alınabilir yapar. */
function commit(fn, text) {
  const pid = P.id, before = JSON.stringify(P); fn(); save(); render();
  if (text) toast(text, () => { const i = db.projects.findIndex(p => p.id === pid); if (i < 0) return; db.projects[i] = attach(JSON.parse(before)); P = db.projects[i]; db.active = pid; closing = null; draft = {}; save(); render(); });
}

/* ---------- Konum ve tur yönetimi ---------- */
const secs = () => sectorsOf(P.step), curSec = () => secs().find(s => s[0] === P.cur.a0) ?? secs()[0];
const latest = () => P.readings.reduce((b, r) => !b || r.t >= b.t ? r : b, null);
const maxG = x => Math.max(0, ...P.readings.filter(r => r.x === x).map(r => r.g));
const turnDone = (x, g) => coverage(P.readings.filter(r => r.x === x && r.g === g && !r.ex)) >= 360;
function goX(x) {
  if (P.cur?.x === x) return;
  // Yarım kalan tur aynı sıfırla sürer. Tamamlanmış x'e saat başka yerden dönüyorsa yeni tur açılır.
  const g = Math.max(1, maxG(x));
  P.cur = { x, a0: 0, g: latest()?.x !== x && turnDone(x, g) ? g + 1 : g }; draft = {}; closing = null; field = null; save();
}
function goSec(a0) { P.cur.a0 = a0; draft = {}; closing = null; field = 'start'; save(); renderMeasure(true); }

/* ---------- Ölçüm ekranı ---------- */
function dial() {
  const all = P.readings.filter(r => r.x === P.cur.x && !r.ex), S = secs(), c = curSec(), few = S.length <= 12;
  const cnt = S.map(([a, b]) => all.filter(r => r.a0 === a && r.a1 === b).length);
  const mid = (a, r) => { const t = (a - 90) * Math.PI / 180; return [100 + r * Math.cos(t), 100 + r * Math.sin(t)]; };
  const arcs = S.map(([a, b], i) => { const on = a === c[0], [x, y] = mid((a + b) / 2, 74);
    return `<path class="sec" data-act="sec" data-v="${a}" role="button" aria-label="${a}–${b}°, ${cnt[i]} ölçüm" d="${ring(100, 52, on ? 97 : 92, a, b)}" fill="${on ? 'var(--s2)' : cnt[i] ? 'var(--s1)' : 'var(--grid)'}" fill-opacity="${on ? 1 : cnt[i] ? Math.min(1, .3 + cnt[i] * .2) : 1}"/>${few ? `<text x="${x}" y="${y}">${cnt[i] || ''}</text>` : ''}`; }).join('');
  const [x, y] = mid(c[0], 44);
  return `<svg class="dial" viewBox="0 0 200 200" aria-label="Şaft açı bölgeleri">${arcs}<circle cx="100" cy="100" r="46" fill="var(--bg)" stroke="var(--line)"/><line x1="100" y1="100" x2="${x}" y2="${y}" stroke="var(--s2)" stroke-width="5" stroke-linecap="round"/><circle cx="100" cy="100" r="5" fill="var(--ink)"/></svg>`;
}
const inp = (k, label, v) => `<label>${label}<input id="f-${k}" data-f="${k}" inputmode="none" autocomplete="off" enterkeyhint="next" value="${esc(v ?? '')}"></label>`;
const pad = last => `<div class="pad" aria-label="Sayı tuşları">${['1', '2', '3', '⌫', '4', '5', '6', '±', '7', '8', '9'].map(k => `<button data-key="${k}"${k === '⌫' ? ' aria-label="Sil"' : ''}>${k}</button>`).join('')}<button class="primary next" data-key="next">${last}</button><button data-key="C">C</button><button data-key="0">0</button><button data-key=",">,</button></div>`;

function renderMeasure(focus) {
  const m = $('#measure');
  if (!P) { m.innerHTML = `<div class="card"><h2>Hoş geldin</h2><p class="sub">Şaftı bölge bölge döndürüp saatin en küçük ve en büyük değerini girersin. Uygulama her adımda ne yapacağını söyler; salgıyı ve belirsizliği hesaplar.</p><div class="row" style="margin-top:10px"><button class="primary" data-act="newP">Yeni şaft başlat</button><button data-act="demo">Örnek veriyi gör</button></div></div>`; return; }
  const xs = [...new Set([...P.readings.map(r => r.x), ...(P.cur ? [P.cur.x] : [])])].sort((a, b) => a - b);
  const chips = `<div class="chips" aria-label="Eksenel konum">${xs.map(x => `<button data-act="x" data-v="${x}" class="${x === P.cur?.x ? 'on' : ''}">x = ${fmt(x, 3)}</button>`).join('')}<button data-act="newX">+ Yeni x</button></div>`;
  if (!P.cur) { m.innerHTML = chips + `<div class="card"><h2>İlk eksenel konum</h2><p class="sub">Saatin şaft boyunca durduğu yeri (x, mm) gir. Sonra şaftın üzerine 0° için bir çizgi işaretle.</p><button class="primary" data-act="newX">x konumu ekle</button></div>`; return; }
  const c = curSec(), S = secs(), here = P.readings.filter(r => r.x === P.cur.x && !r.ex), done = k => here.some(r => r.a0 === k[0] && r.a1 === k[1]);
  const same = here.filter(r => r.g === P.cur.g), prev = same.filter(r => r.a1 % 360 === c[0]).sort((a, b) => b.t - a.t)[0], n = here.filter(r => r.a0 === c[0] && r.a1 === c[1]).length, miss = S.find(s => !done(s));
  let body;
  if (closing) body = `<div class="guide">${dial()}<div class="grow"><p class="step"><b>Tur bitti, tekrar 0°'desin.</b><br>Saat şimdi kaç gösteriyor?</p><p class="sub">Tur başında ${fmt(closing.start)} idi. Fark büyükse saat kaymıştır.</p></div></div><div class="fields one">${inp('close', '0° kapanış okuması (µm)', draft.close)}</div><div id="msg"></div>${pad('Kaydet')}<button class="link" data-act="skipClose">Atla</button>`;
  else body = `<div class="guide">${dial()}<div class="grow"><p class="step">1. <b>${c[0]}°</b> çizgisine getir, okumayı gir.<br>2. <b>${c[1]}°</b> çizgisine kadar yavaşça döndür, iki uç değeri gir.</p><p class="sub">${n ? `${n} ölçüm var. ` : ''}${prev ? `Okuma ${fmt(prev.min)} … ${fmt(prev.max)} arasında olmalı (önceki bölge).` : ''}</p></div></div>
    <div class="fields">${inp('start', `${c[0]}°'de (ops.)`, draft.start)}${inp('min', 'Uç değer 1', draft.min)}${inp('max', 'Uç değer 2', draft.max)}</div><div id="msg"></div>${pad('İleri')}
    <div class="row" style="margin-top:8px;justify-content:space-between"><span class="row" style="flex-wrap:nowrap"><button data-act="prevS" aria-label="Önceki bölge">◀</button><b>${c[0]}–${c[1]}°</b><button data-act="nextS" aria-label="Sonraki bölge">▶</button></span>${miss && done(c) ? `<button class="link" data-act="sec" data-v="${miss[0]}">Eksik: ${miss[0]}–${miss[1]}°</button>` : ''}<button data-act="stay" aria-pressed="${!!db.stay}">${db.stay ? '⟳ Aynı bölgede kal' : '→ Sonrakine geç'}</button></div>`;
  m.innerHTML = chips + `<div class="card">${body}</div><div class="card row" style="justify-content:space-between"><span class="sub grow"><b>Tur ${turnFor(P, P.cur.x, P.cur.g, c[0], db.stay)}</b> · Saat tur ortasında oynadıysa veya sıfırlandıysa:</span><button data-act="restart">Turu baştan al</button></div>`;
  $('#measure .chips .on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  if (focus) focusField(closing ? 'close' : field ?? 'start');
}
function focusField(k) { const e = $('#f-' + k); if (e) { field = k; e.focus({ preventScroll: true }); e.select(); } }
const order = () => closing ? ['close'] : ['start', 'min', 'max'];
const msg = (cls, t, extra = '') => { $('#msg').innerHTML = t ? `<div class="msg ${cls}" role="alert">${esc(t)}${extra}</div>` : ''; };

function next() {
  const o = order(), i = o.indexOf(field ?? o[0]);
  if (i < o.length - 1) return focusField(o[i + 1]);
  closing ? saveClosing() : saveReading();
}
function readDraft() {
  for (const k of ['start', 'min', 'max']) { const raw = (draft[k] ?? '').trim(); if (raw && num(raw) == null) { msg('err', `"${raw}" sayı değil.`); focusField(k); return null; } }
  const [a0, a1] = curSec(), r = { id: uid(), x: P.cur.x, a0, a1, g: turnFor(P, P.cur.x, P.cur.g, a0, db.stay), start: num(draft.start), min: num(draft.min), max: num(draft.max), t: Date.now(), ex: false, note: '' };
  for (const k of ['min', 'max']) if (r[k] == null) { msg('err', 'İki uç değeri de gir. Hangisinin büyük olduğu önemli değil.'); focusField(k); return null; }
  [r.min, r.max] = [Math.min(r.min, r.max), Math.max(r.min, r.max)];
  return r;
}
function saveReading(force) {
  const r = readDraft(); if (!r) return;
  const k = checkReading(P, r);
  if (k.error) return msg('err', k.error);
  if (k.warn && !force) return msg('wrn', k.warn, '<br><button class="link" data-act="force">Yine de kaydet</button><button class="link" data-act="restart">Saat oynadı, turu baştan al</button>');
  commit(() => {
    P.readings.push(r); P.cur.g = r.g; draft = {}; field = 'start'; resX = r.x;
    if (!db.stay) {
      const S = secs(), i = S.findIndex(s => s[0] === r.a0); P.cur.a0 = S[(i + 1) % S.length][0];
      const st = r.a1 === 360 && P.readings.filter(o => !o.ex && o.x === r.x && o.g === r.g && o.a0 === 0 && o.start != null && o.id !== r.id)[0];
      closing = st ? { x: r.x, g: r.g, start: st.start } : null;
    }
  }, `${r.a0}–${r.a1}° kaydedildi: R = ${fmt(r.max - r.min)} µm`);
  focusField(closing ? 'close' : 'start'); navigator.vibrate?.(15);
}
function saveClosing() {
  const v = num(draft.close); if (v == null) return msg('err', 'Bir sayı gir veya atla.');
  const c = closing, dr = round(v - c.start);
  commit(() => { P.closures.push({ x: c.x, g: c.g, v, t: Date.now() }); closing = null; draft = { start: show(v) }; field = 'min'; }, `Kapanış kayması ${fmt(dr)} µm${Math.abs(dr) > 2 * P.d ? ': yüksek, turu tekrarlaman iyi olur' : ''}`);
  focusField('min');
}
function press(k) {
  if (k === 'next') return next();
  const e = $('#f-' + (field ?? order()[0])); if (!e) return;
  let v = e.value; const all = document.activeElement === e && e.selectionStart === 0 && e.selectionEnd === v.length && v.length;
  if (k === 'C') v = ''; else if (k === '⌫') v = all ? '' : v.slice(0, -1); else if (k === '±') v = v.startsWith('-') ? v.slice(1) : '-' + v;
  else { if (all) v = ''; if (k !== ',' || !v.includes(',')) v += k; }
  e.value = v; draft[e.dataset.f] = v; e.focus({ preventScroll: true }); e.setSelectionRange(v.length, v.length); msg('', '');
}

/* ---------- Sonuçlar ---------- */
const excelButtons = () => `<button class="primary" data-act="pdf">PDF indir</button><button data-act="xlsx">Excel indir</button>${navigator.canShare ? '<button data-act="share">Paylaş</button>' : ''}`;
function overview() {
  if (!P || P.sections.length < 2) return '';
  return `<div class="card"><div class="row"><h2 class="grow">Tüm bölümler</h2>${countOf(P) ? excelButtons() : ''}</div><p class="sub">PDF ve Excel ${P.sections.length} bölümün hepsini içerir.</p><div class="scroll"><table><tr><th>Bölüm</th><th>x</th><th>Max TIR (µm)</th>${P.tol != null ? '<th>Durum</th>' : ''}</tr>${P.sections.map(s => { const an = analyseSec(s), w = an.reduce((b, a) => !b || a.tir > b.tir ? a : b, null);
    return `<tr><td><button class="link" data-act="openS" data-v="${s.id}">${s.id === activeSection(P).id ? '✓ ' : ''}${esc(s.name)}</button></td><td>${an.length}</td><td>${w ? `<b>${w.cov < 360 ? '≥ ' : ''}${pm(w.tir, w.U)}</b><br><span class="sub">x = ${fmt(w.x, 3)}</span>` : '—'}</td>${P.tol != null ? `<td>${w ? tag((an.find(a => a.verdict.startsWith('Aşıyor')) ?? an.find(a => a.verdict === 'Eksik tur') ?? an.find(a => a.verdict === 'Sınırda') ?? w).verdict) : '—'}</td>` : ''}</tr>`; }).join('')}</table></div></div>`;
}
const TAG = { Uygun: ['good', '✓'], 'Uygun (U yok)': ['good', '✓'], Aşıyor: ['bad', '✕'], 'Aşıyor (U yok)': ['bad', '✕'], Sınırda: ['warn', '!'], 'Eksik tur': ['warn', '◔'] };
const tag = v => TAG[v] ? `<span class="tag ${TAG[v][0]}">${TAG[v][1]} ${v}</span>` : '—';
const pm = (v, U) => fmt(v) + (U != null ? ` ± ${fmt(U)}` : '');
function results() {
  const xs = P ? xsOf(P) : []; if (!xs.length) return `${overview()}<div class="card"><h2>Sonuçlar</h2><p class="sub">İlk ölçümü kaydedince tablo ve grafikler burada görünür.</p></div>`;
  const an = xs.map(x => analyseX(P, x)), a = an.find(q => q.x === resX) ?? an.at(-1); resX = a.x;
  const wr = [];
  if (a.cov < 360) wr.push(`Turun ${fmt(a.cov)}° kadarı ölçüldü: gerçek TIR bundan büyük olabilir.`);
  if (a.mismatch) wr.push(`${a.mismatch.map(s => `${s.a0}–${s.a1}°`).join(' ile ')} uyuşmuyor. Saat tur ortasında oynamış olabilir; o turu baştan al.`);
  if (a.U == null) wr.push('Belirsizlik için en az bir bölgeyi (tercihen tüm turu) tekrar ölç.');
  if (a.drift != null && Math.abs(a.drift) > 2 * P.d) wr.push(`Kapanış kayması ${fmt(a.drift)} µm: saat tur sırasında kaymış olabilir.`);
  for (const s of a.sectors) if (s.outlier) wr.push(`${s.a0}–${s.a1}° bölgesinde aykırı görünen bir ölçüm var. Kayıtlar'da kontrol et.`);
  const wide = matchMedia('(min-width:700px)').matches, S = a.sectors, lab = s => S.length > 6 ? `${s.a0}°` : `${s.a0}–${s.a1}°`;
  return `${overview()}<div class="card"><div class="row"><h2 class="grow">${P.sections.length > 1 ? esc(activeSection(P).name) : 'Özet'}</h2>${P.sections.length > 1 ? '' : excelButtons()}</div>
    <div class="scroll"><table><tr><th>x (mm)</th><th>n</th><th>TIR ± U (µm)</th>${P.tol != null ? '<th>Durum</th>' : ''}<th>Kaçıklık e</th></tr>${an.map(q => `<tr><td><button class="link" data-act="resX" data-v="${q.x}">${fmt(q.x, 3)}</button></td><td>${q.n}</td><td><b>${q.cov < 360 ? '≥ ' : ''}${pm(q.tir, q.U)}</b></td>${P.tol != null ? `<td>${tag(q.verdict)}</td>` : ''}<td>${fmt(q.fit?.e)}</td></tr>`).join('')}</table></div></div>
  ${an.length > 1 ? `<div class="card"><h3>x boyunca toplam salgı (TIR)</h3>${columns(an.map(q => ({ label: fmt(q.x, 3), v: q.tir, err: q.U, tip: `x = ${fmt(q.x, 3)} mm\nTIR: ${pm(q.tir, q.U)} µm\nKapsama: ${fmt(q.cov)}°` })), { ref: P.tol, refName: 'Tolerans', xTitle: 'x (mm)', yTitle: 'TIR (µm), çubuk: ±U', wide })}</div><div class="card"><h3>Bölge farkı haritası: ortalama R (µm)</h3>${heat(an)}</div>` : ''}
  ${card3d(an)}
  <div class="chips">${xs.map(x => `<button data-act="resX" data-v="${x}" class="${x === a.x ? 'on' : ''}">x = ${fmt(x, 3)}</button>`).join('')}</div>
  <div class="card"><h2>x = ${fmt(a.x, 3)} mm</h2><div class="tiles"><div class="tile"><span>TIR ± U</span><b>${a.cov < 360 ? '≥ ' : ''}${pm(a.tir, a.U)} µm</b></div><div class="tile"><span>Eksen kaçıklığı e</span><b>${a.fit ? fmt(a.fit.e) + ' µm' : '—'}</b></div><div class="tile"><span>Yüksek nokta</span><b>${a.fit ? fmt(a.fit.phase, 0) + '°' : '—'}</b></div><div class="tile"><span>Kapanış kayması</span><b>${a.drift == null ? '—' : fmt(a.drift) + ' µm'}</b></div></div>
    ${wr.map(w => `<div class="msg wrn">⚠ ${esc(w)}</div>`).join('')}</div>
  <div class="card"><h3>Bölge farkları R = max − min</h3>${columns(S.map(s => ({ label: lab(s), v: s.meanR, err: s.unc?.U, dots: s.n > 1 ? s.R : [], tip: `${s.a0}–${s.a1}° (n=${s.n})\nOrt. R: ${pm(s.meanR, s.unc?.U)} µm\ns: ${fmt(s.sR)} µm` })), { xTitle: S.length > 6 ? 'Bölge başlangıcı' : 'Açı bölgesi', yTitle: 'R (µm)', wide })}<div class="legend"><span><i style="background:var(--s1)"></i>Ortalama</span>${S.some(s => s.n > 1) ? '<span><i style="background:var(--s2);border-radius:50%"></i>Tek ölçüm</span>' : ''}${a.sP != null ? '<span><b>I</b> ±U</span>' : ''}</div></div>
  <div class="card"><h3>Polar profil (büyütülmüş)</h3>${polar(a)}<div class="legend"><span><i style="background:var(--s1);opacity:.6"></i>Min–max bandı</span><span><i style="background:var(--ink);border-radius:50%"></i>Başlangıç okuması</span>${a.fit ? '<span><i style="background:var(--s2);height:3px;vertical-align:4px"></i>Eksen kaçıklığı eğrisi</span>' : ''}</div></div>
  <div class="card"><h3>Bölge istatistiği (µm)</h3><div class="scroll"><table><tr><th>Bölge</th><th>n</th><th>Ort. R</th><th>s</th><th>En küçük–büyük</th><th>U</th></tr>${S.map(s => `<tr><td>${s.a0}–${s.a1}°</td><td>${s.n}</td><td><b>${fmt(s.meanR)}</b></td><td>${fmt(s.sR)}</td><td>${fmt(s.lo)}–${fmt(s.hi)}</td><td>${s.unc ? '±' + fmt(s.unc.U) : '—'}</td></tr>`).join('')}</table></div></div>`;
}

/* ---------- 3B ---------- */
const exText = () => scene.auto ? `${fmt(scene.auto * view.ex, 0)}×` : '—';
function card3d(all) {
  const xs = all.map(a => a.x); if (!xs.includes(cut.from)) cut.from = null; if (!xs.includes(cut.to) || cut.to < (cut.from ?? xs[0])) cut.to = null;
  const lo = cut.from ?? xs[0], hi = cut.to ?? xs.at(-1), an = all.filter(a => a.x >= lo && a.x <= hi), opt = (l, v) => l.map(x => `<option value="${x}"${x === v ? ' selected' : ''}>${fmt(x, 3)}</option>`).join('');
  scene = buildScene(P, an, cut.even);
  const limits = xs.length < 2 ? '' : `<div class="row lim"><span class="sub">x sınırı</span><select data-cut="from" aria-label="En küçük x">${opt(xs, lo)}</select><span>–</span><select data-cut="to" aria-label="En büyük x">${opt(xs.filter(x => x >= lo), hi)}</select><span class="sub">mm</span>${an.length < xs.length ? '<button data-act="cutAll">Tümü</button>' : ''}<button data-act="even" aria-pressed="${cut.even}" class="${cut.even ? 'on' : ''}">Eşit aralık</button></div>`;
  const notes = [cut.even && an.length > 1 ? 'x araları eşit çizildi, gerçek mesafe değil.' : '', all.length < 2 ? 'Şaftın boyunca eğriliği görmek için en az 2–3 farklı x ölç.' : '', scene.noDir.length ? `x = ${scene.noDir.map(x => fmt(x, 3)).join('; ')}: başlangıç okumaları eksik, kaçıklık yönü çizilemedi.` : '', scene.hasDiam ? (scene.squeezed ? 'Boy, ekrana sığması için ölçeklendi.' : '') : 'Çaplar girilmedi, kalınlık temsilî (Ayarlar → Nominal çaplar).'].filter(Boolean);
  return `<div class="card" id="card3"><h3>3B görünüm</h3>${limits}<canvas class="d3" id="c3" tabindex="0" role="img" aria-label="Şaftın abartılmış 3B görünümü. Ok tuşlarıyla döndürülür."></canvas>
    <div class="row"><button data-act="v3" data-v="home">Baştan</button><button data-act="v3" data-v="side">Yandan</button><button data-act="v3" data-v="end">Uçtan</button><button data-act="v3" data-v="in" aria-label="Yakınlaştır">+</button><button data-act="v3" data-v="out" aria-label="Uzaklaştır">−</button></div>
    <label class="row sub">Abartma <input type="range" id="ex3" class="grow" min="0" max="2" step="0.05" value="${view.ex}"><b id="ex3v">${exText()}</b></label>
    <div class="legend"><span><i style="background:linear-gradient(90deg,rgb(var(--h0)),rgb(var(--h1)))"></i>R: ${fmt(scene.lo, 1)}–${fmt(scene.hi, 1)} µm (ölçülen x)</span><span><i style="background:var(--ink2);opacity:.35"></i>Tahminî ara yüzey</span><span><i style="background:var(--s2);height:3px;vertical-align:4px"></i>Kesit merkezleri</span><span>┄ Dönme ekseni</span></div>
    <p class="sub">0° çizgisi tüm x'lerde aynı olmalı. ${esc(notes.join(' '))}</p></div>`;
}
const redraw3 = () => { $('#card3').outerHTML = card3d(xsOf(P).map(x => analyseX(P, x))); mount3d(); };
function mount3d() {
  const cv = $('#c3'); repaint = null; if (!cv) return;
  repaint = mount(cv, scene, view, (f, x, y) => { const t = $('#tip'); t.hidden = !f; if (f) placeTip(`x = ${fmt(f.s.x, 3)} mm, ${f.sec.a0}–${f.sec.a1}°\nOrt. R: ${pm(f.sec.meanR, f.sec.unc?.U)} µm (n=${f.sec.n})\nTIR: ${pm(f.s.a.tir, f.s.a.U)} µm`, x, y); });
}

/* ---------- Kayıtlar ---------- */
function records() {
  if (!P?.readings.length) return `<div class="card"><h2>Kayıtlar</h2><p class="sub">Henüz ölçüm yok.</p></div>`;
  const xs = [...new Set(P.readings.map(r => r.x))].sort((a, b) => a - b); if (!xs.includes(filterX)) filterX = null;
  const out = new Set(xsOf(P).flatMap(x => analyseX(P, x).sectors.map(s => s.outlier)).filter(Boolean));
  const list = P.readings.filter(r => filterX == null || r.x === filterX).sort((a, b) => b.t - a.t);
  return `<div class="chips"><button data-act="fx" class="${filterX == null ? 'on' : ''}">Tümü</button>${xs.map(x => `<button data-act="fx" data-v="${x}" class="${x === filterX ? 'on' : ''}">x = ${fmt(x, 3)}</button>`).join('')}</div><div class="card"><h2>${list.length} ölçüm</h2><p class="sub">Düzeltmek, hariç tutmak veya silmek için dokun.</p>${list.map(r => `<button class="rec${r.ex ? ' ex' : ''}" data-act="edit" data-v="${r.id}"><span class="grow"><b>${r.a0}–${r.a1}°</b> <span class="sub">x = ${fmt(r.x, 3)} · tur ${r.g} · ${stamp(r.t).slice(5)}</span><br>${fmt(r.min)} … ${fmt(r.max)}${r.note ? ` <span class="sub">${esc(r.note)}</span>` : ''}</span>${out.has(r.id) ? '<span class="tag warn">! aykırı</span>' : ''}<b>R ${fmt(r.max - r.min)}</b></button>`).join('')}</div>`;
}

/* ---------- Ayarlar ---------- */
const F = (k, l, v, x = '') => `<label>${l}<input name="${k}" value="${esc(v ?? '')}" ${x}></label>`;
const method = `<details class="card"><summary><b>Hesap yöntemi</b></summary>
<p><math display="block"><mi>TIR</mi><mo>=</mo><mi>max</mi><mo>(</mo><msub><mi>M</mi><mi>i</mi></msub><mo>)</mo><mo>−</mo><mi>min</mi><mo>(</mo><msub><mi>m</mi><mi>i</mi></msub><mo>)</mo></math></p><p class="sub">Yalnız aynı x içinde. Turların ortalaması kullanılır, turlar arasındaki toplu kayma otomatik giderilir; farklı x'lerin ham değerleri karşılaştırılmaz.</p>
<p><math display="block"><mi>U</mi><mo>=</mo><mi>k</mi><msqrt><mrow><mfrac><msup><mi>s</mi><mn>2</mn></msup><mi>n</mi></mfrac><mo>+</mo><mfrac><msup><mi>d</mi><mn>2</mn></msup><mn>6</mn></mfrac></mrow></msqrt></math></p><p class="sub">Bölge farkı için. s: 5 ve üzeri tekrarda bölgenin kendi sapması, altında x'teki havuzlanmış sapma. d: çözünürlük. k: Student-t, yaklaşık %95. Saatin kalibrasyon hatası dahil değildir.</p>
<p><math display="block"><mi>r</mi><mo>(</mo><mi>θ</mi><mo>)</mo><mo>=</mo><msub><mi>a</mi><mn>0</mn></msub><mo>+</mo><mi>a</mi><mi>cos</mi><mi>θ</mi><mo>+</mo><mi>b</mi><mi>sin</mi><mi>θ</mi><mo>,</mo><mspace width="1em"/><mi>e</mi><mo>=</mo><msqrt><mrow><msup><mi>a</mi><mn>2</mn></msup><mo>+</mo><msup><mi>b</mi><mn>2</mn></msup></mrow></msqrt></math></p><p class="sub">Eksen kaçıklığı, bölge başlangıcı okumalarından bulunur.</p></details>`;
const diams = () => { const xs = [...new Set(P.readings.map(r => r.x))].sort((a, b) => a - b); return xs.length ? `<div class="card form"><h2>Nominal çaplar (ops.)</h2><p class="sub">Yalnız 3B görünüm ve rapor için. R, TIR ve U'yu etkilemez.</p><div class="two">${xs.map(x => `<label>x = ${fmt(x, 3)} için Ø (mm)<input data-diam="${x}" inputmode="decimal" value="${show(P.diam?.[x])}"></label>`).join('')}</div></div>` : ''; };
function settings() {
  const files = `<div class="card"><h2>Yedek</h2><p class="sub">Veriler yalnız bu tarayıcıda durur. Telefon ile bilgisayar arasında taşımak için JSON kullan.</p><div class="row">${P ? '<button data-act="json">Bu şaftı yedekle</button>' : ''}<button data-act="import">Yedekten yükle</button><button data-act="demo">Örnek veri</button></div></div>`;
  if (!P) return files + method;
  const std = [30, 45, 60, 90];
  return `<div class="card"><h2>Bölge adımı</h2><div class="row">${std.map(s => `<button data-act="step" data-v="${s}" class="${P.step === s ? 'on' : ''}">${s}°</button>`).join('')}<button data-act="stepCustom" class="${std.includes(P.step) ? '' : 'on'}">${std.includes(P.step) ? 'Başka…' : fmt(P.step) + '°'}</button></div><p class="sub">Eski ölçümler kendi açılarıyla saklanır; istediğin an değiştirebilirsin.</p></div>
  <form class="card form" id="setF"><h2>Şaft bilgileri</h2>${F('name', 'Ad', P.name)}<div class="two">${F('d', 'Saat çözünürlüğü (µm)', show(P.d), 'inputmode="decimal"')}${F('tol', 'TIR toleransı (µm, ops.)', show(P.tol), 'inputmode="decimal"')}${F('partNo', 'Parça no', P.partNo)}${F('operator', 'Ölçen', P.operator)}</div>${F('setup', 'Referans / yataklama', P.setup, 'placeholder="Örn. iki V-blok, punta arası"')}${F('note', 'Not', P.note)}<p class="sub">Değişiklikler kendiliğinden kaydedilir.</p></form>${diams()}${files}${method}<div class="card"><button class="danger" data-act="delP">Bu şaftı sil</button></div>`;
}

/* ---------- Diyaloglar ---------- */
function dialog(html, onSubmit) {
  const d = $('#dlg'); d.innerHTML = `<form class="form" method="dialog">${html}<div class="msg err" hidden></div></form>`; if (!d.open) d.showModal();
  const f = d.querySelector('form'); f.onsubmit = e => { e.preventDefault(); const err = onSubmit?.(Object.fromEntries(new FormData(f)), e.submitter?.value); if (err) { const m = f.querySelector('.msg'); m.hidden = false; m.textContent = err; } else d.close(); };
}
const foot = (ok, extra = '') => `<div class="row">${extra}<span class="grow"></span><button type="button" data-act="close">Vazgeç</button><button class="primary" value="ok">${ok}</button></div>`;
function dlgProjects() {
  dialog(`<h2>Şaftlar</h2>${db.projects.map(p => `<button type="button" class="rec" data-act="openP" data-v="${p.id}"><span class="grow"><b>${esc(p.name)}</b><br><span class="sub">${p.sections.length} bölüm · ${countOf(p)} ölçüm${p.partNo ? ' · ' + esc(p.partNo) : ''}</span></span>${p === P ? '✓' : ''}</button>`).join('')}<div class="row"><button type="button" class="primary" data-act="newP">+ Yeni şaft</button><span class="grow"></span><button type="button" data-act="close">Kapat</button></div>`);
}
function dlgSections() {
  const a = activeSection(P);
  dialog(`<h2>${esc(P.name)}: bölümler</h2><p class="sub">Şaftın ayrı ölçülen yerleri, örneğin yatak, sızdırmazlık yüzeyi. Her bölümün kendi x'leri ve sonuçları olur.</p>${P.sections.map(s => `<div class="row"><button type="button" class="rec grow" data-act="openS" data-v="${s.id}"><span class="grow"><b>${esc(s.name)}</b><br><span class="sub">${new Set(s.readings.map(r => r.x)).size} x · ${s.readings.length} ölçüm</span></span>${s === a ? '✓' : ''}</button><button type="button" data-act="editS" data-v="${s.id}">Düzenle</button></div>`).join('')}<div class="row"><button type="button" class="primary" data-act="editS">+ Yeni bölüm</button><span class="grow"></span><button type="button" data-act="close">Kapat</button></div>`);
}
function dlgSection(id) {
  const s = P.sections.find(q => q.id === id), rest = P.sections.filter(q => q !== s).flatMap(q => [...new Set(q.readings.map(r => r.x))].sort((a, b) => a - b).map(x => [q, x]));
  dialog(`<h2>${s ? 'Bölümü düzenle' : 'Yeni bölüm'}</h2>${F('name', 'Bölüm adı', s?.name ?? '', 'required placeholder="Örn. Yatak B"')}${rest.length ? `<div><p class="sub">Önceden ölçtüğün x'leri bu bölüme taşı (ops.)</p>${rest.map(([q, x], i) => `<label class="pick"><input type="checkbox" name="mv${i}"><span>x = ${fmt(x, 3)} <span class="sub">${esc(q.name)}</span></span></label>`).join('')}</div>` : ''}${rest.length || s?.readings.length ? `${F('minus', "Bu bölümün tüm x'lerinden çıkar (mm, ops.)", '', 'inputmode="decimal" placeholder="Örn. 100"')}<p class="sub">Bölgeyi ayırmak için x'e 100 eklediysen 100 yaz: 101 → 1, 125 → 25.</p>` : ''}${foot(s ? 'Kaydet' : 'Oluştur', s && P.sections.length > 1 ? '<button class="danger" value="del" formnovalidate>Sil</button>' : '')}`, (v, act) => {
    if (act === 'del') { resetView(); commit(() => { P.sections = P.sections.filter(q => q !== s); P.sec = activeSection(P).id; }, `${s.name} silindi (${s.readings.length} ölçüm)`); return; }
    const name = v.name.trim(), mv = rest.filter((_, i) => v['mv' + i]); if (!name) return 'Bir ad gir.';
    if (P.sections.some(q => q !== s && q.name === name)) return 'Bu adda bir bölüm zaten var.';
    const xs = mv.map(m => m[1]), clash = xs.find((x, i) => xs.indexOf(x) !== i || s?.readings.some(r => r.x === x)); if (clash != null) return `x = ${fmt(clash, 3)} bu bölümde iki kez olamaz.`;
    const minus = num(v.minus) ?? 0, low = Math.min(...xs, ...(s?.readings ?? []).map(r => r.x)); if (v.minus?.trim() && num(v.minus) == null) return 'Çıkarılacak değer sayı olmalı.';
    if (minus > 0 && low >= 0 && low - minus < -1e-9) return `x = ${fmt(low, 3)} eksiye düşer. Değeri veya seçtiğin x'leri kontrol et.`;
    resetView(); commit(() => { const t = s ?? newSection(name); t.name = name; if (!s) P.sections.push(t); for (const [q, x] of mv) moveX(q, t, x); if (minus) subtractX(t, minus); P.sec = t.id; }, `${name}: ${s ? 'kaydedildi' : 'oluşturuldu'}${mv.length ? `, ${mv.length} x taşındı` : ''}${minus ? `, x'lerden ${fmt(minus, 3)} çıkarıldı` : ''}`);
    if (!s && !mv.length) { tab = 'olc'; render(); setTimeout(dlgX); } });
}
function resetView() { cut = { from: null, to: null, even: false }; resX = filterX = closing = null; draft = {}; field = null; }
function openSection(id) {
  if (P.sec !== id) { resetView(); P.sec = id; const c = P.cur; if (c && turnDone(c.x, maxG(c.x))) { c.g = maxG(c.x) + 1; c.a0 = 0; } save(); render(); }   // saat arada yer değiştirdi
}
function dlgNew() {
  dialog(`<h2>Yeni şaft</h2>${F('name', 'Ad', '', 'required')}<div class="two"><label>Bölge adımı<select name="step">${[30, 45, 60, 90].map(s => `<option${s === 45 ? ' selected' : ''} value="${s}">${s}°</option>`).join('')}</select></label>${F('d', 'Saat çözünürlüğü (µm)', show(P?.d ?? 1), 'inputmode="decimal"')}</div>${F('tol', 'TIR toleransı (µm, opsiyonel)', '', 'inputmode="decimal"')}${foot('Başla')}`, v => {
    const d = num(v.d), tol = num(v.tol); if (!v.name.trim()) return 'Bir ad gir.'; if (!(d > 0)) return 'Çözünürlük sıfırdan büyük olmalı.'; if (v.tol.trim() && !(tol > 0)) return 'Tolerans sıfırdan büyük bir sayı olmalı.';
    P = Object.assign(newProject(v.name.trim()), { step: +v.step, d, tol, operator: P?.operator ?? '' }); db.projects.push(P); db.active = P.id; resX = null; closing = null; draft = {}; tab = 'olc'; save(); render(); navigator.storage?.persist?.(); setTimeout(dlgX); });
}
function dlgX() { dialog(`<h2>Yeni x konumu</h2>${F('x', 'Eksenel konum x (mm)', '', 'inputmode="decimal" required autofocus')}${F('dia', 'Nominal çap (mm, opsiyonel)', '', 'inputmode="decimal"')}<p class="sub">Saati sıfırlaman gerekmez. Değerler yalnız bu x içinde karşılaştırılır.</p>${foot('Tamam')}`, v => { const x = num(v.x); const dia = num(v.dia); if (x == null) return 'Bir sayı gir.'; if (v.dia.trim() && !(dia > 0)) return 'Çap sıfırdan büyük bir sayı olmalı.'; if (dia) (P.diam ??= {})[x] = dia; goX(x); field = 'start'; setTimeout(() => { render(); focusField('start'); }); }); }
function dlgEdit(id) {
  const r = P.readings.find(q => q.id === id); if (!r) return;
  dialog(`<h2>Ölçümü düzenle</h2><div class="two">${F('x', 'x (mm)', show(r.x), 'inputmode="decimal"')}${F('g', 'Tur no', r.g, 'inputmode="numeric"')}${F('a0', 'Başlangıç açısı (°)', show(r.a0), 'inputmode="decimal"')}${F('a1', 'Bitiş açısı (°)', show(r.a1), 'inputmode="decimal"')}</div>${F('start', 'Başlangıç okuması (opsiyonel)', show(r.start))}<div class="two">${F('min', 'Uç değer 1', show(r.min))}${F('max', 'Uç değer 2', show(r.max))}</div>${F('note', 'Not', r.note)}<label class="row" style="display:flex"><input type="checkbox" name="ex" style="width:22px;height:22px" ${r.ex ? 'checked' : ''}>Hesaplardan hariç tut</label>${foot('Kaydet', '<button class="danger" value="del" formnovalidate>Sil</button>')}`, (v, act) => {
    if (act === 'del') { commit(() => { P.readings = P.readings.filter(q => q !== r); }, 'Ölçüm silindi'); return; }
    const n = { ...r, x: num(v.x), g: num(v.g), a0: num(v.a0), a1: num(v.a1), start: num(v.start), min: num(v.min), max: num(v.max), note: v.note, ex: !!v.ex };
    if ([n.x, n.g, n.a0, n.a1, n.min, n.max].includes(null) || (v.start.trim() && n.start == null)) return 'Sayı alanlarını kontrol et.';
    if (!(n.a0 >= 0 && n.a0 < n.a1 && n.a1 <= 360)) return 'Açılar 0–360° içinde ve başlangıç bitişten küçük olmalı.'; if (!Number.isInteger(n.g) || n.g < 1) return 'Tur no 1 veya büyük bir tam sayı olmalı.';
    [n.min, n.max] = [Math.min(n.min, n.max), Math.max(n.min, n.max)];
    const e = checkReading(P, n).error; if (e) return e; commit(() => { Object.assign(r, n); }, 'Ölçüm güncellendi'); });
}
const setStep = s => commit(() => { P.step = s; if (P.cur) { const a = P.cur.a0; P.cur.a0 = secs().findLast(q => q[0] <= a)[0]; } draft = {}; closing = null; }, `Bölge adımı ${fmt(s)}°`);

/* ---------- Dosyalar ---------- */
const fname = e => `${P.name.replace(/[\\/:*?"<>|\s]+/g, '_')}_${stamp(Date.now()).slice(0, 10)}.${e}`, XT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
function download(data, name, type) { const u = URL.createObjectURL(new Blob([data], { type })), a = Object.assign(document.createElement('a'), { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 3e4); }
function clean(p) {
  const n = v => typeof v === 'number' && isFinite(v), s = v => typeof v === 'string' ? v : '';
  if (!p || !Array.isArray(p.sections ?? p.readings) || p.sections?.length === 0 || !(p.step >= 5 && p.step <= 180) || !(p.d > 0)) throw 0;
  const q = Object.assign(newProject(s(p.name) || 'Adsız'), { partNo: s(p.partNo), operator: s(p.operator), setup: s(p.setup), note: s(p.note), step: +p.step, d: +p.d, tol: n(p.tol) ? p.tol : null });
  if (p.sections) { q.sections = p.sections.map((s, i) => Object.assign(newSection(typeof s.name === 'string' && s.name || `Bölüm ${i + 1}`), cleanSec(s, q.step))); q.sec = q.sections[0].id; } else Object.assign(q.sections[0], cleanSec(p, q.step));
  return q;
}
function cleanSec(p, step) {
  const n = v => typeof v === 'number' && isFinite(v), s = v => typeof v === 'string' ? v : '', q = newSection('');
  if (!Array.isArray(p.readings)) throw 0;
  q.readings = p.readings.map(r => { if (![r.x, r.a0, r.a1, r.g, r.min, r.max, r.t].every(n) || r.min > r.max || r.a0 < 0 || r.a0 >= r.a1 || r.a1 > 360) throw 0; return { id: uid(), x: r.x, a0: r.a0, a1: r.a1, g: r.g, start: n(r.start) ? r.start : null, min: r.min, max: r.max, t: r.t, ex: !!r.ex, note: s(r.note) }; });
  q.closures = (Array.isArray(p.closures) ? p.closures : []).filter(c => [c.x, c.g, c.v, c.t].every(n)).map(({ x, g, v, t }) => ({ x, g, v, t }));
  for (const [x, v] of Object.entries(p.diam ?? {})) if (isFinite(+x) && n(v) && v > 0) q.diam[+x] = v;
  const l = q.readings.reduce((b, r) => !b || r.t >= b.t ? r : b, null); q.cur = l && { x: l.x, a0: sectorsOf(step).findLast(z => z[0] <= l.a0)[0], g: Math.max(...q.readings.filter(r => r.x === l.x).map(r => r.g)) };
  return { readings: q.readings, closures: q.closures, diam: q.diam, cur: q.cur };
}
function importJson() {
  const i = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
  i.onchange = async () => { try { const p = clean(JSON.parse(await i.files[0].text())); if (db.projects.some(q => q.name === p.name)) p.name += ' (yüklenen)'; db.projects.push(p); open(p); toast(`${p.name}: ${countOf(p)} ölçüm yüklendi`); } catch { toast('Bu dosya geçerli bir yedek değil. Hiçbir şey değişmedi.'); } }; i.click();
}
function open(p) { resetView(); P = p; db.active = p.id; save(); render(); }

/* ---------- Olaylar ---------- */
const inSection = s => ({ ...s, d: P.d, tol: P.tol }), analyseSec = s => { const v = inSection(s); return xsOf(v).map(x => analyseX(v, x)); };
const excel = () => makeXlsx(P, P.sections.map(s => [s, analyseSec(s)]).filter(q => q[1].length).map(([s, an]) => ({ name: s.name, data: snapshot(buildScene(s, an), { ...HOME, ex: view.ex }) })));
let fonts;
async function pdf() {
  try { fonts ??= await Promise.all(['Regular', 'Bold'].map(async w => { const r = await fetch(`fonts/Inter-${w}.ttf`); if (!r.ok) throw 0; return parseFont(await r.arrayBuffer()); })); }
  catch { fonts = null; return toast('PDF yazı tipi yüklenemedi. Bir kez internete bağlanıp tekrar dene.'); }
  download(makePdf(P, fonts, g => ({ data: snapshot(buildScene(g.section, g.an), { ...HOME, ex: view.ex }, 'image/jpeg'), w: 1400, h: 760 })), fname('pdf'), 'application/pdf'); toast('PDF hazır');
}
const act = {
  pdf,
  sections: dlgSections, editS: dlgSection, openS: v => { $('#dlg').close(); openSection(v); },
  projects: dlgProjects, newP: dlgNew, newX: dlgX, close: () => $('#dlg').close(), openP: v => { $('#dlg').close(); open(db.projects.find(p => p.id === v)); },
  demo: () => { const p = attach(demoShaft(uid())); db.projects.push(p); tab = 'sonuc'; open(p); toast('Örnek (sahte) veri eklendi'); },
  x: v => { goX(+v); resX = +v; field = 'start'; render(); focusField('start'); }, sec: v => goSec(+v),
  prevS: () => { const S = secs(), i = S.indexOf(S.find(s => s[0] === curSec()[0])); goSec(S[(i + S.length - 1) % S.length][0]); }, nextS: () => { const S = secs(), i = S.findIndex(s => s[0] === curSec()[0]); goSec(S[(i + 1) % S.length][0]); },
  stay: () => { db.stay = !db.stay; save(); renderMeasure(true); }, skipClose: () => { closing = null; draft = {}; field = 'start'; renderMeasure(true); },
  restart: () => {
    const { x, g } = P.cur, cur = P.readings.filter(r => r.x === x && r.g === g && !r.ex), done = turnDone(x, g);
    if (!cur.length) { goSec(0); return toast('Turun başındasın, 0° bölgesinden başla.'); }
    commit(() => { if (!done) for (const r of cur) { r.ex = true; r.note ||= 'Yarım tur, baştan alındı'; } P.cur.g = maxG(x) + 1; P.cur.a0 = 0; draft = {}; closing = null; field = 'start'; }, done ? 'Yeni tur başladı. Tamamlanan tur korunuyor.' : `Tur baştan başladı, ${cur.length} ölçüm hariç tutuldu`);
    focusField('start');
  },
  even: () => { cut.even = !cut.even; redraw3(); }, cutAll: () => { cut.from = cut.to = null; redraw3(); },
  v3: v => { if (v === 'in') view.zoom *= 1.25; else if (v === 'out') view.zoom /= 1.25; else Object.assign(view, v === 'home' ? { ...HOME, ex: view.ex } : v === 'side' ? { yaw: 0, pitch: 0, zoom: 1 } : { yaw: -Math.PI / 2, pitch: 0, zoom: 1 }); repaint?.(); },
  force: () => saveReading(true),
  resX: v => { resX = +v; renderPane(); }, fx: v => { filterX = v == null ? null : +v; renderPane(); }, edit: dlgEdit, step: v => setStep(+v),
  stepCustom: () => dialog(`<h2>Bölge adımı</h2>${F('s', 'Derece (5–180)', show(P.step), 'inputmode="decimal"')}<p class="sub">360'ı tam bölmezse son bölge kısa kalır.</p>${foot('Tamam')}`, v => { const s = num(v.s); if (!(s >= 5 && s <= 180)) return '5 ile 180 arasında bir değer gir.'; setStep(s); }),
  xlsx: () => { download(excel(), fname('xlsx'), XT); toast(P.sections.length > 1 ? `Excel hazır: ${P.sections.filter(s => xsOf(s).length).length} bölüm` : 'Excel hazır'); },
  share: async () => { const f = new File([excel()], fname('xlsx'), { type: XT }); if (!navigator.canShare({ files: [f] })) return act.xlsx(); try { await navigator.share({ files: [f], title: P.name }); } catch (e) { if (e.name !== 'AbortError') act.xlsx(); } },
  json: () => download(JSON.stringify(P, null, 1), fname('json'), 'application/json'), import: importJson,
  delP: () => dialog(`<h2>${esc(P.name)} silinsin mi?</h2><p>${countOf(P)} ölçüm bu cihazdan silinir. Yedeği yoksa geri getirilemez.</p><div class="row"><span class="grow"></span><button type="button" data-act="close">Vazgeç</button><button class="danger" value="ok">Sil</button></div>`, () => { db.projects = db.projects.filter(p => p !== P); P = db.projects[0] ?? null; db.active = P?.id ?? null; resX = null; closing = null; draft = {}; save(); render(); }),
};
document.addEventListener('click', e => {
  const k = e.target.closest('[data-key]'); if (k) return press(k.dataset.key);
  const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; render(); scrollTo(0, 0); return; }
  const a = e.target.closest('[data-act]'); if (a) act[a.dataset.act]?.(a.dataset.v);
});
document.addEventListener('pointerdown', e => { if (e.target.closest('[data-key]')) e.preventDefault(); });      // odak alanda kalsın
document.addEventListener('focusin', e => { if (e.target.dataset?.f) { field = e.target.dataset.f; const b = $('.pad .next'); if (b) b.textContent = field === order().at(-1) ? 'Kaydet' : 'İleri'; } });
document.addEventListener('input', e => { if (e.target.id === 'ex3') { view.ex = +e.target.value; $('#ex3v').textContent = exText(); repaint?.(); } const k = e.target.dataset?.f; if (k) { draft[k] = e.target.value; msg('', ''); } });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset?.f) { e.preventDefault(); next(); } });
document.addEventListener('change', e => {
  const ck = e.target.dataset?.cut; if (ck) { const xs = xsOf(P), v = +e.target.value; cut[ck] = v === (ck === 'from' ? xs[0] : xs.at(-1)) ? null : v; redraw3(); return; }
  const dx = e.target.dataset?.diam;
  if (dx != null) { const v = num(e.target.value); P.diam ??= {}; if (!e.target.value.trim()) delete P.diam[dx]; else if (v > 0) P.diam[dx] = v; else { e.target.value = show(P.diam[dx]); toast('Geçersiz çap, eski değer korundu.'); } save(); return; }
  if (e.target.form?.id !== 'setF') return; const { name, value } = e.target, v = num(value);
  if (name === 'd' && !(v > 0) || name === 'tol' && value.trim() && !(v > 0) || name === 'name' && !value.trim()) { e.target.value = show(P[name]); return toast('Geçersiz değer, eski değer korundu.'); }
  P[name] = name === 'd' || name === 'tol' ? v : value.trim(); save(); renderTop();
});
const tipEl = $('#tip'); const tipFor = (t, x, y) => { tipEl.hidden = !t; if (t) placeTip(t.dataset.tip, x, y); };
function placeTip(text, x, y) { tipEl.hidden = false; tipEl.textContent = text; const w = tipEl.offsetWidth, h = tipEl.offsetHeight; tipEl.style.left = Math.max(6, Math.min(innerWidth - w - 6, x - w / 2)) + 'px'; tipEl.style.top = (y - h - 14 < 6 ? y + 18 : y - h - 14) + 'px'; }
for (const ev of ['pointermove', 'pointerdown']) document.addEventListener(ev, e => { if (e.target.id !== 'c3') tipFor(e.target.closest?.('[data-tip]'), e.clientX, e.clientY); });
document.addEventListener('focusin', e => { const t = e.target.closest?.('[data-tip]'); if (t) { const r = t.getBoundingClientRect(); tipFor(t, r.x + r.width / 2, r.y); } });
addEventListener('scroll', () => { tipEl.hidden = true; }, { passive: true });
addEventListener('storage', e => { if (e.key === KEY) { load(); closing = null; render(); } });        // başka sekmede değişti

const TABS = [['olc', 'Ölç'], ['sonuc', 'Sonuç'], ['kayit', 'Kayıtlar'], ['ayar', 'Ayarlar']];
function renderTop() { $('#top').innerHTML = `<button class="proj" data-act="projects">${P ? esc(P.name) : 'Şaft Salgı Kaydı'} ▾</button>${P ? `<button class="proj" data-act="sections" aria-label="Bölüm: ${esc(activeSection(P).name)}">${esc(activeSection(P).name)} ▾</button>` : ''}`; }
function renderPane() { const wide = matchMedia('(min-width:1000px)').matches, t = tab === 'olc' ? 'sonuc' : tab; if (tab === 'olc' && !wide) { $('#pane').innerHTML = ''; return; } $('#pane').innerHTML = t === 'sonuc' ? results() : t === 'kayit' ? records() : settings(); mount3d(); }
function render() {
  $('main').dataset.view = tab; renderTop(); renderMeasure(); renderPane();
  const wide = matchMedia('(min-width:1000px)').matches; $('#nav').innerHTML = TABS.map(([k, l]) => `<button data-tab="${k}"${k === tab || wide && tab === 'olc' && k === 'sonuc' ? ' aria-current="page"' : ''}>${l}</button>`).join('');
}
matchMedia('(min-width:1000px)').addEventListener('change', render);
load(); render();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
