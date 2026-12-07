// Blocks to a .docx file (opens in Word and Google Docs). Hand-built OOXML, no dependencies.
import { zip } from './zip.mjs';
import { FIXED } from './fixed-text.mjs';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const FONT = '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>';
function run(text, { bold = false, italic = false, size = 24 } = {}) {
  return `<w:r><w:rPr>${FONT}${bold ? '<w:b/>' : ''}${italic ? '<w:i/>' : ''}<w:color w:val="000000"/><w:sz w:val="${size}"/></w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
}
function para(runs, { before = 0, after = 80, indent = 0, border = false, keepNext = false, tabs = '' } = {}) {
  const ppr = [
    keepNext ? '<w:keepNext/>' : '',
    border ? '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="000000"/></w:pBdr>' : '',
    tabs,
    `<w:spacing w:before="${before}" w:after="${after}"/>`,
    indent ? `<w:ind w:left="${indent}" w:hanging="${Math.min(indent, 360)}"/>` : '',
  ].join('');
  return `<w:p><w:pPr>${ppr}</w:pPr>${runs}</w:p>`;
}
const blankLine = () => para('', { before: 240, after: 0, border: true });

const BORDERS =
  '<w:tblBorders>' +
  ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="single" w:sz="6" w:space="0" w:color="000000"/>`).join('') +
  '</w:tblBorders>';

function table(head, rows, { blank = false, firstColBold = false } = {}) {
  const width = 10080; // 7 inches in twentieths of a point
  const cols = head ? head.length : rows[0].length;
  const colW = Math.floor(width / cols);
  const cell = (text, bold) =>
    `<w:tc><w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/></w:tcPr>${para(run(text, { bold, size: 22 }), { after: 0 })}</w:tc>`;
  const rowHeight = blank ? '<w:trPr><w:trHeight w:val="500"/></w:trPr>' : '';
  return (
    `<w:tbl><w:tblPr><w:tblW w:w="${width}" w:type="dxa"/>${BORDERS}<w:tblLayout w:type="fixed"/></w:tblPr>` +
    `<w:tblGrid>${Array.from({ length: cols }, () => `<w:gridCol w:w="${colW}"/>`).join('')}</w:tblGrid>` +
    (head ? `<w:tr><w:trPr><w:tblHeader/></w:trPr>${head.map((h) => cell(h, true)).join('')}</w:tr>` : '') +
    rows.map((r) => `<w:tr>${rowHeight}${r.map((c, j) => cell(c, firstColBold && j === 0)).join('')}</w:tr>`).join('') +
    '</w:tbl>' +
    para('', { after: 0 })
  );
}

function block(b) {
  switch (b.t) {
    case 'title':
      return para(run(b.text, { bold: true, size: 36 }), { after: 120 });
    case 'nameline': {
      const n = FIXED.nameLine;
      return para(run(`${n.name} ______________________________   ${n.date} ______________   ${n.period} ______`), { before: 120, after: 200 });
    }
    case 'h':
      return para(run(b.text, { bold: true, size: 26 }), { before: 240, after: 60, border: true, keepNext: true });
    case 'h2':
      return para(run(b.text, { bold: true, size: 22 }), { before: 200, after: 40, keepNext: true });
    case 'p':
      return para(run(b.text, { bold: !!b.strong }));
    case 'hint':
      return para(run(b.text, { italic: true, size: 20 }));
    case 'lines':
      return Array.from({ length: b.n }, blankLine).join('');
    case 'ul':
      return b.items.map((i) => para(run(`•  ${i}`), { indent: 360, after: 40 })).join('');
    case 'ol':
      return b.items
        .map(
          (i, k) =>
            para(run(`${k + 1}.  ${i.text}`), { indent: 360, before: 80, after: 40 }) +
            (i.choices || []).map((c) => para(run(c), { indent: 720, after: 20 })).join('') +
            Array.from({ length: i.lines || 0 }, blankLine).join(''),
        )
        .join('');
    case 'table':
      return table(b.head, b.rows, b);
    case 'box':
      return table(null, b.rows.map(([k, v]) => [`${k} ${v}`]));
    case 'kv':
      return para(run(b.label, { bold: true, size: 22 }), { before: 120, after: 20, keepNext: true }) + para(run(b.text));
    case 'notes':
      return b.items.map((n) => para(run(`•  ${n.text} ${FIXED.sourceLabel} ${n.source} (${n.retrieved})`, { size: 18 }), { indent: 360, after: 40 })).join('');
    default:
      throw new Error(`unknown block ${b.t}`);
  }
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>`;
const RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
</Relationships>`;
const DOC_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`;
const core = (title) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${esc(title)}</dc:title></cp:coreProperties>`;

export function renderDocx(title, blocks) {
  const body = blocks.map(block).join('');
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1008" w:right="1008" w:bottom="1008" w:left="1008" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  return zip([
    ['[Content_Types].xml', CONTENT_TYPES],
    ['_rels/.rels', RELS],
    ['word/_rels/document.xml.rels', DOC_RELS],
    ['word/document.xml', doc],
    ['docProps/core.xml', core(title)],
  ]);
}
