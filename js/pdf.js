// Bağımlılıksız küçük PDF yazıcı: gömülü TrueType yazı (Türkçe, seçilebilir metin), vektör çizim, JPEG. Birim pt, y yukarıdan aşağı.
const lat = s => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
const n = v => +v.toFixed(2), hex4 = v => v.toString(16).padStart(4, '0');

export function parseFont(buf) {
  const d = new DataView(buf), T = {}; for (let i = 0; i < d.getUint16(4); i++) { const o = 12 + i * 16; T[String.fromCharCode(d.getUint8(o), d.getUint8(o + 1), d.getUint8(o + 2), d.getUint8(o + 3))] = d.getUint32(o + 8); }
  const upm = d.getUint16(T.head + 18), k = 1000 / upm, nh = d.getUint16(T.hhea + 34), ng = d.getUint16(T.maxp + 4), adv = Array.from({ length: ng }, (_, i) => Math.round(d.getUint16(T.hmtx + 4 * Math.min(i, nh - 1)) * k));
  let c = 0; for (let i = 0; i < d.getUint16(T.cmap + 2); i++) { const o = T.cmap + d.getUint32(T.cmap + 8 + i * 8); if (d.getUint16(o) === 4) c = o; }
  const map = new Map(), sc = d.getUint16(c + 6) / 2;
  for (let s = 0; s < sc; s++) { const e = d.getUint16(c + 14 + s * 2), b = d.getUint16(c + 16 + (sc + s) * 2), dl = d.getUint16(c + 16 + (2 * sc + s) * 2), rp = c + 16 + (3 * sc + s) * 2, ro = d.getUint16(rp);
    for (let u = b; u <= e && u < 0xffff; u++) { let g = ro ? d.getUint16(rp + ro + (u - b) * 2) : u; if (g) g = (g + dl) & 0xffff; if (g) map.set(u, g); } }
  const bb = [36, 38, 40, 42].map(o => Math.round(d.getInt16(T.head + o) * k));
  return { data: new Uint8Array(buf), adv, map, bb, asc: Math.round(d.getInt16(T.hhea + 4) * k), desc: Math.round(d.getInt16(T.hhea + 6) * k) };
}

export class Pdf {
  constructor(fonts, title) { this.fonts = fonts; this.title = title; this.pages = []; this.images = []; this.W = 595.28; this.H = 841.89; }
  page() { this.pages.push([]); this.o = this.pages.at(-1); return this; }
  op(s) { this.o.push(s); return this; }
  glyphs(t, b) { const f = this.fonts[+!!b]; return Array.from(String(t)).map(ch => [f.map.get(ch.codePointAt(0)) ?? f.map.get(63), ch]); }
  width(t, s, b) { const f = this.fonts[+!!b]; return this.glyphs(t, b).reduce((w, [g]) => w + f.adv[g], 0) * s / 1000; }
  rgb(c) { return [1, 3, 5].map(i => n(parseInt(c.slice(i, i + 2), 16) / 255)).join(' '); }
  text(t, x, y, { s = 9, b = 0, c = '#191919', al = 'l', max } = {}) {
    t = String(t); if (max && this.width(t, s, b) > max) { while (t.length > 1 && this.width(t + '…', s, b) > max) t = t.slice(0, -1); t += '…'; }
    if (al !== 'l') x -= this.width(t, s, b) * (al === 'r' ? 1 : .5);
    return this.op(`BT /F${+!!b} ${s} Tf ${this.rgb(c)} rg ${n(x)} ${n(this.H - y)} Td <${this.glyphs(t, b).map(g => hex4(g[0])).join('')}> Tj ET`);
  }
  wrap(t, w, s, b) { const out = []; let l = ''; for (const q of t.split(' ')) { const m = l ? l + ' ' + q : q; if (l && this.width(m, s, b) > w) { out.push(l); l = q; } else l = m; } return [...out, l]; }
  rect(x, y, w, h, c) { return this.op(`${this.rgb(c)} rg ${n(x)} ${n(this.H - y - h)} ${n(w)} ${n(h)} re f`); }
  path(pts, { fill, stroke, w = 1, dash, close } = {}) {
    return this.op(`q 1 J 1 j ${fill ? this.rgb(fill) + ' rg ' : ''}${stroke ? this.rgb(stroke) + ' RG ' : ''}${w} w ${dash ? `[${dash}] 0 d 0 J ` : ''}${pts.map((p, i) => `${n(p[0])} ${n(this.H - p[1])} ${i ? 'l' : 'm'}`).join(' ')}${close ? ' h' : ''} ${fill ? stroke ? 'B' : 'f' : 'S'} Q`);
  }
  line(x0, y0, x1, y1, c, w = .6, dash) { return this.path([[x0, y0], [x1, y1]], { stroke: c, w, dash }); }
  circle(x, y, r, o) { return this.path(Array.from({ length: 48 }, (_, i) => [x + r * Math.cos(i * Math.PI / 24), y + r * Math.sin(i * Math.PI / 24)]), { ...o, close: 1 }); }
  jpeg(data, pw, ph, x, y, w, h) { this.images.push([data, pw, ph]); return this.op(`q ${n(w)} 0 0 ${n(h)} ${n(x)} ${n(this.H - y - h)} cm /I${this.images.length - 1} Do Q`); }

