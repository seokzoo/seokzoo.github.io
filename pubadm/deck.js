// Deck logic shared by the app and tests: auto-generated cards from the knowledge tree,
// study order, the daily queue, keyword matching and rating suggestions. Pure ES module.
import { Rating, State, createCard } from "./fsrs.js";

export const OUTLINE_CHUNK = 6; // children per "목차 복원" card
export const LOCATE_LEVEL = 3; // root 0, unit 1, chapter 2, section 3

export const AUTHORED = new Set(["recall", "ox", "essay"]);
export const TYPE_LABEL = { recall: "서술", ox: "OX", essay: "답안 설계", outline: "목차 복원", locate: "위치 찾기" };

/** Builds the full deck: authored cards plus outline/locate cards generated from the tree. */
export function buildDeck(tree, authored) {
  const nodes = new Map(tree.nodes.map((n) => [n.id, n]));
  const pre = new Map();
  const post = new Map();
  const unitOf = new Map();
  let i = 0;
  (function dfs(id, unit) {
    const n = nodes.get(id);
    const u = n.level === 1 ? id : unit;
    if (u) unitOf.set(id, u);
    pre.set(id, i++);
    for (const c of n.children) dfs(c, u);
    post.set(id, i++);
  })(tree.root, null);

  const cards = [];
  for (const c of authored) {
    if (!nodes.has(c.node)) continue;
    cards.push({ ...c, ord: pre.get(c.node) + 0.1 });
  }
  for (const n of tree.nodes) {
    if (n.level >= 1 && n.children.length >= 2) {
      const kids = n.children.map((id) => nodes.get(id));
      const chunks = Math.ceil(kids.length / OUTLINE_CHUNK);
      for (let k = 0; k < chunks; k++) {
        const part = kids.slice(k * OUTLINE_CHUNK, (k + 1) * OUTLINE_CHUNK);
        cards.push({
          id: chunks > 1 ? `o-${n.id}-${k + 1}` : `o-${n.id}`,
          node: n.id,
          type: "outline",
          part: chunks > 1 ? [k + 1, chunks] : null,
          prompt: `‘${n.title}’의 하위 항목을 떠올려 보세요.` + (chunks > 1 ? ` (${k * OUTLINE_CHUNK + 1}~${k * OUTLINE_CHUNK + part.length}번째)` : ""),
          keywords: part.map((c) => c.title),
          ord: post.get(n.id) - 0.2,
        });
      }
    }
    if (n.level === LOCATE_LEVEL) {
      cards.push({ id: `l-${n.id}`, node: n.id, type: "locate", ord: post.get(n.id) - 0.1 });
    }
  }
  for (const c of cards) c.unit = unitOf.get(c.node);
  cards.sort((a, b) => a.ord - b.ord);
  const byId = new Map(cards.map((c) => [c.id, c]));
  const cardsByNode = new Map();
  for (const c of cards) {
    if (!cardsByNode.has(c.node)) cardsByNode.set(c.node, []);
    cardsByNode.get(c.node).push(c);
  }
  return { nodes, cards, byId, cardsByNode, root: tree.root, pre, post };
}

/** Nodes from the unit down to `id` (root excluded). */
export function pathOf(deck, id) {
  const out = [];
  for (let n = deck.nodes.get(id); n && n.level > 0; n = deck.nodes.get(n.parent)) out.unshift(n);
  return out;
}

export function inSubtree(deck, id, scope) {
  if (!scope || scope === deck.root) return true;
  return deck.pre.get(id) >= deck.pre.get(scope) && deck.post.get(id) <= deck.post.get(scope);
}

