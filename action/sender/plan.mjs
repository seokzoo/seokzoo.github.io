// Decides which notifications a data refresh calls for. Pure, so it can be tested without sending.
import { runStrategy, nextTradingDay, lastCompletedSession } from "../engine.js";
import { runVixStrategy } from "../vix-engine.js";
import { describeSoxx, describeVix, vixReason, isTrade, openAt, clock, orderStatus } from "../signal.js";
import { kdate } from "../ui.js";

const LOOKBACK = 5; // sessions; a signal that could not be sent is caught up within this many
const TZ = "Asia/Seoul";
const TABS = {
  soxx: { name: "SOXX", hash: "", describe: describeSoxx, reason: (d) => d.action.reason },
  vix: { name: "VIX", hash: "#vix", describe: describeVix, reason: (d, opts) => vixReason(d, opts) },
};

export function replay({ prices, nfci, vix, synth }) {
  return { soxx: runStrategy(prices, nfci), vix: runVixStrategy(vix, synth, prices) };
}

const keyOf = (day) => (isTrade(day) ? [day.action.type, day.action.to].filter(Boolean).join(":") : "HOLD");

function message(tab, day, last, opts, now) {
  const d = tab.describe(day);
  const status = orderStatus(day.date, day.action, now);
  const when = `${clock(openAt(nextTradingDay(day.date)), TZ)} 시가`;
  let line = `${when}에 체결`;
  if (day !== last) line = `늦게 보내는 ${kdate(day.date)} 종가 신호입니다. 지금 따라도 되는지 페이지에서 확인하세요.`;
  else if (status.phase === "session") line = status.text;
  else if (status.phase === "stale") line = `${when} 체결분이지만 이미 지났습니다. 페이지에서 확인하세요.`;
  return { title: `${d.kind[0]} ${d.title}`, body: `${line}\n사유: ${tab.reason(day, opts)}` };
}

/**
 * state: { soxx?: { date, key }, vix?: ... } = the last signal sent per tab
 * models: replay() result, final: true on the day's last scheduled refresh
 * Returns [{ tab, title, body, tag, url, ttl, next? }]; `next` is that tab's state once sent.
 */
export function planPushes(state, models, now, { final = false } = {}) {
  const out = [];
  const expected = lastCompletedSession(now);
  for (const [id, tab] of Object.entries(TABS)) {
    const { days, opts } = models[id];
    const last = days.at(-1);
    const sent = state[id];
    const add = (m, next) => out.push({ tab: id, ...m, tag: `action-${id}`, url: `./?d=${last.date}${tab.hash}`, next });

    const recent = sent ? days.slice(-LOOKBACK).filter((d) => d.date >= sent.date) : [last];
    const trade = recent.findLast((d) => isTrade(d) && !(d.date === sent?.date && keyOf(d) === sent.key));
    const revised = sent && sent.key !== "HOLD" ? recent.find((d) => d.date === sent.date && !isTrade(d)) : null;
    if (trade) add(message(tab, trade, last, opts, now), { date: trade.date, key: keyOf(trade) });
    else if (revised)
      add(
        { title: `정정: ${tab.name} 신호 취소`, body: `${kdate(revised.date)} 종가가 수정되어 앞서 보낸 신호가 취소됐습니다. 지금 판정: ${tab.describe(last).title}` },
        { date: revised.date, key: "HOLD" },
      );
    // Silence has to mean "nothing to do", so say it when there was nothing to judge.
    else if (final && (last.date < expected || last.action.missing))
      add({ title: `⚠ ${tab.name} 판정 없음`, body: `${kdate(expected)} 종가 데이터를 받지 못해 새 판정이 없습니다. 페이지에서 갱신 여부를 확인하세요.` });
  }
  return out;
}

export function testPush(models) {
  const now = Object.entries(TABS).map(([id, tab]) => `${tab.name}: ${tab.describe(models[id].days.at(-1)).title}`);
  return { title: "알림 테스트", body: `알림이 정상으로 도착했습니다.\n${now.join("\n")}`, tag: "action-test", url: "./" };
}

// The secret holds one subscription, a JSON array, or several pasted one after another.
export function parseSubscriptions(text) {
  const raw = text.trim();
  if (!raw) return [];
  const list = JSON.parse(raw.startsWith("[") ? raw : `[${raw.replace(/\}\s*,?\s*\{(?="endpoint")/g, "},{")}]`);
  for (const s of list) if (!s.endpoint?.startsWith("https://") || !s.keys?.p256dh || !s.keys?.auth) throw new Error("not a push subscription");
  return list;
}
