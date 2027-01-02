// 수 추리: 조건에 맞는 수, 가능한 범위, 경우의 수, 무게 비교
import { HAN, ABC, j, num, list, sum, range, p, ul, ol, table, numeric, texts, bogi, perms, combos, product, pickClues, narrow } from "./kit.js";

/* ========== 조건에 맞는 수 ========== */
/** 서로 다른 다섯 수: 합·비례·차이 단서 */
function five(r) {
  const n = 5, max = r.int(9, 12), who = ABC.slice(0, n);
  const th = r.pick([
    { i: `5명(A~E)은 각자 1부터 ${max}까지의 자연수 중 하나씩을 골랐고, 고른 수는 모두 다르다.`, u: "", q: (x) => `${j(x, "이")} 고른 수는?`, of: (x) => `${j(x, "이")} 고른 수`, V: "수" },
    { i: `5개 부서(A~E)의 신입직원은 부서마다 1명 이상 ${max}명 이하이고, 그 수는 모두 다르다.`, u: "명", q: (x) => `${x}부서의 신입직원 수는?`, of: (x) => `${x}부서의 신입직원 수`, V: "신입직원 수" },
    { i: `창고의 상자 5개(A~E)에는 구슬이 상자마다 1개 이상 ${max}개 이하로 들어 있고, 구슬의 수는 모두 다르다.`, u: "개", q: (x) => `${x}상자에 들어 있는 구슬의 수는?`, of: (x) => `${x}상자의 구슬 수`, V: "구슬 수" },
  ]);
  const s = r.sample(range(1, max), n), T = sum(s), W = [];
  // 합이 T인 서로 다른 다섯 수
  (function go(a) { if (a.length === n) { if (sum(a) === T) W.push(a); return; } for (let v = 1; v <= max; v++) if (!a.includes(v)) go([...a, v]); })([]);
  const pool = [], o = th.of;
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (a !== b) {
    for (const k of [2, 3, 4]) if (s[a] === k * s[b]) pool.push({ t: `${j(o(who[a]), "은")} ${o(who[b])}의 ${k}배이다.`, ok: (w) => w[a] === k * w[b] });
    const g = s[a] - s[b];
    if (g > 1 && g < 6) pool.push({ t: `${j(o(who[a]), "은")} ${o(who[b])}보다 ${g}${th.u}${th.u ? "" : "만큼"} ${th.u ? "많다" : "크다"}.`, ok: (w) => w[a] - w[b] === g });
    for (let c = b + 1; c < n; c++) if (c !== a) {
      if (s[a] === s[b] + s[c]) pool.push({ t: `${j(o(who[a]), "은")} ${j(o(who[b]), "과")} ${o(who[c])}의 합과 같다.`, ok: (w) => w[a] === w[b] + w[c] });
      if (s[a] > s[b] + s[c]) pool.push({ t: `${j(o(who[a]), "은")} ${j(o(who[b]), "과")} ${o(who[c])}의 합보다 ${th.u ? "많다" : "크다"}.`, ok: (w) => w[a] > w[b] + w[c] });
    }
    if (a < b) for (const [c, d] of combos(range(0, n - 1).filter((x) => x !== a && x !== b), 2)) if (a < c && s[a] + s[b] === s[c] + s[d]) pool.push({ t: `${j(o(who[a]), "과")} ${o(who[b])}의 합은 ${j(o(who[c]), "과")} ${o(who[d])}의 합과 같다.`, ok: (w) => w[a] + w[b] === w[c] + w[d] });
  }
  for (let a = 0; a < n; a++) {
    if (s[a] === Math.max(...s)) pool.push({ t: `${j(o(who[a]), "이")} 가장 ${th.u ? "많다" : "크다"}.`, ok: (w) => w[a] === Math.max(...w) });
    if (s[a] === Math.min(...s)) pool.push({ t: `${j(o(who[a]), "이")} 가장 ${th.u ? "적다" : "작다"}.`, ok: (w) => w[a] === Math.min(...w) });
    pool.push({ t: `${j(o(who[a]), "은")} ${s[a] % 2 ? "홀수" : "짝수"}이다.`, ok: (w) => w[a] % 2 === s[a] % 2 });
  }
  const clues = pickClues(r, W, pool, { min: 3, max: 5 });
  if (!clues) return null;
  const k = r.int(0, n - 1), ch = numeric(r, s[k], s.filter((x) => x !== s[k]), { min: 1, max, fmt: (x) => `${x}${th.u}` });
  if (!ch) return null;
  const facts = (w) => range(0, n - 1).filter((a) => w.every((x) => x[a] === w[0][a])).map((a) => `${who[a]} = ${w[0][a]}`);
  return {
    ask: `다음 글을 근거로 판단할 때, ${th.q(who[k])}`,
    body: p(`${th.i} ${th.u ? `${th.V}를 모두 더하면 ${T}${th.u}이다.` : `고른 수를 모두 더하면 ${T}이다.`}`) + ol(clues.map((c) => c.t)),
    ...ch, value: s[k], data: { n, max, T, k, clues: clues.map((c) => c.t) },
    explain: p(`합이 ${T}이고 1~${max}에서 서로 다르다는 조건만으로는 ${num(W.length)}가지이다. 배수·차이처럼 강한 조건부터 쓴다.`) + narrow(W, clues, { facts, show: (w) => `(${w.join(", ")})`, limit: 5 }) + p(`(A, B, C, D, E) = (${s.join(", ")}). 답은 <b>${s[k]}${th.u}</b>.`),
  };
}

