// Run: node --test action/signal.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { openAt, clock, phaseOf, orderStatus, missedSignal, describeSoxx } from "./signal.js";
import { runStrategy } from "./engine.js";
import { runVixStrategy } from "./vix-engine.js";

const at = (s) => new Date(s);

test("the open is 09:30 New York in winter and summer", () => {
  assert.equal(openAt("2026-12-22").toISOString(), "2026-12-22T14:30:00.000Z");
  assert.equal(openAt("2026-07-22").toISOString(), "2026-07-22T13:30:00.000Z");
  assert.equal(clock(openAt("2026-12-22"), "Asia/Seoul"), "12.22 (화) 23:30");
  assert.equal(clock(openAt("2026-07-22"), "Asia/Seoul"), "07.22 (수) 22:30");
});

test("a judgement goes from before, to session, to stale", () => {
  assert.equal(phaseOf("2026-12-21", at("2026-12-22T14:29:00Z")), "before");
  assert.equal(phaseOf("2026-12-21", at("2026-12-22T14:30:00Z")), "session");
  assert.equal(phaseOf("2026-12-21", at("2026-12-22T21:29:00Z")), "session");
  assert.equal(phaseOf("2026-12-21", at("2026-12-22T21:30:00Z")), "stale");
  // Friday's close stays valid through the weekend, and over the Christmas holiday
  assert.equal(phaseOf("2026-12-18", at("2026-12-20T12:00:00Z")), "before");
  assert.equal(phaseOf("2026-12-24", at("2026-12-28T14:00:00Z")), "before");
});

test("status line", () => {
  const buy = { type: "BUY" };
  const s = orderStatus("2026-12-21", buy, at("2026-12-22T08:10:00Z"));
  assert.deepEqual([s.phase, s.tone, s.text], ["before", "ok", "유효 · 개장까지 6시간 20분"]);
  assert.match(orderStatus("2026-12-18", buy, at("2026-12-19T08:00:00Z")).text, /2일 6시간/);
  assert.match(orderStatus("2026-12-21", buy, at("2026-12-22T15:00:00Z")).text, /장중에 사도 됨/);
  assert.match(orderStatus("2026-12-21", { type: "STOP" }, at("2026-12-22T15:00:00Z")).text, /바로 매도/);
  assert.match(orderStatus("2026-12-21", { type: "HOLD_CASH" }, at("2026-12-22T15:00:00Z")).text, /할 일 없음/);
  assert.equal(orderStatus("2026-12-21", { type: "HOLD_CASH", missing: true }, at("2026-12-22T08:00:00Z")).tone, "bad");
  assert.equal(orderStatus("2026-12-21", { type: "HOLD_CASH" }, at("2026-12-23T00:00:00Z")).tone, "bad");
});

// ---------- missed signals, on the committed data cut at past dates ----------
const load = (f) => JSON.parse(readFileSync(new URL(`data/${f}`, import.meta.url)));
const prices = load("prices.json"),
  nfci = load("nfci.json"),
  vix = load("vix.json"),
  synth = load("svix_synthetic.json");
const soxxDays = runStrategy(prices, nfci).days;
const vixDays = runVixStrategy(vix, synth, prices).days;
// the replay as it looked on the evening of `days[i]`, viewed before the next open
// (the data grows every day, so tests pick trades that already have enough days after them)
const upTo = (days, i) => days.slice(0, i + 1);
const before = (day) => new Date(openAt(day.date).getTime() + 12 * 36e5);

test("SOXX: a missed buy is fine up to 3 sessions late, then it is late", () => {
  const i = soxxDays.findLastIndex((d, k) => d.action.type === "BUY" && [1, 2, 3, 4].every((j) => soxxDays[k + j]?.action.type === "HOLD_SOXL"));
  const seen = [0, 1, 2, 3, 4].map((k) => missedSignal("soxx", upTo(soxxDays, i + k), "model", before(soxxDays[i + k])));
  assert.equal(seen[0], null); // still today's order
  assert.deepEqual(
    seen.slice(1).map((m) => m.badge),
    ["사도 됨", "사도 됨", "사도 됨", "늦음"],
  );
  assert.match(seen[1].text, /1거래일 늦음/);
});

test("SOXX: a missed exit says sell, for 5 sessions", () => {
  const i = soxxDays.findLastIndex((d, k) => d.action.type === "STOP" && soxxDays[k + 6] && soxxDays[k + 1].action.type === "HOLD_IDLE");
  const m = missedSignal("soxx", upTo(soxxDays, i + 1), "model", before(soxxDays[i + 1]));
  assert.equal(m.badge, "바로 매도");
  assert.equal(missedSignal("soxx", upTo(soxxDays, i + 1), "flat", before(soxxDays[i + 1])), null);
  const later = missedSignal("soxx", upTo(soxxDays, i + 6), "model", before(soxxDays[i + 6]));
  assert.ok(!later || later.badge !== "바로 매도");
});

test("VIX: a missed buy follows whether all four conditions still hold", () => {
  let ok = 0,
    late = 0;
  for (let i = 1; i < vixDays.length; i++) {
    if (vixDays[i].action.type !== "HOLD_SVIX") continue;
    const m = missedSignal("vix", vixDays.slice(Math.max(0, i - 60), i + 1), "model", before(vixDays[i]));
    if (!m) continue; // bought more than 60 sessions ago
    assert.equal(m.badge, vixDays[i].cond.all ? "사도 됨" : "늦음");
    vixDays[i].cond.all ? ok++ : late++;
  }
  assert.ok(ok > 50 && late > 20, `${ok} ${late}`);
});

test("nothing is recommended on a judgement that is already out of date", () => {
  const i = vixDays.findLastIndex((d) => d.action.type === "HOLD_SVIX");
  const m = missedSignal("vix", upTo(vixDays, i), "model", new Date(before(vixDays[i]).getTime() + 5 * 864e5));
  assert.equal(m.badge, "보류");
});

test("every action has a title", () => {
  for (const d of soxxDays) assert.ok(describeSoxx(d).title && !describeSoxx(d).title.includes("undefined"));
});
