// 문제 생성기가 함께 쓰는 도구: 난수, 조사, 지문 조립, 선지 만들기, 경우의 수를 좁히는 해설

/* ---------- 난수 ---------- */
export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
/** 같은 문자열이면 항상 같은 순서의 난수를 낸다 */
export function createRng(seed) {
  let s = hash(seed);
  const next = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const r = {
    next,
    chance: (p) => next() < p,
    int: (a, b) => a + Math.floor(next() * (b - a + 1)),
    /** a부터 b까지 step 간격의 수 하나 */
    step: (a, b, step) => a + step * Math.floor(next() * (Math.floor((b - a) / step) + 1)),
    pick: (list) => list[Math.floor(next() * list.length)],
    shuffle: (list) => {
      const out = [...list];
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
    sample: (list, n) => r.shuffle(list).slice(0, n),
  };
  return r;
}

/* ---------- 말 ---------- */
export const HAN = ["甲", "乙", "丙", "丁", "戊", "己", "庚"];
export const ABC = ["A", "B", "C", "D", "E", "F", "G", "H"];
export const DAYS = ["일", "월", "화", "수", "목", "금", "토"];
export const CIRCLED = ["①", "②", "③", "④", "⑤"];
export const KO = ["ㄱ", "ㄴ", "ㄷ", "ㄹ"];
// 받침: 0 없음, 1 있음, 2 ㄹ
const TAIL = { 甲: 1, 乙: 2, 丙: 1, 丁: 1, 戊: 0, 己: 0, 庚: 1, L: 2, M: 1, N: 1, R: 2, 0: 1, 1: 2, 2: 0, 3: 1, 4: 0, 5: 0, 6: 1, 7: 2, 8: 2, 9: 0, "%": 0 };
function tail(word) {
  const ch = [...String(word).replace(/<[^>]*>/g, "").replace(/\([^)]*\)$/, "").replace(/[’”'"」)\s]+$/, "")].pop() || "";
  const code = ch.charCodeAt(0) - 0xac00;
  if (code >= 0 && code < 11172) return code % 28 === 0 ? 0 : code % 28 === 8 ? 2 : 1;
  return TAIL[ch] ?? 0;
}
const JOSA = { 은: ["는", "은"], 이: ["가", "이"], 을: ["를", "을"], 과: ["와", "과"], 아: ["야", "아"], 이다: ["다", "이다"], 이고: ["고", "이고"], 이라: ["라", "이라"], 이었: ["였", "이었"], 으로: ["로", "으로"] };
/** 받침에 맞는 조사를 붙인다: j("甲", "은") → 甲은 */
export function j(word, josa) {
  // 숫자 뒤의 '이다, 이고, 이라'는 받침과 관계없이 그대로 쓴다: 12이다
  const t = tail(word) || (/^이./.test(josa) && /\d$/.test(word) ? 1 : 0);
  return word + JOSA[josa][josa === "으로" ? (t === 1 ? 1 : 0) : t ? 1 : 0];
}
export const num = (n) => n.toLocaleString("en-US");
export const won = (n) => `${num(n)}원`;
export const list = (items) => items.join(", ");
export const sum = (a) => a.reduce((x, y) => x + y, 0);
export const range = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
/** 분 → "14시 30분" */
export const hm = (m) => `${Math.floor(m / 60)}시${m % 60 ? ` ${m % 60}분` : ""}`;
export const span = (m) => [Math.floor(m / 60) ? `${Math.floor(m / 60)}시간` : "", m % 60 ? `${m % 60}분` : ""].filter(Boolean).join(" ") || "0분";

/* ---------- 경우의 수 ---------- */
export function perms(a) {
  if (a.length < 2) return [a];
  return a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p]));
}
export function combos(a, k) {
  if (!k) return [[]];
  return a.flatMap((x, i) => combos(a.slice(i + 1), k - 1).map((c) => [x, ...c]));
}
export function product(...lists) {
  return lists.reduce((acc, l) => acc.flatMap((p) => l.map((x) => [...p, x])), [[]]);
}

