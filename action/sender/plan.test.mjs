// Run: node --test action/sender/plan.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { planPushes, parseSubscriptions } from "./plan.mjs";
import { lastCompletedSession } from "../engine.js";

// Five sessions, 2026-12-15 .. 2026-12-21, with the SOXX actions given; VIX always holds unless given.
const DATES = ["2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-21"];
const hold = { type: "HOLD_IDLE", asset: "CASH", reason: "r" };
const buy = { type: "BUY", w: 0.62, from: "CASH", reason: "RSI 38.0 ≤ 40" };
const sell = { type: "SELL", to: "CASH", reason: "r" };
const pad = (actions, fill) => DATES.map((date, i) => ({ date, action: actions[i - (DATES.length - actions.length)] ?? fill, state: {}, ind: {}, cond: { count: 1 } }));
const models = (soxx, vix = []) => ({ soxx: { days: pad(soxx, hold), opts: {} }, vix: { days: pad(vix, { type: "HOLD_CASH" }), opts: {} } });
const NOW = new Date("2026-12-22T06:40:00Z"); // 15:40 in Seoul, before the open
const D = DATES.at(-1);

test("a new signal is sent once, with the open in Korean time", () => {
  const [m, ...rest] = planPushes({}, models([buy]), NOW);
  assert.equal(rest.length, 0);
  assert.equal(m.title, "▲ SOXL 매수 (비중 62%, 나머지 SGOV)");
  assert.match(m.body, /^12\.22 \(화\) 23:30 시가에 체결\n사유: RSI/);
  assert.equal(m.url, `./?d=${D}`);
  assert.deepEqual(planPushes({ soxx: m.next }, models([buy]), NOW), []);
});

test("nothing is sent on a quiet day", () => {
  assert.deepEqual(planPushes({}, models([]), NOW, { final: true }), []);
});

test("both tabs can signal on the same day", () => {
  const out = planPushes({}, models([sell], [{ type: "SELL", why: [] }]), NOW);
  assert.deepEqual(out.map((m) => m.tag), ["action-soxx", "action-vix"]);
  assert.equal(out[1].url, `./?d=${D}#vix`);
});

test("a signal withdrawn by revised data is corrected once", () => {
  const sent = { soxx: { date: D, key: "BUY" } };
  const [m] = planPushes(sent, models([]), NOW);
  assert.match(m.title, /신호 취소/);
  assert.deepEqual(planPushes({ soxx: m.next }, models([]), NOW), []);
});

test("a revision that only moves the weight is not sent again", () => {
  assert.deepEqual(planPushes({ soxx: { date: D, key: "BUY" } }, models([{ ...buy, w: 0.63 }]), NOW), []);
});

test("a signal that could not be sent is caught up the next day, marked as late", () => {
  const sent = { soxx: { date: "2026-12-16", key: "SWITCH:CASH" } };
  const [m] = planPushes(sent, models([sell, hold]), NOW);
  assert.match(m.body, /^늦게 보내는 2026\.12\.18/);
  assert.equal(m.next.date, "2026-12-18");
});

test("missing data is reported, but only after the last refresh of the day", () => {
  const later = new Date("2026-12-23T06:40:00Z"); // the 12-22 close should be in by now
  assert.equal(lastCompletedSession(later), "2026-12-22");
  assert.deepEqual(planPushes({}, models([]), later), []);
  const out = planPushes({}, models([]), later, { final: true });
  assert.equal(out.length, 2);
  assert.match(out[0].title, /SOXX 판정 없음/);
  assert.equal(out[0].next, undefined);
});

test("subscriptions can be one object, an array, or pasted back to back", () => {
  const s = (n) => JSON.stringify({ endpoint: `https://push.example/${n}`, expirationTime: null, keys: { p256dh: "a", auth: "b" } });
  assert.equal(parseSubscriptions(`${s(1)}\n`).length, 1);
  assert.equal(parseSubscriptions(`[${s(1)},${s(2)}]`).length, 2);
  assert.equal(parseSubscriptions(`${s(1)}\n${s(2)}`).length, 2);
  assert.equal(parseSubscriptions("  ").length, 0);
  assert.throws(() => parseSubscriptions('{"endpoint":"x"}'));
});
