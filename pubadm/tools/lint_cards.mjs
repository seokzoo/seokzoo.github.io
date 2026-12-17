// Card quality lint (advisory, never fails the build). Run from the repo root:
//   node pubadm/tools/lint_cards.mjs            all units
//   node pubadm/tools/lint_cards.mjs 03,04      only these card files
// Reports duplicate prompts, keyword counts outside 3–10, answers over 900 chars, very short OX
// explanations, and cards where >40% of keywords never appear in the model answer (often fine
// when keywords paraphrase, but worth a look: the in-app auto-check compares the learner's text
// against keywords, so keywords should be things a learner would actually write).
import { readFileSync, readdirSync } from "node:fs";
import { matchKeywords } from "../deck.js";
const dir = new URL("../data/cards/", import.meta.url).pathname;
const norm = (s) => s.replace(/\*\*/g, "").replace(/[\s·・,\-–—()（）'"‘’“”/]/g, "").toLowerCase();
const files = readdirSync(dir).filter((f) => f.endsWith(".json") && (!process.argv[2] || process.argv[2].split(",").includes(f.slice(0, 2))));
const prompts = new Map();
let stats = [];
for (const f of files) {
  const cards = JSON.parse(readFileSync(dir + f, "utf8"));
  let missKw = 0, totalKw = 0, long = [], short = [], kwBad = [];
  for (const c of cards) {
    const k = norm(c.prompt);
    if (prompts.has(k)) console.log(`dup prompt ${c.id} = ${prompts.get(k)}`);
    prompts.set(k, c.id);
    if (c.type === "ox") { if (c.explain.length < 15) short.push(c.id); continue; }
    const hit = matchKeywords(c.answer, c.keywords);
    const miss = c.keywords.filter((_, i) => !hit[i]);
    totalKw += c.keywords.length; missKw += miss.length;
    if (miss.length / c.keywords.length > 0.4) kwBad.push(`${c.id}: ${miss.join(" | ")}`);
    if (c.answer.length > 900) long.push(`${c.id}(${c.answer.length})`);
    if (c.keywords.length < 3 || c.keywords.length > 10) console.log(`kwcount ${c.id} ${c.keywords.length}`);
  }
  stats.push(`${f}: ${cards.length} cards, kw-not-in-answer ${missKw}/${totalKw}`);
  if (kwBad.length) console.log(`${f} keyword mismatch >40%:\n  ` + kwBad.join("\n  "));
  if (long.length) console.log(`${f} long answers: ${long.join(" ")}`);
  if (short.length) console.log(`${f} short ox explain: ${short.join(" ")}`);
}
console.log(stats.join("\n"));
