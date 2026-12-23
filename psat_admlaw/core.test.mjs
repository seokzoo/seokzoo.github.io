// 실행: node --test psat_admlaw/core.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { next, interval, retrievability } from "./fsrs.js";
import { AGAIN, GOOD, EASY, DAY, chosung, judge, grade, plan, dayOf, dayOfDate, streak, newOrder } from "./core.js";
import { md } from "./md.js";

const cfg = { retention: 0.9, exam: "" };
const noon = new Date(2026, 11, 22, 12).getTime();
const card = (id, o = {}) => ({ id, t: "ox", s: 2, unit: "01", secNo: 0, ...o });

test("FSRS-6: ts-fsrs 5.4.2로 계산한 기준값과 일치", () => {
  const run = (h) => h.reduce((m, [t, g]) => next(m, t, g), null);
  const near = (m, s, d) => {
    assert.ok(Math.abs(m.s - s) < 1e-3, `s ${m.s}`);
    assert.ok(Math.abs(m.d - d) < 1e-3, `d ${m.d}`);
  };
  near(run([[0, 3], [2, 3], [9, 1], [0, 3], [1, 4], [30, 3]]), 31.48501714, 6.47858407);
  near(run([[0, 4], [0, 3], [52, 4], [0, 1], [2, 4], [0, 1], [112, 3], [9, 4]]), 62.8387, 8.2017);
  near(run([[0, 4], [2, 4], [37, 1], [2, 4], [0, 4], [3, 1], [86, 3], [36, 4]]), 57.9063, 7.6124);
  assert.ok(Math.abs(retrievability(10, 10) - 0.9) < 1e-9);
  assert.ok(Math.abs(interval(10) - 10) < 1e-9);
});

test("3단계 평가: 어려움 < 익숙함 < 쉬움", () => {
  let st;
  for (let i = 0, now = noon; i < 12; i++) {
    const [a, g, e] = [AGAIN, GOOD, EASY].map((r) => grade("01-001", "ox", st, r, now, cfg));
    assert.equal(a.due, dayOf(now));
    assert.equal(a.at, now + 600000);
    assert.ok(g.due > dayOf(now) && e.due > g.due, `${i}: ${g.due - dayOf(now)} / ${e.due - dayOf(now)}`);
    assert.ok(a.s <= g.s && g.s <= e.s);
    st = i % 4 === 3 ? a : g;
    now += (st.at ? 0.01 : st.due - dayOf(now)) * DAY;
  }
});

test("어려움: 짧은 문항은 10분 뒤, 긴 답안은 다음 날. 새 문항은 잊은 횟수로 세지 않음", () => {
  assert.equal(grade("a", "essay", undefined, AGAIN, noon, cfg).due, dayOf(noon) + 1);
  assert.equal(grade("a", "essay", undefined, AGAIN, noon, cfg).at, undefined);
  const st = grade("a", "short", undefined, AGAIN, noon, cfg);
  assert.equal(st.l, 0);
  assert.equal(grade("a", "short", st, AGAIN, noon, cfg).l, 1);
});

test("시험일을 넘기는 간격은 시험 전 마지막 주로 당김", () => {
  const exam = dayOfDate("2027-02-20");
  let st = { s: 400, d: 3, last: noon - 300 * DAY, due: dayOf(noon), n: 9, l: 0 };
  for (let i = 0; i < 30; i++) {
    const r = grade("c" + i, "ox", st, GOOD, noon, { ...cfg, exam: "2027-02-20" });
    assert.ok(r.due >= exam - 7 && r.due < exam);
  }
  assert.ok(grade("c", "ox", st, GOOD, noon, { ...cfg, exam: "2020-01-01" }).due > exam);
});

test("하루는 새벽 4시에 바뀜", () => {
  assert.equal(dayOf(new Date(2026, 11, 23, 3, 59).getTime()), dayOf(noon));
  assert.equal(dayOf(new Date(2026, 11, 23, 4, 1).getTime()), dayOf(noon) + 1);
  assert.equal(dayOfDate("2026-12-22"), dayOf(noon));
});

test("초성 힌트", () => {
  assert.equal(chosung("권위적 전략"), "ㄱㅇㅈ ㅈㄹ");
  assert.equal(chosung("쓰레기통모형"), "ㅆㄹㄱㅌㅁㅎ");
  assert.equal(chosung("X-비효율성"), "X-ㅂㅎㅇㅅ");
  assert.equal(chosung("Leibenstein"), "L··········");
  assert.equal(chosung("정부 3.0"), "ㅈㅂ □.□");
});

