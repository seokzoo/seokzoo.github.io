// 화면과 무관한 순수 로직: 복습 일정, 출제 순서, 기록 집계
import { next, interval, retrievability, AGAIN, GOOD, EASY } from "./fsrs.js";

export { AGAIN, GOOD, EASY };
export const DAY = 86400000;
export const PACE = 135; // 실전 평균: 40문항 90분 = 문항당 2분 15초
const ROLLOVER = 4 * 3600000; // 새벽 4시에 하루가 바뀐다
const RELEARN = 10 * 60000; // '어려움' 유형을 다시 보는 간격
const LEARN_AHEAD = 20 * 60000;

/** 현지 시각 기준 날짜 번호 */
export const dayOf = (ts) => Math.floor((ts - new Date(ts).getTimezoneOffset() * 60000 - ROLLOVER) / DAY);
/** "2027-03-06" → 날짜 번호 */
export const dayOfDate = (iso) => Math.floor(Date.parse(iso + "T00:00:00Z") / DAY);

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
 * type: "kind" 세부 유형(복습할 때마다 새 문제) | "exam" 기출 한 문항
 */
export function grade(id, type, state, g, now, cfg) {
  const today = dayOf(now);
  const elapsed = state ? Math.max(0, today - dayOf(state.last)) : 0;
  const mem = next(state, elapsed, g);
  const n = (state?.n || 0) + 1;
  const out = { s: +mem.s.toFixed(4), d: +mem.d.toFixed(4), last: now, n, l: (state?.l || 0) + (g === AGAIN && state ? 1 : 0) };
  if (g === AGAIN) {
    // 기출은 10분 뒤에 다시 보면 답이 그대로 떠오르므로 다음 날 본다
    if (type === "exam") return { ...out, due: today + 1 };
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
export const isDue = (st, today) => !!st && !st.at && st.due <= today;
/** 지금 평가하면 일정에 반영해도 되는 카드인지: 처음이거나 복습할 때가 됨 */
export const isOpen = (st, now) => !st || !!st.at || st.due <= dayOf(now);

/**
 * 지금 풀 카드와 남은 개수. cards는 새 카드를 꺼낼 순서대로 준다.
 * limit, done: 오늘 새로 볼 수 있는 수와 이미 새로 본 수 { kind, exam }
 */
export function plan(cards, states, now, limit, done) {
  const today = dayOf(now), learning = [], due = [], fresh = { kind: [], exam: [] };
  for (const c of cards) {
    const st = states[c.id];
    if (!st) fresh[c.t].push(c);
    else if (st.at) learning.push(c);
    else if (st.due <= today) due.push(c);
  }
  learning.sort((a, b) => states[a.id].at - states[b.id].at);
  due.sort((a, b) => states[a.id].due - states[b.id].due || hash(a.id + today) - hash(b.id + today));
  const [kinds, exams] = ["kind", "exam"].map((t) => fresh[t].slice(0, Math.max(0, limit[t] - done[t])));
  // 새 유형과 새 기출을 번갈아 낸다
  const news = kinds.length && (!exams.length || done.kind <= done.exam) ? kinds[0] : exams[0];
  const ready = learning.find((c) => states[c.id].at <= now);
  const ahead = learning.find((c) => states[c.id].at <= now + LEARN_AHEAD);
  return {
    card: ready || due[0] || news || ahead || null,
    counts: { again: learning.length, due: due.length, kind: kinds.length, exam: exams.length },
  };
}

/* ---------- 기록 ----------
 * 한 줄: [카드 id, 시각, 평가(0이면 연습), 정답 여부, 걸린 초, 문제 번호] */
export const typeOf = (id) => (id[0] === "e" ? "exam" : "kind");

export function todayStats(log, now) {
  const today = dayOf(now), seen = new Set(), fresh = { kind: 0, exam: 0 };
  let done = 0, right = 0;
  for (const [id, ts, g, ok] of log) {
    const first = g > 0 && !seen.has(id);
    if (g > 0) seen.add(id);
    if (dayOf(ts) !== today) continue;
    done++;
    right += ok;
    if (first) fresh[typeOf(id)]++;
  }
  return { today, done, right, fresh };
}
/** 카드 묶음의 풀이 수, 정답 수, 맞힌 문제의 평균 시간, 최근 결과 다섯 개 */
export function tally(entries) {
  const ok = entries.filter((l) => l[3]);
  return { n: entries.length, right: ok.length, sec: ok.length ? Math.round(ok.reduce((a, l) => a + l[4], 0) / ok.length) : 0, last: entries.slice(-5).map((l) => l[3]) };
}
/** 마지막으로 풀었을 때 틀린 문제. 최근 것부터 */
export function wrongs(entries) {
  const last = new Map();
  for (const l of entries) {
    last.delete(l[5]);
    last.set(l[5], l);
  }
  return [...last.values()].filter((l) => !l[3]).reverse();
}
/** 연습할 유형 고르기: 최근에 많이 틀렸거나 오래 걸렸거나 기억이 흐려진 유형이 더 자주 나온다 */
export function weakest(ids, log, states, now, random, avoid) {
  const pool = ids.length > 1 ? ids.filter((id) => id !== avoid) : ids;
  const weight = pool.map((id) => {
    const t = tally(log.filter((l) => l[0] === id).slice(-5)), st = states[id];
    const miss = t.n ? 1 - t.right / t.n : 0.5, slow = t.sec > PACE ? 0.5 : 0;
    const faded = st ? 1 - retrievability(Math.max(0, dayOf(now) - dayOf(st.last)), st.s) : 0.1;
    return 0.3 + 3 * miss + slow + 2 * faded;
  });
  let x = random() * weight.reduce((a, b) => a + b, 0);
  return pool.find((_, i) => (x -= weight[i]) < 0) || pool.at(-1);
}

/** 오늘까지 이어진 학습 일수 (오늘 아직 안 했으면 어제까지) */
export function streak(days, today) {
  let d = days.has(today) ? today : today - 1, n = 0;
  while (days.has(d)) n++, d--;
  return n;
}
export function daysText(d) {
  if (d < 31) return `${d}일`;
  if (d < 365) return `${(d / 30.4).toFixed(1).replace(/\.0$/, "")}개월`;
  return `${(d / 365).toFixed(1).replace(/\.0$/, "")}년`;
}
export const secText = (s) => (s < 60 ? `${s}초` : `${Math.floor(s / 60)}분${s % 60 ? ` ${s % 60}초` : ""}`);
export const clockText = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