/* ---------- 지문 ---------- */
export const p = (...lines) => lines.map((l) => `<p>${l}</p>`).join("");
export const ul = (items) => `<ul class="o">${items.map((t) => `<li>${t}</li>`).join("")}</ul>`;
/** 번호가 붙은 조건. 해설에서 '조건 1'로 부른다 */
export const ol = (items) => `<ol class="n">${items.map((t) => `<li>${t}</li>`).join("")}</ol>`;
export const table = (head, rows, caption = "") =>
  `<div class="table"><table>${caption ? `<caption>${caption}</caption>` : ""}${head ? `<thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead>` : ""}<tbody>${rows
    .map((row) => `<tr>${row.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`)).join("")}</tr>`)
    .join("")}</tbody></table></div>`;
export const box = (title, ...html) => `<section class="box"><h4>&lt;${title}&gt;</h4>${html.join("")}</section>`;
export const talk = (lines) => `<dl class="talk">${lines.map(([who, t]) => `<div><dt>${who}:</dt><dd>${t}</dd></div>`).join("")}</dl>`;

/* ---------- 선지 ---------- */
/** 숫자 선지: 함정 값(traps)을 먼저 쓰고 모자라면 step 간격으로 채운다. 정답의 자리는 고르게 섞인다 */
export function numeric(r, answer, traps = [], { fmt = num, step = 1, min = 0, max = Infinity } = {}) {
  const ok = (v) => Number.isFinite(v) && v >= min && v <= max && Math.abs(v - answer) > 1e-9;
  const pool = r.shuffle([...new Set(traps.filter(ok))]);
  const side = (n, dir) => {
    const out = pool.filter((v) => (v - answer) * dir > 0).slice(0, n);
    for (let k = 1; out.length < n && k < 60; k++) {
      const v = +(answer + dir * step * k).toFixed(6);
      if (ok(v) && !out.includes(v)) out.push(v);
    }
    return out.length === n ? out : null;
  };
  for (const below of r.shuffle([0, 1, 2, 3, 4])) {
    const lo = side(below, -1), hi = side(4 - below, 1);
    if (!lo || !hi) continue;
    const all = [...lo, answer, ...hi].sort((a, b) => a - b);
    return { choices: all.map(fmt), answer: all.indexOf(answer) };
  }
  return null;
}
/** 글자 선지: 오답 후보에서 4개를 골라 섞는다. order가 있으면 그 순서로 늘어놓는다 */
export function texts(r, answer, wrongs, order) {
  const pool = r.shuffle([...new Set(wrongs)].filter((w) => w !== answer)).slice(0, 4);
  if (pool.length < 4) return null;
  const all = r.shuffle([answer, ...pool]);
  if (order) all.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return { choices: all, answer: all.indexOf(answer) };
}
/** 두 값을 짝지은 선지: 한쪽만 맞는 보기를 섞는다 */
export function pairs(r, [a, b], as, bs, heads, fmt = (x) => x) {
  const key = (x, y) => JSON.stringify([x, y]);
  // 숫자이면 정답보다 작은 값의 개수를 고르게 정해 정답의 자리가 치우치지 않게 한다
  const some = (x, xs) => {
    const u = r.shuffle([...new Set(xs.filter((v) => v !== x))]), k = r.int(0, 2);
    const mix = typeof x === "number" ? [...u.filter((v) => v < x).slice(0, k), ...u.filter((v) => v > x).slice(0, 2 - k)] : [];
    return [x, ...[...new Set([...mix, ...u])].slice(0, 2)];
  };
  const A = some(a, as), B = some(b, bs);
  if (A.length < 2 || B.length < 2) return null;
  const all = product(A, B).filter(([x, y]) => x !== a || y !== b);
  const half = all.filter(([x, y]) => x === a || y === b), rest = all.filter(([x, y]) => x !== a && y !== b);
  const picked = [...r.sample(half, 3), ...r.shuffle(rest)].slice(0, 4);
  if (picked.length < 4) return null;
  const cmp = (x, y) => (typeof x === "number" ? x - y : String(x) < String(y) ? -1 : x === y ? 0 : 1);
  const out = [[a, b], ...picked].sort((x, y) => cmp(x[0], y[0]) || cmp(x[1], y[1]));
  return { heads, choices: out.map(([x, y]) => [fmt(x, 0), fmt(y, 1)]), answer: out.findIndex(([x, y]) => key(x, y) === key(a, b)) };
}
/** <보기> 문제: 진술 [{t, ok, why}]을 섞어 ㄱㄴㄷ을 붙이고 조합 선지를 만든다 */
export function bogi(r, stmts) {
  const s = r.shuffle(stmts), n = s.length;
  const right = range(0, n - 1).filter((i) => s[i].ok);
  if (!right.length) return null;
  const all = [1, 2, 3].flatMap((k) => combos(range(0, n - 1), k));
  const same = (x, y) => x.length === y.length && x.every((v, i) => v === y[i]);
  if (!all.some((c) => same(c, right))) return null;
  const weight = (c) => Math.abs(c.length - right.length);
  for (let tries = 0; tries < 40; tries++) {
    const others = r.shuffle(all.filter((c) => !same(c, right))).sort((a, b) => weight(a) - weight(b));
    const pool = n === 3 ? r.shuffle(others) : r.shuffle(others.slice(0, 7));
    const five = [right, ...pool.slice(0, 4)];
    // 모든 진술이 선지에 나오고, 어느 진술도 모든 선지에 나오지는 않게 한다
    if (!range(0, n - 1).every((i) => { const k = five.filter((c) => c.includes(i)).length; return k >= 1 && k <= 4; })) continue;
    five.sort((a, b) => a.length - b.length || a.join().localeCompare(b.join()));
    return {
      body: box("보 기", `<ul class="ko">${s.map((x, i) => `<li><b>${KO[i]}.</b> ${x.t}</li>`).join("")}</ul>`),
      choices: five.map((c) => c.map((i) => KO[i]).join(", ")),
      answer: five.findIndex((c) => same(c, right)),
      explain: `<ul class="ko">${s.map((x, i) => `<li><b>${KO[i]}.</b> ${x.ok ? "○" : "✕"} ${x.why}</li>`).join("")}</ul>`,
      value: right.map((i) => s[i].t),
    };
  }
  return null;
}

/* ---------- 단서로 경우를 좁히는 문제 ---------- */
/**
 * 정답 세계 sol에서 참인 단서 pool [{t, ok(world), d?}] 가운데 done(worlds)이 될 때까지 고르고, 빠져도 되는 단서는 뺀다.
 * d가 붙은 단서(답을 바로 알려 주는 것)는 direct개까지만 쓴다.
 */
export function pickClues(r, worlds, pool, { done = (w) => w.length === 1, min = 3, max = 6, direct = 1, always = [] } = {}) {
  let w = worlds.filter((x) => always.every((c) => c.ok(x)));
  let used = [], d = 0;
  for (const c of r.shuffle(pool)) {
    if (done(w)) break;
    if (c.d && d >= direct) continue;
    const next = w.filter(c.ok);
    if (next.length === w.length) continue;
    used.push(c);
    if (c.d) d++;
    w = next;
  }
  if (!done(w)) return null;
  for (const c of [...used]) {
    const rest = used.filter((x) => x !== c);
    if (done(worlds.filter((x) => always.every((a) => a.ok(x)) && rest.every((a) => a.ok(x))))) used = rest;
  }
  return used.length >= min && used.length <= max ? used : null;
}
/** 단서를 하나씩 더하며 남는 경우와 새로 정해진 사실을 적는다. facts(worlds) → 확정된 사실의 문자열 목록 */
export function narrow(worlds, clues, { facts, show, limit = 4, label = "조건" }) {
  const left = clues.map((c, i) => ({ ...c, no: i + 1 }));
  let w = worlds, known = new Set(facts(worlds));
  const steps = [];
  while (left.length) {
    // 가장 많이 좁혀 주는 단서부터 쓴다
    left.sort((a, b) => w.filter(a.ok).length - w.filter(b.ok).length || a.no - b.no);
    const group = [left.shift()];
    w = w.filter(group[0].ok);
    const now = facts(w), fresh = now.filter((f) => !known.has(f));
    now.forEach((f) => known.add(f));
    const names = group.map((c) => `${label} ${c.no}`).join("·");
    const shown = w.length <= limit && w.length > 1 ? `: ${w.map(show).join(" / ")}` : "";
    steps.push(`<li><b>${names}</b> → ${w.length === 1 ? `한 가지로 정해진다: ${show(w[0])}` : `${num(w.length)}가지가 남는다${shown}`}${fresh.length && w.length > 1 ? `. 여기서 ${list(fresh)} 확정` : ""}</li>`);
    if (w.length === 1) break;
  }
  return `<ol class="steps">${steps.join("")}</ol>`;
}
