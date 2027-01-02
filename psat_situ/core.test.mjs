// 실행: node --test psat_situ/core.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { next, interval, retrievability } from "./fsrs.js";
import { AGAIN, GOOD, EASY, DAY, grade, plan, dayOf, dayOfDate, todayStats, tally, wrongs, weakest, streak, daysText, secText, isOpen } from "./core.js";
import { KINDS, GROUPS, kindOf, variantsOf } from "./gen/index.js";

const cfg = { retention: 0.9, exam: "" };
const noon = new Date(2027, 0, 2, 12).getTime(), today = dayOf(noon);
const kind = (id) => ({ id: `k:${id}`, t: "kind" }), exam = (id) => ({ id: `e:${id}`, t: "exam" });
const none = { kind: 0, exam: 0 }, five = { kind: 5, exam: 5 };

test("FSRS-6: ts-fsrs 5.4.2로 계산한 기준값과 일치", () => {
  const run = (h) => h.reduce((m, [t, g]) => next(m, t, g), null);
  const near = (m, s, d) => assert.ok(Math.abs(m.s - s) < 1e-3 && Math.abs(m.d - d) < 1e-3, `${m.s} ${m.d}`);
  near(run([[0, 3], [2, 3], [9, 1], [0, 3], [1, 4], [30, 3]]), 31.48501714, 6.47858407);
  near(run([[0, 4], [0, 3], [52, 4], [0, 1], [2, 4], [0, 1], [112, 3], [9, 4]]), 62.8387, 8.2017);
  assert.ok(Math.abs(retrievability(10, 10) - 0.9) < 1e-9);
  assert.ok(Math.abs(interval(10) - 10) < 1e-9);
});

test("3단계 평가: 어려움 < 익숙함 < 쉬움", () => {
  let st;
  for (let i = 0, now = noon; i < 12; i++) {
    const [a, g, e] = [AGAIN, GOOD, EASY].map((r) => grade("k:fee", "kind", st, r, now, cfg));
    assert.equal(a.due, dayOf(now));
    assert.equal(a.at, now + 600000);
    assert.ok(g.due > dayOf(now) && e.due > g.due, `${i}: ${g.due - dayOf(now)} / ${e.due - dayOf(now)}`);
    st = i % 4 === 3 ? a : g;
    now += (st.at ? 0.01 : st.due - dayOf(now)) * DAY;
  }
});

test("어려움: 유형은 10분 뒤 새 문제로, 기출은 다음 날", () => {
  const e = grade("e:2024-07", "exam", undefined, AGAIN, noon, cfg);
  assert.equal(e.due, today + 1);
  assert.equal(e.at, undefined);
  assert.equal(e.l, 0);
  assert.equal(grade("e:2024-07", "exam", e, AGAIN, noon + DAY, cfg).l, 1);
});

test("시험일을 넘기는 간격은 시험 전 마지막 주로 당김", () => {
  const d = dayOfDate("2027-03-06"), st = { s: 400, d: 3, last: noon - 300 * DAY, due: today, n: 9, l: 0 };
  for (let i = 0; i < 30; i++) {
    const r = grade("k:" + i, "kind", st, GOOD, noon, { ...cfg, exam: "2027-03-06" });
    assert.ok(r.due >= d - 7 && r.due < d);
  }
  assert.ok(grade("k:x", "kind", st, GOOD, noon, { ...cfg, exam: "2020-01-01" }).due > d);
});

test("출제 순서: 다시 볼 것 → 복습 → 새 카드, 새 카드는 유형과 기출을 번갈아", () => {
  const cards = [kind("a"), kind("b"), exam("2015-01"), exam("2015-02")];
  const at = (o) => ({ s: 1, d: 5, last: noon, due: today, n: 1, l: 0, ...o });
  assert.equal(plan(cards, {}, noon, five, none).card.id, "k:a");
  assert.equal(plan(cards, { "k:a": at({ due: today + 3 }) }, noon, five, { kind: 1, exam: 0 }).card.id, "e:2015-01");
  assert.equal(plan(cards, {}, noon, { kind: 0, exam: 5 }, none).card.id, "e:2015-01");
  assert.equal(plan(cards, {}, noon, none, none).card, null);
  assert.equal(plan(cards, {}, noon, five, { kind: 5, exam: 9 }).card, null);
  const st = { "k:a": at({ at: noon - 1 }), "k:b": at() };
  assert.equal(plan(cards, st, noon, five, none).card.id, "k:a");
  st["k:a"].at = noon + 300000;
  assert.equal(plan(cards, st, noon, five, none).card.id, "k:b");
  delete st["k:b"];
  assert.equal(plan(cards, st, noon, none, none).card.id, "k:a", "남은 것이 없으면 10분이 안 됐어도 낸다");
  assert.deepEqual(plan(cards, {}, noon, { kind: 1, exam: 5 }, none).counts, { again: 0, due: 0, kind: 1, exam: 2 });
});