/** 네 자리 비밀번호 */
function password(r) {
  const W = [];
  for (let v = 0; v < 10000; v++) { const d = [Math.floor(v / 1000), Math.floor(v / 100) % 10, Math.floor(v / 10) % 10, v % 10]; if (new Set(d).size === 4) W.push(d); }
  const s = r.pick(W), pos = ["첫", "두", "세", "네"].map((x) => `${x} 번째 숫자`), T = sum(s), pool = [];
  const prime = (x) => [2, 3, 5, 7].includes(x), sq = (x) => [1, 4, 9].includes(x);
  pool.push({ t: `네 숫자의 합은 ${j(String(T), "이다")}.`, ok: (w) => sum(w) === T });
  pool.push({ t: `짝수는 ${["없다", "1개이다", "2개이다", "3개이다", "4개이다"][s.filter((x) => x % 2 === 0).length]}. (0은 짝수로 본다)`, ok: (w) => w.filter((x) => x % 2 === 0).length === s.filter((x) => x % 2 === 0).length });
  pool.push({ t: `소수(2, 3, 5, 7)는 ${["없다", "1개이다", "2개이다", "3개이다", "4개이다"][s.filter(prime).length]}.`, ok: (w) => w.filter(prime).length === s.filter(prime).length });
  const sorted = (w) => w.every((x, i) => !i || w[i - 1] < x), down = (w) => w.every((x, i) => !i || w[i - 1] > x);
  if (sorted(s)) pool.push({ t: "숫자는 앞에서부터 작은 순서로 놓여 있다.", ok: sorted });
  if (down(s)) pool.push({ t: "숫자는 앞에서부터 큰 순서로 놓여 있다.", ok: down });
  const big = Math.max(...s) - Math.min(...s);
  pool.push({ t: `가장 큰 숫자와 가장 작은 숫자의 차이는 ${j(String(big), "이다")}.`, ok: (w) => Math.max(...w) - Math.min(...w) === big });
  for (let a = 0; a < 4; a++) {
    if (sq(s[a]) && s.filter(sq).length === 1) pool.push({ t: `1, 4, 9 중 하나만 쓰였고, 그것은 ${pos[a]}이다.`, ok: (w) => w.filter(sq).length === 1 && sq(w[a]) });
    for (let b = 0; b < 4; b++) if (a !== b) {
      const g = s[a] - s[b];
      if (g > 1) pool.push({ t: `${j(pos[a], "은")} ${pos[b]}보다 ${g}만큼 크다.`, ok: (w) => w[a] - w[b] === g });
      for (const k of [2, 3, 4]) if (s[b] && s[a] === k * s[b]) pool.push({ t: `${j(pos[a], "은")} ${pos[b]}의 ${k}배이다.`, ok: (w) => w[b] && w[a] === k * w[b] });
      if (a < b) for (const c of range(0, 3).filter((x) => x !== a && x !== b)) if (s[a] + s[b] === s[c]) pool.push({ t: `${j(pos[a], "과")} ${pos[b]}의 합은 ${pos[c]}와 같다.`, ok: (w) => w[a] + w[b] === w[c] });
    }
  }
  const clues = pickClues(r, W, pool, { min: 3, max: 5 });
  if (!clues) return null;
  const mode = r.int(0, 2), get = (w) => (mode === 0 ? w[0] + w[3] : mode === 1 ? w[1] * w[2] : w[0] * 10 + w[3]), value = get(s);
  const near = r.sample(W.filter((w) => clues.filter((c) => !c.ok(w)).length === 1), 12).map(get);
  const ch = numeric(r, value, near, { min: 0, max: mode === 0 ? 17 : mode === 1 ? 72 : 98, fmt: (x) => (mode === 2 ? String(x).padStart(2, "0") : String(x)) });
  if (!ch) return null;
  const show = (w) => w.join("");
  return {
    ask: `다음 글을 근거로 판단할 때, ${["甲의 비밀번호의 첫 번째 숫자와 네 번째 숫자의 합은?", "甲의 비밀번호의 두 번째 숫자와 세 번째 숫자의 곱은?", "甲의 비밀번호의 첫 번째 숫자와 네 번째 숫자를 차례로 이어 쓴 것은?"][mode]}`,
    body: p("甲은 0부터 9까지의 숫자 중 서로 다른 4개를 사용하여 네 자리 비밀번호를 만들었다. 첫 번째 숫자는 0일 수 있다. 비밀번호에 대해 알려진 사실은 다음과 같다.") + ol(clues.map((c) => c.t)),
    ...ch, value, data: { mode, clues: clues.map((c) => c.t) },
    explain: narrow(W, clues, { facts: (w) => range(0, 3).filter((a) => w.every((x) => x[a] === w[0][a])).map((a) => `${pos[a]} ${w[0][a]}`), show, limit: 8 }) + p(`비밀번호는 <b>${show(s)}</b>.`),
  };
}

