// Page blocks to a Word file (.docx) that opens in Word and Google Docs.
// Written by hand with a small zip writer so the project has no dependencies.

import { deflateRawSync, crc32 } from "node:zlib";

// ---------- zip ----------
function dosTime(d) {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}

export function zip(files) {
  const { time, date } = dosTime(new Date(2026, 0, 1));
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [name, content] of files) {
    const data = Buffer.from(content, "utf8");
    const comp = deflateRawSync(data);
    const crc = crc32(data) >>> 0;
    const nameBuf = Buffer.from(name, "utf8");
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // utf-8 names
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, nameBuf, comp);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(date, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(comp.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += local.length + nameBuf.length + comp.length;
  }
  const cdSize = centrals.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cdSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, end]);
}

// ---------- WordprocessingML ----------
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function run(text, { bold = false, italic = false, size } = {}) {
  const props = `${bold ? "<w:b/>" : ""}${italic ? "<w:i/>" : ""}${size ? `<w:sz w:val="${size}"/>` : ""}`;
  return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ""}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
}

// An underlined blank of about the given width in twips, for the name/date/period line.
function blank(twips) {
  const n = Math.round(twips / 60);
  return `<w:r><w:rPr><w:u w:val="single"/></w:rPr><w:t xml:space="preserve">${"\u00a0".repeat(n)}</w:t></w:r>`;
}

function para(runs, { style, indent, spacingAfter, keepNext, border, tabs } = {}) {
  let ppr = "";
  if (style) ppr += `<w:pStyle w:val="${style}"/>`;
  if (keepNext) ppr += "<w:keepNext/>";
  if (border) ppr += `<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="000000"/></w:pBdr>`;
  if (tabs) ppr += `<w:tabs>${tabs.map((t) => `<w:tab w:val="left" w:pos="${t}"/>`).join("")}</w:tabs>`;
  if (spacingAfter !== undefined) ppr += `<w:spacing w:after="${spacingAfter}"/>`;
  if (indent) ppr += `<w:ind w:left="${indent}" w:hanging="360"/>`;
  return `<w:p>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ""}${Array.isArray(runs) ? runs.join("") : runs}</w:p>`;
}

function writeLine() {
  return para([], { border: true, spacingAfter: 0 }).replace("<w:pPr>", '<w:pPr><w:spacing w:before="280" w:after="0"/>');
}

function table(head, rows, { blankRows = 0, firstBold = false, small = false } = {}) {
  const width = 10800; // twips across 7.5in
  const colW = Math.floor(width / head.length);
  const border = `<w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"]
    .map((s) => `<w:${s} w:val="single" w:sz="6" w:space="0" w:color="000000"/>`)
    .join("")}</w:tblBorders>`;
  const size = small ? 20 : undefined;
  const cell = (text, bold, height) =>
    `<w:tc><w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/></w:tcPr>${para(run(text, { bold, size }), { spacingAfter: 0 })}</w:tc>`;
  const row = (cells, { header = false, height } = {}) =>
    `<w:tr>${header || height ? `<w:trPr>${header ? "<w:tblHeader/>" : ""}${height ? `<w:trHeight w:val="${height}"/>` : ""}</w:trPr>` : ""}${cells
      .map((c, i) => cell(c, header || (firstBold && i === 0)))
      .join("")}</w:tr>`;
  let xml = `<w:tbl><w:tblPr><w:tblW w:w="${width}" w:type="dxa"/>${border}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${head
    .map(() => `<w:gridCol w:w="${colW}"/>`)
    .join("")}</w:tblGrid>`;
  xml += row(head, { header: true });
  for (const r of rows) xml += row(r);
  for (let i = 0; i < blankRows; i++) xml += row(head.map(() => ""), { height: 560 });
  xml += "</w:tbl>";
  return xml + para([], { spacingAfter: 0 });
}

function block(b) {
  switch (b.t) {
    case "title":
      return para(run(b.text), { style: "Title" });
    case "nameline":
      return para([run("Name "), blank(4200), run("   Date "), blank(1700), run("   Period "), blank(800)], { spacingAfter: 240 });
    case "h":
      return para(run(b.text), { style: "Heading1", keepNext: true });
    case "h3":
      return para(run(b.text), { style: "Heading2", keepNext: true });
    case "p":
      return para(run(b.text));
    case "note":
      return para(run(b.text, { italic: true }));
    case "lines":
      return Array.from({ length: b.n }, writeLine).join("");
    case "bullets":
      return b.items.map((x) => para([run("•\t"), run(x)], { indent: 720, spacingAfter: 40, tabs: [720] })).join("");
    case "steps":
    case "answers":
      return b.items.map((x, i) => para([run(`${i + 1}.\t`), run(x)], { indent: 720, spacingAfter: 60, tabs: [720] })).join("");
    case "wordbank":
      return para(run(b.label, { bold: true }), { keepNext: true, spacingAfter: 0 }) + para(run(b.words.join("      ")), { border: true });
    case "questions":
      return b.items
        .map((q, i) => {
          let s = para([run(`${i + 1}.\t`), run(q.text)], { indent: 360, spacingAfter: 60, keepNext: true, tabs: [360] });
          if (q.choices)
            s += q.choices
              .map((c, j) => para([run(`${"ABCDE"[j]}.\t`), run(c)], { indent: 1080, spacingAfter: 20, tabs: [1080] }))
              .join("");
          for (let k = 0; k < q.lines; k++) s += writeLine();
          return s + para([], { spacingAfter: 120 });
        })
        .join("");
    case "table":
      return table(b.head, b.rows, { blankRows: b.blankRows });
    case "rubric":
      return table(b.head, b.rows, { firstBold: true, small: true });
    case "box": {
      const border = `<w:tblBorders>${["top", "left", "bottom", "right"]
        .map((s) => `<w:${s} w:val="single" w:sz="12" w:space="0" w:color="000000"/>`)
        .join("")}</w:tblBorders>`;
      const inner = b.rows.map(([k, v]) => para([run(`${k} `, { bold: true }), run(v)], { spacingAfter: 40 })).join("");
      return `<w:tbl><w:tblPr><w:tblW w:w="10800" w:type="dxa"/>${border}<w:tblCellMar><w:top w:w="100" w:type="dxa"/><w:left w:w="140" w:type="dxa"/><w:bottom w:w="100" w:type="dxa"/><w:right w:w="140" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="10800"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="10800" w:type="dxa"/></w:tcPr>${inner}</w:tc></w:tr></w:tbl>${para([], { spacingAfter: 0 })}`;
    }
  }
  throw new Error(`unknown block ${b.t}`);
}

const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles ${NS}>
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial" w:eastAsia="Arial"/><w:color w:val="000000"/><w:sz w:val="23"/><w:szCs w:val="23"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="80" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/><w:szCs w:val="36"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="000000"/></w:pBdr><w:spacing w:before="280" w:after="80"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="160" w:after="40"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>
</w:styles>`;

export function toDocx(pageTitle, blocks) {
  const body = blocks.map(block).join("");
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document ${NS}><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1008" w:right="720" w:bottom="1008" w:left="720" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  return zip([
    [
      "[Content_Types].xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`
    ],
    [
      "_rels/.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`
    ],
    [
      "docProps/core.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${esc(pageTitle)}</dc:title></cp:coreProperties>`
    ],
    [
      "word/_rels/document.xml.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`
    ],
    ["word/styles.xml", STYLES],
    ["word/document.xml", document]
  ]);
}
