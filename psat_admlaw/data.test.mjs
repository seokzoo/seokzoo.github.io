// 문항 데이터 검사: node --test psat_admlaw/data.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { judge, normalize, chosung, TYPES } from "./core.js";

const read = (f) => JSON.parse(fs.readFileSync(new URL(`data/${f}.json`, import.meta.url)));
const exams = read("exams");
const units = Array.from({ length: 8 }, (_, i) => read(String(i + 1).padStart(2, "0")));
const cards = units.flatMap((u) => u.cards);
const fail = (list) => assert.deepEqual(list, []);

test("모든 문항의 형식", () => {
  fail(cards.filter((c) => !/^\d\d-\d{3}$/.test(c.id) || !TYPES.includes(c.t) || ![1, 2, 3].includes(c.s) || !c.sec || !c.top).map((c) => c.id));
  assert.equal(new Set(cards.map((c) => c.id)).size, cards.length);
  fail(cards.filter((c) => c.t === "ox" && (typeof c.a !== "boolean" || !c.q || !c.x)).map((c) => c.id));
  fail(cards.filter((c) => (c.t === "essay" || c.t === "real") && (typeof c.a !== "string" || !(c.k?.length >= 3))).map((c) => c.id));
  fail(cards.filter((c) => c.t === "real" && !c.exam && !(c.p && c.q && c.pt)).map((c) => c.id));
});
test("같은 문제가 두 번 나오지 않음", () => {
  const seen = new Map(), dup = [];
  for (const c of cards.filter((c) => c.q)) {
    const k = c.t + normalize(c.q + (c.p || ""));
    if (seen.has(k)) dup.push([seen.get(k), c.id]);
    seen.set(k, c.id);
  }
  fail(dup);
});
test("주관식: 대표 정답이 정답 처리되고, 문제에 노출되지 않고, 초성이 나옴", () => {
  const short = cards.filter((c) => c.t === "short");
  fail(short.filter((c) => !judge(c, c.b.map((b) => b[0])).every((r) => r.ok)).map((c) => c.id));
  fail(short.filter((c) => c.b.some((b) => normalize(b[0]).length > 1 && normalize(c.q).includes(normalize(b[0])))).map((c) => c.id));
  fail(short.filter((c) => c.b.some((b) => !chosung(b[0]).trim() || chosung(b[0]) === b[0])).map((c) => `${c.id} ${c.b.map((b) => b[0])}`));
});
test("2015~2026 기출 전 소문항에 답안이 하나씩 있음", () => {
  const want = Object.entries(exams).flatMap(([y, qs]) => qs.flatMap((q) => q.subs.map((s) => `${y}-${q.n}-${s.n}`))).sort();
  assert.equal(want.length, 79);
  assert.deepEqual(cards.filter((c) => c.exam).map((c) => c.exam).sort(), want);
});
test("OX 정답이 한쪽으로 쏠리지 않음", () => {
  const ox = cards.filter((c) => c.t === "ox"), o = ox.filter((c) => c.a).length / ox.length;
  assert.ok(o > 0.4 && o < 0.6, `O 비율 ${o}`);
});
