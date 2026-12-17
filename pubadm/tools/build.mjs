// Builds the knowledge tree from data/notion.json and checks card coverage.
//   node pubadm/tools/build.mjs
// Writes data/tree.json (what the app loads) and data/outline/NN.txt (a readable outline with
// node ids, used when writing cards). Prints, per unit, the nodes no authored card covers yet.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const DATA = join(dirname(fileURLToPath(import.meta.url)), "..", "data");
const notion = JSON.parse(readFileSync(join(DATA, "notion.json"), "utf8"));

const HEADERS = new Set(["header", "sub_header", "sub_sub_header", "header_4"]);
const TEXTUAL = new Set(["text", "bulleted_list", "numbered_list", "toggle", "to_do", "callout", "quote"]);

// Below a chapter heading, bullets at depth 0-1 are always nodes, depth 2 only when they have
// their own sub-points; everything deeper is the body of the nearest node.
const NODE_DEPTH = 1;
const BRANCH_DEPTH = 2;

export function cleanTitle(text) {
  let t = (text ?? "").split("\n")[0].replace(/\*\*/g, "");
  t = t.replace(/^[\s\-*⭐💭⇒→]+/u, "");
  t = t.replace(/^(\d+(\.\d+)+[.)]?|\d+[.)]|\(\d+\)|[①-⑳])\s*/u, "");
  t = t.replace(/^[\s⭐]+/u, "");
  // Cut at the first colon that is not inside parentheses: "뉴거버넌스이론(출범: …)" keeps its name.
  let depth = 0;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if ("([{".includes(ch)) depth++;
    else if (")]}".includes(ch)) depth = Math.max(0, depth - 1);
    else if ((ch === ":" || ch === "：") && depth === 0 && i >= 2) {
      t = t.slice(0, i);
      break;
    }
  }
  const slash = t.indexOf(" / ");
  if (slash >= 2) t = t.slice(0, slash);
  t = t.trim();
  return t.length > 48 ? t.slice(0, 46) + "…" : t;
}

const isText = (b) => TEXTUAL.has(b.type) && (b.text ?? "").trim() !== "";
const flat = (blocks) => blocks.flatMap((b) => (b.type === "column_list" || b.type === "column" ? flat(b.children ?? []) : [b]));
const hasTextKids = (b) => flat(b.children ?? []).some((c) => isText(c) || c.type === "table");

function bodyItems(b, depth) {
  // Converts a block (and its subtree) into display items for a node body.
  if (b.type === "image") return [{ d: depth, img: b.url ?? true, ...(b.text ? { t: b.text } : {}) }];
  if (b.type === "divider") return [];
  if (b.type === "table") return [{ d: depth, table: b.rows }];
  if (b.type === "subpage") return [{ d: depth, t: `[하위 페이지] ${b.text ?? ""}` }];
  const out = [];
  const kids = flat(b.children ?? []);
  if (isText(b)) out.push({ d: depth, t: b.text, ...(b.type === "quote" ? { q: true } : {}) });
  for (const k of kids) out.push(...bodyItems(k, isText(b) ? depth + 1 : depth));
  return out;
}

const nodes = {};
const order = [];

function addNode(id, title, parent, text) {
  const n = { id, title, parent: parent?.id ?? null, level: parent ? parent.level + 1 : 0, children: [], body: [] };
  if (text) n.text = text;
  nodes[id] = n;
  order.push(id);
  if (parent) parent.children.push(id);
  return n;
}

const NUMBERED = /^[\s\-*⭐]*(\*\*)?[\s⭐]*(\d+(\.\d+)*[.)]|\(\d+\)|[①-⑳])/u;

function walkBullets(blocks, parent, depth) {
  const list = flat(blocks);
  // Numbered siblings stay together: if "(2)" becomes a node because it has sub-points, "(1)" does too.
  const branchLevel = depth <= BRANCH_DEPTH && list.some((b) => isText(b) && hasTextKids(b));
  for (const b of list) {
    const becomesNode =
      isText(b) &&
      (depth <= NODE_DEPTH || (depth <= BRANCH_DEPTH && (hasTextKids(b) || (branchLevel && NUMBERED.test(b.text)))));
    if (becomesNode) {
      const n = addNode(b.id, cleanTitle(b.text) || "(제목 없음)", parent, b.text);
      walkBullets(b.children ?? [], n, depth + 1);
    } else {
      parent.body.push(...bodyItems(b, 0));
    }
  }
}

const root = addNode("root", "행정학", null);
notion.units.forEach((u, i) => {
  const unit = addNode(u.id, (u.text ?? "").trim(), root);
  unit.no = i + 1;
  if (u.supplementary) unit.supplementary = true;
  let chapter = null;
  const pre = [];
  for (const b of flat(u.children ?? [])) {
    if (HEADERS.has(b.type)) {
      chapter = addNode(b.id, cleanTitle(b.text), unit, b.text);
      continue;
    }
    if (!chapter) {
      pre.push(b);
      continue;
    }
    walkBullets([b], chapter, 0);
  }
  // Notes before the first heading (or a unit with no headings) go under the unit itself.
  if (pre.length) walkBullets(pre, unit, 0);
});

// Path labels ("1 › 1.2 › 1.2.3") for display.
function number(n, label) {
  n.label = label;
  n.children.forEach((c, i) => number(nodes[c], label ? `${label}.${i + 1}` : `${i + 1}`));
}
nodes.root.children.forEach((c, i) => number(nodes[c], `${i + 1}`));

