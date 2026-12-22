// What a day's judgement says to do, and whether that is still worth doing at a given moment.
// Pure ES module shared by the page and the push sender (sender/), so both always say the same thing.
import { nextTradingDay, lastCompletedSession, tradingDaysBetween } from "./engine.js";
import { NAME, f1, f2, spct, signed, wk } from "./ui.js";

// Buying SOXL up to 3 sessions late kept the backtest close to the original; it fell off from the 4th.
export const SOXX_LATE_MAX = 3;
// How long an exit or a swap that was missed stays on the card.
export const MISSED_DAYS = 5;

// ---------- wording ----------
export function describeSoxx(day) {
  const a = day.action;
  const st = day.state;
  switch (a.type) {
    case "BUY":
      return {
        cls: "t-buy",
        kind: "▲ 매수",
        title: `SOXL 매수 (비중 ${Math.round(a.w * 100)}%, 나머지 SGOV)`,
        sub: a.from && a.from !== "CASH" ? `보유 중인 ${NAME[a.from]} 전량 매도 후 매수` : "",
        alloc: { SOXL: a.w, CASH: 1 - a.w },
      };
    case "SELL":
      return { cls: "t-sell", kind: "▼ 매도", title: `SOXL 전량 매도 → ${NAME[a.to]}`, alloc: { [a.to]: 1 } };
    case "STOP":
      return { cls: "t-stop", kind: "✕ 손절", title: `손절: SOXL 전량 매도 → ${NAME[a.to]}`, sub: `이후 ${st.cooldown}거래일 동안 매수 신호 무시`, alloc: { [a.to]: 1 } };
    case "SWITCH":
      return { cls: "t-switch", kind: "⇄ 교체", title: `대기 자산 교체: ${NAME[a.from]} → ${NAME[a.to]}`, alloc: { [a.to]: 1 } };
    case "HOLD_SOXL": {
      const w = st.entry?.weight;
      return { cls: "t-hold", kind: "● 유지", title: w ? `유지: SOXL ${Math.round(w * 100)}% + SGOV` : "유지: SOXL", alloc: w ? { SOXL: w, CASH: 1 - w } : null };
    }
    default:
      return { cls: "t-hold", kind: "● 유지", title: `유지: ${NAME[a.asset]}`, alloc: { [a.asset]: 1 } };
  }
}

export function describeVix(day) {
  switch (day.action.type) {
    case "BUY":
      return { cls: "t-buy t-svix", kind: "▲ 매수", title: "SVIX 매수 (비중 100%)", sub: "보유 중인 SGOV 전량 매도 후 매수", alloc: { SVIX: 1 } };
    case "SELL":
      return { cls: "t-sell", kind: "▼ 매도", title: "SVIX 전량 매도 → SGOV", alloc: { CASH: 1 } };
    case "HOLD_SVIX":
      return { cls: "t-hold", kind: "● 유지", title: "유지: SVIX", alloc: { SVIX: 1 } };
    default:
      return { cls: "t-hold", kind: "● 유지", title: "유지: SGOV", alloc: { CASH: 1 } };
  }
}

export function vixReason(day, o) {
  const { ind: I, cond: C, action: a } = day;
  if (a.missing) return "VIX 또는 VIX3M 종가가 비어 있어 판정을 보류하고 기존 보유를 유지합니다";
  if (a.type === "BUY")
    return `${I.vix > o.vixEnter ? `VIX ${f1(I.vix)} > ${o.vixEnter}` : `SPY 50일선 대비 ${spct(I.gap)} < ${spct(o.dipMax, 0)}`}, VIX/VIX3M ${f2(I.ratio)} < ${o.ratioMax}, VIX − 실현변동성 ${signed(I.prem)} > ${signed(o.premMin)}, SPY 30일 ${spct(I.heat)} < ${spct(o.heatMax, 0)}`;
  if (a.type === "SELL") {
    const t = {
      LEVEL: `VIX ${f1(I.vix)} ≤ ${o.vixExit}`,
      RATIO: `VIX/VIX3M ${f2(I.ratio)} ≥ ${o.ratioMax}`,
      PREM: `VIX − 실현변동성 ${signed(I.prem)} ≤ ${signed(o.premMin)}`,
      HEAT: `SPY 30일 ${spct(I.heat)} ≥ ${spct(o.heatMax, 0)}`,
    };
    return a.why.map((k) => t[k]).join(", ");
  }
  if (a.type === "HOLD_SVIX") return C.dip ? "보유 조건 4/4 유지 (SPY 눌림 구간이라 VIX 수준 면제)" : `보유 조건 4/4 유지 (VIX > ${o.vixExit})`;
  return `매수 조건 ${C.count}/4 충족`;
}

export const isTrade = (day) => !day.action.type.startsWith("HOLD");

// ---------- timing ----------
// 09:30 in New York on a trading date
export function openAt(date) {
  const est = new Date(`${date}T14:30:00Z`);
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }).format(est));
  return new Date(est.getTime() - (hour - 9) * 36e5);
}

// "12.22 (화) 23:30", in the browser's time zone unless one is given
export function clock(date, timeZone) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(date)
      .map((x) => [x.type, x.value]),
  );
  return `${p.month}.${p.day} (${wk[new Date(`${p.year}-${p.month}-${p.day}T00:00:00Z`).getUTCDay()]}) ${p.hour}:${p.minute}`;
}

