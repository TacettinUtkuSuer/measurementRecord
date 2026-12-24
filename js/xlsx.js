// Bağımlılıksız küçük .xlsx yazıcı: formüller, stiller, koşullu biçim ve Excel'de düzenlenebilen gerçek grafikler.
const enc = new TextEncoder();
const X = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const col = i => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
const crc = b => { let c = ~0; for (const v of b) c = CRC[(c ^ v) & 255] ^ c >>> 8; return ~c >>> 0; };
function zip(files) {
  const parts = [], dir = []; let off = 0, dl = 0;
  for (const [name, text] of files) {
    const n = enc.encode(name), b = typeof text === 'string' ? enc.encode(text) : text, h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46)), sum = crc(b);
    h.setUint32(0, 0x04034b50, true); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true);
    for (const [v, o] of [[h, 4], [c, 6]]) {
      v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 8, 33, true);
      v.setUint32(o + 10, sum, true); v.setUint32(o + 14, b.length, true); v.setUint32(o + 18, b.length, true); v.setUint16(o + 22, n.length, true);
    }
    c.setUint32(42, off, true);
    parts.push(new Uint8Array(h.buffer), n, b); dir.push(new Uint8Array(c.buffer), n);
    off += 30 + n.length + b.length; dl += 46 + n.length;
  }
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, dl, true); e.setUint32(16, off, true);
  const all = [...parts, ...dir, new Uint8Array(e.buffer)], out = new Uint8Array(off + dl + 22); let p = 0;
  for (const a of all) { out.set(a, p); p += a.length; }
  return out;
}

/* Stiller: ad → cellXfs sırası. numFmt | font | fill | border | hizalama */
const ST = { text: [0, 0, 0, 0, ''], title: [0, 1, 0, 0, ''], head: [0, 2, 2, 1, 'horizontal="center" vertical="center" wrapText="1"'], label: [0, 3, 0, 0, ''],
  num: [164, 0, 0, 1, ''], int: [1, 0, 0, 1, ''], x: [165, 3, 0, 1, ''], cell: [0, 0, 0, 1, ''], input: [165, 4, 3, 1, ''], inputText: [0, 4, 0, 0, 'horizontal="left"'],
  key: [164, 3, 0, 1, ''], muted: [0, 5, 0, 0, ''], wrap: [0, 0, 0, 0, 'vertical="top" wrapText="1"'], center: [0, 3, 0, 1, 'horizontal="center"'], ofs: [164, 5, 0, 1, ''],
  band: [0, 6, 2, 0, 'horizontal="left" vertical="center" indent="1"'], bandSub: [0, 7, 2, 0, 'horizontal="left" vertical="center" indent="1"'], bandR: [0, 7, 2, 0, 'horizontal="right" vertical="center"'], accent: [0, 0, 5, 0, ''],
  headR: [0, 2, 2, 1, 'horizontal="right" vertical="center" wrapText="1"'], headL: [0, 2, 2, 1, 'horizontal="left" vertical="center" indent="1"'],
  sec: [0, 9, 0, 2, 'vertical="center"'], ml: [0, 5, 0, 0, 'vertical="center"'], mv: [0, 3, 0, 0, 'horizontal="left" vertical="center"'], mi: [165, 4, 3, 1, 'horizontal="left" vertical="center"'],
  kl: [0, 10, 4, 0, 'horizontal="center" vertical="center"'], kv: [167, 8, 4, 0, 'horizontal="center" vertical="center" shrinkToFit="1"'], kp: [9, 8, 4, 0, 'horizontal="center" vertical="center"'], ks: [168, 10, 4, 0, 'horizontal="center" vertical="center" shrinkToFit="1"'],
  tl: [0, 3, 0, 1, 'horizontal="left" vertical="center" indent="1"'], tx: [165, 0, 0, 1, 'horizontal="right" vertical="center"'], tb: [166, 3, 0, 1, 'horizontal="right" vertical="center"'], tn: [166, 0, 0, 1, 'horizontal="right" vertical="center"'], td: [169, 0, 0, 1, 'horizontal="right" vertical="center"'], tc: [0, 3, 0, 1, 'horizontal="center" vertical="center"'],
  note: [0, 0, 0, 0, 'horizontal="left" vertical="center" wrapText="1" indent="1"'], small: [0, 10, 0, 0, 'vertical="top" wrapText="1"'], sign: [0, 10, 0, 3, 'vertical="top"'] };