/** 사물함 격자: 가로·세로·대각선 합 */
function locker(r) {
  const nine = r.chance(0.5), P = nine ? range(1, 9) : [1, 1, 2, 2, 3, 3, 4, 4, 5];
  const g = r.shuffle(P), L = { "첫째 가로줄": [0, 1, 2], "둘째 가로줄": [3, 4, 5], "셋째 가로줄": [6, 7, 8], "첫째 세로줄": [0, 3, 6], "둘째 세로줄": [1, 4, 7], "셋째 세로줄": [2, 5, 8], "왼쪽 위에서 오른쪽 아래로 이어지는 대각선": [0, 4, 8], "오른쪽 위에서 왼쪽 아래로 이어지는 대각선": [2, 4, 6] };
  const open = r.sample(range(0, 8), 3).sort((a, b) => a - b), hid = range(0, 8).filter((i) => !open.includes(i));
  const rest = hid.map((i) => g[i]), seen = new Set(), W = [];
  for (const q of perms(rest)) { const k = q.join(); if (seen.has(k)) continue; seen.add(k); const w = [...g]; hid.forEach((i, x) => (w[i] = q[x])); W.push(w); }
  const pool = Object.entries(L).filter(([, c]) => c.filter((i) => hid.includes(i)).length >= 2).map(([n, c]) => ({ n, c, t: `${n}에 적힌 수의 합은 ${j(String(sum(c.map((i) => g[i]))), "이다")}.`, ok: (w) => sum(c.map((i) => w[i])) === sum(c.map((i) => g[i])) }));
  // 한 줄만 보고 바로 나오지 않도록 빈칸이 둘 이상인 줄만 단서로 준다
  const [a, b] = r.sample(hid, 2).sort((x, y) => x - y), get = (w) => w[a] * (nine ? 1 : 1) + w[b];
  const clues = pickClues(r, W, pool, { done: (w) => new Set(w.map(get)).size === 1 && w.length <= 2, min: 3, max: 4 });
  if (!clues) return null;
  const left = W.filter((w) => clues.every((c) => c.ok(w))), value = get(g);
  if (left.length > 1) return null;
  const ch = numeric(r, value, r.sample(W, 8).map(get), { min: nine ? 3 : 2, max: nine ? 17 : 9 });
  if (!ch) return null;
  const cell = (i) => (i === a ? "㉠" : i === b ? "㉡" : open.includes(i) ? g[i] : "");
  const grid = (f, cls = "grid") => `<table class="${cls}"><tbody>${[0, 1, 2].map((y) => `<tr>${[0, 1, 2].map((x) => `<td>${f(y * 3 + x)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  return {
    ask: "다음 글을 근거로 판단할 때, ㉠과 ㉡에 들어갈 수의 합은?",
    body: p(nine ? "그림과 같은 9개의 칸에 1부터 9까지의 자연수를 한 칸에 하나씩 모두 적었다. 그중 세 칸의 수만 보인다." : "그림과 같은 9개의 사물함에 자연수 1~5가 하나씩 적힌 이름표 9장을 붙였다. 1~4는 두 장씩, 5는 한 장이다. 그중 세 사물함의 이름표만 보인다.") + grid(cell) + ol(clues.map((c) => c.t)),
    ...ch, value, data: { P, open: open.map((i) => [i, g[i]]), a, b, clues: clues.map((c) => c.t) },
    explain: p(`남은 수는 ${list([...rest].sort((x, y) => x - y))}. 줄마다 빈칸에 들어갈 수의 합을 먼저 구한다.`, ...clues.map((c, i) => `조건 ${i + 1}: 빈칸의 합은 ${sum(c.c.map((x) => g[x]))}${c.c.some((x) => open.includes(x)) ? ` − ${sum(c.c.filter((x) => open.includes(x)).map((x) => g[x]))} = ${sum(c.c.filter((x) => hid.includes(x)).map((x) => g[x]))}` : ""}`)) + narrow(W, clues, { facts: () => [], show: (w) => `${w.slice(0, 3).join("")}/${w.slice(3, 6).join("")}/${w.slice(6).join("")}`, limit: 6 }) + grid((i) => (i === a || i === b ? `<b>${g[i]}</b>` : g[i])) + p(`㉠ + ㉡ = ${g[a]} + ${g[b]} = <b>${value}</b>`),
  };
}

/* ========== 가능한 범위 ========== */
/** 마지막 라운드가 남은 대회: 가능한 점수와 순위 */
function lastRound(r) {
  const who = HAN.slice(0, 4), pt = r.pick([[10, 7, 4, 1], [8, 5, 3, 0], [10, 6, 3, 1], [5, 3, 2, 1]]), rounds = r.int(3, 5);
  const past = range(1, rounds).map(() => r.shuffle([0, 1, 2, 3])); // past[라운드][사람]=순위
  const s = range(0, 3).map((a) => sum(past.map((x) => pt[x[a]])));
  if (new Set(s).size < 4 || Math.max(...s) - Math.min(...s) > pt[0] * 1.6) return null;
  const W = perms([0, 1, 2, 3]).map((q) => ({ q, f: q.map((x, a) => s[a] + pt[x]) }));
  const rank = (w, a) => 1 + w.f.filter((x) => x > w.f[a]).length, top = (w, a) => w.f.every((x, i) => i === a || x < w.f[a]);
  const ord = ["1위", "2위", "3위", "4위"], stm = [];
  const add = (t, f, kind, yes) => {
    const bad = W.find((w) => !f(w)), ok = !bad;
    stm.push({ kind, t, ok, why: ok ? yes() : `반례: 마지막 경기가 ${list(range(0, 3).map((k) => who[bad.q.indexOf(k)]))} 순으로 끝나면 최종 점수는 ${list(bad.f.map((x, i) => `${who[i]} ${x}`))}점이다.` });
  };
  for (let a = 0; a < 4; a++) {
    for (const k of [0, 1, 2]) {
      const sub = W.filter((w) => w.q[a] === k), all = sub.every((w) => top(w, a)), some = sub.some((w) => top(w, a));
      if (some) add(`${j(who[a], "이")} 마지막 경기에서 ${j(ord[k], "을")} 하면 단독 우승한다.`, (w) => w.q[a] !== k || top(w, a), `a${a}`, () => `${j(who[a], "은")} ${s[a] + pt[k]}점이 된다. 이때 다른 사람이 얻을 수 있는 최고 총점은 ${Math.max(...sub.flatMap((w) => w.f.filter((_, i) => i !== a)))}점이다.`);
      if (sub.some((w) => rank(w, a) === 4) || !all) add(`${j(who[a], "이")} 마지막 경기에서 ${j(ord[k], "을")} 하면 최종 순위는 ${k + 2 > 3 ? "4위가 아니다" : `${k + 2}위 이상이다`}.`, (w) => w.q[a] !== k || (k + 2 > 3 ? rank(w, a) < 4 : rank(w, a) <= k + 2), `b${a}`, () => `${j(who[a], "은")} ${s[a] + pt[k]}점이 된다. 가장 불리한 결과에서도 ${Math.max(...sub.map((w) => rank(w, a)))}위이다.`);
    }
    add(`${j(who[a], "은")} 어떤 경우에도 최종 순위가 4위가 되지 않는다.`, (w) => rank(w, a) < 4, `c${a}`, () => `${j(who[a], "이")} 마지막 경기에서 4위를 해도 ${s[a] + pt[3]}점이고, 가장 불리한 결과에서도 ${Math.max(...W.map((w) => rank(w, a)))}위이다.`);
    for (let b = 0; b < 4; b++) if (a !== b && s[a] < s[b]) if (W.some((w) => top(w, a))) for (const k of [0, 1]) add(`${j(who[a], "이")} 단독 우승하려면 ${j(who[b], "은")} 마지막 경기에서 ${ord[k + 1]} 이하여야 한다.`, (w) => !top(w, a) || w.q[b] > k, `d${a}`, () => `${j(who[a], "이")} 1위를 해도 ${s[a] + pt[0]}점이다. ${j(who[b], "이")} ${k ? "2위만 해도" : "1위이면"} ${s[b] + pt[k]}점이라 ${k ? "따라잡지 못한다" : `${j(who[a], "은")} 1위를 할 수 없어 우승하지 못한다`}.`);
  }
  const win = range(0, 3).filter((a) => W.some((w) => top(w, a))).length;
  for (const k of [2, 3, 4]) stm.push({ kind: "e", t: `단독 우승할 가능성이 있는 사람은 ${k}명이다.`, ok: win === k, why: `1위를 한다고 가정하고 나머지가 가장 불리하게 끝나는 경우를 보면 단독 우승이 가능한 사람은 ${list(range(0, 3).filter((a) => W.some((w) => top(w, a))).map((a) => who[a]))}${win ? "" : "없음"}이다.` });
  const good = stm.filter((x) => x.ok && !(x.kind[0] === "d" && /2위 이하/.test(x.t))), bad = stm.filter((x) => !x.ok);
  const q = r.pick([1, 1, 1, 2, 2, 2, 3]), pick = [...r.sample(good, q), ...r.sample(bad, 3 - q)];
  if (new Set(pick.map((x) => x.kind)).size < 3) return null;
  const b = bogi(r, pick);
  if (!b) return null;
  return {
    ask: "다음 글을 근거로 판단할 때, &lt;보기&gt;에서 옳은 것만을 모두 고르면?",
    body: p(`4명(甲~丁)이 모두 ${rounds + 1}번의 경기를 치르는 대회에 참가하였다. 경기마다 1위부터 4위까지 순위가 정해지고 동순위는 없으며, ${list(pt.map((x, i) => `${i + 1}위 ${x}점`))}을 얻는다.`, `모든 경기의 점수를 더한 총점이 높을수록 최종 순위가 높고, 총점이 같으면 같은 순위로 한다. 혼자 1위인 경우를 단독 우승이라 한다. 현재 ${rounds}번째 경기까지 끝난 결과는 다음과 같다.`) +
      table(["구분", ...range(1, rounds).map((i) => `${i}경기`)], who.map((w, a) => [w, ...past.map((x) => ord[x[a]])])) + b.body,
    choices: b.choices, answer: b.answer, value: b.value, data: { pt, past },
    explain: p(`현재 총점: ${list(who.map((w, a) => `${w} ${s[a]}점`))}. 마지막 경기의 점수 차이(${pt[0]}·${pt[1]}·${pt[2]}·${pt[3]})를 더해 본다.`) + b.explain,
  };
}

/** 서로 다른 개수로 나누기: 최대·최소 */
export function splitMax(N, k, min) { // 1등이 가질 수 있는 최대
  return N - sum(range(0, k - 2).map((i) => min + i));
}
function share(r) {
  const th = r.pick([["구슬", "개", "학생"], ["사과", "개", "주민"], ["책", "권", "직원"]]), k = r.int(5, 6), min = r.int(1, 3), rank = r.pick([1, 2, 2, 3, k]), big = r.chance(0.6);
  const N = r.int(sum(range(0, k - 1).map((i) => min + i)) + 8, sum(range(0, k - 1).map((i) => min + i)) + 30), cap = r.chance(0.5) ? Math.floor(N / 2) - r.int(2, 6) : null;
  // rank등(많은 순)이 가질 수 있는 수의 최대·최소를 전수로 구한다
  const S = [];
  (function go(a, left) {
    if (a.length === k) { if (!left) S.push(a); return; }
    const need = k - a.length, hi = a.length ? a.at(-1) - 1 : cap ?? N;
    for (let v = Math.min(hi, left); v >= min + need - 1; v--) { if (need * v - (need * (need - 1)) / 2 < left) break; go([...a, v], left - v); }
  })([], N);
  if (S.length < 10) return null;
  const vals = S.map((a) => a[rank - 1]), value = big ? Math.max(...vals) : Math.min(...vals), ex = S.find((a) => a[rank - 1] === value);
  if (!big && rank === k || big && rank === 1 && cap) return null;
  const ch = numeric(r, value, [value + 2, value - 2, Math.round(N / k), big ? Math.floor(N / rank) : Math.ceil(N / k)], { min, fmt: (x) => `${x}${th[1]}` });
  if (!ch) return null;
  const nth = rank === 1 ? "가장 많이" : rank === k ? "가장 적게" : `${["", "", "두", "세"][rank]} 번째로 많이`;
  return {
    ask: `다음 글을 근거로 판단할 때, ${nth} 받은 ${j(th[2], "이")} 받을 수 있는 ${th[0]}의 ${big ? "최대" : "최소"} ${th[1] === "권" ? "권수" : "개수"}는?`,
    body: p(`${th[0]} ${N}${j(th[1], "을")} ${th[2]} ${k}명에게 남김없이 나누어 주었다.`) + ul([`모든 ${j(th[2], "은")} 적어도 ${min}${th[1]}씩 받았다.`, `받은 ${th[0]}의 수는 ${th[2]}마다 모두 달랐다.`, ...(cap ? [`한 사람이 받은 ${j(th[0], "은")} ${cap}${j(th[1], "을")} 넘지 않았다.`] : [])]),
    ...ch, value, data: { N, k, min, cap, rank, big },
    explain: p(big ? `${nth} 받은 사람의 몫을 늘리려면 그보다 많이 받은 사람은 1${th[1]}씩만 더 많게, 적게 받은 사람은 ${min}${th[1]}부터 1${th[1]}씩만 차이 나게 줄인다.` : `${nth} 받은 사람의 몫을 줄이려면 ${rank > 1 ? "그보다 많이 받은 사람의 몫을 될 수 있는 대로 늘리고" : ""} 적게 받은 사람들은 바로 아래 수부터 1${th[1]}씩만 차이 나게 채운다.`,
      `예: ${ex.join(" + ")} = ${N}. 여기서 ${value}${j(th[1], "이")} ${big ? "가장 큰" : "가장 작은"} 값이다. ${big ? `${value + 1}${j(th[1], "이")} 되면 전체가 ${N}${j(th[1], "을")} 넘는다.` : `${value - 1}${j(th[1], "이")} 되면 ${N}${j(th[1], "을")} 다 나누어 줄 수 없다.`}`),
  };
}

/* ========== 경우의 수 ========== */
/** 5일 편성표의 가지 수 */
function menu(r) {
  const D = ["월요일", "화요일", "수요일", "목요일", "금요일"], T = r.pick([["점심 메뉴", "한식", "중식", "일식", "양식"], ["교육 과정", "법규", "회계", "전산", "어학"], ["운동 종목", "수영", "달리기", "요가", "탁구"]]), M = T.slice(1);
  const all = product(...D.map(() => [0, 1, 2, 3])), a = r.int(0, 3), others = range(0, 3).filter((x) => x !== a), [b, c, d] = r.shuffle(others), day = r.int(0, 4), day2 = r.pick(range(0, 4).filter((x) => x !== day));
  const cnt = (w, x) => w.filter((y) => y === x).length;
  const base = [{ t: `네 가지 ${T[0].split(" ")[1]} 모두 일주일에 한 번 이상 편성한다.`, ok: (w) => new Set(w).size === 4 }, { t: `같은 ${j(T[0].split(" ")[1], "을")} 이틀 연속으로 편성하지 않는다.`, ok: (w) => w.every((x, i) => !i || w[i - 1] !== x) }];
  const extra = r.sample([
    { t: `${j(M[a], "은")} ${D[day]}에 편성하지 않는다.`, ok: (w) => w[day] !== a },
    { t: `${j(M[a], "은")} 두 번 편성한다.`, ok: (w) => cnt(w, a) === 2 },
    { t: `${j(M[b], "은")} ${M[c]}보다 먼저 편성한다. 어느 하나가 두 번이면 처음 편성하는 날을 기준으로 한다.`, ok: (w) => w.indexOf(b) < w.indexOf(c) },
    { t: `${D[day2]}에는 ${M[d]} 또는 ${j(M[b], "을")} 편성한다.`, ok: (w) => w[day2] === d || w[day2] === b },
    { t: `${j(M[c], "을")} 편성한 날의 바로 다음 날에는 ${j(M[d], "을")} 편성하지 않는다.`, ok: (w) => w.every((x, i) => !i || !(w[i - 1] === c && x === d)) },
  ], r.int(2, 3));
  const rules = [...base, ...extra], W = all.filter((w) => rules.every((x) => x.ok(w))), value = W.length;
  if (value < 5 || value > 30 || extra.some((e) => all.filter((w) => rules.every((x) => x === e || x.ok(w))).length === value)) return null;
  const miss = rules.map((e) => all.filter((w) => rules.every((x) => x === e || x.ok(w))).length);
  const ch = numeric(r, value, miss.filter((x) => x < value * 3), { min: 1, step: 2, fmt: (x) => `${x}가지` });
  if (!ch) return null;
  // 두 번 나오는 항목과 그 요일별로 나누어 센다
  const by = range(0, 3).map((x) => [x, W.filter((w) => cnt(w, x) === 2)]).filter(([, l]) => l.length);
  const spots = (x, l) => { const m = new Map(); l.forEach((w) => { const k = range(0, 4).filter((i) => w[i] === x).map((i) => D[i][0]).join("·"); m.set(k, [...(m.get(k) || []), w.map((y) => M[y][0]).join("")]); }); return [...m].map(([k, v]) => `${k} ${v.length}가지(${v.join(", ")})`).join("; "); };
  return {
    ask: `다음 글을 근거로 판단할 때, 편성할 수 있는 ${T[0]} 편성표는 모두 몇 가지인가?`,
    body: p(`A기관은 월요일부터 금요일까지 하루에 하나씩 ${T[0]}(${list(M)})${j(T[0], "을").slice(T[0].length)} 편성한다. 편성 규칙은 다음과 같다.`) + ol(rules.map((x) => x.t)),
    ...ch, value, data: { M, rules: rules.map((x) => x.t) },
    explain: p("5일에 네 가지를 모두 넣으므로 하나만 두 번 들어간다. 두 번 들어가는 것을 기준으로 나누어 센다.") + `<ul class="o">${by.map(([x, l]) => `<li>${j(M[x], "이")} 두 번: ${l.length}가지 — ${spots(x, l)}</li>`).join("")}</ul>` + p(`모두 <b>${value}가지</b>. (첫 글자로 월~금 순서를 적었다.)`),
  };
}

/** 과녁 총점으로 나올 수 있는 값의 개수 */
function target(r) {
  const hi = r.int(7, 12), mid = r.int(4, hi - 2), s = [hi, mid, r.int(1, mid - 2), 0], k = r.int(3, 4), th = r.pick([["화살", "쏘아", "과녁"], ["다트", "던져", "표적"]]);
  const rule = r.int(0, 2); // 0 없음, 1 모두 같은 점수면 보너스, 2 0점이 있으면 최고점 한 발을 무효
  const plus = r.pick([3, 5]), all = [];
  (function go(a) { if (a.length === k) return all.push(a); for (const x of s) if (!a.length || x <= a.at(-1)) go([...a, x]); })([]);
  const score = (a) => sum(a) + (rule === 1 && a[0] && new Set(a).size === 1 ? plus : 0) - (rule === 2 && a.includes(0) ? a[0] : 0);
  const val = new Map();
  all.forEach((a) => val.set(score(a), [...(val.get(score(a)) || []), a]));
  const lo = r.pick([0, 0, s[0]]), value = [...val.keys()].filter((x) => x >= lo).length, dup = [...val].filter(([x, l]) => x >= lo && l.length > 1);
  if (!dup.length) return null;
  const n = all.filter((a) => score(a) >= lo).length, plain = new Set(all.map((a) => sum(a)).filter((x) => x >= lo)).size;
  const ch = numeric(r, value, [n, plain, value + dup.length, s.length ** 2], { min: 3, fmt: (x) => `${x}개` });
  if (!ch) return null;
  const text = ["", `${k}발이 모두 같은 영역에 맞으면 총점에 ${plus}점을 더한다. 다만 모두 0점 영역이면 더하지 않는다.`, `0점 영역에 맞은 ${th[0]}${th[0] === "화살" ? "이" : "가"} 하나라도 있으면 가장 높은 점수를 얻은 한 발의 점수를 총점에서 뺀다.`][rule];
  return {
    ask: `다음 글을 근거로 판단할 때, 甲이 얻을 수 있는 ${lo ? `${lo}점 이상의 ` : "서로 다른 "}총점은 모두 몇 개인가?`.replace("이상의 총점은", "이상인 서로 다른 총점은"),
    body: p(`甲은 ${th[0]} ${k}발을 ${th[1]} ${j(th[2], "을")} 맞히는 경기를 하였다. ${j(th[2], "은")} ${s.length}개 영역으로 나뉘며 한 발을 맞힐 때마다 영역에 따라 ${list(s.map((x) => `${x}점`))}을 얻는다. 총점은 ${k}발의 점수를 모두 더한 값이다.${text ? ` 다만 다음 규칙을 적용한다.` : ""}`) + (text ? ul([text]) : ""),
    ...ch, value, data: { s, k, rule, plus, lo },
    explain: p(`같은 점수가 몇 번 나왔는지만 보면 되므로 조합은 ${all.length}가지이다. 총점을 적어 겹치는 것을 지운다.`, `총점: ${list([...val.keys()].filter((x) => x >= lo).sort((a, b) => a - b))}`, `겹치는 총점: ${dup.slice(0, 5).map(([x, l]) => `${x}점(${l.slice(0, 3).map((a) => a.join("+")).join(", ")})`).join(", ")}`, `서로 다른 총점은 <b>${value}개</b>.`),
  };
}

/** 제약이 있는 팀 구성의 가지 수 */
function crew(r) {
  const n = r.int(7, 8), k = r.int(3, 4), who = [...HAN, "辛"].slice(0, n), men = r.int(3, n - 3), g = r.shuffle(range(0, n - 1).map((i) => (i < men ? "행정직" : "기술직")));
  const [a, b, c, d, e, f] = r.shuffle(range(0, n - 1)), on = (t, x) => t.includes(x), m = r.int(1, 2);
  const nm = (x) => who[x];
  const rules = [{ t: `행정직과 기술직을 각각 ${m}명 이상 선발한다.`, ok: (t) => t.filter((x) => g[x] === "행정직").length >= m && t.filter((x) => g[x] === "기술직").length >= m },
    ...r.sample([
      { t: `${j(nm(a), "과")} ${j(nm(b), "은")} 함께 선발할 수 없다.`, ok: (t) => !(on(t, a) && on(t, b)) },
      { t: `${j(nm(c), "을")} 선발하면 ${nm(d)}도 선발해야 한다.`, ok: (t) => !on(t, c) || on(t, d) },
      { t: `${j(nm(e), "과")} ${nm(f)} 중 적어도 한 명은 선발한다.`, ok: (t) => on(t, e) || on(t, f) },
      { t: `${j(nm(a), "을")} 선발하지 않으면 ${nm(f)}도 선발하지 않는다.`, ok: (t) => on(t, a) || !on(t, f) },
    ], r.int(2, 3))];
  if (m * 2 > k) return null;
  const all = combos(range(0, n - 1), k), W = all.filter((t) => rules.every((x) => x.ok(t))), value = W.length;
  const miss = rules.map((q) => all.filter((t) => rules.every((x) => x === q || x.ok(t))).length);
  if (value < 5 || value > 28 || miss.includes(value)) return null;
  const ch = numeric(r, value, miss, { min: 1, fmt: (x) => `${x}가지` });
  if (!ch) return null;
  const key = e, groups = [[`${nm(key)} 포함`, W.filter((t) => on(t, key))], [`${nm(key)} 제외`, W.filter((t) => !on(t, key))]];
  return {
    ask: `다음 글을 근거로 판단할 때, ${k}명을 선발하는 방법은 모두 몇 가지인가?`,
    body: p(`A부처는 다음 지원자 ${n}명 중 ${k}명을 태스크포스(TF) 팀원으로 선발한다.`) + table(["직렬", "지원자"], ["행정직", "기술직"].map((x) => [x, list(who.filter((_, i) => g[i] === x))])) + ol(rules.map((x) => x.t)),
    ...ch, value, data: { n, k, g, rules: rules.map((x) => x.t) },
    explain: p(`조건이 많이 걸린 사람을 기준으로 나누어 센다.`) + `<ul class="o">${groups.map(([t, l]) => `<li>${t}: ${l.length}가지${l.length ? ` — ${l.map((x) => x.map(nm).join("")).join(", ")}` : ""}</li>`).join("")}</ul>` + p(`모두 <b>${value}가지</b>.`),
  };
}

/* ========== 무게 비교 ========== */
/** 1~5 kg 다섯 상자: 저울 비교로 무게를 정한다 */
function scale(r) {
  const who = ABC.slice(0, 5), W = perms([1, 2, 3, 4, 5]), s = r.pick(W), wt = (w, l) => sum(l.map((i) => w[i])), pool = [];
  const sides = [...combos(range(0, 4), 1), ...combos(range(0, 4), 2), ...combos(range(0, 4), 3)];
  for (const a of sides) for (const b of sides) if (!a.some((x) => b.includes(x)) && a.length + b.length >= 3 && (a.length < b.length || (a.length === b.length && a[0] < b[0]))) {
    const g = Math.sign(wt(s, a) - wt(s, b)), name = (l) => l.map((i) => who[i]).join("+");
    if (g === 0) pool.push({ t: `${name(a)} = ${name(b)}`, ok: (w) => wt(w, a) === wt(w, b) });
    else pool.push({ t: g > 0 ? `${name(a)} > ${name(b)}` : `${name(a)} < ${name(b)}`, ok: (w) => Math.sign(wt(w, a) - wt(w, b)) === g });
  }
  const eq = pool.filter((x) => x.t.includes("=")), clues = pickClues(r, W, [...r.sample(eq, 1), ...pool], { min: 3, max: 4 });
  if (!clues) return null;
  const mode = r.int(0, 1), q = r.sample(range(0, 4), 2).sort((a, b) => a - b), k = r.int(0, 4);
  const value = mode ? s[q[0]] + s[q[1]] : who[s.indexOf(k + 1)];
  const ch = mode ? numeric(r, value, [], { min: 3, max: 9, fmt: (x) => `${x} kg` }) : { choices: who, answer: who.indexOf(value) };
  if (!ch) return null;
  const esc = (t) => t.replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return {
    ask: `다음 글을 근거로 판단할 때, ${mode ? `상자 ${who[q[0]]}와 ${who[q[1]]}의 무게의 합은?`.replace(`${who[q[0]]}와`, j(who[q[0]], "과")) : `무게가 ${k + 1} kg인 상자는?`}`,
    body: p("상자 5개(A~E)의 무게는 각각 1 kg, 2 kg, 3 kg, 4 kg, 5 kg 중 하나이며 모두 다르다. 양팔저울로 상자들의 무게를 비교한 결과는 다음과 같다. (‘A+B &gt; C’는 A와 B를 함께 올린 쪽이 C를 올린 쪽보다 무겁다는 뜻이다)") + ol(clues.map((c) => esc(c.t))),
    ...ch, value, data: { mode, q, k, clues: clues.map((c) => c.t) },
    explain: narrow(W, clues, { facts: (w) => range(0, 4).filter((a) => w.every((x) => x[a] === w[0][a])).map((a) => `${who[a]} ${w[0][a]} kg`), show: (w) => w.join(""), limit: 16 }) + p(`(A부터 E까지 kg 수를 차례로 적었다.) A = ${s[0]}, B = ${s[1]}, C = ${s[2]}, D = ${s[3]}, E = ${s[4]} (kg).`),
  };
}

/** 양팔저울과 추로 잴 수 있는 무게 */
function weights(r) {
  const two = r.chance(0.6), c = r.sample(range(1, 13), r.pick([3, 3, 4])).sort((a, b) => a - b);
  const M = sum(c);
  if (M < 11 || M > 26) return null;
  const can = new Map();
  for (const v of product(...c.map(() => (two ? [-1, 0, 1] : [0, 1])))) { const t = sum(v.map((x, i) => x * c[i])); if (t > 0 && !can.has(t)) can.set(t, v); }
  const lim = M, no = range(1, lim).filter((x) => !can.has(x)), mode = no.length >= 2 && r.chance(0.5) ? 1 : 0;
  const how = (t) => { const v = can.get(t), R = c.filter((_, i) => v[i] > 0), L = c.filter((_, i) => v[i] < 0); return `${t} = ${R.join(" + ")}${L.length ? ` − ${L.join(" − ")}` : ""}`; };
  let ch, value;
  if (mode) {
    value = r.pick(no);
    ch = texts(r, `${value} g`, [...can.keys()].map((x) => `${x} g`), range(1, lim).map((x) => `${x} g`));
  } else {
    value = can.size;
    ch = numeric(r, value, [new Set(product(...c.map(() => [0, 1])).map((v) => sum(v.map((x, i) => x * c[i])))).size - 1, M, two ? (3 ** c.length - 1) / 2 : 2 ** c.length, value + no.length], { min: 1, fmt: (x) => `${x}가지` });
  }
  if (!ch || !no.length) return null;
  return {
    ask: `다음 글을 근거로 판단할 때, ${mode ? "甲이 한 번에 잴 수 없는 물건의 무게는?" : "甲이 한 번에 잴 수 있는 무게는 모두 몇 가지인가?"}`,
    body: p(`甲은 양팔저울 1개와 ${list(c.map((x) => `${x} g`))}짜리 추를 1개씩 가지고 있다. 甲은 저울의 한쪽에 물건을 올리고 추를 이용하여 양쪽이 수평을 이루게 하는 방법으로 물건의 무게를 잰다. ${two ? "추는 저울의 양쪽 어디에나 올릴 수 있으며" : "추는 물건을 올리지 않은 쪽에만 올릴 수 있으며"}, 가지고 있는 추를 모두 사용하지 않아도 된다. 저울은 한 번만 사용하고, 물건의 무게는 자연수(g)이다.`),
    ...ch, value, data: { two, c, mode },
    explain: p(two ? "추를 물건과 같은 쪽에 올리면 빼는 것과 같다. 따라서 잴 수 있는 무게는 추 무게의 덧셈·뺄셈으로 만들 수 있는 양수이다." : "추를 반대쪽에만 올리므로 추 무게의 합으로만 잴 수 있다.", `잴 수 있는 무게: ${[...can.keys()].sort((a, b) => a - b).map(how).join(", ")}`, `1 g부터 ${M} g까지 중 잴 수 없는 무게: ${list(no.map((x) => `${x} g`))}`),
  };
}

/** 두 개씩 잰 열 개의 합으로 다섯 상자의 무게를 구한다 */
function pairsum(r) {
  const s = [r.int(1, 12)];
  while (s.length < 5) s.push(s.at(-1) + r.int(1, 7));
  const S = combos(s, 2).map(sum).sort((a, b) => a - b);
  if (new Set(S).size < 10) return null;
  const T = sum(S) / 4, hide = r.chance(0.5), mode = r.int(0, 2), value = mode === 0 ? s[2] : mode === 1 ? s[4] : s[1];
  const ch = numeric(r, value, [s[3], s[2], s[1], value + 2, value - 2], { min: 1, fmt: (x) => `${x} kg` });
  if (!ch) return null;
  const named = ["세 번째로 무거운", "가장 무거운", "두 번째로 가벼운"][mode];
  // 일부만 알려 줘도 풀 수 있다: 가장 가벼운 합 둘, 가장 무거운 합 둘, 전체 합
  return {
    ask: `다음 글을 근거로 판단할 때, ${named} 상자의 무게는?`,
    body: p(`무게가 서로 다른 상자 5개가 있고, 각 상자의 무게는 자연수(kg)이다. 상자를 두 개씩 짝지어 가능한 모든 경우의 무게를 재었더니 10개의 값이 모두 달랐다.`, hide ? `10개의 값을 모두 더하면 ${sum(S)} kg이었다. 가장 가벼운 값은 ${S[0]} kg, 두 번째로 가벼운 값은 ${S[1]} kg, 두 번째로 무거운 값은 ${S[8]} kg, 가장 무거운 값은 ${S[9]} kg이었다.` : `10개의 값을 가벼운 것부터 적으면 ${list(S)} (kg)이었다.`),
    ...ch, value, data: { S: hide ? [S[0], S[1], S[8], S[9], sum(S)] : S, hide, mode },
    explain: p("상자를 가벼운 순서로 a &lt; b &lt; c &lt; d &lt; e라 한다.", `한 상자는 네 번씩 재어지므로 전체 합은 ${sum(S)} ÷ 4 = ${T}.`, `가장 가벼운 값은 a + b = ${S[0]}, 가장 무거운 값은 d + e = ${S[9]} → c = ${T} − ${S[0]} − ${S[9]} = ${s[2]}.`, `두 번째로 가벼운 값은 a + c = ${S[1]} → a = ${s[0]}, b = ${s[1]}. 두 번째로 무거운 값은 c + e = ${S[8]} → e = ${s[4]}, d = ${s[3]}.`, `답은 <b>${value} kg</b>.`),
  };
}

export default { number: [five, password, locker], range: [lastRound, share], count: [menu, target, crew], weigh: [scale, weights, pairsum] };