/**
 * Where `now` stands relative to a judgement made on `signalDate`'s close:
 *   "before"  the open it should be filled at is still ahead
 *   "session" that open has passed, and no newer close exists yet
 *   "stale"   a newer close exists that this judgement has not seen
 */
export function phaseOf(signalDate, now) {
  if (lastCompletedSession(now) > signalDate) return "stale";
  return now < openAt(nextTradingDay(signalDate)) ? "before" : "session";
}

function countdown(ms) {
  const min = Math.max(1, Math.ceil(ms / 6e4));
  const d = Math.floor(min / 1440),
    h = Math.floor((min % 1440) / 60),
    m = min % 60;
  if (d) return `${d}일 ${h}시간`;
  return h ? `${h}시간 ${m}분` : `${m}분`;
}

const AFTER_OPEN = {
  BUY: "시가 지남 · 오늘 장중에 사도 됨",
  SELL: "시가 지남 · 아직 보유 중이면 바로 매도",
  STOP: "시가 지남 · 아직 보유 중이면 바로 매도",
  SWITCH: "시가 지남 · 아직이면 장중에 교체",
};

// Whether the action on the card still stands, in one line, and the local time (HH:MM) of its open.
export function orderStatus(signalDate, action, now = new Date()) {
  const phase = phaseOf(signalDate, now);
  const open = openAt(nextTradingDay(signalDate));
  const say = (tone, text) => ({ phase, open: clock(open).slice(-5), tone, text });
  if (phase === "stale") return say("bad", "지난 판정 · 새 종가 반영을 기다리세요");
  if (action.missing) return say("bad", "판정 보류 · VIX 데이터 누락");
  if (action.type.startsWith("HOLD")) return say("ok", "유효 · 할 일 없음");
  if (phase === "session") return say("warn", AFTER_OPEN[action.type]);
  return say("ok", `유효 · 개장까지 ${countdown(open - now)}`);
}

// ---------- signals that were missed ----------
/**
 * The model's latest trade before the last day, for someone who did not follow it.
 * tab: "soxx" | "vix", days: model replay, pos: "model" | "flat"
 * Returns null or { title, badge, tone, text }.
 */
export function missedSignal(tab, days, pos = "model", now = new Date()) {
  const last = days.at(-1);
  if (isTrade(last) && last.action.type !== "SWITCH") return null; // today's order already covers it
  const past = days.slice(0, -1);
  let day = past.findLast((d) => isTrade(d) && (pos === "model" || d.action.type === "BUY"));
  // a swap after an unfollowed exit must not hide the exit
  if (day?.action.type === "SWITCH") day = past.slice(-MISSED_DAYS).findLast((d) => ["SELL", "STOP"].includes(d.action.type)) ?? day;
  if (!day) return null;
  const type = day.action.type;
  const risk = tab === "soxx" ? "SOXL" : "SVIX";
  const filled = nextTradingDay(day.date);
  const late = tradingDaysBetween(filled, nextTradingDay(last.date));
  const stale = phaseOf(last.date, now) === "stale";
  const wait = { badge: "보류", tone: "", text: "새 종가가 반영되면 다시 확인하세요." };
  const when = `${filled.slice(5).replace("-", ".")} 시가`;

  if (type === "BUY") {
    if (last.action.type !== `HOLD_${risk}`) return null; // the model has already left this trade
    const title = `아직 ${risk}를 안 샀다면`;
    if (stale) return { title, ...wait };
    const entry = last.state.entry;
    const px = last.ind[risk.toLowerCase()];
    const facts = `모델은 ${when} ${f2(entry.price)}에 매수, 마지막 종가는 그보다 ${spct(px / entry.price - 1)}.`;
    if (tab === "soxx") {
      return late <= SOXX_LATE_MAX
        ? { title, badge: "사도 됨", tone: "ok", text: `${facts} 지금 사면 ${late}거래일 늦음 (${SOXX_LATE_MAX}거래일까지는 백테스트 성과가 비슷합니다). 비중 ${Math.round(entry.weight * 100)}%.` }
        : { title, badge: "늦음", tone: "bad", text: `${facts} 지금 사면 ${late}거래일 늦음. ${SOXX_LATE_MAX + 1}거래일부터는 성과가 크게 떨어지니 다음 신호를 기다리세요.` };
    }
    return last.cond.all
      ? { title, badge: "사도 됨", tone: "ok", text: `${facts} 매수 조건이 아직 4/4입니다.` }
      : { title, badge: "늦음", tone: "bad", text: `${facts} 매수 조건이 ${last.cond.count}/4로 풀렸으니 다음 신호를 기다리세요.` };
  }

  if (late > MISSED_DAYS) return null;
  if (type === "SWITCH") {
    if (isTrade(last)) return null;
    const title = `아직 ${NAME[day.action.from]}를 들고 있다면`;
    return stale ? { title, ...wait } : { title, badge: "교체", tone: "warn", text: `모델은 ${when}에 ${NAME[day.action.to]}로 바꿨습니다. 아직이면 교체하세요.` };
  }
  const title = `아직 ${risk}를 들고 있다면`;
  const to = tab === "soxx" ? NAME[last.action.to ?? last.state.idleAsset] : NAME.CASH;
  return stale ? { title, ...wait } : { title, badge: "바로 매도", tone: "bad", text: `모델은 ${when}에 전량 매도했습니다. 늦을수록 낙폭이 커지니 바로 팔고 ${to}로 옮기세요.` };
}