test("집계: 연습은 새 카드 수에 넣지 않고 푼 문제에는 넣는다", () => {
  const log = [["k:a", noon - DAY, 3, 1, 60, "0-x"], ["k:a", noon, 3, 0, 90, "1-x"], ["k:b", noon, 0, 1, 50, "r"], ["k:b", noon, 1, 0, 70, "0-x"], ["e:2015-01", noon, 3, 1, 80, ""]];
  assert.deepEqual(todayStats(log, noon), { today, done: 4, right: 2, fresh: { kind: 1, exam: 1 } });
  assert.deepEqual(tally(log.slice(0, 2)), { n: 2, right: 1, sec: 60, last: [1, 0] });
  assert.deepEqual(wrongs([["k:a", 1, 0, 0, 9, "p"], ["k:a", 2, 0, 0, 9, "q"], ["k:a", 3, 0, 1, 9, "p"]]).map((l) => l[5]), ["q"]);
});

test("약한 유형 연습: 자주 틀린 유형이 더 자주, 방금 푼 유형은 제외", () => {
  const log = Array.from({ length: 5 }, () => [["k:a", noon, 0, 0, 60, ""], ["k:b", noon, 0, 1, 60, ""]]).flat();
  const pick = Array.from({ length: 100 }, (_, i) => weakest(["k:a", "k:b"], log, {}, noon, () => i / 100));
  assert.ok(pick.filter((x) => x === "k:a").length > 75);
  assert.equal(weakest(["k:a", "k:b"], log, {}, noon, () => 0, "k:a"), "k:b");
  assert.equal(weakest(["k:a"], log, {}, noon, () => 0.999, "k:a"), "k:a");
});

test("날짜와 글자", () => {
  assert.equal(dayOf(new Date(2027, 0, 3, 3, 59).getTime()), today);
  assert.equal(dayOf(new Date(2027, 0, 3, 4, 1).getTime()), today + 1);
  assert.equal(streak(new Set([today - 1, today - 2, today - 4]), today), 2);
  assert.deepEqual([daysText(3), daysText(61), daysText(400), secText(59), secText(120), secText(135)], ["3일", "2개월", "1.1년", "59초", "2분", "2분 15초"]);
  assert.ok(isOpen(undefined, noon) && isOpen({ due: today }, noon) && !isOpen({ due: today + 1 }, noon));
});

test("유형 목록", () => {
  assert.equal(new Set(KINDS.map((k) => k.id)).size, KINDS.length);
  for (const k of KINDS) {
    assert.ok(GROUPS.some(([g]) => g === k.group), k.id);
    assert.equal(variantsOf(k.id), k.variants.length, k.id);
  }
});

test("기출 자료: 정답, 유형, 해설, 이미지가 모두 있음", () => {
  const list = JSON.parse(readFileSync(new URL("data/exam.json", import.meta.url), "utf8"));
  assert.equal(new Set(list.map((q) => q.id)).size, list.length);
  for (const q of list) {
    assert.match(q.id, /^20(1[5-9]|2[0-6])-\d\d$/);
    assert.ok(kindOf(q.kind), `${q.id} ${q.kind}`);
    assert.ok([1, 2, 3, 4, 5].includes(q.answer) && q.explain.length && q.h > 100, q.id);
    assert.ok(existsSync(new URL(`img/${q.id}.webp`, import.meta.url)), q.id);
  }
  assert.equal(readdirSync(new URL("img/", import.meta.url)).length, list.length, "쓰지 않는 이미지가 있음");
});

test("서비스 워커 목록에 화면이 쓰는 파일이 모두 있음", () => {
  const sw = readFileSync(new URL("sw.js", import.meta.url), "utf8");
  for (const f of ["app.js", "core.js", "fsrs.js", "style.css", "data/exam.json", ...readdirSync(new URL("gen/", import.meta.url)).filter((f) => f.endsWith(".js")).map((f) => `gen/${f}`)]) assert.ok(sw.includes(`"${f}"`), f);
});
