// 답안 표시용 최소 마크다운: ## / ###, 중첩 목록, 표, **굵게**
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

export function md(src) {
  const lines = src.replace(/\r/g, "").split("\n");
  let out = "", stack = [];
  const close = (indent = -1) => {
    while (stack.length && stack.at(-1).indent > indent) out += `</li></${stack.pop().tag}>`;
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    const list = /^(\s*)(?:([-*•])|(\d+)[.)])\s+(.*)$/.exec(line);
    if (list) {
      const indent = list[1].length, tag = list[2] ? "ul" : "ol";
      close(indent);
      const top = stack.at(-1);
      if (top && top.indent === indent && top.tag === tag) out += "</li><li>";
      else {
        if (top && top.indent === indent) out += `</li></${stack.pop().tag}>`;
        out += tag === "ol" && list[3] !== "1" ? `<ol start="${list[3]}"><li>` : `<${tag}><li>`;
        stack.push({ indent, tag });
      }
      out += inline(list[4]);
      continue;
    }
    if (/^\s*\|/.test(line)) {
      close();
      const rows = [];
      for (; i < lines.length && /^\s*\|/.test(lines[i]); i++) rows.push(lines[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
      i--;
      const hasHead = rows[1]?.every((c) => /^:?-+:?$/.test(c));
      const row = (r, t) => `<tr>${r.map((c) => `<${t}>${inline(c)}</${t}>`).join("")}</tr>`;
      out += `<div class="table"><table>${hasHead ? `<thead>${row(rows[0], "th")}</thead>` : ""}<tbody>${rows.slice(hasHead ? 2 : 0).map((r) => row(r, "td")).join("")}</tbody></table></div>`;
      continue;
    }
    const head = /^(#{1,4})\s+(.*)$/.exec(line);
    if (head) {
      close();
      const n = head[1].length <= 2 ? 3 : 4;
      out += `<h${n}>${inline(head[2])}</h${n}>`;
      continue;
    }
    if (stack.length && /^\s{2,}/.test(line)) {
      out += `<br>${inline(line.trim())}`;
      continue;
    }
    close();
    out += `<p>${inline(line.trim())}</p>`;
  }
  close();
  return out;
}
