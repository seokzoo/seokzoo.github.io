// 화면과 무관한 순수 로직: 초성 힌트, 주관식 채점, 복습 일정, 출제 순서
import { next, interval, AGAIN, GOOD, EASY } from "./fsrs.js";

export { AGAIN, GOOD, EASY };
export const TYPES = ["ox", "short", "essay", "real"];
export const DAY = 86400000;
const ROLLOVER = 4 * 3600000; // 새벽 4시에 하루가 바뀐다
const RELEARN = 10 * 60000; // '어려움' 카드를 다시 보는 간격
export const LEARN_AHEAD = 20 * 60000;

/** 현지 시각 기준 날짜 번호 */
export const dayOf = (ts) => Math.floor((ts - new Date(ts).getTimezoneOffset() * 60000 - ROLLOVER) / DAY);
/** "2027-06-26" → 날짜 번호 */
export const dayOfDate = (iso) => Math.floor(Date.parse(iso + "T00:00:00Z") / DAY);

/* ---------- 초성 힌트 ---------- */
const CHO = [..."ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"];
/** 한글은 초성, 영문은 낱말 첫 글자만, 숫자는 □ */
export function chosung(text) {
  let prevLatin = false;
  return [...text.normalize("NFC")]
    .map((ch) => {
      const code = ch.charCodeAt(0) - 0xac00;
      if (code >= 0 && code < 11172) {
        prevLatin = false;
        return CHO[Math.floor(code / 588)];
      }
      if (/[a-z]/i.test(ch)) {
        const out = prevLatin ? "·" : ch;
        prevLatin = true;
        return out;
      }
      prevLatin = false;
      return /\d/.test(ch) ? "□" : ch;
    })
    .join("");
}

/* ---------- 주관식 채점 ---------- */
export const normalize = (s) =>
  s.normalize("NFC").toLowerCase().replace(/[^0-9a-z가-힣ㄱ-ㅎㅏ-ㅣα-ω]/g, "");
/** 괄호가 있는 정답은 괄호 안팎을 각각 써도 맞는 것으로 본다 */
const variants = (s) => {
  const out = [s, s.replace(/\([^)]*\)/g, "")];
  const inner = s.match(/\(([^)]+)\)/);
  if (inner && inner[1].length > 1) out.push(inner[1]);
  return out.map(normalize).filter(Boolean);
};
const matches = (input, blank) => {
  const v = normalize(input);
  return v !== "" && blank.some((alt) => variants(alt).includes(v));
};
/** 입력칸별 {ok, blank}. any면 순서와 무관하게 짝을 맞춘다 */
export function judge(card, inputs) {
  if (!card.any) return card.b.map((blank, i) => ({ ok: matches(inputs[i] || "", blank), blank }));
  const owner = new Array(card.b.length).fill(-1);
  const assign = (i, seen) => {
    for (let j = 0; j < card.b.length; j++) {
      if (seen.has(j) || !matches(inputs[i] || "", card.b[j])) continue;
      seen.add(j);
      if (owner[j] < 0 || assign(owner[j], seen)) {
        owner[j] = i;
        return true;
      }
    }
    return false;
  };
  // 같은 답을 여러 칸에 적으면 한 번만 인정한다
  const said = inputs.map(normalize);
  said.forEach((v, i) => said.indexOf(v) === i && assign(i, new Set()));
  const rest = card.b.filter((_, j) => owner[j] < 0);
  return card.b.map((_, i) => {
    const j = owner.indexOf(i);
    return j >= 0 ? { ok: true, blank: card.b[j] } : { ok: false, blank: rest.shift() };
  });
}

/* ---------- 복습 일정 ---------- */
export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}
// 같은 날 배운 카드가 한날 몰리지 않게 간격을 조금 흔든다. 카드·회차로 정해지므로 버튼에 보이는 값과 같다.
function fuzz(days, seed) {
  if (days < 3) return days;
  const span = Math.max(1, Math.round(days * (days < 20 ? 0.1 : 0.05)));
  return days - span + (seed % (2 * span + 1));
}

