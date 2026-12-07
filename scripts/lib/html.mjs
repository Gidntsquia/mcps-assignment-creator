// Page blocks to a printable HTML page: black on white, letter size, Print makes the PDF.

const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const CSS = `
@page { size: letter; margin: 0.6in; }
* { box-sizing: border-box; }
html, body { background: #fff; color: #000; }
body { font-family: Arial, Helvetica, sans-serif; font-size: 12pt; line-height: 1.4; margin: 0; }
.sheet { max-width: 7.3in; margin: 0 auto; padding: 0.4in 0; break-before: page; page-break-before: always; }
.sheet:first-child { break-before: auto; page-break-before: auto; }
h1 { font-size: 18pt; margin: 0 0 8px; }
h2 { font-size: 13pt; margin: 18px 0 4px; border-bottom: 1px solid #000; padding-bottom: 2px; break-after: avoid; page-break-after: avoid; }
h3 { font-size: 12pt; margin: 12px 0 2px; break-after: avoid; page-break-after: avoid; }
p { margin: 4px 0; }
.nameline { display: flex; gap: 16px; margin: 6px 0 14px; }
.nameline span { white-space: nowrap; }
.nameline .blank { display: inline-block; border-bottom: 1px solid #000; height: 1em; vertical-align: bottom; }
.note { font-style: italic; margin: 4px 0 8px; }
ol.questions { padding-left: 1.6em; margin: 6px 0; }
ol.questions > li { margin: 0 0 14px; break-inside: avoid; page-break-inside: avoid; }
ol.choices { list-style: upper-alpha; padding-left: 1.6em; margin: 4px 0 0; }
ol.choices li { margin: 2px 0; }
.line { border-bottom: 1px solid #000; height: 28px; }
table { border-collapse: collapse; width: 100%; margin: 6px 0 10px; break-inside: avoid; page-break-inside: avoid; }
th, td { border: 1px solid #000; padding: 5px 6px; text-align: left; vertical-align: top; }
th { font-weight: bold; }
table.blank td { height: 34px; }
table.rubric td, table.rubric th { font-size: 10.5pt; }
table.rubric td:first-child { font-weight: bold; width: 16%; }
.box { border: 2px solid #000; padding: 8px 10px; margin: 8px 0 12px; }
.box p { margin: 2px 0; }
.wordbank { border: 1px solid #000; padding: 6px 10px; margin: 6px 0 12px; }
.wordbank span { display: inline-block; margin-right: 22px; }
@media print { .sheet { padding: 0; max-width: none; } }
`;

function block(b) {
  switch (b.t) {
    case "title":
      return `<h1>${esc(b.text)}</h1>`;
    case "nameline":
      return `<div class="nameline"><span>Name <span class="blank" style="width:3.3in"></span></span><span>Date <span class="blank" style="width:1.2in"></span></span><span>Period <span class="blank" style="width:0.6in"></span></span></div>`;
    case "h":
      return `<h2>${esc(b.text)}</h2>`;
    case "h3":
      return `<h3>${esc(b.text)}</h3>`;
    case "p":
      return `<p>${esc(b.text)}</p>`;
    case "note":
      return `<p class="note">${esc(b.text)}</p>`;
    case "lines":
      return Array.from({ length: b.n }, () => `<div class="line"></div>`).join("");
    case "bullets":
      return `<ul>${b.items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
    case "steps":
      return `<ol>${b.items.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>`;
    case "answers":
      return `<ol>${b.items.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>`;
    case "wordbank":
      return `<div class="wordbank"><strong>${esc(b.label)}</strong><br>${b.words.map((w) => `<span>${esc(w)}</span>`).join("")}</div>`;
    case "questions":
      return `<ol class="questions">${b.items
        .map((q) => {
          let s = `<li><p>${esc(q.text)}</p>`;
          if (q.choices) s += `<ol class="choices">${q.choices.map((c) => `<li>${esc(c)}</li>`).join("")}</ol>`;
          for (let i = 0; i < q.lines; i++) s += `<div class="line"></div>`;
          return s + "</li>";
        })
        .join("")}</ol>`;
    case "table": {
      const head = `<tr>${b.head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr>`;
      const rows = b.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("");
      const blanks = Array.from({ length: b.blankRows || 0 }, () => `<tr>${b.head.map(() => "<td></td>").join("")}</tr>`).join("");
      return `<table class="${b.blankRows ? "blank" : "data"}">${head}${rows}${blanks}</table>`;
    }
    case "rubric": {
      const head = `<tr>${b.head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr>`;
      const rows = b.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("");
      return `<table class="rubric">${head}${rows}</table>`;
    }
    case "box":
      return `<div class="box">${b.rows.map(([k, v]) => `<p>${esc(k)} ${esc(v)}</p>`).join("")}</div>`;
  }
  throw new Error(`unknown block ${b.t}`);
}

export function toHtml(pageTitle, blocks) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(pageTitle)}</title>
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

