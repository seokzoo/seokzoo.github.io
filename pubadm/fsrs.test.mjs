// Run: node --test pubadm/fsrs.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  Rating, State, DAY, DEFAULT_W, createCard, schedule, preview, retrievability, forgettingCurve,
  nextIntervalDays, initDifficulty, nextDifficulty, nextRecallStability, nextForgetStability, formatInterval,
} from "./fsrs.js";

const approx = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const T0 = Date.UTC(2026, 0, 1, 9);
const noFuzz = { fuzz: false };

test("forgetting curve is 0.9 after exactly S days", () => {
  approx(forgettingCurve(10, 10), 0.9);
  approx(forgettingCurve(0, 3), 1);
  assert.ok(forgettingCurve(20, 10) < 0.9);
});

test("interval equals stability at 90% retention, shorter at higher retention", () => {
  assert.equal(nextIntervalDays(10, 0.9, 365), 10);
  assert.ok(nextIntervalDays(10, 0.95, 365) < 10);
  assert.equal(nextIntervalDays(10000, 0.9, 365), 365);
  assert.equal(nextIntervalDays(0.01, 0.9, 365), 1);
});

test("initial difficulty falls as the first rating improves", () => {
  const ds = [1, 2, 3, 4].map((g) => initDifficulty(DEFAULT_W, g));
  for (let i = 1; i < 4; i++) assert.ok(ds[i] < ds[i - 1]);
});

test("difficulty moves the right way and stays in [1, 10]", () => {
  assert.ok(nextDifficulty(DEFAULT_W, 5, Rating.Again) > 5);
  assert.ok(nextDifficulty(DEFAULT_W, 5, Rating.Easy) < 5);
  assert.ok(nextDifficulty(DEFAULT_W, 10, Rating.Again) <= 10);
  assert.ok(nextDifficulty(DEFAULT_W, 1, Rating.Easy) >= 1);
});

test("recall grows stability, a lapse shrinks it", () => {
  const r = forgettingCurve(10, 10);
  assert.ok(nextRecallStability(DEFAULT_W, 5, 10, r, Rating.Good) > 10);
  assert.ok(nextRecallStability(DEFAULT_W, 5, 10, r, Rating.Easy) > nextRecallStability(DEFAULT_W, 5, 10, r, Rating.Good));
  assert.ok(nextRecallStability(DEFAULT_W, 5, 10, r, Rating.Hard) < nextRecallStability(DEFAULT_W, 5, 10, r, Rating.Good));
  assert.ok(nextForgetStability(DEFAULT_W, 5, 10, r) < 10);
});

test("new card walks the learning steps, then graduates", () => {
  let c = createCard();
  c = schedule(c, Rating.Good, T0, noFuzz);
  assert.equal(c.state, State.Learning);
  assert.equal(c.due - T0, 10 * 60 * 1000);
  approx(c.s, DEFAULT_W[2]);
  c = schedule(c, Rating.Good, c.due, noFuzz);
  assert.equal(c.state, State.Review);
  assert.ok(c.ivl >= 1);
});

test("Again on a new card restarts at the first step; Easy graduates at once", () => {
  const again = schedule(createCard(), Rating.Again, T0, noFuzz);
  assert.equal(again.state, State.Learning);
  assert.equal(again.due - T0, 60 * 1000);
  const easy = schedule(createCard(), Rating.Easy, T0, noFuzz);
  assert.equal(easy.state, State.Review);
  assert.equal(easy.ivl, nextIntervalDays(DEFAULT_W[3], 0.9, 365));
});

function reviewCard() {
  let c = schedule(createCard(), Rating.Good, T0, noFuzz);
  c = schedule(c, Rating.Good, c.due, noFuzz);
  return c;
}

test("review intervals are ordered Hard < Good < Easy", () => {
  const c = reviewCard();
  const p = preview(c, c.due);
  const ivl = (g) => p[g].due - c.due;
  assert.ok(ivl(Rating.Hard) < ivl(Rating.Good));
  assert.ok(ivl(Rating.Good) < ivl(Rating.Easy));
  assert.ok(ivl(Rating.Again) < DAY);
});

test("a lapse sends a review card to relearning and counts it", () => {
  const c = reviewCard();
  const l = schedule(c, Rating.Again, c.due, noFuzz);
  assert.equal(l.state, State.Relearning);
  assert.equal(l.lapses, 1);
  assert.ok(l.s < c.s);
  const back = schedule(l, Rating.Good, l.due, noFuzz);
  assert.equal(back.state, State.Review);
});

test("schedule does not mutate its input", () => {
  const c = createCard();
  const copy = { ...c };
  schedule(c, Rating.Good, T0);
  assert.deepEqual(c, copy);
});

test("fuzz keeps intervals near the target and within max", () => {
  let c = reviewCard();
  for (let i = 0; i < 6; i++) c = schedule(c, Rating.Good, c.due, noFuzz);
  const target = schedule(c, Rating.Good, c.due, noFuzz).ivl;
  for (const x of [0, 0.5, 0.999]) {
    const f = schedule(c, Rating.Good, c.due, { rng: () => x }).ivl;
    assert.ok(Math.abs(f - target) <= Math.max(2, target * 0.16), `${f} vs ${target}`);
    assert.ok(f <= 365);
  }
});

test("retrievability decays over time and is 0 for new cards", () => {
  const c = reviewCard();
  assert.equal(retrievability(createCard(), T0), 0);
  assert.ok(retrievability(c, c.last + DAY) > retrievability(c, c.last + 10 * DAY));
});

test("formatInterval reads naturally", () => {
  assert.equal(formatInterval(60 * 1000), "1분");
  assert.equal(formatInterval(10 * 60 * 1000), "10분");
  assert.equal(formatInterval(3 * DAY), "3일");
  assert.equal(formatInterval(90 * DAY), "3개월");
});