/**
 * 카드 상태: { s 안정성, d 난도, last 마지막 복습 시각, due 복습 날짜 번호, at 오늘 다시 볼 시각, n 복습 횟수, l 잊은 횟수 }
 */
export function grade(id, type, state, g, now, cfg) {
  const today = dayOf(now);
  const elapsed = state ? Math.max(0, today - dayOf(state.last)) : 0;
  const mem = next(state, elapsed, g);
  const n = (state?.n || 0) + 1;
  const out = { s: +mem.s.toFixed(4), d: +mem.d.toFixed(4), last: now, n, l: (state?.l || 0) + (g === AGAIN && state ? 1 : 0) };
  if (g === AGAIN) {
    // 긴 답안은 10분 뒤 다시 쓰게 하지 않고 다음 날 본다
    if (type === "essay" || type === "real") return { ...out, due: today + 1 };
    return { ...out, due: today, at: now + RELEARN };
  }
  const seed = hash(id + n);
  const raw = (s) => Math.max(1, Math.round(interval(s, cfg.retention)));
  let days = fuzz(raw(mem.s), seed);
  if (g === EASY) days = Math.max(days, fuzz(raw(next(state, elapsed, GOOD).s), seed) + 1);
  const left = cfg.exam ? dayOfDate(cfg.exam) - today : 0;
  // 시험일이 있으면 시험 전 마지막 주에 한 번은 다시 보게 한다
  if (left > 8 && days >= left) days = left - 1 - (seed % 7);
  return { ...out, due: today + Math.min(days, 36500) };
}

export const isNew = (st) => !st;
export const isLearning = (st) => !!st?.at;
export const isDue = (st, today) => !!st && !st.at && st.due <= today;

/* ---------- 출제 순서 ---------- */
const RANK = { ox: 0, short: 0, essay: 1, real: 2 };
/** 새 문항 순서: 중요도순이면 ⭐가 높은 것부터, 같은 장 안에서는 짧은 문항 → 긴 문항 */
export function newOrder(cards, order) {
  const key = new Map(cards.map((c, i) => [c.id, [order === "star" ? -c.s : 0, c.unit, c.secNo, order === "star" ? 0 : -c.s, RANK[c.t], hash(c.id), i]]));
  return [...cards].sort((a, b) => {
    const x = key.get(a.id), y = key.get(b.id);
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
    return 0;
  });
}

/** 지금 풀 문항과 남은 개수. newLeft는 오늘 더 볼 수 있는 새 문항 수 */
export function plan(cards, states, now, newLeft, order) {
  const today = dayOf(now);
  const learning = [], due = [], fresh = [];
  for (const c of cards) {
    const st = states[c.id];
    if (isNew(st)) fresh.push(c);
    else if (isLearning(st)) learning.push(c);
    else if (isDue(st, today)) due.push(c);
  }
  learning.sort((a, b) => states[a.id].at - states[b.id].at);
  due.sort((a, b) => states[a.id].due - states[b.id].due || hash(a.id + today) - hash(b.id + today));
  const news = newOrder(fresh, order).slice(0, Math.max(0, newLeft));
  const ready = learning.find((c) => states[c.id].at <= now);
  const ahead = learning.find((c) => states[c.id].at <= now + LEARN_AHEAD);
  return {
    card: ready || due[0] || news[0] || ahead || null,
    counts: { again: learning.length, due: due.length, fresh: news.length },
  };
}

/** 오늘까지 이어진 학습 일수 (오늘 아직 안 했으면 어제까지) */
export function streak(days, today) {
  let d = days.has(today) ? today : today - 1, n = 0;
  while (days.has(d)) n++, d--;
  return n;
}

export function daysText(d) {
  if (d < 1) return "10분";
  if (d < 31) return `${d}일`;
  if (d < 365) return `${(d / 30.4).toFixed(1).replace(/\.0$/, "")}개월`;
  return `${(d / 365).toFixed(1).replace(/\.0$/, "")}년`;
}