const SI = Object.fromEntries(Object.keys(ST).map((k, i) => [k, i]));
const font = (extra, c, sz = 11) => `<font>${extra}<sz val="${sz}"/><color rgb="FF${c}"/><name val="Calibri"/><family val="2"/></font>`;
const fill = c => `<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/><bgColor indexed="64"/></patternFill></fill>`;
const side = (s, w, c) => `<border><left/><right/>${s === 'top' ? `<top style="${w}"><color rgb="FF${c}"/></top><bottom/>` : `<top/><bottom style="${w}"><color rgb="FF${c}"/></bottom>`}<diagonal/></border>`;
const DXF = { good: ['006C10', 'DDF3E0'], bad: ['A31D1E', 'FBE0E0'], warn: ['7A5200', 'FDF0CF'] };
const styles = () => HEAD + `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="6"><numFmt numFmtId="164" formatCode="0.00"/><numFmt numFmtId="165" formatCode="General"/><numFmt numFmtId="166" formatCode="0.0"/><numFmt numFmtId="167" formatCode="0.0&quot; µm&quot;"/><numFmt numFmtId="168" formatCode="&quot;Belirsizlik ±&quot;0.0&quot; µm&quot;"/><numFmt numFmtId="169" formatCode="0&quot;°&quot;"/></numFmts>` +
  `<fonts count="11">${font('', '191919')}${font('<b/>', '0E3D7E', 16)}${font('<b/>', 'FFFFFF')}${font('<b/>', '191919')}${font('', '1B64BE')}${font('', '666666')}${font('<b/>', 'FFFFFF', 20)}${font('', 'DCE9FA', 11)}${font('<b/>', '0E3D7E', 17)}${font('<b/>', '0E3D7E', 13)}${font('', '5D6166', 9)}</fonts>` +
  `<fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill('0E3D7E')}${fill('FFF9E5')}${fill('F3F6FA')}${fill('F47230')}</fills>` +
  `<borders count="4"><border><left/><right/><top/><bottom/><diagonal/></border>${side('bottom', 'thin', 'DFE3E8')}${side('bottom', 'medium', '0E3D7E')}${side('top', 'thin', '9AA3AD')}</borders>` +
  `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${Object.keys(ST).length}">` +
  Object.values(ST).map(([n, f, l, b, a]) => `<xf numFmtId="${n}" fontId="${f}" fillId="${l}" borderId="${b}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${a ? ` applyAlignment="1"><alignment ${a}/></xf>` : '/>'}`).join('') +
  `</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="3">` +
  Object.values(DXF).map(([f, b]) => `<dxf><font><b/><color rgb="FF${f}"/></font><fill><patternFill><bgColor rgb="FF${b}"/></patternFill></fill></dxf>`).join('') + `</dxfs></styleSheet>`;