  output() {
    const objs = [], add = (d, stream) => { objs.push([d, stream]); return objs.length; }, res = () => objs.length + 1;
    const cat = add(''), root = add(''), used = [new Map(), new Map()];
    for (const pg of this.pages) for (const s of pg) { const m = /^BT \/F(\d).*<([0-9a-f]*)>/.exec(s); if (m) for (const g of m[2].match(/.{4}/g) ?? []) used[+m[1]].set(g, 1); }
    const F = this.fonts.map((f, i) => {
      const nm = 'Inter-' + (i ? 'Bold' : 'Regular'), file = add(`/Length1 ${f.data.length}`, f.data);
      const ds = add(`<</Type/FontDescriptor/FontName/${nm}/Flags 32/FontBBox[${f.bb.join(' ')}]/ItalicAngle 0/Ascent ${f.asc}/Descent ${f.desc}/CapHeight 727/StemV ${i ? 140 : 80}/FontFile2 ${file} 0 R>>`);
      const ci = add(`<</Type/Font/Subtype/CIDFontType2/BaseFont/${nm}/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/FontDescriptor ${ds} 0 R/CIDToGIDMap/Identity/W[0[${f.adv.join(' ')}]]>>`);
      const inv = [...f.map].filter(([, g]) => used[i].has(hex4(g))), ch = []; const seen = new Set(); for (const [u, g] of inv) if (!seen.has(g)) { seen.add(g); ch.push(`<${hex4(g)}><${hex4(u)}>`); }
      let bf = ''; for (let j = 0; j < ch.length; j += 100) bf += `${Math.min(100, ch.length - j)} beginbfchar\n${ch.slice(j, j + 100).join('\n')}\nendbfchar\n`;
      const tu = add('', lat(`/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /U def /CMapType 2 def 1 begincodespacerange <0000><ffff> endcodespacerange\n${bf}endcmap CMapName currentdict /CMap defineresource pop end end`));
      return add(`<</Type/Font/Subtype/Type0/BaseFont/${nm}/Encoding/Identity-H/DescendantFonts[${ci} 0 R]/ToUnicode ${tu} 0 R>>`);
    });
    const I = this.images.map(([d, w, h]) => add(`/Type/XObject/Subtype/Image/Width ${w}/Height ${h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode`, d));
    const rs = add(`<</Font<<${F.map((r, i) => `/F${i} ${r} 0 R`).join('')}>>/XObject<<${I.map((r, i) => `/I${i} ${r} 0 R`).join('')}>>>>`);
    const kids = this.pages.map(p => { const c = add('', lat(p.join('\n'))); return add(`<</Type/Page/Parent ${root} 0 R/MediaBox[0 0 ${this.W} ${this.H}]/Resources ${rs} 0 R/Contents ${c} 0 R>>`); });
    objs[cat - 1][0] = `<</Type/Catalog/Pages ${root} 0 R/Lang(tr-TR)/ViewerPreferences<</DisplayDocTitle true>>>>`; objs[root - 1][0] = `<</Type/Pages/Count ${kids.length}/Kids[${kids.map(k => k + ' 0 R').join(' ')}]>>`;
    const info = add(`<</Title<feff${Array.from({ length: this.title.length }, (_, i) => hex4(this.title.charCodeAt(i))).join('')}>>>`);
    const parts = [lat('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n')], at = []; let len = parts[0].length; const put = b => { parts.push(b); len += b.length; };
    objs.forEach(([d, s], i) => { at.push(len); if (s) { put(lat(`${i + 1} 0 obj\n<<${d}/Length ${s.length}>>\nstream\n`)); put(s); put(lat('\nendstream\nendobj\n')); } else put(lat(`${i + 1} 0 obj\n${d}\nendobj\n`)); });
    const xr = len; put(lat(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${objs.length + 1}/Root ${cat} 0 R/Info ${info} 0 R>>\nstartxref\n${xr}\n%%EOF`));
    const out = new Uint8Array(len); let o = 0; for (const b of parts) { out.set(b, o); o += b.length; } return out;
  }
}
