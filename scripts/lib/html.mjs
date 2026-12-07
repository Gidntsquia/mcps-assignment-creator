// Draws layout blocks as a printable HTML page: black on white, letter size.
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const CSS = `
@page { size: letter; margin: 0.6in; }
* { box-sizing: border-box; }
html, body { background: #fff; color: #000; }
body { font-family: Arial, Helvetica, sans-serif; font-size: 12pt; line-height: 1.35; max-width: 7.5in; margin: 0 auto; padding: 0.4in 0.3in; }
.sheet { break-before: page; page-break-before: always; }
h1 { font-size: 18pt; margin: 0 0 2px; }
.subtitle { margin: 0 0 10px; }
h2 { font-size: 13pt; margin: 16px 0 6px; border-bottom: 1px solid #000; padding-bottom: 2px; break-after: avoid; page-break-after: avoid; }
.nameline { display: flex; gap: 16px; margin: 8px 0 14px; }
.nameline span { flex: 1; display: flex; gap: 4px; white-space: nowrap; }
.nameline span:first-child { flex: 2; }
.nameline i { flex: 1; border-bottom: 1px solid #000; }
.directions { border: 1px solid #000; padding: 6px 10px; margin: 8px 0 12px; }
.q { margin: 12px 0; break-inside: avoid; page-break-inside: avoid; }
.q .stem { display: flex; gap: 6px; }
.q .num { font-weight: bold; min-width: 1.6em; }
.choices { list-style: none; margin: 6px 0 0 2.2em; padding: 0; }
.choices li { margin: 3px 0; }
.line { border-bottom: 1px solid #000; height: 28px; }
.lines { margin: 4px 0 8px 2.2em; }
.lines.full { margin-left: 0; }
.hint { font-size: 10.5pt; margin: 2px 0 4px; }
table { border-collapse: collapse; width: 100%; margin: 6px 0 10px; break-inside: avoid; page-break-inside: avoid; }
th, td { border: 1px solid #000; padding: 6px 8px; text-align: left; vertical-align: top; }
th { background: #fff; font-weight: bold; }
td.empty { height: 34px; }
td.crit { font-weight: bold; }
.box { border: 2px solid #000; padding: 8px 12px; margin: 10px 0 14px; }
.box p { margin: 2px 0; }
.answer { margin: 8px 0; break-inside: avoid; page-break-inside: avoid; }
.answer .aq { font-size: 10.5pt; }
.labeled { margin: 6px 0; }
ul, ol { margin: 4px 0 8px; padding-left: 1.6em; }
li { margin: 3px 0; }
@media print { body { padding: 0; max-width: none; } }
`;

const lines = (n, full) => (n ? `<div class="lines${full ? " full" : ""}">${'<div class="line"></div>'.repeat(n)}</div>` : "");

function block(b) {
  switch (b.k) {
    case "title":
      return `<h1>${esc(b.text)}</h1>`;
    case "subtitle":
      return `<p class="subtitle">${esc(b.text)}</p>`;
    case "nameline":
      return `<div class="nameline">${b.labels.map((l) => `<span>${esc(l)}: <i></i></span>`).join("")}</div>`;
    case "directions":
      return `<p class="directions">${esc(b.text)}</p>`;
    case "h2":
      return `<h2>${esc(b.text)}</h2>`;
    case "p":
      return `<p>${esc(b.text)}</p>`;
    case "hint":
      return `<p class="hint">${esc(b.text)}</p>`;
    case "list": {
      const tag = b.ordered ? "ol" : "ul";
      return `<${tag}>${b.items.map((x) => `<li>${esc(x)}</li>`).join("")}</${tag}>`;
    }
    case "question":
      return `<div class="q"><div class="stem"><span class="num">${b.n}.</span><span>${esc(b.text)}</span></div>${
        b.choices ? `<ul class="choices">${b.choices.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>` : ""
      }${lines(b.lines)}</div>`;
    case "lines":
      return lines(b.n, true);
    case "table": {
      const total = b.widths ? b.widths.reduce((x, y) => x + y, 0) : 0;
      const col = (i) => (b.widths ? ` style="width:${Math.round((100 * b.widths[i]) / total)}%"` : "");
      const head = `<tr>${b.columns.map((c, i) => `<th${col(i)}>${esc(c)}</th>`).join("")}</tr>`;
      const body = b.rows.map((r) => `<tr>${r.map((c, i) => `<td${i === 0 && b.firstColBold ? ' class="crit"' : ""}>${esc(c)}</td>`).join("")}</tr>`).join("");
      const empty = Array.from({ length: b.emptyRows || 0 }, () => `<tr>${b.columns.map(() => '<td class="empty"></td>').join("")}</tr>`).join("");
      return `<table><thead>${head}</thead><tbody>${body}${empty}</tbody></table>`;
    }
    case "box":
      return `<div class="box">${b.rows.map(([l, v]) => `<p>${esc(l)} ${esc(v)}</p>`).join("")}${b.note ? `<p class="hint">${esc(b.note)}</p>` : ""}</div>`;
    case "answer":
      return `<div class="answer"><div class="aq"><b>${b.n}.</b> ${esc(b.q)}</div><div>${esc(b.text)}</div></div>`;
    case "labeled":
      return `<p class="labeled"><b>${esc(b.label)}:</b> ${esc(b.text)}</p>`;
    default:
      throw new Error(`unknown block ${b.k}`);
  }
}

export function toHtml(title, blocks) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>${CSS}</style>
</head>
<body>
<main class="sheet">
${blocks.map(block).join("\n")}
</main>
</body>
</html>
`;
}