function cellXml(c, ref) {
  if (c == null) return '';
  if (typeof c !== 'object') c = { v: c };
  const s = ` s="${SI[c.s ?? 'text']}"`, num = typeof c.v === 'number' && isFinite(c.v);
  if (c.f) return `<c r="${ref}"${s}${num ? '' : ' t="str"'}><f>${X(c.f)}</f><v>${num ? c.v : X(c.v ?? '')}</v></c>`;
  if (num) return `<c r="${ref}"${s}><v>${c.v}</v></c>`;
  if (c.v == null || c.v === '') return `<c r="${ref}"${s}/>`;
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${X(c.v)}</t></is></c>`;
}
function sheetXml(sh, first) {
  const rows = sh.rows.map((r, i) => r ? `<row r="${i + 1}"${sh.heights?.[i] ? ` ht="${sh.heights[i]}" customHeight="1"` : ''}>${Array.from(r, (c, j) => cellXml(c, col(j) + (i + 1))).join('')}</row>` : '').join('');
  const fz = sh.freeze, pane = fz ? `<pane${fz[1] ? ` xSplit="${fz[1]}"` : ''} ySplit="${fz[0]}" topLeftCell="${col(fz[1])}${fz[0] + 1}" activePane="${fz[1] ? 'bottomRight' : 'bottomLeft'}" state="frozen"/>` : '';
  let pr = 1; const cf = (sh.cf ?? []).map(c => `<conditionalFormatting sqref="${c.ref}">` + (c.scale
    ? `<cfRule type="colorScale" priority="${pr++}"><colorScale><cfvo type="min"/><cfvo type="max"/><color rgb="FFE6F1FE"/><color rgb="FF6AABF1"/></colorScale></cfRule>`
    : c.rules.map(([word, st]) => `<cfRule type="beginsWith" dxfId="${Object.keys(DXF).indexOf(st)}" priority="${pr++}" operator="beginsWith" text="${X(word)}"><formula>LEFT(${c.ref.split(':')[0]},${word.length})="${X(word)}"</formula></cfRule>`).join('')) + '</conditionalFormatting>').join('');
  return HEAD + `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>` +
    `<sheetViews><sheetView${sh.grid === false ? ' showGridLines="0"' : ''}${first ? ' tabSelected="1"' : ''} workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>` +
    (sh.cols ? `<cols>${sh.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}"${sh.hide?.includes(i) ? ' hidden="1" outlineLevel="1"' : ''} customWidth="1"/>`).join('')}</cols>` : '') +
    `<sheetData>${rows}</sheetData>${sh.merges?.length ? `<mergeCells count="${sh.merges.length}">${sh.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}${cf}` +
    `<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${sh.portrait ? 'portrait' : 'landscape'}" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;L&amp;8&amp;A&amp;R&amp;8Sayfa &amp;P / &amp;N</oddFooter></headerFooter>${sh.breaks?.length ? `<rowBreaks count="${sh.breaks.length}" manualBreakCount="${sh.breaks.length}">${sh.breaks.map(b => `<brk id="${b}" max="16383" man="1"/>`).join('')}</rowBreaks>` : ''}${sh.charts?.length || sh.images?.length ? '<drawing r:id="rId1"/>' : ''}</worksheet>`;
}