// ---- answers ----------------------------------------------------------------------------------
const norm = (s) => (s ?? "").toLowerCase().replace(/\*\*/g, "").replace(/[\s·・,.;:'"‘’“”()\[\]{}<>/+\-–—=→←↔⇒~!?]/g, "");

/** For each keyword, whether the typed answer mentions it (all of its main parts, loosely). */
export function matchKeywords(text, keywords) {
  const t = norm(text);
  if (!t) return keywords.map(() => false);
  return keywords.map((k) => {
    const whole = norm(k);
    if (whole && t.includes(whole)) return true;
    const parts = k.split(/[\s·/+,():;=~\-–—→←↔⇒]+|vs/).map(norm).filter((p) => p.length >= 2);
    return parts.length > 0 && parts.every((p) => t.includes(p));
  });
}

export function suggestFromRatio(ratio) {
  if (ratio >= 0.9) return Rating.Easy;
  if (ratio >= 0.7) return Rating.Good;
  if (ratio >= 0.4) return Rating.Hard;
  return Rating.Again;
}

export function suggestOx(correct, unsure) {
  if (!correct) return Rating.Again;
  return unsure ? Rating.Hard : Rating.Good;
}

/** Locate: `mistakes` is an array of step indexes answered wrongly (0 = unit). */
export function suggestLocate(mistakes, steps) {
  if (!mistakes.length) return Rating.Good;
  if (mistakes.every((s) => s === steps - 1) && steps > 1) return Rating.Hard;
  return Rating.Again;
}

// ---- queue ------------------------------------------------------------------------------------
export const DAY_START_HOUR = 4; // like Anki: a study day rolls over at 4am

export function studyDay(now) {
  const d = new Date(now - DAY_START_HOUR * 3600 * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function dayCutoff(now) {
  const d = new Date(now);
  d.setHours(DAY_START_HOUR, 0, 0, 0);
  if (d.getTime() <= now) d.setDate(d.getDate() + 1);
  return d.getTime();
}

export const LEARN_AHEAD_MS = 20 * 60 * 1000;

/**
 * Picks the next card. `states` maps card id -> FSRS card. `opts`: { scope, types:Set, units:Set,
 * newLeft, buried:Set(node ids), skip:Set(card ids) }. Returns { card, counts }.
 */
export function nextCard(deck, states, now, opts) {
  const cutoff = dayCutoff(now);
  const learning = [];
  const review = [];
  const fresh = [];
  for (const c of deck.cards) {
    if (opts.types && !opts.types.has(c.type)) continue;
    if (opts.units && !opts.units.has(c.unit)) continue;
    if (!inSubtree(deck, c.node, opts.scope)) continue;
    if (opts.skip?.has(c.id)) continue;
    const s = states[c.id];
    if (!s || s.state === State.New) {
      fresh.push(c);
    } else if (s.state === State.Learning || s.state === State.Relearning) {
      learning.push(c);
    } else if (s.due <= cutoff) {
      review.push(c);
    }
  }
  // Sibling burying applies to authored cards only; outline/locate cards test something else.
  const notBuried = (c) => !(AUTHORED.has(c.type) && opts.buried?.has(c.node));
  learning.sort((a, b) => states[a.id].due - states[b.id].due);
  review.sort((a, b) => states[a.id].due - states[b.id].due);
  const newLeft = Math.max(0, opts.newLeft ?? Infinity);
  const counts = {
    learning: learning.filter((c) => states[c.id].due <= cutoff).length,
    review: review.length,
    fresh: Math.min(newLeft, fresh.filter(notBuried).length),
  };
  const dueLearning = learning.find((c) => states[c.id].due <= now);
  if (dueLearning) return { card: dueLearning, counts };
  const rev = review.find(notBuried) ?? null;
  const nw = newLeft > 0 ? fresh.find(notBuried) ?? null : null;
  // Mix new cards in among reviews instead of saving them all for the end.
  if (rev && nw) return { card: counts.review % 4 === 0 ? nw : rev, counts };
  if (rev || nw) return { card: rev ?? nw, counts };
  const ahead = learning.find((c) => states[c.id].due <= now + LEARN_AHEAD_MS);
  if (ahead) return { card: ahead, counts };
  return { card: null, counts, nextLearning: learning[0] ? states[learning[0].id].due : null };
}

export function stateOf(states, id) {
  return states[id] ?? createCard();
}