// ---- cards & coverage -------------------------------------------------------------------------
// --check NN: validate only cards/NN.json against unit NN and write nothing (safe to run while
// other card files are being edited).
const checkArg = process.argv.indexOf("--check");
const CHECK = checkArg > 0 ? String(process.argv[checkArg + 1]).padStart(2, "0") : null;
const cardDir = join(DATA, "cards");
const cards = [];
if (existsSync(cardDir)) {
  for (const f of readdirSync(cardDir).filter((f) => f.endsWith(".json") && (!CHECK || f === `${CHECK}.json`)).sort()) {
    const list = JSON.parse(readFileSync(join(cardDir, f), "utf8"));
    for (const c of list) cards.push({ ...c, file: f });
  }
}
const problems = [];
const seen = new Set();
for (const c of cards) {
  if (seen.has(c.id)) problems.push(`duplicate card id ${c.id} (${c.file})`);
  seen.add(c.id);
  for (const n of [c.node, ...(c.covers ?? [])]) if (!nodes[n]) problems.push(`card ${c.id} points to unknown node ${n} (${c.file})`);
  if (!["recall", "ox", "essay"].includes(c.type)) problems.push(`card ${c.id} has unknown type ${c.type}`);
  if (c.type === "ox" && typeof c.answer !== "boolean") problems.push(`ox card ${c.id} needs a boolean answer`);
  if (c.type !== "ox" && !(c.keywords?.length)) problems.push(`card ${c.id} needs keywords`);
  if (!c.prompt || (c.type !== "ox" && !c.answer)) problems.push(`card ${c.id} needs prompt and answer`);
  if (c.type === "ox" && !c.explain) problems.push(`ox card ${c.id} needs explain`);
  const unitNo = c.file.slice(0, 2);
  if (!c.id.startsWith(`u${unitNo}-`)) problems.push(`card ${c.id} in ${c.file} should be numbered u${unitNo}-NNN`);
  for (const n of [c.node, ...(c.covers ?? [])]) {
    let u = nodes[n];
    while (u && u.level > 1) u = nodes[u.parent];
    if (u && String(u.no).padStart(2, "0") !== unitNo) problems.push(`card ${c.id} (${c.file}) points to node ${n} in unit ${u.no}`);
  }
}

// A card covers its own node plus any nodes listed in "covers" (neighbouring small points).
const covered = new Set(cards.flatMap((c) => [c.node, ...(c.covers ?? [])]));
const subtreeHasCard = (id) => covered.has(id) || nodes[id].children.some(subtreeHasCard);
const report = [];
for (const uid of nodes.root.children) {
  const unit = nodes[uid];
  const all = [];
  (function collect(id) {
    if (id !== uid) all.push(id);
    nodes[id].children.forEach(collect);
  })(uid);
  // A node counts as covered when a card sits on it or anywhere below it.
  const missing = all.filter((id) => !subtreeHasCard(id));
  report.push({ unit: `${unit.no}. ${unit.title}`, nodes: all.length, covered: all.length - missing.length, missing });
}

if (CHECK) {
  const r = report.find((r) => r.unit.startsWith(`${Number(CHECK)}. `));
  console.log(`unit ${r.unit}: ${cards.length} cards, ${r.covered}/${r.nodes} nodes covered`);
  if (r.missing.length) console.log("미커버:\n" + r.missing.map((id) => `  [${id}] ${nodes[id].label} ${nodes[id].title}`).join("\n"));
  if (problems.length) console.error("\nproblems:\n  " + problems.join("\n  "));
  process.exit(problems.length || r.missing.length ? 1 : 0);
}

// ---- outputs ------------------------------------------------------------------------------------
const tree = { builtAt: new Date().toISOString(), source: notion.source, fetchedAt: notion.fetchedAt, root: "root", nodes: order.map((id) => nodes[id]) };
writeFileSync(join(DATA, "tree.json"), JSON.stringify(tree));
const bundle = cards.map(({ file, ...c }) => c);
writeFileSync(join(DATA, "cards.json"), JSON.stringify(bundle));

mkdirSync(join(DATA, "outline"), { recursive: true });
for (const uid of nodes.root.children) {
  const lines = [];
  (function out(id, ind) {
    const n = nodes[id];
    lines.push(`${"  ".repeat(ind)}[${n.id}] ${n.label} ${n.title}${covered.has(id) ? "  ✓" : ""}`);
    for (const it of n.body) {
      const pad = "  ".repeat(ind + 1 + it.d) + "· ";
      if (it.img) lines.push(pad + "[이미지]" + (it.t ? " " + it.t.replace(/\n/g, " / ") : ""));
      else if (it.table) it.table.forEach((r) => lines.push(pad + "| " + r.join(" | ").replace(/\n/g, " / ") + " |"));
      else lines.push(pad + it.t.replace(/\n/g, " / "));
    }
    n.children.forEach((c) => out(c, ind + 1));
  })(uid, 0);
  writeFileSync(join(DATA, "outline", `${String(nodes[uid].no).padStart(2, "0")}.txt`), lines.join("\n") + "\n");
}

console.log(`tree: ${order.length - 1} nodes, cards: ${cards.length}`);
for (const r of report) console.log(`  ${r.unit}: ${r.covered}/${r.nodes} nodes covered`);
if (process.argv.includes("--missing")) {
  for (const r of report) if (r.missing.length) console.log(`\n${r.unit} 미커버:\n` + r.missing.map((id) => `  [${id}] ${nodes[id].label} ${nodes[id].title}`).join("\n"));
}
if (problems.length) {
  console.error("\nproblems:\n  " + problems.join("\n  "));
  process.exit(1);
}
