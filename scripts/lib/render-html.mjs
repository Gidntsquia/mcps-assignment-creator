// Blocks to a printable HTML page: black on white, letter size, Print makes the PDF.
import { FIXED } from './fixed-text.mjs';

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const CSS = `
@page { size: letter; margin: 0.6in; }
* { box-sizing: border-box; }
html, body { background: #fff; color: #000; }
body { font-family: Arial, Helvetica, sans-serif; font-size: 12pt; line-height: 1.4; max-width: 7.5in; margin: 0.4in auto; padding: 0 0.2in; }
.page { break-before: page; page-break-before: always; }
.page:first-child { break-before: auto; page-break-before: auto; }
h1 { font-size: 18pt; margin: 0 0 0.12in; }
h2 { font-size: 13pt; margin: 0.22in 0 0.06in; border-bottom: 1px solid #000; padding-bottom: 2px; }
h3 { font-size: 11pt; margin: 0.2in 0 0.04in; }
p { margin: 0.04in 0; }
.nameline { display: flex; gap: 0.2in; margin: 0.1in 0 0.15in; }
.nameline span { display: flex; flex: 1; white-space: nowrap; }
.nameline span.name { flex: 2.2; }
.nameline span i { flex: 1; border-bottom: 1px solid #000; margin-left: 0.06in; }
ol, ul { margin: 0.04in 0; padding-left: 0.3in; }
li { margin: 0.06in 0; break-inside: avoid; page-break-inside: avoid; }
ol.choices { list-style: none; padding-left: 0.15in; margin-top: 0.02in; }
ol.choices li { margin: 0.02in 0; }
.line { border-bottom: 1px solid #000; height: 0.34in; }
.hint { font-size: 10pt; font-style: italic; }
table { border-collapse: collapse; width: 100%; margin: 0.06in 0; break-inside: avoid; page-break-inside: avoid; }
th, td { border: 1px solid #000; padding: 4px 6px; vertical-align: top; text-align: left; font-size: 11pt; }
th { font-weight: bold; }
table.blank td { height: 0.36in; }
td.crit { font-weight: bold; }
.box { border: 2px solid #000; padding: 0.08in 0.12in; margin: 0.1in 0 0.15in; }
.box p { margin: 0.02in 0; }
.kv { margin: 0.06in 0; }
.notes { font-size: 10pt; }
.notes a { color: #000; }
@media print { body { margin: 0; padding: 0; max-width: none; } a { text-decoration: none; } }
`;

function block(b) {
  switch (b.t) {
    case 'title':
      return `<h1>${esc(b.text)}</h1>`;
    case 'nameline':
      return `<div class="nameline"><span class="name">${FIXED.nameLine.name}<i></i></span><span>${FIXED.nameLine.date}<i></i></span><span>${FIXED.nameLine.period}<i></i></span></div>`;
    case 'h':
      return `<h2>${esc(b.text)}</h2>`;
    case 'h2':
      return `<h3>${esc(b.text)}</h3>`;
    case 'p':
      return b.strong ? `<p><b>${esc(b.text)}</b></p>` : `<p>${esc(b.text)}</p>`;
    case 'hint':
      return `<p class="hint">${esc(b.text)}</p>`;
    case 'lines':
      return '<div class="line"></div>'.repeat(b.n);
    case 'ul':
      return `<ul>${b.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
    case 'ol':
      return `<ol>${b.items
        .map(
          (i) =>
            `<li>${esc(i.text)}${i.choices ? `<ol class="choices">${i.choices.map((c) => `<li>${esc(c)}</li>`).join('')}</ol>` : ''}${'<div class="line"></div>'.repeat(i.lines || 0)}</li>`,
        )
        .join('')}</ol>`;
    case 'table':
      return `<table${b.blank ? ' class="blank"' : ''}><thead><tr>${b.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${b.rows
        .map((r) => `<tr>${r.map((c, j) => `<td${b.firstColBold && j === 0 ? ' class="crit"' : ''}>${esc(c)}</td>`).join('')}</tr>`)
        .join('')}</tbody></table>`;
    case 'box':
      return `<div class="box">${b.rows.map(([k, v]) => `<p>${esc(k)} ${esc(v)}</p>`).join('')}</div>`;
    case 'kv':
      return `<h3>${esc(b.label)}</h3><p class="kv">${esc(b.text)}</p>`;
    case 'notes':
      return `<ul class="notes">${b.items
        .map((n) => `<li>${esc(n.text)} ${FIXED.sourceLabel} <a href="${esc(n.source)}">${esc(n.source)}</a> (${esc(n.retrieved)})</li>`)
        .join('')}</ul>`;
    default:
      throw new Error(`unknown block ${b.t}`);
  }
}

export function renderHtml(title, blocks) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<style>${CSS}</style>
</head>
<body>
<div class="page">
${blocks.map(block).join('\n')}
</div>
</body>
</html>
`;
}