/* Grafikler */
const txt = (sz, b = 0, c = '666666') => `<a:defRPr sz="${sz}" b="${b}"><a:solidFill><a:srgbClr val="${c}"/></a:solidFill></a:defRPr>`;
const title = (t, sz, rot) => `<c:title><c:tx><c:rich><a:bodyPr${rot ? ' rot="-5400000" vert="horz"' : ''}/><a:p><a:pPr>${txt(sz, +(sz > 1000), sz > 1000 ? '191919' : '666666')}</a:pPr><a:r><a:rPr lang="tr-TR" sz="${sz}" b="${+(sz > 1000)}"/><a:t>${X(t)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>`;
const txPr = `<c:txPr><a:bodyPr/><a:p><a:pPr>${txt(900)}</a:pPr><a:endParaRPr lang="tr-TR"/></a:p></c:txPr>`;
const ln = (c, w = 9525, dash) => `<a:ln w="${w}"><a:solidFill><a:srgbClr val="${c}"/></a:solidFill>${dash ? '<a:prstDash val="dash"/>' : ''}</a:ln>`;
const numRef = r => `<c:numRef><c:f>${X(r.f)}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${r.v.length}"/>${r.v.map((v, i) => typeof v === 'number' ? `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>` : '').join('')}</c:numCache></c:numRef>`;
const catRef = r => typeof r.v[0] === 'number' ? numRef(r) : `<c:strRef><c:f>${X(r.f)}</c:f><c:strCache><c:ptCount val="${r.v.length}"/>${r.v.map((v, i) => `<c:pt idx="${i}"><c:v>${X(v)}</c:v></c:pt>`).join('')}</c:strCache></c:strRef>`;
function chartXml(ch) {
  let id = 0;
  const ser = (s, kind) => { const i = id++; return `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:v>${X(s.name)}</c:v></c:tx>` +
    `<c:spPr>${kind === 'bar' ? `<a:solidFill><a:srgbClr val="${s.color}"/></a:solidFill>` : s.ghost ? '<a:ln><a:noFill/></a:ln>' : ln(s.color, 22225, s.dash)}</c:spPr>` +
    (kind === 'bar' ? '<c:invertIfNegative val="0"/>' : `<c:marker><c:symbol val="${kind === 'radar' ? 'circle' : 'none'}"/>${kind === 'radar' ? `<c:size val="6"/><c:spPr><a:solidFill><a:srgbClr val="${s.color}"/></a:solidFill></c:spPr>` : ''}</c:marker>`) +
    (s.labels ? `<c:dLbls><c:numFmt formatCode="0.0" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr><c:txPr><a:bodyPr/><a:p><a:pPr>${txt(900, 1, 'FFFFFF')}</a:pPr><a:endParaRPr lang="tr-TR"/></a:p></c:txPr><c:dLblPos val="inEnd"/><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>` : '') +
    (s.err ? `<c:errBars><c:errBarType val="both"/><c:errValType val="cust"/><c:noEndCap val="0"/><c:plus>${numRef(s.err)}</c:plus><c:minus>${numRef(s.err)}</c:minus><c:spPr>${ln('191919', 12700)}</c:spPr></c:errBars>` : '') +
    `<c:cat>${catRef(ch.cat)}</c:cat><c:val>${numRef(s.val)}</c:val>${kind === 'line' ? '<c:smooth val="0"/>' : ''}</c:ser>`; };
  const ax = '<c:axId val="111"/><c:axId val="222"/>', bars = ch.series.filter(s => !s.line), lines = ch.series.filter(s => s.line);
  const plot = ch.type === 'radar' ? `<c:radarChart><c:radarStyle val="marker"/><c:varyColors val="0"/>${ch.series.map(s => ser(s, 'radar')).join('')}${ax}</c:radarChart>`
    : `<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>${bars.map(s => ser(s, 'bar')).join('')}<c:gapWidth val="${ch.gap ?? 110}"/>${ax}</c:barChart>` +
      (lines.length ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${lines.map(s => ser(s, 'line')).join('')}<c:marker val="1"/>${ax}</c:lineChart>` : '');
  const grid = `<c:majorGridlines><c:spPr>${ln('E7E7E7')}</c:spPr></c:majorGridlines>`;
  return HEAD + `<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:roundedCorners val="0"/><c:chart>${title(ch.title, 1200)}<c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>${plot}` +
    `<c:catAx><c:axId val="111"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/>${ch.type === 'radar' ? grid : ''}${ch.xTitle ? title(ch.xTitle, 900) : ''}<c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/><c:spPr>${ln('BFBFBF')}</c:spPr>${txPr}<c:crossAx val="222"/><c:crosses val="autoZero"/></c:catAx>` +
    `<c:valAx><c:axId val="222"/><c:scaling><c:orientation val="minMax"/>${ch.range ? `<c:max val="${ch.range[1]}"/><c:min val="${ch.range[0]}"/>` : ch.min0 ? '<c:min val="0"/>' : ''}</c:scaling><c:delete val="0"/><c:axPos val="l"/>${grid}${ch.yTitle ? title(ch.yTitle, 900, 1) : ''}<c:numFmt formatCode="0.##" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="${ch.type === 'radar' ? 'none' : 'nextTo'}"/><c:spPr>${ln('E7E7E7')}</c:spPr>${txPr}<c:crossAx val="111"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx></c:plotArea>` +
    (ch.series.filter(s => !s.ghost).length > 1 ? `<c:legend><c:legendPos val="b"/>${ch.series.map(s => s.ghost ? `<c:legendEntry><c:idx val="${[...bars, ...lines].indexOf(s)}"/><c:delete val="1"/></c:legendEntry>` : '').join('')}<c:overlay val="0"/>${txPr}</c:legend>` : '') + `<c:plotVisOnly val="0"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr></c:chartSpace>`;
}
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PREL = 'http://schemas.openxmlformats.org/package/2006/relationships';
const rels = l => HEAD + `<Relationships xmlns="${PREL}">${l.map(([t, u], i) => `<Relationship Id="rId${i + 1}" Type="${REL}/${t}" Target="${u}"/>`).join('')}</Relationships>`;

export function buildXlsx(sheets) {
  const f = [], ct = []; let nc = 0, nd = 0, ni = 0;
  sheets.forEach((sh, i) => {
    const n = i + 1; f.push([`xl/worksheets/sheet${n}.xml`, sheetXml(sh, !i)]);
    ct.push([`/xl/worksheets/sheet${n}.xml`, 'spreadsheetml.worksheet']);
    if (!sh.charts?.length && !sh.images?.length) return;
    nd++; const rl = [];
    const anchors = (sh.charts ?? []).map((c, j) => { nc++; f.push([`xl/charts/chart${nc}.xml`, chartXml(c)]); ct.push([`/xl/charts/chart${nc}.xml`, 'drawingml.chart']); rl.push(['chart', `../charts/chart${nc}.xml`]);
      const [c0, r0, c1, r1] = c.at, m = (t, a, b) => `<xdr:${t}><xdr:col>${a}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${b}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:${t}>`;
      return `<xdr:twoCellAnchor>${m('from', c0, r0)}${m('to', c1, r1)}<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${j + 2}" name="Grafik ${j + 1}" descr="${X(c.title)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId${j + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`; });
    for (const im of sh.images ?? []) { ni++; f.push([`xl/media/image${ni}.png`, im.data]); rl.push(['image', `../media/image${ni}.png`]); const n = rl.length, ext = `cx="${im.w * 9525}" cy="${im.h * 9525}"`;
      anchors.push(`<xdr:oneCellAnchor><xdr:from><xdr:col>${im.at[0]}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${im.at[1]}</xdr:row><xdr:rowOff>47625</xdr:rowOff></xdr:from><xdr:ext ${ext}/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${n + 1}" name="Resim ${n}" descr="${X(im.alt)}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId${n}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${ext}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`); }
    f.push([`xl/drawings/drawing${nd}.xml`, HEAD + `<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}">${anchors.join('')}</xdr:wsDr>`],
      [`xl/drawings/_rels/drawing${nd}.xml.rels`, rels(rl)], [`xl/worksheets/_rels/sheet${n}.xml.rels`, rels([['drawing', `../drawings/drawing${nd}.xml`]])]);
    ct.push([`/xl/drawings/drawing${nd}.xml`, 'drawing']);
  });
  const type = t => t === 'drawing' ? 'application/vnd.openxmlformats-officedocument.drawing+xml' : `application/vnd.openxmlformats-officedocument.${t}+xml`;
  ct.push(['/xl/workbook.xml', 'spreadsheetml.sheet.main'], ['/xl/styles.xml', 'spreadsheetml.styles']);
  return zip([['[Content_Types].xml', HEAD + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${ct.map(([p, t]) => `<Override PartName="${p}" ContentType="${type(t)}"/>`).join('')}</Types>`],
    ['_rels/.rels', rels([['officeDocument', 'xl/workbook.xml']])],
    ['xl/workbook.xml', HEAD + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets>${sheets.map((s, i) => `<sheet name="${X(s.name)}" sheetId="${i + 1}"${s.hidden ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`],
    ['xl/_rels/workbook.xml.rels', rels([...sheets.map((_, i) => ['worksheet', `worksheets/sheet${i + 1}.xml`]), ['styles', 'styles.xml']])],
    ['xl/styles.xml', styles()], ...f]);
}
