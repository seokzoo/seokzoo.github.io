// Run: node --test pubadm/deck.test.mjs   (after node pubadm/tools/build.mjs)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Rating, State, schedule, createCard, DAY } from "./fsrs.js";
import {
  buildDeck, pathOf, inSubtree, matchKeywords, suggestFromRatio, suggestOx, suggestLocate,
  nextCard, studyDay, dayCutoff, OUTLINE_CHUNK,
} from "./deck.js";

const tree = JSON.parse(readFileSync(new URL("./data/tree.json", import.meta.url)));
const authored = JSON.parse(readFileSync(new URL("./data/cards.json", import.meta.url)));
const deck = buildDeck(tree, authored);
const T0 = new Date(2026, 0, 5, 10).getTime();

test("deck holds every authored card and unique ids", () => {
  assert.equal(new Set(deck.cards.map((c) => c.id)).size, deck.cards.length);
  for (const c of authored) assert.ok(deck.byId.has(c.id), c.id);
});

test("every card belongs to a unit", () => {
  for (const c of deck.cards) assert.ok(deck.nodes.get(c.unit)?.level === 1, c.id);
});

test("outline cards list children in chunks and come after the children's own cards", () => {
  const outlines = deck.cards.filter((c) => c.type === "outline");
  assert.ok(outlines.length > 0);
  for (const o of outlines) {
    assert.ok(o.keywords.length >= 1 && o.keywords.length <= OUTLINE_CHUNK);
    for (const kid of deck.nodes.get(o.node).children) {
      for (const c of deck.cardsByNode.get(kid) ?? []) assert.ok(c.ord < o.ord, `${c.id} before ${o.id}`);
    }
  }
});

test("locate cards sit on section-level nodes", () => {
  for (const c of deck.cards.filter((c) => c.type === "locate")) assert.equal(deck.nodes.get(c.node).level, 3);
});

test("path runs from the unit down to the node", () => {
  const card = deck.byId.get(authored[0].id);
  const p = pathOf(deck, card.node);
  assert.equal(p[0].level, 1);
  assert.equal(p.at(-1).id, card.node);
  assert.ok(inSubtree(deck, card.node, p[0].id));
  assert.ok(!inSubtree(deck, p[0].id, card.node));
});

test("keyword matching tolerates spacing and punctuation", () => {
  const m = matchKeywords("정부주도 거버넌스 → 시장 지향적 거버넌스, 그리고 뉴거버넌스", ["정부주도 거버넌스", "시장지향적 거버넌스", "시민사회"]);
  assert.deepEqual(m, [true, true, false]);
  assert.deepEqual(matchKeywords("", ["a"]), [false]);
  assert.deepEqual(matchKeywords("Gulick과 Simon", ["Gulick", "Waldo"]), [true, false]);
  // pairs written with "-", "=", ":" or "→" match when both sides appear anywhere
  assert.deepEqual(matchKeywords("품목별 예산은 통제 지향, 고공단은 직무성과급적 연봉제", ["통제-품목별", "직무성과급적 = 고공단", "PPB: 기획"]), [true, true, false]);
});

test("rating suggestions", () => {
  assert.equal(suggestFromRatio(1), Rating.Easy);
  assert.equal(suggestFromRatio(0.75), Rating.Good);
  assert.equal(suggestFromRatio(0.5), Rating.Hard);
  assert.equal(suggestFromRatio(0.1), Rating.Again);
  assert.equal(suggestOx(false, false), Rating.Again);
  assert.equal(suggestOx(true, true), Rating.Hard);
  assert.equal(suggestOx(true, false), Rating.Good);
  assert.equal(suggestLocate([], 2), Rating.Good);
  assert.equal(suggestLocate([1], 2), Rating.Hard);
  assert.equal(suggestLocate([0], 2), Rating.Again);
});

test("study day rolls over at 4am", () => {
  assert.equal(studyDay(new Date(2026, 0, 5, 3).getTime()), "2026-01-04");
  assert.equal(studyDay(new Date(2026, 0, 5, 5).getTime()), "2026-01-05");
  assert.equal(dayCutoff(new Date(2026, 0, 5, 3).getTime()), new Date(2026, 0, 5, 4).getTime());
  assert.equal(dayCutoff(new Date(2026, 0, 5, 5).getTime()), new Date(2026, 0, 6, 4).getTime());
});

test("queue: new cards in tree order, respecting the daily limit", () => {
  const first = nextCard(deck, {}, T0, { newLeft: 5 });
  assert.equal(first.card.id, deck.cards[0].id);
  assert.equal(first.counts.fresh, 5);
  assert.equal(nextCard(deck, {}, T0, { newLeft: 0 }).card, null);
});

test("queue: due learning cards come first, then reviews", () => {
  const states = {};
  const learn = deck.cards[3];
  states[learn.id] = schedule(createCard(), Rating.Again, T0 - 2 * 60 * 1000, { fuzz: false });
  assert.equal(nextCard(deck, states, T0, { newLeft: 10 }).card.id, learn.id);

  const rev = deck.cards[7];
  delete states[learn.id];
  states[rev.id] = { ...createCard(), state: State.Review, s: 3, d: 5, last: T0 - 3 * DAY, due: T0 - DAY, reps: 2 };
  assert.equal(nextCard(deck, states, T0, { newLeft: 0 }).card.id, rev.id);
});

test("queue: burying hides authored siblings but not outline/locate cards", () => {
  const node = deck.cards.find((c) => c.type === "outline" && (deck.cardsByNode.get(c.node) ?? []).some((x) => x.type === "recall")).node;
  const r = nextCard(deck, {}, T0, { newLeft: 1000, buried: new Set([node]), scope: node });
  assert.ok(r.card, "something left in scope");
  for (let i = 0, states = {}; i < 50; i++) {
    const q = nextCard(deck, states, T0, { newLeft: 1000, buried: new Set([node]), scope: node, skip: new Set(Object.keys(states)) });
    if (!q.card) break;
    if (q.card.node === node) assert.ok(!["recall", "ox", "essay"].includes(q.card.type), q.card.id);
    states[q.card.id] = createCard();
  }
});

test("queue: buried nodes, scope, type and unit filters", () => {
  const c0 = deck.cards[0];
  const buried = nextCard(deck, {}, T0, { newLeft: 10, buried: new Set([c0.node]) });
  assert.ok(buried.card.node !== c0.node || !["recall", "ox", "essay"].includes(buried.card.type));

  const unit2 = tree.nodes.find((n) => n.level === 1 && n !== tree.nodes[1]);
  const scoped = nextCard(deck, {}, T0, { newLeft: 10, scope: unit2.id });
  assert.ok(inSubtree(deck, scoped.card.node, unit2.id));

  const ox = nextCard(deck, {}, T0, { newLeft: 10, types: new Set(["ox"]) });
  assert.equal(ox.card.type, "ox");

  const units = nextCard(deck, {}, T0, { newLeft: 10, units: new Set([unit2.id]) });
  assert.equal(units.card.unit, unit2.id);
});

test("queue: learning card due soon is shown ahead when nothing else is left", () => {
  const c = deck.cards[0];
  const states = { [c.id]: schedule(createCard(), Rating.Good, T0, { fuzz: false }) }; // due in 10 min
  const r = nextCard(deck, states, T0 + 60 * 1000, { newLeft: 0 });
  assert.equal(r.card.id, c.id);
});
