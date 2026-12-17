// Fetches the public Notion notes ("행정학 단권화") and writes a trimmed block tree to
// pubadm/data/notion.json. Re-run whenever the Notion page changes:
//   node pubadm/tools/sync_notion.mjs
// Node ids are Notion block ids, so card ids and review history survive edits in Notion.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const SITE = "https://abalone-column-0e0.notion.site";
const ROOT = "323faf01-fea4-8057-86ee-fb351712a4eb";
// Units in scope, in order. "예비순환 리마인드" is supplementary material.
const UNITS = [
  "374faf01-fea4-80cc-ba4e-dc69b9c86a0f",
  "379faf01-fea4-803b-aa66-e4b7e8c21181",
  "37afaf01-fea4-8026-80cd-e8b2b44f7ff8",
  "37afaf01-fea4-8081-9968-d97a80b454d5",
  "37afaf01-fea4-8031-8644-e667fd532f71",
  "37afaf01-fea4-8027-ac1a-d333db6c19a5",
  "37afaf01-fea4-802b-97a6-ec97f0c60f7f",
  "37afaf01-fea4-809b-9850-dac6bc55311c",
  "37afaf01-fea4-80e5-ad71-ee0cd5a61ef5",
  "37afaf01-fea4-800e-97ad-c6bc2dbe81c1",
  "3d6faf01-fea4-8079-843f-f04623e3f3f5",
];
const SUPPLEMENTARY = new Set(["3d6faf01-fea4-8079-843f-f04623e3f3f5"]);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function loadChunk(pageId, cursor, chunkNumber) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(`${SITE}/api/v3/loadPageChunk`, {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": "curl/8.7.1", accept: "*/*" },
      body: JSON.stringify({ pageId, limit: 100, cursor, chunkNumber, verticalColumns: false }),
    });
    if (res.ok) return res.json();
    await sleep(1000 * (attempt + 1));
  }
  throw new Error(`loadPageChunk failed for ${pageId}`);
}

async function fetchBlocks(pageId) {
  const blocks = {};
  let cursor = { stack: [] };
  let n = 0;
  do {
    const d = await loadChunk(pageId, cursor, n++);
    for (const [k, v] of Object.entries(d.recordMap?.block ?? {})) {
      const val = v.value?.value ?? v.value;
      if (val) blocks[k] = val;
    }
    cursor = d.cursor ?? { stack: [] };
    await sleep(250);
  } while (cursor.stack?.length);
  return blocks;
}

// Rich text -> plain text with **bold** kept; Notion soft line breaks stay as "\n".
function richText(title) {
  let s = "";
  for (const seg of title ?? []) {
    let t = seg[0];
    const anns = seg[1] ?? [];
    if (t === "‣") t = "";
    if (anns.some((a) => a[0] === "b") && t.trim()) {
      const lead = t.match(/^\s*/)[0];
      const trail = t.match(/\s*$/)[0];
      t = `${lead}**${t.trim()}**${trail}`;
    }
    s += t;
  }
  return s;
}

const short = (id) => id.replace(/-/g, "").slice(-12);

function trim(blocks, id, pageId) {
  const b = blocks[id];
  if (!b || b.alive === false) return null;
  const node = { id: short(id), type: b.type };
  const text = richText(b.properties?.title);
  if (text) node.text = text;
  if (b.type === "image") {
    // Captions often carry real content; the image itself is served through Notion's public proxy.
    const caption = richText(b.properties?.caption);
    const src = b.properties?.source?.[0]?.[0];
    return {
      id: node.id,
      type: "image",
      ...(caption ? { text: caption } : {}),
      ...(src ? { url: `${SITE}/image/${encodeURIComponent(src)}?table=block&id=${id}&cache=v2` } : {}),
    };
  }
  if (b.type === "table") {
    const order = b.format?.table_block_column_order ?? [];
    node.rows = (b.content ?? []).map((r) => order.map((c) => richText(blocks[r]?.properties?.[c])));
    return node;
  }
  if (b.type === "page" && id !== pageId) return { id: node.id, type: "subpage", text };
  const kids = (b.content ?? []).map((c) => trim(blocks, c, pageId)).filter(Boolean);
  if (kids.length) node.children = kids;
  return node;
}

const units = [];
for (const pageId of UNITS) {
  const blocks = await fetchBlocks(pageId);
  // Collapsed toggles are not expanded by loadPageChunk; fetch their children separately.
  for (const b of Object.values(blocks)) {
    for (const c of b.content ?? []) {
      if (!blocks[c] && b.type !== "page") Object.assign(blocks, await fetchBlocks(c));
    }
  }
  const page = trim(blocks, pageId, pageId);
  page.supplementary = SUPPLEMENTARY.has(pageId);
  units.push(page);
  console.log(`${page.text}: ${Object.keys(blocks).length} blocks`);
}

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "notion.json");
writeFileSync(out, JSON.stringify({ source: `${SITE}/${ROOT.replace(/-/g, "")}`, fetchedAt: new Date().toISOString(), units }, null, 1));
console.log(`wrote ${out}`);
