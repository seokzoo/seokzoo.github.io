// 단원 파일(data/NN.txt)을 화면용 구조로 바꾼다. 형식 설명은 README.txt에 있다.
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// **강조**, [[2004헌마554]] 판례 연결, [[#절id|글자]] 절 연결, 헌법 제12조 제3항 → 조문 창
export function inline(s) {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\[\[#([\w-]+)\|(.+?)\]\]/g, '<a href="#/s/$1">$2</a>')
    .replace(/\[\[([^\]|]+?)(?:\|(.+?))?\]\]/g, (_, id, t) => `<a class="case-link" href="#/case/${encodeURIComponent(id)}">${t || id}</a>`)
    .replace(/헌법 (제(\d+)조(?: 제(\d+)항)?)/g, (m, _t, a, p) => `<button type="button" class="art" data-a="${a}"${p ? ` data-p="${p}"` : ""}>${m}</button>`);
}

// 칸 안의 | 는 \| 로 적는다.
const row = (line) => line.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replaceAll("\\|", "|"));

function table(lines) {
  const rows = lines.map(row);
  const head = rows[1]?.every((c) => /^:?-+:?$/.test(c)) ? rows[0] : null;
  const tr = (r, first) => `<tr>${r.map((c, i) => (first && i === 0 ? `<th scope="row">${inline(c)}</th>` : `<td>${inline(c)}</td>`)).join("")}</tr>`;
  return `<div class="table" tabindex="0" role="group" aria-label="표"><table>${head ? `<thead><tr>${head.map((c) => `<th scope="col">${inline(c)}</th>`).join("")}</tr></thead>` : ""}<tbody>${rows.slice(head ? 2 : 0).map((r) => tr(r, true)).join("")}</tbody></table></div>`;
}

// 문단, 목록(두 단계), 표만 다룬다.
export function md(lines) {
  let out = "";
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    if (line.startsWith("|")) {
      const from = i;
      while (lines[i + 1]?.startsWith("|")) i++;
      out += table(lines.slice(from, i + 1));
    } else if (/^(- |\d+\. )/.test(line)) {
      const tag = line.startsWith("-") ? "ul" : "ol";
      const own = tag === "ul" ? /^- / : /^\d+\. /;
      out += `<${tag}>`;
      while (i < lines.length && own.test(lines[i])) {
        out += `<li>${inline(lines[i].replace(own, ""))}`;
        if (/^ {2}- /.test(lines[i + 1] ?? "")) {
          out += "<ul>";
          while (/^ {2}- /.test(lines[i + 1] ?? "")) out += `<li>${inline(lines[++i].slice(4))}</li>`;
          out += "</ul>";
        }
        out += "</li>";
        i++;
      }
      i--;
      out += `</${tag}>`;
    } else if (line.startsWith("### ")) out += `<h3>${inline(line.slice(4))}</h3>`;
    else out += `<p>${inline(line.trim())}</p>`;
  }
  return out;
}

// 찾기에 쓰는 글자만 남긴다. 표와 목록의 기호는 뺀다.
const plain = (s) => s.replace(/\*\*/g, "").replace(/\[\[#[\w-]+\|(.+?)\]\]/g, "$1").replace(/\[\[([^\]|]+?)(?:\|(.+?))?\]\]/g, (_, a, b) => b || a).replace(/\|[\s:|-]*-[\s:|-]*\|/g, " ").replace(/(\s*\\?\|\s*)+/g, " · ").replace(/(^|\s)(?:-|###|\d+\.) (?=\S)/g, "$1");

/*
 * 단원 → { title, lead, sections: [{ id, title, arts, blocks }] }
 * block: { k: "md", html } | { k: "art", a, p } | { k: "law", name, text } | { k: "guide", id }
 *      | { k: "case", id, name, result, date, html } | { k: "note", kind, html }
 */
export function parseChapter(src) {
  const lines = src.replace(/\r/g, "").split("\n");
  const ch = { title: "", lead: "", sections: [] };
  let sec = null, buf = [];
  const flush = () => {
    if (sec && buf.some((l) => l.trim())) sec.blocks.push({ k: "md", html: md(buf), text: plain(buf.join(" ")) });
    buf = [];
  };
  const until = (i, end) => {
    const from = i + 1;
    while (++i < lines.length && lines[i].trim() !== end);
    if (i >= lines.length) throw new Error(`${end} 없음: ${lines[from - 1]}`);
    return [lines.slice(from, i), i];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let m;
    if (line.startsWith("# ")) ch.title = line.slice(2).trim();
    else if (line.startsWith("~ ")) ch.lead = line.slice(2).trim();
    else if ((m = /^## \[([\w-]+)\] (.+?)(?: \| a=(.+))?$/.exec(line))) {
      flush();
      sec = { id: m[1], title: m[2], arts: m[3] ? m[3].split(",").map((s) => s.trim()) : [], blocks: [] };
      ch.sections.push(sec);
    } else if ((m = /^>> (전문|부칙\d|\d+)(?:-([\d,]+))?$/.exec(line))) {
      flush();
      sec.blocks.push({ k: "art", a: m[1], p: m[2] ? m[2].split(",").map(Number) : null });
    } else if ((m = /^>\| (.+?) \| (.+)$/.exec(line))) {
      flush();
      sec.blocks.push({ k: "law", name: m[1], text: m[2] });
    } else if ((m = /^!! ([\w-]+)$/.exec(line))) {
      flush();
      sec.blocks.push({ k: "guide", id: m[1] });
    } else if (line.startsWith("@@ ")) {
      flush();
      const [id, name, result, date] = line.slice(3).split("|").map((s) => s.trim());
      if (!date) throw new Error(`판례 머리 형식 오류: ${line}`);
      const [body, j] = until(i, "@@");
      sec.blocks.push({ k: "case", id, name, result, date, html: md(body), text: plain(body.join(" ")) });
      i = j;
    } else if (line.startsWith(":: ")) {
      flush();
      const [body, j] = until(i, "::");
      sec.blocks.push({ k: "note", kind: line.slice(3).trim(), html: md(body), text: plain(body.join(" ")) });
      i = j;
    } else buf.push(line);
  }
  flush();
  return ch;
}

export const sectionText = (sec) => [sec.title, ...sec.blocks.map((b) => [b.name, b.id && b.k === "case" ? b.id : "", b.text].filter(Boolean).join(" "))].join(" ");
