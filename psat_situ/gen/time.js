// 시간: 날짜와 요일, 시차와 시계, 일정 맞추기, 나이
import { HAN, ABC, DAYS, j, num, list, sum, range, hm, span, p, ul, ol, table, box, talk, numeric, texts, combos, pickClues } from "./kit.js";

const MD = (y) => [31, y % 4 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; // 2001~2099년만 다룬다
/** 서기 2001년 1월 1일(월)부터 센 날수 */
export function dayNo(y, m, d) {
  let n = 0;
  for (let i = 2001; i < y; i++) n += i % 4 === 0 ? 366 : 365;
  return n + sum(MD(y).slice(0, m - 1)) + d - 1;
}
export const dow = (y, m, d) => (dayNo(y, m, d) + 1) % 7; // 0=일
const week = (i) => `${DAYS[(i + 70) % 7]}요일`;

/* ========== 날짜와 요일 ========== */
/** n번째 요일에 시작해 정해진 날짜에 끝나는 축제의 기간 */
function festival(r) {
  const M = r.pick([4, 5, 6, 9, 10, 11]), X = r.pick([5, 6, 0, 1]), nth = r.int(1, 2), E = r.int(nth * 7 + 9, 28), y0 = r.int(2025, 2031), bm = r.pick([1, 3, M]), bd = r.int(1, 28);
  const first = (y) => { const w = dow(y, M, 1); return 1 + ((X - w + 7) % 7) + 7 * (nth - 1); }, len = (y) => E - first(y) + 1;
  const ys = range(y0, y0 + 11), name = `${M}월 ${["", "첫", "두"][nth]} 번째 ${week(X)}`, mode = r.int(0, 1);
  const base = { ask: "", body: p(`甲시는 매년 ${name}에 시작하여 ${M}월 ${E}일에 끝나는 축제를 연다. 축제 기간은 시작하는 날과 끝나는 날을 모두 포함하여 센다. ${y0}년 ${bm}월 ${bd}일은 ${week(dow(y0, bm, bd))}이다.`, "윤년은 4의 배수인 해이며, 윤년에는 2월이 29일까지 있다."), data: { M, X, nth, E, y0, bm, bd, mode } };
  const line = (l) => table(["연도", `${M}월 1일`, "시작일", "기간"], l.map((y) => [`${y}${y % 4 === 0 ? " (윤년)" : ""}`, week(dow(y, M, 1)), `${M}월 ${first(y)}일`, `${len(y)}일`]));
  const tip = p(`${M}월 1일의 요일은 해가 바뀔 때 하루씩 밀리고, 그 사이에 2월 29일이 끼면 이틀 밀린다.`);
  if (mode) {
    const k = r.int(E - 7 * nth + 1, E - 7 * nth + 7), hit = ys.slice(1).find((y) => len(y) === k);
    if (!hit || hit - y0 < 3 || hit - y0 > 9) return null;
    const ch = numeric(r, hit, [hit - 1, hit + 1, hit + 2, hit - 2], { min: y0 + 1, max: y0 + 14, fmt: (x) => `${x}년` });
    if (!ch) return null;
    return { ...base, ask: `다음 글을 근거로 판단할 때, ${y0 + 1}년 이후 축제 기간이 처음으로 ${k}일이 되는 해는?`, ...ch, value: hit, data: { ...base.data, k }, explain: tip + p(`기간이 ${k}일이려면 ${M}월 ${E - k + 1}일에 시작해야 한다.`) + line(range(y0, hit)) + p(`답은 <b>${hit}년</b>.`) };
  }
  const a = y0 + r.int(1, 3), l = range(a, a + 2), value = sum(l.map(len));
  if (!l.some((y) => y % 4 === 0) || new Set(l.map(len)).size < 3) return null;
  const ch = numeric(r, value, [value - 3, value + 3, value - 7, value + 7], { min: 3, step: r.pick([1, 2]), fmt: (x) => `${x}일` });
  if (!ch) return null;
  return { ...base, ask: `다음 글을 근거로 판단할 때, ${a}년부터 ${a + 2}년까지 3년간 축제 기간의 합은?`, ...ch, value, data: { ...base.data, a }, explain: tip + line(range(y0, a + 2)) + p(`${l.map(len).join(" + ")} = <b>${value}일</b>`) };
}

/** 요일마다 읽는 양이 다른 책 */
function reading(r) {
  const y = 2027, M = r.int(3, 11), d0 = r.int(1, 12), w0 = dow(y, M, d0), md = MD(y)[M - 1];
  const a = r.step(20, 45, 5), b = r.step(10, 35, 5), c = r.step(40, 80, 5), N = r.step(320, 720, 10), t0 = d0 + r.int(5, 10), t1 = t0 + r.int(1, 2), every = r.int(4, 6);
  if (a === b) return null;
  const rule = r.int(0, 1); // 0 여행으로 쉼, 1 일정 간격으로 더 읽음
  const per = (w) => (w === 0 ? 0 : w === 6 ? c : w % 2 ? a : b);
  const run = (o = {}) => {
    let left = N, d = d0, n = 0;
    const log = [];
    for (; d < d0 + 60; d++) {
      const w = (w0 + d - d0) % 7;
      let q = per(w);
      if (rule === 0 && !o.noTrip && d >= t0 && d <= t1) q = 0;
      if (q) n++;
      if (rule === 1 && !o.noPlus && q && n % every === 0) q *= 2;
      left -= q;
      log.push([d, w, q, Math.max(0, left)]);
      if (left <= 0) return { d, log };
    }
    return null;
  };
  const x = run();
  if (!x || x.d > md || x.log.at(-1)[3] !== 0 || x.d < d0 + 9 || (rule === 0 && x.d <= t1)) return null;
  const miss = run({ noTrip: 1, noPlus: 1 });
  if (!miss || miss.d === x.d) return null;
  const date = (d) => `${M}월 ${d}일`;
  const ch = numeric(r, x.d, [miss.d, x.d + 1, x.d - 1], { min: d0 + 3, max: md, fmt: date });
  if (!ch) return null;
  const rows = [];
  for (let i = 0; i < x.log.length; ) { const s = i; i++; while (i < x.log.length && x.log[i][1] !== 1) i++; const part = x.log.slice(s, i); rows.push([`${date(part[0][0])}(${DAYS[part[0][1]]})~${part.at(-1)[0]}일(${DAYS[part.at(-1)[1]]})`, part.map((q) => q[2]).join(" + "), num(sum(part.map((q) => q[2]))), num(N - sum(x.log.slice(0, i).map((q) => q[2])) > 0 ? N - sum(x.log.slice(0, i).map((q) => q[2])) : 0)]); }
  return {
    ask: "다음 글을 근거로 판단할 때, 甲이 책을 다 읽은 날은?",
    body: p(`甲은 ${date(d0)} ${week(w0)}부터 ${num(N)}쪽 분량의 책을 읽기 시작하였다. 甲은 다음과 같이 책을 읽어 어느 날 다 읽었다.`) + ul([`월요일, 수요일, 금요일에는 ${a}쪽, 화요일과 목요일에는 ${b}쪽, 토요일에는 ${c}쪽을 읽고, 일요일에는 읽지 않는다.`, rule ? `책을 읽는 날만 세어 ${every}번째 되는 날마다 그날 정해진 양의 두 배를 읽는다. (예: ${every}번째, ${every * 2}번째로 책을 읽는 날)` : `${date(t0)}부터 ${t1}일까지는 출장이어서 책을 읽지 않았다.`, "마지막 날 남은 양이 그날 읽을 양보다 적으면 남은 만큼만 읽는다."]),
    ...ch, value: x.d, data: { M, d0, w0, a, b, c, N, rule, t0, t1, every },
    explain: p(`규칙을 빼면 한 주에 ${a} × 3 + ${b} × 2 + ${c} = ${a * 3 + b * 2 + c}쪽이다. 한 주 단위로 묶어 계산한다.`) + table(["기간", "읽은 양", "소계", "남은 양"], rows) + p(`${rule ? `${every}번째로 읽는 날마다 두 배를 읽는 것` : "출장 기간에 쉬는 것"}을 빠뜨리면 ${date(miss.d)}로 잘못 구한다. 답은 <b>${date(x.d)} ${week(x.log.at(-1)[1])}</b>.`),
  };
}

/** 한 달에 다섯 번 있는 요일로 날짜의 요일을 알아낸다 */
function fiveTimes(r) {
  const y = r.pick([2027, 2028]), M = r.pick([1, 3, 4, 5, 6, 7, 8, 9, 10]), n = MD(y)[M - 1], w = r.int(0, 6), cnt = (s, x) => range(1, n).filter((d) => (s + d - 1) % 7 === x).length;
  const W = range(0, 6), a = r.int(0, 6), b = r.int(0, 6);
  if (a === b) return null;
  const clue = [[a, cnt(w, a)], [b, cnt(w, b)]], ok = W.filter((s) => clue.every(([x, c]) => cnt(s, x) === c));
  const gap = r.int(1, 3), M2 = M + gap, d2 = r.int(2, 27);
  if (M2 > 12) return null;
  const shift = sum(MD(y).slice(M - 1, M2 - 1)), day = (s) => (s + shift + d2 - 1) % 7;
  let extra = "";
  if (ok.length === 2) { // 한 가지 단서를 더 준다
    const d1 = r.int(1, 28), [s1, s2] = ok, k = (x) => [0, 6].includes((x + d1 - 1) % 7);
    if (k(s1) === k(s2)) return null;
    extra = `${M}월 ${d1}일은 ${k(w) ? "주말(토요일 또는 일요일)" : "평일(월요일부터 금요일까지의 하루)"}이었다.`;
  } else if (ok.length !== 1) return null;
  const value = week(day(w)), ch = texts(r, value, W.filter((s) => s !== w).map((s) => week(day(s))), range(1, 7).map(week));
  if (!ch) return null;
  const five = W.filter((x) => cnt(w, x) === 5);
  return {
    ask: `다음 글을 근거로 판단할 때, 같은 해 ${M2}월 ${d2}일은 무슨 요일인가?`,
    body: p(`${M < 3 ? (y % 4 === 0 ? "윤년인 " : "윤년이 아닌 ") : ""}어느 해 ${M}월에는 ${clue.map(([x, c]) => `${j(week(x), "이")} ${c === 5 ? "다섯" : "네"} 번`).join(", ")} 있었다.${extra ? ` 그리고 ${extra}` : ""}`),
    ...ch, value, data: { y, M, M2, d2, clue, extra },
    explain: p(`${M}월은 ${n}일까지이므로 1일부터 ${n - 28}일까지의 요일 ${n - 28}개만 다섯 번 있다.`, `두 단서에 맞는 경우: ${ok.map((s) => `1일이 ${week(s)}(다섯 번 있는 요일: ${W.filter((x) => cnt(s, x) === 5).map((x) => DAYS[x]).join("·")})`).join(" 또는 ")}.${extra ? ` ${extra.slice(0, -1)}는 조건에서 1일은 ${week(w)}이다.` : ""}`, `${M}월 1일부터 ${M2}월 ${d2}일까지는 ${shift + d2 - 1}일 뒤이고, 7로 나눈 나머지는 ${(shift + d2 - 1) % 7}이다. ${week(w)}에서 ${(shift + d2 - 1) % 7}일 뒤는 <b>${value}</b>.`),
  };
}

/* ========== 시차와 시계 ========== */
const CITY = [["서울", 9], ["런던", 0], ["두바이", 4], ["방콕", 7], ["뉴욕", -5], ["시드니", 10], ["로스앤젤레스", -8], ["카이로", 2], ["상파울루", -3], ["뉴델리", 5]];
const at = (m, lead = true) => `${lead ? `${1 + Math.floor(m / 1440)}일 ` : ""}${hm(((m % 1440) + 1440) % 1440)}`;
/** 근무 시간에만 일하는 세 도시의 릴레이 작업 */
function relay(r) {
  const c = [CITY[0], ...r.sample(CITY.slice(1), 2)], order = r.shuffle([0, 1, 2]), need = order.map(() => r.pick([120, 150, 180, 210, 240, 300, 360]));
  const open = 9 * 60, close = 18 * 60;
  const run = (o = {}) => {
    const log = [];
    let t = open + 30 * r0 - (c[order[0]][1] * 60); // UTC 기준 분, 1일 0시가 0
    order.forEach((k, i) => {
      const off = o.noZone ? 0 : c[k][1] * 60;
      if (o.noZone && i === 0) t += c[order[0]][1] * 60;
      let left = need[i], s = null;
      while (left > 0) {
        const loc = (((t + off) % 1440) + 1440) % 1440;
        if (loc < open) t += open - loc;
        else if (loc >= close) t += 1440 - loc + open;
        else { s ??= t; const q = Math.min(left, close - loc); t += q; left -= q; }
      }
      log.push([k, s, t]);
    });
    return log;
  };
  const r0 = r.int(0, 8), log = run(), end = log.at(-1)[2] + 540, naive = run({ noZone: 1 }).at(-1)[2];
  if (end < 1440 || end > 1440 * 4 || !log.some(([k, s, e], i) => e - s > need[i])) return null;
  const ch = numeric(r, end, [naive, end + 540, end - 540, end - 1440, end + 1440, log.at(-1)[2]].filter((x) => x % 30 === 0 && x > 600), { step: 60, min: 600, fmt: (x) => at(x) });
  if (!ch) return null;
  const gap = (k) => c[k][1] - 9;
  const day0 = Math.floor((log[0][1] + c[order[0]][1] * 60) / 1440);
  if (day0 !== 0) return null;
  return {
    ask: "다음 글을 근거로 판단할 때, 보고서 작성이 끝나는 시각은? (단, 서울 시각을 기준으로 한다)",
    body: p(`甲은 ${c[order[0]][0]}, 乙은 ${c[order[1]][0]}, 丙은 ${c[order[2]][0]}에서 근무한다. 세 사람은 하나의 보고서를 甲, 乙, 丙 순으로 이어서 작성한다. 앞 사람이 맡은 부분을 끝내는 즉시 다음 사람에게 전달되며, 전달에 걸리는 시간은 없다.`) +
      ul([`${j(c[1][0], "은")} 서울보다 ${Math.abs(gap(1))}시간 ${gap(1) < 0 ? "느리고" : "빠르고"}, ${j(c[2][0], "은")} 서울보다 ${Math.abs(gap(2))}시간 ${gap(2) < 0 ? "느리다" : "빠르다"}.`, "각자 자신이 있는 도시의 시각으로 매일 9시부터 18시까지만 일한다. 하루에 끝내지 못하면 다음 날 9시부터 이어서 한다.", `맡은 부분을 작성하는 데 ${list(need.map((x, i) => `${j(HAN[i], "은")} ${span(x)}`))}이 걸린다.`, `甲은 ${c[order[0]][0]} 시각으로 1일 ${hm(open + 30 * r0)}에 작성을 시작하였다.`]),
    ...ch, value: end, data: { c, order, need, start: open + 30 * r0 },
    explain: p("모든 시각을 서울 기준으로 바꾸어 따라간다.") + table(["", "서울 기준 근무 시간", "작성(서울 시각)"], log.map(([k, s, e], i) => { const a = ((open - gap(k) * 60) + 1440) % 1440; return [`${HAN[i]} (${c[k][0]}, ${span(need[i])})`, `${hm(a)}~${a + 540 > 1440 ? "다음 날 " : ""}${hm((a + 540) % 1440)}`, `${at(s + 540)} ~ ${at(e + 540)}${e - s > need[i] ? " (중간에 근무 시간이 끝나 다음 날로 넘어감)" : ""}`]; })) + p(`끝나는 시각은 서울 시각으로 <b>${at(end)}</b>.`),
  };
}

/** 빨라지는 시계와 느려지는 시계 */
function clocks(r) {
  const a = r.int(2, 6), b = r.int(2, 6), start = 60 * r.int(6, 12), t = 60 * r.int(3, 12);
  if (a === b) return null;
  const A = start + (t * (60 + a)) / 60, B = start + (t * (60 - b)) / 60, real = start + t, gap = A - B, mode = r.int(0, 2);
  if (A >= 1440) return null;
  const ask = ["甲이 사무실에 도착한 순간의 실제 시각은?", "甲이 사무실에 도착한 순간에 벽시계가 가리키는 시각은?", "甲이 사무실에 도착한 순간에 손목시계가 가리키는 시각은?"][mode], value = [real, A, B][mode];
  // 단서: 두 시계의 차이 / 한쪽이 가리키는 시각
  const clue = mode === 0 ? r.pick([`벽시계와 손목시계가 가리키는 시각의 차이는 ${span(gap)}이었다`, `손목시계는 ${j(hm(B), "을")} 가리키고 있었다`]) : mode === 1 ? `손목시계는 ${j(hm(B), "을")} 가리키고 있었다` : `벽시계는 ${j(hm(A), "을")} 가리키고 있었다`;
  const ch = numeric(r, value, [A, B, real, real + gap, real - gap, mode === 1 ? B + gap / 2 : A - a].filter((x) => Number.isInteger(x) && x > 0 && x < 1440), { step: r.pick([5, 6, 10]), min: start, max: 1439, fmt: (x) => hm(x) });
  if (!ch) return null;
  const byGap = clue.includes("차이");
  return {
    ask: `다음 글을 근거로 판단할 때, ${ask}`,
    body: p(`甲의 사무실 벽시계는 한 시간에 ${a}분씩 빨라지고, 甲의 손목시계는 한 시간에 ${b}분씩 느려진다. 즉 실제로 60분이 지나는 동안 벽시계는 ${60 + a}분, 손목시계는 ${60 - b}분이 지난 것으로 표시한다. 어느 날 ${hm(start)}에 甲은 두 시계를 모두 실제 시각에 맞추었다.`, `같은 날 외근을 나갔던 甲이 사무실에 도착하여 두 시계를 보니 ${clue}. 벽시계와 손목시계는 시각을 맞춘 뒤 멈추거나 다시 맞춘 적이 없다.`),
    ...ch, value, data: { a, b, start, mode, clue, gap, A, B },
    explain: p(byGap ? `두 시계의 차이는 한 시간에 ${a} + ${b} = ${a + b}분씩 벌어진다. ${gap} ÷ ${a + b} = ${t / 60}시간이 지났다.` : mode === 2 ? `벽시계가 지난 시간은 ${hm(A)} − ${hm(start)} = ${A - start}분. 실제로 지난 시간은 ${A - start} × 60 ÷ ${60 + a} = ${t}분(${t / 60}시간)이다.` : `손목시계가 지난 시간은 ${hm(B)} − ${hm(start)} = ${B - start}분. 실제로 지난 시간은 ${B - start} × 60 ÷ ${60 - b} = ${t}분(${t / 60}시간)이다.`,
      `실제 시각 ${hm(real)}, 벽시계 ${hm(start)} + ${A - start}분 = ${hm(A)}, 손목시계 ${hm(start)} + ${B - start}분 = ${hm(B)}.`, `가리키는 시각의 차이만큼 그대로 더하거나 빼면 안 된다. 시계가 간 시간과 실제로 지난 시간의 비(${60 + a} : 60 : ${60 - b})를 쓴다.`, `답은 <b>${hm(value)}</b>.`),
  };
}

/** 회의에 늦지 않는 항공편 중 가장 늦게 떠나는 것 */
function flight(r) {
  const [to, z] = r.pick(CITY.slice(1)), gap = z - 9, meet = 60 * r.int(10, 17), walk = r.pick([60, 75, 90, 120]), D = r.int(5, 20);
  const base = r.step(8, 13, 1) * 60; // 직항 비행시간
  const rows = range(0, 4).map((i) => ({ n: ABC[i], stop: r.chance(0.5) ? r.step(60, 210, 30) : 0, fly: base + r.step(-40, 80, 10) })).map((x) => ({ ...x, fly: x.stop ? x.fly + 40 : x.fly }));
  const due = D * 1440 + meet - walk - gap * 60; // 서울 시각 기준 도착 한계
  const slack = r.shuffle([r.step(10, 90, 10), r.step(100, 260, 10), r.step(270, 500, 10), -r.step(10, 120, 10), -r.step(130, 400, 10)]);
  rows.forEach((x, i) => (x.dep = due - slack[i] - x.fly - x.stop));
  const fine = rows.filter((_, i) => slack[i] >= 0).sort((a, b) => b.dep - a.dep);
  if (new Set(rows.map((x) => x.dep)).size < 5 || fine[0].dep - fine[1].dep < 10) return null;
  const best = fine[0], last = [...rows].sort((a, b) => b.dep - a.dep)[0];
  const ignore = rows.filter((x) => x.dep + x.fly + x.stop <= D * 1440 + meet - walk).sort((a, b) => b.dep - a.dep)[0], noStop = rows.filter((x) => x.dep + x.fly <= due).sort((a, b) => b.dep - a.dep)[0];
  if (last === best || (ignore === best && noStop === best)) return null;
  const t = (m) => `${Math.floor(m / 1440)}일 ${hm(m % 1440)}`, choices = ABC.slice(0, 5);
  return {
    ask: "다음 글을 근거로 판단할 때, 甲이 탑승할 항공편은?",
    body: p(`서울에서 근무하는 甲은 ${to} 시각으로 ${D}일 ${hm(meet)}에 ${to}에서 열리는 회의에 참석해야 한다. ${j(to, "은")} 서울보다 ${Math.abs(gap)}시간 ${gap < 0 ? "느리다" : "빠르다"}. 공항에 도착하여 회의장에 들어가기까지 ${j(span(walk), "이")} 걸린다.`, "甲은 회의에 늦지 않는 항공편 중 서울에서 가장 늦게 출발하는 항공편에 탑승한다. 다른 사정은 고려하지 않으며, 회의 시작 시각에 회의장에 도착하면 늦지 않은 것으로 본다.") +
      table(["항공편", "출발 시각(서울 시각)", "총 비행시간", "경유지 대기시간"], rows.map((x) => [x.n, t(x.dep), span(x.fly), x.stop ? span(x.stop) : "없음(직항)"])),
    choices, answer: choices.indexOf(best.n), value: best.n, data: { gap, meet, walk, D, rows },
    explain: p(`늦어도 ${to} 시각 ${t(D * 1440 + meet - walk)}, 서울 시각으로 <b>${t(due)}</b>까지 도착해야 한다.`) + table(["항공편", "도착(서울 시각)", "판단"], rows.map((x) => [x.n, t(x.dep + x.fly + x.stop), x.dep + x.fly + x.stop <= due ? (x === best ? "<b>가능, 가장 늦게 출발</b>" : "가능") : "늦음"])) + p(`가능한 항공편 중 출발이 가장 늦은 것은 <b>${best.n}</b>.`),
  };
}

/* ========== 일정 맞추기 ========== */
/** 참석 조건과 회의실을 함께 만족하는 가장 이른 시각 */
function common(r) {
  const n = 5, who = HAN.slice(0, n), slot = range(0, 17), T = (i) => hm(540 + i * 30); // 9시~18시, 30분 단위
  const busy = who.map(() => { const a = r.int(0, 5), l = r.int(1, 4), b = r.int(a + l + 1, 14), m = r.int(1, 4); return [[a, a + l], [b, Math.min(18, b + m)]]; });
  const room = (() => { const a = r.int(2, 10); return [a, a + r.int(1, 3)]; })(), L = r.pick([2, 3, 4]), need = r.int(3, 4), [x, y] = r.sample(range(0, n - 1), 2).sort();
  const free = (i, t) => !busy[i].some(([a, b]) => t >= a && t < b), lunch = (t) => t >= 6 && t < 8, inRoom = (t) => t >= room[0] && t < room[1];
  const can = (t, o = {}) => {
    const s = range(t, t + L - 1);
    if (t + L > 18 || s.some((q) => lunch(q)) || (!o.noRoom && s.some(inRoom))) return false;
    const g = range(0, n - 1).filter((i) => s.every((q) => free(i, q)));
    return g.length >= need && (o.noMust || g.includes(x) || g.includes(y));
  };
  const all = slot.filter((t) => can(t)), value = all[0];
  if (!all.length || value < 3 || value + L > 16) return null;
  const a1 = slot.find((t) => can(t, { noRoom: 1 })), a2 = slot.find((t) => can(t, { noMust: 1 }));
  if (a1 === value && a2 === value) return null;
  const ch = numeric(r, value, [a1, a2, value + 1, value - 1, all[1]].filter((q) => q >= 0 && q + L <= 18), { min: 0, max: 18 - L, fmt: T });
  if (!ch) return null;
  const iv = ([a, b]) => `${T(a)}~${T(b)}`;
  const tries = slot.filter((t) => t <= value && t + L <= 18 && !range(t, t + L - 1).some(lunch));
  return {
    ask: "다음 글을 근거로 판단할 때, 회의를 시작할 수 있는 가장 이른 시각은?",
    body: p(`A팀은 9시부터 18시 사이에 ${span(L * 30)} 동안 회의를 하려고 한다. 회의는 정각 또는 30분에 시작한다.`) + ul([`甲~戊 5명 중 ${need}명 이상이 회의의 처음부터 끝까지 참석해야 한다.`, `${j(who[x], "과")} ${who[y]} 중 적어도 한 명은 처음부터 끝까지 참석해야 한다.`, `12시부터 13시까지는 점심시간이므로 회의를 할 수 없다.`, `회의실은 ${iv(room)}에 다른 팀이 사용한다.`]) + table(["직원", "참석할 수 없는 시간"], who.map((w, i) => [w, busy[i].map(iv).join(", ")])),
    ...ch, value, data: { busy, room, L, need, x, y },
    explain: p("이른 시각부터 차례로 회의실, 인원, 필수 참석자를 확인한다.") + table(["시작", "참석 가능한 사람", "판단"], tries.slice(-8).map((t) => { const s = range(t, t + L - 1), g = range(0, n - 1).filter((i) => s.every((q) => free(i, q))); return [T(t), g.map((i) => who[i]).join("") || "없음", s.some(inRoom) ? "회의실 사용 중" : g.length < need ? "인원 부족" : !g.includes(x) && !g.includes(y) ? `${who[x]}·${who[y]} 모두 불참` : "<b>가능</b>"]; })) + p(`${tries.length > 8 ? "그보다 이른 시각은 모두 불가능하다. " : ""}답은 <b>${T(value)}</b>.`),
  };
}

/** 순번제 당직: 근무할 수 없으면 미루고 밀린 사람이 먼저 선다 */
export function dutyRoster(d) {
  const q = [], out = [];
  let next = 0;
  for (const day of d.days) {
    const ok = (i) => !d.off[i].includes(day);
    let k = q.findIndex(ok);
    if (k >= 0) { out.push([day, q.splice(k, 1)[0], "밀린 사람"]); continue; }
    while (!ok(next)) { if (q.includes(next)) return null; q.push(next); next = (next + 1) % d.n; if (q.length >= d.n) return null; }
    out.push([day, next, "순번"]);
    next = (next + 1) % d.n;
  }
  return out;
}
function duty(r) {
  const n = 5, who = HAN.slice(0, n), M = r.int(3, 11), w0 = r.int(1, 5), d0 = r.int(1, 8), days = range(d0, d0 + 20).filter((d) => ![0, 6].includes((w0 + d - d0) % 7)).slice(0, 13);
  const off = who.map(() => { const s = r.int(0, 10); return r.chance(0.75) ? days.slice(s, s + r.int(1, 3)) : []; }), d = { n, days, off }, out = dutyRoster(d);
  if (!out || out.filter((x) => x[2] !== "순번").length < 2) return null;
  const k = r.int(8, 12), ans = out[k][1], plain = k % n;
  if (ans === plain) return null;
  const date = (x) => `${M}월 ${x}일(${DAYS[(w0 + x - d0) % 7]})`;
  return {
    ask: `다음 글을 근거로 판단할 때, ${date(days[k])}의 당직자는?`,
    body: p(`A과는 ${date(d0)}부터 평일마다 한 명씩 甲, 乙, 丙, 丁, 戊 순으로 돌아가며 당직을 선다. 戊 다음 순번은 다시 甲이다. 토요일과 일요일에는 당직을 서지 않으며, 그 밖의 공휴일은 없다.`) +
      ul(["순번이 된 사람이 휴가 중이면 당직을 미루고, 바로 다음 순번인 사람이 그날 당직을 선다. 그 사람도 휴가 중이면 같은 방법으로 미룬다.", "당직을 미룬 사람이 있으면, 그 사람은 휴가가 끝난 뒤 첫 평일에 순번보다 먼저 당직을 선다. 그날은 순번이 넘어가지 않는다. 미룬 사람이 여러 명이면 먼저 미룬 사람부터 하루에 한 명씩 선다."]) +
      table(["직원", "휴가"], who.map((w, i) => [w, off[i].length ? off[i].map(date).join(", ") : "없음"])),
    choices: who, answer: ans, value: who[ans], data: { ...d, k },
    explain: table(["날짜", "당직자", "비고"], out.slice(0, k + 1).map(([x, i, t]) => [date(x), who[i], t === "순번" ? "" : "미룬 당직"])) + p(`답은 <b>${who[ans]}</b>.`),
  };
}

/** 섬 여행: 배편·파고·일정 조건. 선지마다 어긴 조건이 다르다 */
function island(r) {
  const M = r.int(5, 10), d0 = r.int(3, 12), w0 = r.int(0, 6), N = 14, nights = r.int(2, 3), limit = r.pick([1.5, 2.0]), no = r.int(1, 5), act = r.pick([["등산", 2], ["스노클링", 1], ["섬 일주 투어", 2]]), actNo = r.int(0, 6);
  const wave = range(0, N - 1).map(() => r.pick([0.5, 0.8, 1.0, 1.2, 1.3, 1.4, 1.6, 1.8, 2.1, 2.5, 3.0])), w = (i) => (w0 + i) % 7;
  const fault = (s) => { const e = s + nights, f = []; if (wave[s] >= limit) f.push(0); if (wave[e] >= limit) f.push(1); if (w(s) === no) f.push(2); if (w(e) === no) f.push(3); if (w(s + act[1] - 1) === actNo) f.push(4); return f; };
  if (act[1] > nights) return null;
  const all = range(0, N - 1 - nights).map((s) => ({ s, f: fault(s) })), good = all.filter((x) => !x.f.length);
  if (!good.length || good.length > 3) return null;
  const right = r.pick(good), one = all.filter((x) => x.f.length === 1), kinds = [...new Set(one.map((x) => x.f[0]))];
  if (kinds.length < 3) return null;
  const wrong = [];
  for (const k of r.shuffle(kinds)) wrong.push(r.pick(one.filter((x) => x.f[0] === k)));
  wrong.push(...r.shuffle(all.filter((x) => x.f.length && !wrong.includes(x))));
  const opts = [right, ...wrong.slice(0, 4)].sort((a, b) => a.s - b.s);
  if (opts.length < 5) return null;
  const date = (i) => `${M}월 ${d0 + i}일(${DAYS[w(i)]})`, nm = (x) => `${date(x.s)}~${date(x.s + nights)}`, nd = ["첫째", "둘째", "셋째"][act[1] - 1];
  const why = (x) => x.f.map((k) => [`출발일 파고 ${wave[x.s].toFixed(1)} m`, `돌아오는 날 파고 ${wave[x.s + nights].toFixed(1)} m`, `출발일이 ${week(no)}이라 배가 없음`, `돌아오는 날이 ${week(no)}이라 배가 없음`, `${nd} 날이 ${week(actNo)}이라 ${act[0]} 불가`][k]).join(", ");
  return {
    ask: "다음 글을 근거로 판단할 때, 甲의 여행 기간으로 가능한 것은?",
    body: p(`甲은 배를 타고 A섬에 들어가 ${nights}박 ${nights + 1}일 동안 여행하고 마지막 날 배를 타고 돌아오려고 한다.`) + ul([`A섬을 오가는 배는 매주 ${week(no)}을 제외하고 하루에 한 번씩 왕복한다.`, `甲은 뱃멀미가 심하여 파고가 ${limit.toFixed(1)} m 이상인 날에는 배를 타지 않는다.`, `甲은 여행 ${nd} 날에 반드시 ${j(act[0], "을")} 한다. A섬에서는 ${week(actNo)}에 ${j(act[0], "을")} 할 수 없다.`, "배를 타지 않는 날의 파고는 여행에 영향을 주지 않는다."]) +
      table(["날짜", "파고(m)", "날짜", "파고(m)"], range(0, N / 2 - 1).map((i) => [date(i), wave[i].toFixed(1), date(i + N / 2), wave[i + N / 2].toFixed(1)])),
    choices: opts.map(nm), answer: opts.indexOf(right), value: nm(right), data: { d0, w0, nights, limit, no, act, actNo, wave, s: opts.map((x) => x.s) },
    explain: table(["기간", "판단"], opts.map((x) => [nm(x), x === right ? "<b>가능</b>" : `✕ ${why(x)}`])) + p("배를 타는 첫날과 마지막 날의 요일·파고만 확인하면 된다. 가운데 날의 높은 파고에 속지 않는다."),
  };
}

/* ========== 나이 ========== */
let AGES; // 甲 > 乙 > 丙인 나이 조합. 처음 쓸 때 한 번만 만든다
function ageTalk(r) {
  const W = (AGES ??= range(14, 54).flatMap((x) => range(8, x - 1).flatMap((y) => range(1, Math.min(36, y - 1)).map((z) => [x, y, z])))), s = r.pick(W), [x, y, z] = s, d = x - y, pool = [];
  if (d < 3 || d > 30) return null;
  if (y - d > 0) pool.push({ t: `내가 지금 네 나이였을 때 너는 ${y - d}살이었어.`, w: 0, ok: (w) => 2 * w[1] - w[0] === y - d });
  pool.push({ t: `네가 지금 내 나이가 되면 나는 ${x + d}살이 돼.`, w: 0, ok: (w) => 2 * w[0] - w[1] === x + d });
  if (z === d) pool.push({ t: "내가 지금 네 나이였을 때 丙이 태어났어. 그해 丙은 0살이었지.", w: 0, ok: (w) => w[2] === w[0] - w[1] });
  if (y - z > 0 && x - (y - z) > 0) pool.push({ t: `네가 지금 丙의 나이였을 때 나는 ${x - (y - z)}살이었어.`, w: 0, ok: (w) => w[0] - w[1] + w[2] === x - y + z });
  for (const k of range(1, 12)) {
    if (x + k === y + z + 2 * k) pool.push({ t: `${k}년 뒤에는 내 나이가 너와 丙의 나이를 더한 것과 같아져.`, w: 0, ok: (w) => w[0] + k === w[1] + w[2] + 2 * k });
    for (const m of [2, 3, 4]) {
      if (y - k > 0 && x - k === m * (y - k)) pool.push({ t: `${k}년 전에는 내 나이가 네 나이의 ${m}배였어.`, w: 0, ok: (w) => w[0] - k === m * (w[1] - k) && w[1] > k });
      if (x + k === m * (z + k)) pool.push({ t: `${k}년 뒤에는 내 나이가 丙 나이의 ${m}배가 돼.`, w: 0, ok: (w) => w[0] + k === m * (w[2] + k) });
      if (y + k === m * (z + k)) pool.push({ t: `${k}년 뒤에는 내 나이가 丙 나이의 ${m}배가 돼요.`, w: 1, ok: (w) => w[1] + k === m * (w[2] + k) });
    }
  }
  const S = x + y + z, k0 = r.int(1, 5);
  pool.push({ t: `${k0}년 뒤 우리 둘과 丙의 나이를 모두 더하면 ${S + 3 * k0}이 돼요.`.replace(/(\d+)이 돼요/, (_, v) => `${j(v, "이")} 돼요`), w: 1, ok: (w) => sum(w) === S });
  const clues = pickClues(r, W, pool, { min: 3, max: 4 });
  if (!clues || clues.every((c) => c.w === clues[0].w)) return null;
  const mode = r.int(0, 2), ask = ["甲의 현재 나이는?", "乙의 현재 나이는?", "丙의 현재 나이는?"][mode], value = s[mode];
  const ch = numeric(r, value, [value + 2, value - 2, value + 3, value - 4], { min: 1, step: r.pick([1, 2]), fmt: (v) => `${v}살` });
  if (!ch) return null;
  const facts = (w) => range(0, 2).filter((a) => w.every((q) => q[a] === w[0][a])).map((a) => `${HAN[a]} ${w[0][a]}살`);
  return {
    ask: `다음 &lt;대화&gt;를 근거로 판단할 때, ${ask}`,
    body: box("대 화", talk(clues.map((c) => [HAN[c.w], c.t]))) + p("※ 나이는 태어난 해에 0살이고 해가 바뀔 때마다 한 살씩 늘어나는 것으로 계산하며, 甲이 乙보다, 乙이 丙보다 나이가 많다."),
    ...ch, value, data: { clues: clues.map((c) => c.t), mode },
    explain: p(`甲 = x, 乙 = y, 丙 = z라 두고, 나이 차이는 언제나 같다는 점을 이용해 식으로 옮긴다.`) + `<ol class="steps">${clues.map((c) => `<li>${HAN[c.w]}: “${c.t}” → ${ageEq(c.t)}</li>`).join("")}</ol>` + p(`모두 만족하는 것은 甲 ${x}살, 乙 ${y}살, 丙 ${z}살이다.`),
  };
}
/** 대화 한 줄을 식으로 옮긴다 */
function ageEq(t) {
  const n = (t.match(/\d+/g) || []).map(Number);
  if (/네 나이였을 때 너는/.test(t)) return `y − (x − y) = ${n[0]}`;
  if (/내 나이가 되면/.test(t)) return `x + (x − y) = ${n[0]}`;
  if (/丙이 태어났어/.test(t)) return "x − y = z";
  if (/丙의 나이였을 때 나는/.test(t)) return `x − (y − z) = ${n[0]}`;
  if (/더한 것과 같아져/.test(t)) return `x + ${n[0]} = (y + ${n[0]}) + (z + ${n[0]})`;
  if (/년 전에는/.test(t)) return `x − ${n[0]} = ${n[1]}(y − ${n[0]})`;
  if (/모두 더하면/.test(t)) return `x + y + z + ${3 * n[0]} = ${n[1]}`;
  return `${/돼요/.test(t) ? "y" : "x"} + ${n[0]} = ${n[1]}(z + ${n[0]})`;
}

/** 만 나이와 복무 기간에 따른 지원 자격 */
export function canApply(x, d) {
  const age = d.Y - x.b[0] - (x.b[1] > d.m || (x.b[1] === d.m && x.b[2] > d.day) ? 1 : 0);
  const up = d.max + (x.serve >= 24 ? 3 : x.serve >= 12 ? 2 : x.serve > 0 ? 1 : 0);
  return { age, up, old: age >= d.min && age <= up, paper: x.cert[0] * 12 + x.cert[1] >= d.Y * 12 + d.m - d.valid * 12 && !(x.cert[0] * 12 + x.cert[1] === d.Y * 12 + d.m - d.valid * 12 && x.cert[2] < d.day) };
}
function apply(r) {
  const d = { Y: r.int(2027, 2030), m: r.int(3, 11), day: r.int(5, 25), min: r.pick([17, 18, 20]), max: r.pick([27, 28, 30, 32]), valid: r.int(2, 3) };
  const n = 5, who = HAN.slice(0, n), near = () => [r.pick([d.m - 1, d.m, d.m, d.m + 1]), r.int(1, 28)];
  const pp = who.map((w, i) => {
    const serve = r.pick([0, 0, 8, 12, 18, 21, 24, 30]), up = d.max + (serve >= 24 ? 3 : serve >= 12 ? 2 : serve > 0 ? 1 : 0);
    const t = i === 0 && r.chance(0.5) ? d.min : up + r.int(0, 1), [bm, bd] = near(), c = near();
    return { w, b: [d.Y - t, bm, bd], serve: t === d.min ? 0 : serve, cert: [d.Y - r.pick([0, 1, d.valid, d.valid]), ...c] };
  });
  if (pp.some((x) => (x.b[1] === d.m && x.b[2] === d.day) || (x.cert[1] === d.m && x.cert[2] === d.day) || x.cert[0] * 400 + x.cert[1] * 31 + x.cert[2] >= d.Y * 400 + d.m * 31 + d.day)) return null;
  const res = pp.map((x) => canApply(x, d)), ok = range(0, n - 1).filter((i) => res[i].old && res[i].paper);
  if (ok.length < 1 || ok.length > 3 || res.every((x) => x.old) || res.every((x) => x.paper) || res.filter((x) => !x.old).length > 3 || (ok.length === 3 && r.chance(0.6))) return null;
  // 복무 기간을 무시하거나 연 나이로 계산하면 답이 달라져야 한다
  const plain = range(0, n - 1).filter((i) => res[i].age <= d.max && res[i].age >= d.min && res[i].paper), year = range(0, n - 1).filter((i) => d.Y - pp[i].b[0] <= res[i].up && d.Y - pp[i].b[0] >= d.min && res[i].paper);
  const key = (l) => list(l.map((i) => who[i])), value = key(ok);
  if (key(plain) === value && key(year) === value) return null;
  const pool = [1, 2, 3, 4].flatMap((k) => combos(range(0, n - 1), k)).map(key).filter((x) => x !== value), must = [key(plain), key(year)].filter((x) => x && x !== value);
  const wrong = [...new Set([...must, ...r.shuffle(pool)])].slice(0, 4), all = [value, ...wrong].sort((a, b) => a.length - b.length || (key(range(0, 4)).indexOf(a[0]) - key(range(0, 4)).indexOf(b[0])) || (a < b ? -1 : 1));
  const date = ([y, m, e]) => `${y}. ${m}. ${e}.`, sv = (k) => (k ? `${Math.floor(k / 12) ? `${Math.floor(k / 12)}년` : ""}${k % 12 ? ` ${k % 12}개월` : ""}`.trim() : "없음");
  return {
    ask: "다음 글과 &lt;상황&gt;을 근거로 판단할 때, 지원 자격을 갖춘 사람만을 모두 고르면?",
    body: p(`△△기관은 ${date([d.Y, d.m, d.day])} 현재를 기준으로 다음 두 가지를 모두 갖춘 사람에게 지원 자격을 준다.`) + ul([`만 ${d.min}세 이상 만 ${d.max}세 이하일 것. 다만 군 복무를 마친 사람은 복무 기간이 1년 미만이면 1세, 1년 이상 2년 미만이면 2세, 2년 이상이면 3세를 상한 연령에 더한다.`, `기준일 전 ${d.valid}년 이내에 취득한 어학 성적이 있을 것. (예: 기준일이 2020. 5. 10.이고 2년 이내라면 2018. 5. 10. 이후에 취득한 성적)`, "만 나이는 기준 연도에서 태어난 연도를 빼되, 기준일까지 생일이 지나지 않았으면 1을 더 뺀다."]) +
      box("상 황", table(["지원자", "생년월일", "군 복무 기간", "어학 성적 취득일"], pp.map((x) => [x.w, date(x.b), sv(x.serve), date(x.cert)]))),
    choices: all, answer: all.indexOf(value), value, data: { d, pp },
    explain: table(["지원자", "만 나이", "상한", "어학 성적", "판단"], pp.map((x, i) => [x.w, `${res[i].age}세`, `${res[i].up}세`, res[i].paper ? "유효" : "기간 지남", res[i].old && res[i].paper ? "<b>○</b>" : `✕${res[i].old ? "" : " 나이"}${res[i].paper ? "" : " 성적"}`])) + p(`답은 <b>${value}</b>.`),
  };
}

export default { weekday: [festival, reading, fiveTimes], clock: [relay, clocks, flight], schedule: [common, duty, island], age: [ageTalk, apply] };