test("주관식 채점", () => {
  const one = { b: [["신공공관리론", "신공공관리", "NPM"]] };
  for (const v of ["신공공관리론", " 신 공공 관리론 ", "npm", "N.P.M"]) assert.ok(judge(one, [v])[0].ok, v);
  for (const v of ["", "  ", "신공공서비스론", "관리론"]) assert.ok(!judge(one, [v])[0].ok, v);
  const paren = { b: [["균형성과표(BSC)"]] };
  for (const v of ["균형성과표", "BSC", "균형성과표(BSC)"]) assert.ok(judge(paren, [v])[0].ok, v);
  const ordered = { b: [["문제"], ["정책"]] };
  assert.deepEqual(judge(ordered, ["정책", "문제"]).map((r) => r.ok), [false, false]);
});

test("순서 무관 주관식: 중복 답은 한 번만 인정하고 빠진 답을 알려줌", () => {
  const c = { any: true, b: [["민첩성"], ["관리역량", "역량"], ["신뢰"]] };
  assert.ok(judge(c, ["신뢰", "민첩성", "역량"]).every((r) => r.ok));
  const r = judge(c, ["민첩성", "민첩성", "신뢰"]);
  assert.deepEqual(r.map((x) => x.ok), [true, false, true]);
  assert.equal(r[1].blank[0], "관리역량");
  const cross = { any: true, b: [["가", "나"], ["가"]] };
  assert.ok(judge(cross, ["가", "나"]).every((x) => x.ok));
  const shared = { any: true, b: [["가", "라"], ["나", "라"], ["다", "라"]] };
  assert.deepEqual(judge(shared, ["라", " 라 ", "나"]).map((x) => x.ok), [true, false, true]);
  assert.ok(judge(shared, ["나", "라", "가"]).every((x) => x.ok));
});

test("출제: 다시 볼 카드 → 복습 → 새 문항, 하루 한도", () => {
  const today = dayOf(noon);
  const cards = ["l", "d", "n1", "n2", "f"].map((id) => card(id));
  const states = { l: { at: noon - 1, due: today }, d: { due: today - 2 }, f: { due: today + 3 } };
  let p = plan(cards, states, noon, 1, "star");
  assert.equal(p.card.id, "l");
  assert.deepEqual(p.counts, { again: 1, due: 1, fresh: 1 });
  states.l.at = noon + 5 * 60000;
  assert.equal(plan(cards, states, noon, 1, "star").card.id, "d");
  states.d.due = today + 1;
  assert.match(plan(cards, states, noon, 1, "star").card.id, /^n/);
  assert.equal(plan(cards, states, noon, 0, "star").card.id, "l"); // 남은 게 없으면 미리 본다
  states.l.at = noon + 60 * 60000;
  assert.equal(plan(cards, states, noon, -5, "star").card, null);
});

test("새 문항 순서", () => {
  const cs = [card("a", { s: 1 }), card("b", { s: 3, unit: "02" }), card("c", { s: 3, t: "real" }), card("d", { s: 3 })];
  assert.deepEqual(newOrder(cs, "star").map((c) => c.id), ["d", "c", "b", "a"]);
  assert.deepEqual(newOrder(cs, "unit").map((c) => c.id), ["d", "c", "a", "b"]);
});

test("연속 학습일", () => {
  assert.equal(streak(new Set([8, 9, 10]), 10), 3);
  assert.equal(streak(new Set([8, 9]), 10), 2);
  assert.equal(streak(new Set([7]), 10), 0);
});

test("마크다운: 목록 중첩, 표, HTML 이스케이프", () => {
  assert.equal(md("- 가\n  - **나**\n- <다>"), "<ul><li>가<ul><li><strong>나</strong></li></ul></li><li>&lt;다&gt;</li></ul>");
  assert.match(md("| a | b |\n|---|---|\n| 1 | 2 |"), /<th>a<\/th>.*<td>2<\/td>/);
  assert.match(md("1. 가\n  - 나\n2. 다"), /^<ol><li>가<ul><li>나<\/li><\/ul><\/li><li>다<\/li><\/ol>$/);
});
