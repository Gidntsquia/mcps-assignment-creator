// Draws layout blocks as a Word .docx file (opens in Word and Google Docs).
// No dependencies: the XML parts are written by hand and packed with a small zip writer.
import { crc32, deflateRawSync } from "node:zlib";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ---- zip (deflate) ----
function zip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [name, content] of files) {
    const data = Buffer.from(content, "utf8");
    const comp = deflateRawSync(data);
    const nameBuf = Buffer.from(name, "utf8");
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // utf-8 names
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x21, 12); // 1980-01-01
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
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x21, 14);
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

// ---- WordprocessingML helpers ----
const run = (text, { bold = false, size } = {}) =>
  `<w:r><w:rPr>${bold ? "<w:b/>" : ""}${size ? `<w:sz w:val="${size}"/>` : ""}</w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
const para = (runs, { style, indent, spacingAfter, keepNext, border, tabs } = {}) =>
  `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ""}${keepNext ? "<w:keepNext/>" : ""}${
    border ? `<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="000000"/></w:pBdr>` : ""
  }${tabs || ""}${spacingAfter !== undefined ? `<w:spacing w:after="${spacingAfter}"/>` : ""}${
    indent ? `<w:ind w:left="${indent}" w:hanging="${Math.min(indent, 360)}"/>` : ""
  }</w:pPr>${runs}</w:p>`;
const writeLine = (indent = 0) =>
  `<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="000000"/></w:pBdr><w:spacing w:before="280" w:after="0"/>${
    indent ? `<w:ind w:left="${indent}"/>` : ""
  }</w:pPr></w:p>`;

function table(columns, rows, emptyRows = 0, firstColBold = false, widths = null) {
  const width = 10080; // 7 inches in twentieths of a point
  const total = widths ? widths.reduce((x, y) => x + y, 0) : columns.length;
  const ws = columns.map((_, i) => Math.floor((width * (widths ? widths[i] : 1)) / total));
  let ci = 0;
  const cell = (text, bold, empty) =>
    `<w:tc><w:tcPr><w:tcW w:w="${ws[ci++ % columns.length]}" w:type="dxa"/></w:tcPr>${para(text ? run(text, { bold }) : "", { spacingAfter: 0 })}${
      empty ? para("", { spacingAfter: 0 }) : ""
    }</w:tc>`;
  const border = `<w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"]
    .map((s) => `<w:${s} w:val="single" w:sz="6" w:space="0" w:color="000000"/>`)
    .join("")}</w:tblBorders>`;
  ci = 0;
  const head = `<w:tr><w:trPr><w:tblHeader/></w:trPr>${columns.map((c) => cell(c, true)).join("")}</w:tr>`;
  const body = rows.map((r) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${r.map((c, i) => cell(c, firstColBold && i === 0)).join("")}</w:tr>`).join("");
  const empty = Array.from({ length: emptyRows }, () => `<w:tr><w:trPr><w:trHeight w:val="500"/></w:trPr>${columns.map(() => cell("", false, false)).join("")}</w:tr>`).join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="${width}" w:type="dxa"/><w:tblLayout w:type="fixed"/>${border}<w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${ws
    .map((w) => `<w:gridCol w:w="${w}"/>`)
    .join("")}</w:tblGrid>${head}${body}${empty}</w:tbl>${para("", { spacingAfter: 0 })}`;
}

function boxTable(rows, note) {
  const inner = rows.map(([l, v]) => para(run(`${l} ${v}`), { spacingAfter: 40 })).join("") + (note ? para(run(note, { size: 20 }), { spacingAfter: 0 }) : "");
  const b = ["top", "left", "bottom", "right"].map((s) => `<w:${s} w:val="single" w:sz="12" w:space="0" w:color="000000"/>`).join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="10080" w:type="dxa"/><w:tblBorders>${b}</w:tblBorders><w:tblCellMar><w:top w:w="100" w:type="dxa"/><w:left w:w="160" w:type="dxa"/><w:bottom w:w="100" w:type="dxa"/><w:right w:w="160" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="10080"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="10080" w:type="dxa"/></w:tcPr>${inner}</w:tc></w:tr></w:tbl>${para("", { spacingAfter: 0 })}`;
}

function block(b) {
  switch (b.k) {
    case "title":
      return para(run(b.text), { style: "Title" });
    case "subtitle":
      return para(run(b.text), { spacingAfter: 120 });
    case "nameline": {
      const tabs = `<w:tabs><w:tab w:val="left" w:pos="5200"/><w:tab w:val="left" w:pos="8000"/><w:tab w:val="right" w:pos="10080"/></w:tabs>`;
      const blank = "________________________";
      return para(run(`${b.labels[0]}: ${blank}${blank.slice(0, 8)}`) + `<w:r><w:tab/></w:r>` + run(`${b.labels[1]}: ${blank.slice(0, 12)}`) + `<w:r><w:tab/></w:r>` + run(`${b.labels[2]}: ${blank.slice(0, 6)}`), { tabs, spacingAfter: 240 });
    }
    case "directions":
      return boxTable([], null).replace("</w:tc>", `${para(run(b.text), { spacingAfter: 0 })}</w:tc>`);
    case "h2":
      return para(run(b.text), { style: "Heading2", keepNext: true });
    case "p":
      return para(run(b.text));
    case "hint":
      return para(run(b.text, { size: 21 }), { spacingAfter: 60 });
    case "list":
      return b.items.map((x, i) => para(run(`${b.ordered ? `${i + 1}.` : "•"}\t${x}`), { indent: 360, spacingAfter: 60 })).join("");
    case "question": {
      let x = para(run(`${b.n}.\t`, { bold: true }) + run(b.text), { indent: 360, spacingAfter: 80, keepNext: !!(b.choices || b.lines) });
      if (b.choices) x += b.choices.map((c) => para(run(c), { indent: 720, spacingAfter: 40 })).join("");
      for (let i = 0; i < b.lines; i++) x += writeLine(360);
      return x + para("", { spacingAfter: 60 });
    }
    case "lines":
      return Array.from({ length: b.n }, () => writeLine(0)).join("") + para("", { spacingAfter: 60 });
    case "table":
      return table(b.columns, b.rows, b.emptyRows, b.firstColBold, b.widths);
    case "box":
      return boxTable(b.rows, b.note);
    case "answer":
      return para(run(`${b.n}. `, { bold: true }) + run(b.q, { size: 21 }), { spacingAfter: 20, keepNext: true }) + para(run(b.text), { indent: 360, spacingAfter: 120 });
    case "labeled":
      return para(run(`${b.label}: `, { bold: true }) + run(b.text));
    default:
      throw new Error(`unknown block ${b.k}`);
  }
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial" w:eastAsia="Arial"/><w:color w:val="000000"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:spacing w:after="40"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="000000"/></w:pBdr><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style>
</w:styles>`;

export function toDocx(title, blocks) {
  const body = blocks.map(block).join("");
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`;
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
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${esc(title)}</dc:title></cp:coreProperties>`
    ],
    [
      "word/_rels/document.xml.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`
    ],
    ["word/styles.xml", STYLES],
    ["word/document.xml", doc]
  ]);
}
