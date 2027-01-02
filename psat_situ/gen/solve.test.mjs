// node --test psat_situ/gen/solve.test.mjs
// 생성기가 쓰는 값(data)을 보지 않고, 화면에 나오는 지문만 읽어서 답을 다시 구한 뒤 정답과 비교한다.
// COUNT=500  변형마다 확인할 문제 수
// PART=2/6   전체를 여섯으로 나눈 것 중 두 번째만 (여러 개를 동시에 돌릴 때)
import test from "node:test";
import assert from "node:assert/strict";
import { KINDS, generate } from "./index.js";

const COUNT = Number(process.env.COUNT || 60), [PART, PARTS] = (process.env.PART || "1/1").split("/").map(Number);
let turn = 0;

/* ---------- 지문 읽기 ---------- */
const strip = (h) => String(h).replace(/<br>/g, "|").replace(/<\/(p|li|dt|dd|h4|th|td|caption)>/g, " ").replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
const tables = (h) => [...h.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/g)].map((m) => [...m[1].matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => strip(c[1]))));
const items = (h, tag = "li") => [...h.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "g"))].map((m) => strip(m[1]));
const numbers = (s) => (String(s).replace(/,(?=\d{3})/g, "").match(/\d+(\.\d+)?/g) || []).map(Number);
const n1 = (s) => numbers(s)[0];
const get = (s, re) => { const m = String(s).replace(/,(?=\d{3})/g, "").match(re); assert.ok(m, `지문에서 찾지 못함: ${re}\n${s}`); return m[1]; };
const clock = (s) => { const m = s.match(/(\d+)시(?: (\d+)분)?/); return +m[1] * 60 + +(m[2] || 0); };
const dur = (s) => { const h = s.match(/(\d+)시간/), m = s.match(/(\d+)분/); return (h ? +h[1] * 60 : 0) + (m ? +m[1] : 0); };
const H = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛"], D7 = ["일", "월", "화", "수", "목", "금", "토"];
const sum = (a) => a.reduce((x, y) => x + y, 0), seq = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i), uniq = (a) => [...new Set(a)];
function* permute(a, k = a.length, cur = []) { if (cur.length === k) { yield cur; return; } for (const x of a) if (!cur.includes(x)) yield* permute(a, k, [...cur, x]); }
function* words(a, k, cur = []) { if (cur.length === k) { yield cur; return; } for (const x of a) yield* words(a, k, [...cur, x]); }
const choose = (a, k) => (k === 0 ? [[]] : a.flatMap((x, i) => choose(a.slice(i + 1), k - 1).map((c) => [x, ...c])));
const only = (l, what = "경우") => { const u = uniq(l.map((x) => JSON.stringify(x))); assert.equal(u.length, 1, `${what}가 하나가 아님: ${u.slice(0, 5)}`); return JSON.parse(u[0]); };
const picked = (q) => q.choices[q.answer];
/** 숫자 답 */
const eq = (q, v) => assert.equal(n1(picked(q)), +Number(v).toFixed(6));
/** 글자 답 */
const is = (q, v) => assert.equal(picked(q), v);
/** 선지 하나만 참인지 */
const single = (q, f) => assert.deepEqual(q.choices.map((c) => !!f(c)), q.choices.map((_, i) => i === q.answer));
/** <보기>의 진술을 하나씩 판단 */
const bogi = (q, f) => {
  const li = q.body.slice(q.body.indexOf('<ul class="ko">')).match(/<li>([\s\S]*?)<\/li>/g).map(strip);
  const yes = li.filter((t) => f(t.slice(3))).map((t) => t[0]);
  assert.equal(picked(q), yes.join(", "), li.join("\n"));
};
const maxOrMin = { max: (a) => Math.max(...a), min: (a) => Math.min(...a) };

/* ---------- 단서 문장 → 판정 함수 ---------- */
const clauses = (list, rules, ctx) => list.map((t) => { for (const [re, f] of rules) { const m = t.match(re); if (m) return f(m.slice(1), ctx, t); } throw new Error(`읽지 못한 단서: ${t}`); });
const P = "([甲乙丙丁戊己庚])";

const V = {
  fee: [
    (q) => {
      const [adm, fac] = tables(q.body), off = +get(q.body, /요금의 (\d+)%를 할인/), price = adm.slice(1).map((r) => n1(r[1]));
      const f = Object.fromEntries(fac.slice(1).map((r) => [r[0].replace(/ \(.*/, ""), { stay: r[0].includes("숙박시설"), hi: n1(r[1]), lo: n1(r[2]) }]));
      const c = items(q.body).filter((t) => /^[甲乙丙]\(/.test(t)).map((t) => {
        const month = +get(t, /(\d+)월에/), n = +get(t, /(\d+)박/), x = f[get(t, /머물며 (.+?)[을를] 1개/)], peak = month === 7 || month === 8;
        let ages = [...t.matchAll(/만 (\d+)세/g)].map((m) => +m[1]), kids = t.match(/자녀 3명\(만 ([^)]*)\)/), friend = t.match(/친구 (\d)명/);
        if (kids) { kids = numbers(kids[1]); ages = [...ages.slice(0, 2), ...kids]; }
        if (friend) ages = Array(1 + +friend[1]).fill(ages[0]);
        const cut = t.includes("장애인") || (kids && kids.filter((a) => a < 19).length >= 3);
        let total = (peak ? x.hi : x.lo) * n;
        if (cut && !peak) total -= (total * off) / 100;
        if (!x.stay && ![12, 1, 2].includes(month)) for (const a of ages) total += (a >= 19 ? price[0] : a >= 13 ? price[1] : price[2]) * (n + 1);
        return total;
      });
      assert.equal(c.length, 3);
      eq(q, q.ask.includes("차이") ? Math.max(...c) - Math.min(...c) : q.ask.includes("합은") ? sum(c) : c.sort((a, b) => a - b)[1]);
    },
    (q) => {
      const li = items(q.body), day = +get(li[0], /1일당 (\d+)원/), meal = +get(li[1], /1일당 (\d+)원/), [h, row] = tables(q.body)[0], cap = Object.fromEntries(h.map((x, i) => [x, n1(row[i])]));
      const c = li.slice(4).map((t) => {
        const where = get(t, /(서울|광역시|그 밖의 지역)/), n = +get(t, /(\d)박/), paid = numbers(get(t, /숙박비로 (?:차례로 )?(.+?)[을를] 썼고/)), fed = t.match(/식사를 (\d)끼/), fare = t.match(/운임으로 ([\d,]+)원/);
        assert.equal(paid.length, n);
        return day * (n + 1) * (t.includes("공용차량") ? 0.5 : 1) + meal * (n + 1) - (meal / 3) * (fed ? +fed[1] : 0) + Math.min(sum(paid), cap[where] * n) + (fare ? n1(fare[1]) : 0);
      });
      eq(q, q.ask.includes("합은") ? sum(c) : q.ask.includes("차이") ? Math.max(...c) - Math.min(...c) : Math.max(...c));
    },
    (q) => {
      const t = tables(q.body)[0].slice(1).map((r) => [n1(r[1]), n1(r[2])]), li = items(q.body), off = +get(li[1], /(\d+)%를 할인/), cap = +get(li[1], /월 (\d+)원/);
      const c = li.slice(2).map((s) => {
        const m = +get(s, /(\d+)월/), u = +get(s, /(\d+) kWh/), lim = m === 7 || m === 8 ? [300, 450] : [200, 400];
        let won = 0; // 1 kWh씩 더한다
        for (let i = 1; i <= u; i++) won += t[i <= lim[0] ? 0 : i <= lim[1] ? 1 : 2][1];
        won += t[u <= lim[0] ? 0 : u <= lim[1] ? 1 : 2][0];
        return s.includes("대가족") ? won - Math.min(cap, (won * off) / 100) : won;
      });
      eq(q, q.ask.includes("합은") ? sum(c) : q.ask.includes("차이") ? Math.max(...c) - Math.min(...c) : c["ABC".indexOf(get(q.ask, /([ABC])가구가/))]);
    },
  ],
  unit: [
    (q) => {
      const t = strip(q.body), U = [...t.slice(0, t.indexOf("단위로")).matchAll(/‘(.+?)’/g)].map((m) => m[1]), size = { [U[0]]: 1 };
      const rel = [...t.slice(0, t.indexOf("<상 황>")).replace(/,(?=\d{3})/g, "").matchAll(/1([가-힣]+?)[은는] (\d+)([가-힣]+?)(?:이고|이다)/g)].map((m) => [m[1], +m[2], m[3]]);
      assert.equal(rel.length, 4);
      for (let k = 0; k < 4; k++) for (const [a, n, b] of rel) if (size[b]) size[a] = n * size[b];
      const u = U.join("|"), s = t.slice(t.indexOf("<상 황>")).replace(/,(?=\d{3})/g, ""), keep = s.match(new RegExp(`A는 (\\d+)(${u})만`)), a = s.match(new RegExp(`\\(가\\)(${u})[을를] 써서 (\\d+)(${u})[이가] 남`)), b = s.match(new RegExp(`B는 (\\d+)(${u})[과와] (\\d+)(${u})[을를] 써서 \\(나\\)(${u})`));
      const A = (keep[1] * size[keep[2]] - a[2] * size[a[3]]) / size[a[1]], B = (size[U[4]] - keep[1] * size[keep[2]] - b[1] * size[b[2]] - b[3] * size[b[4]]) / size[b[5]];
      assert.deepEqual(picked(q).map(n1), [A, B]);
    },
    (q) => {
      const li = items(q.body), base = Object.fromEntries([...li[0].matchAll(/([가-힣]+) (\d+) ml/g)].map((m) => [m[1], +m[2]])), mix = {};
      li.slice(1, 5).forEach((t) => (mix[t.split(":")[0]] = sum(numbers(t.slice(t.indexOf(":") + 1)))));
      const [lo, , hi] = numbers(li[5]), want = get(q.ask, /(작은|중간|큰) 컵/);
      let k = 0;
      for (const t of li.slice(6)) { const c = +get(t, /(\d)잔$/), e = Object.keys(base).find((b) => t.includes(b)), m = Object.keys(mix).find((x) => t.includes(x)), ml = base[e] * (m ? mix[m] : 1); if ((ml < lo ? "작은" : ml < hi ? "중간" : "큰") === want) k += c; }
      eq(q, k);
    },
    (q) => {
      const D = n1(q.ask.slice(q.ask.indexOf("때,"))), c = tables(q.body)[0].slice(1).map(([, e, w]) => { const x = n1(e), L = e.includes("mpg") ? (D / 1.6 / x) * 4 : e.includes("L/100km") ? (D * x) / 100 : D / x; return Math.round(L * n1(w) * 1e6) / 1e6; });
      eq(q, Math.max(...c) - Math.min(...c));
    },
  ],
  work: [
    (q) => {
      const t = strip(q.body), L = +get(t, /는 (\d+) km인/), T = +get(t, /(\d+)분 동안 훈련/), v = [...t.matchAll(/([甲乙丙丁]) (\d+) km\/h/g)].map((m) => +m[2]), dt = 1 / 7200; // 0.5초 간격으로 따라간다
      const pos = (s, x) => { const d = (s * x) % (2 * L); return d < L ? [d, 1] : [2 * L - d, -1]; }, meet = v.map(() => 0);
      for (let i = 0; i < v.length; i++) for (let k = i + 1; k < v.length; k++) for (let x = dt; x <= T / 60 + 1e-9; x += dt) { const [a] = pos(v[i], x - dt), [b] = pos(v[k], x - dt), [a2, da] = pos(v[i], x), [b2, db] = pos(v[k], x); if ((a - b) * (a2 - b2) < 0 && da !== db) { meet[i]++; meet[k]++; } }
      assert.deepEqual(picked(q).map(n1), q.heads.map((h) => meet[H.indexOf(h)]));
    },
    (q) => {
      const t = strip(q.body), h = numbers(t.slice(t.indexOf("일할 때"), t.indexOf("걸린다"))), li = items(q.body), join = clock(get(li[1], /乙은 (.+?)에 합류/)), third = clock(get(li[1], /丙은 (.+?)에 합류/)), leave = clock(get(li[2], /甲은 (.+?)에 다른/));
      const lcm = h.reduce((a, b) => { let [x, y] = [a, b]; while (y) [x, y] = [y, x % y]; return (a * b) / x; }), need = lcm * 60;
      let w = 0, m = 540;
      for (; w < need; m++) if (m < 720 || m >= 780) w += (m < leave ? lcm / h[0] : 0) + (m >= join ? lcm / h[1] : 0) + (m >= third ? lcm / h[2] : 0);
      assert.equal(w, need);
      assert.equal(clock(picked(q)), m);
    },
  ],
  equation: [
    (q) => {
      const t = strip(q.body), a = +get(t, /(\d+)[가-힣]+ 줄이면/), b = +get(t, /보다 (\d+)일 더/), c = +get(t, /(\d+)[가-힣]+ 늘면/), e = +get(t, /보다 (\d+)일 일찍/), s = [];
      for (let n = a + 1; n <= 1200; n++) for (let d = e + 1; d <= 200; d++) if ((n - a) * (d + b) === n * d && (n + c) * (d - e) === n * d) s.push([n, d]);
      const [n, d] = only(s);
      eq(q, q.ask.includes("기간") ? d : n);
    },
    (q) => {
      const first = q.body.slice(0, q.body.indexOf("아우")), g = [...first.matchAll(/날에 (\d+)석/g)].map((m) => +m[1]), f = [...q.body.matchAll(/<i>(\d+)<\/i><i>(\d+)<\/i>/g)].map((m) => [+m[1], +m[2]]), t = strip(q.body), k = +get(t, /쌀의 (\d+)배가/), A = +get(t, /형님에게는 쌀이 (\d+)석/);
      assert.equal(g.length, f.length);
      const s = seq(1, 5000).filter((x) => { let b = x, a = A; for (let i = 0; i < g.length; i++) { const o = (b * f[i][0]) / f[i][1]; b += g[i] - o; a += o - g[i]; } return Math.abs(a - k * b) < 1e-7; });
      eq(q, only(s));
    },
    (q) => {
      const li = items(q.body).map(numbers), N = +get(strip(q.body), /직원 (\d+)명 전원/), pay = ([base, , per, cap], n) => Math.min(cap, base + per * n);
      eq(q, seq(1, N - 1).find((b) => pay(li[1], b) > pay(li[0], N - b)));
    },
  ],
  score: [
    (q) => {
      const [rule, data] = tables(q.body), pts = rule[0].slice(1).map(n1), li = items(q.body);
      const test = (band, v) => [...band.replace(/,/g, "").matchAll(/([\d.]+)[^\d]*?(이상|이하|미만|초과)/g)].every(([, x, op]) => ({ 이상: v >= x, 이하: v <= x, 미만: v < x, 초과: v > x })[op]);
      const names = rule.slice(1).map((r) => r[0]), ban = names.indexOf(get(li[0], /^(.+?) 항목/)), order = get(li[1], /경우 (.+?) 순으로/).split(", ").map((x) => names.indexOf(x));
      const row = data.slice(1).map((r) => ({ n: r[0], s: rule.slice(1).map((b, i) => { const k = b.slice(1).map((x, j) => (test(x, n1(r[i + 1])) ? j : -1)).filter((x) => x >= 0); assert.equal(k.length, 1, "점수 구간이 겹치거나 비어 있음"); return pts[k[0]]; }) }));
      const ok = row.filter((x) => x.s[ban] !== Math.min(...pts)), key = (x) => [sum(x.s), ...order.map((i) => x.s[i])], better = (a, b) => { const [u, v] = [key(a), key(b)]; for (let i = 0; i < u.length; i++) if (u[i] !== v[i]) return v[i] - u[i]; return 0; };
      ok.sort(better);
      const k = q.ask.includes("2순위") ? 1 : 0;
      assert.ok(better(ok[0], ok[1]) < 0 && better(ok[1], ok[2]) < 0);
      is(q, ok[k].n);
    },
    (q) => {
      const li = items(q.body), cut = +get(li[0], /(\d+)점 이하/), r = tables(q.body)[0].slice(1).map(([n, ...v]) => ({ n, a: v.slice(0, 3).map(Number), b: v.slice(3).map(Number) })), pass = r.filter((x) => x.a.every((v) => v > cut)).map((x) => ({ ...x, two: sum([...x.a].sort((p, q) => q - p).slice(0, 2)) })).sort((x, y) => y.two - x.two);
      assert.ok(pass.length === 3 || pass[2].two > pass[3].two);
      const f = pass.slice(0, 3).map((x) => [x.n, sum(x.a) + sum(x.b), sum(x.b)]).sort((x, y) => y[1] - x[1] || y[2] - x[2]);
      assert.ok(f[0][1] !== f[1][1] || f[0][2] !== f[1][2]);
      is(q, f[0][0]);
    },
    (q) => {
      const r = tables(q.body)[0].slice(1), li = items(q.body), m = li[0].match(/(\d+) : (\d+)/), plus = +get(li[1], /(\d+)%/), s = r.map(([n, f, a, b]) => [n, (a * m[1] + b * m[2]) * (r.filter((x) => x[1] === f).length === 1 ? 100 + plus : 100)]).sort((a, b) => b[1] - a[1]);
      assert.ok(s[0][1] > s[1][1]);
      is(q, s[0][0]);
    },
  ],
  filter: [
    (q) => {
      const li = items(q.body), rows = Object.fromEntries(tables(q.body)[0].slice(1).map(([n, rank, dept, score, lang, last]) => [n, { rank, dept, score: +score, lang, last: numbers(last) }])), must = get(li[5], /^(.+?) 직원을/), cut = +get(li[6], /(\d+)점/), [Y, M] = [+get(q.ask, /(\d+)년/), 3];
      single(q, (c) => {
        const t = c.split(", ").map((n) => rows[n]), same = (x) => t.filter((y) => y.dept === x.dept);
        return t.every((x) => x.rank !== "과장" || same(x).length > 1) && t.every((x) => x.rank !== "팀장" || same(x).filter((y) => y.rank === "팀장").length === 1) && t.some((x) => x.dept === must) && t.every((x) => x.score >= cut) && (!t.some((x) => x.lang === "하") || t.some((x) => x.lang === "상")) && t.every((x) => (x.last[0] + 1 + 2) * 12 + x.last[1] <= Y * 12 + M);
      });
    },
    (q) => {
      const t = strip(q.body), K = +get(t, /열량은 (\d+) kcal/), W = +get(t, /재료비는 (\d+)원/), Pr = +get(t, /합은 (\d+) g 이상/), T = tables(q.body)[0].slice(1).map(([n, kind, ...v]) => ({ name: n.replace(/ \d+.*/, ""), unit: n1(n.match(/ (\d+)/)[1]), kind, v: v.map(n1) }));
      single(q, (c) => { const l = c.split(", ").map((x) => { const f = T.find((y) => x.startsWith(y.name + " ")); return { f, k: n1(x) / f.unit }; }), s = [0, 1, 2].map((i) => sum(l.map(({ f, k }) => f.v[i] * k))); return s[0] <= W && s[1] <= K && s[2] >= Pr && uniq(l.map((x) => x.f.kind)).length === 3; });
    },
  ],
  best: [
    (q) => {
      const t = strip(q.body), B = +get(t, /는 (\d+)백만 원의 예산/), [h, c, e] = tables(q.body)[0], N = h.slice(1), li = items(q.body), need = li[0].match(/([A-F])/g), ban = li[1].match(/([A-F])/g), syn = li[2].match(/([A-F])/g), plus = n1(li[2]);
      let best = 0;
      (function go(i, s, cost, eff) { if (cost > B) return; if (i === N.length) { if ((!s.includes(need[0]) || s.includes(need[1])) && !(s.includes(ban[0]) && s.includes(ban[1]))) best = Math.max(best, eff + (s.includes(syn[0]) && s.includes(syn[1]) ? plus : 0)); return; } go(i + 1, s, cost, eff); go(i + 1, s + N[i], cost + +c[i + 1], eff + +e[i + 1]); })(0, "", 0, 0);
      eq(q, best);
    },
    (q) => {
      const t = strip(q.body), HH = +get(t, /최대 (\d+)시간/) * 60, r = tables(q.body)[0], tm = r[1].slice(1).map(dur), pay = r[2].slice(1).map(n1), fee = +get(t, /사용료 (\d+)원/), cut = +get(t, /(\d+)% 단축/);
      const top = (k) => { let b = 0; for (let x = 0; x < 200; x++) for (let y = 0; y < 400; y++) if ((x * tm[0] + y * tm[1]) * k <= HH * 100) b = Math.max(b, x * pay[0] + y * pay[1]); return b; };
      eq(q, Math.max(top(100), top(100 - cut) - fee));
    },
    (q) => {
      const t = strip(q.body), ex = +get(t, /1 GB당 (\d+)원/), ott = +get(t, /경우 월 (\d+)원의 추가/), free = get(t, /단, ([A-E])통신사/), use = +get(t, /사용량은 (\d+) GB/), sp = +get(t, /속도가 (\d+) Mbps 미만/);
      const c = tables(q.body)[0].slice(1).filter((r) => n1(r[2]) >= sp).map((r) => [r[0], n1(r[3]) + (r[1] === "무제한" ? 0 : Math.max(0, use - n1(r[1])) * ex) + (r[0] === free ? 0 : ott)]).sort((a, b) => a[1] - b[1]);
      assert.ok(c[0][1] < c[1][1]);
      is(q, c[0][0]);
    },
  ],
  priority: [
    (q) => {
      const [cap, pp] = tables(q.body), left = Object.fromEntries(cap[0].slice(1).map((d, i) => [d, +cap[1][i + 1]])), who = get(q.ask, /때, (.)/), at = {}, L = pp.slice(1).sort((a, b) => b[1] - a[1]);
      const put = (x, d) => { at[x[0]] = d; left[d]--; }, rest = (x) => { const o = Object.keys(left).filter((d) => left[d] > 0); put(x, x[0] === who ? only(o, "남은 부서") : o[0]); };
      if (q.body.includes("먼저 모든 신입직원을 1지망")) { for (const c of [2, 3, 4]) for (const x of L) if (!at[x[0]] && left[x[c]] > 0) put(x, x[c]); L.forEach((x) => at[x[0]] || rest(x)); } else for (const x of L) { const w = x.slice(2).find((d) => left[d] > 0); w ? put(x, w) : rest(x); }
      is(q, at[who]);
    },
    (q) => {
      const li = items(q.body), t = strip(q.body), cut = +get(li[1], /신청액의 (\d+)%/), part = li[2].includes("남은 예산을 모두"), got = {};
      let left = +get(t, /는 (\d+)백만 원의 예산/);
      const o = tables(q.body)[0].slice(1).map(([n, s, r, a]) => ({ n, s: s === "○", r: +r, a: +a })).sort((x, y) => y.s - x.s || y.r - x.r || x.a - y.a);
      o.forEach((x, i) => { const w = i < 2 ? x.a : (x.a * cut) / 100; got[x.n] = w <= left ? w : part ? left : 0; left -= got[x.n]; });
      eq(q, q.ask.includes("총액") ? sum(Object.values(got)) : got[get(q.ask, /([A-F])사업/)]);
    },
  ],
  match: [
    (q) => {
      const t = strip(q.body), W = H.slice(0, 4), D = ["월요일", "화요일", "수요일", "목요일"], T = uniq(q.choices.map((c) => c.split(" – ")[2])), all = [["예산", "인사", "홍보", "감사"], ["커피", "녹차", "홍차", "주스"], ["세종", "부산", "대전", "광주"]].find((a) => a.every((x) => t.includes(x)));
      assert.ok(T.every((x) => all.includes(x)));
      const ob = (s) => all.findIndex((x) => s.includes(x)), OB = `(.*(?:${all.join("|")}).*?)`, w = (x) => W.indexOf(x), d = (x) => D.indexOf(x), day = (m, o) => m.d[m.o.indexOf(o)];
      const c = clauses(items(q.body), [
        [/^(甲|乙|丙|丁)[은는] (.요일)에 .*않았다\.$/, ([a, k]) => (m) => m.d[w(a)] !== d(k)],
        [/^(.요일)에 .*사람은 (.+) 아니다\.$/, ([k, o]) => (m) => day(m, ob(o)) !== d(k)],
        [/^(甲|乙|丙|丁)[은는] (.+) 아니다\.$/, ([a, o]) => (m) => m.o[w(a)] !== ob(o)],
        [/^(甲|乙|丙|丁)[은는] (.+)보다 먼저/, ([a, o]) => (m) => m.d[w(a)] < day(m, ob(o))],
        [/^(甲|乙|丙|丁)[은는] (.+)의 바로 다음 날/, ([a, o]) => (m) => m.d[w(a)] - day(m, ob(o)) === 1],
        [/^(甲|乙|丙|丁)[과와] (甲|乙|丙|丁)[은는] 이틀 연속/, ([a, b]) => (m) => Math.abs(m.d[w(a)] - m.d[w(b)]) === 1],
        [/^(甲|乙|丙|丁)[과와] (甲|乙|丙|丁) 중 한 명은 (.+)$/, ([a, b, o]) => (m) => [m.o[w(a)], m.o[w(b)]].includes(ob(o))],
        [/^(甲|乙|丙|丁)[은는] (.요일)에/, ([a, k]) => (m) => m.d[w(a)] === d(k)],
        [new RegExp(`^${OB}[은는] ${OB}의 바로 다음 날`), ([o, o2]) => (m) => day(m, ob(o)) - day(m, ob(o2)) === 1],
      ]);
      const s = [];
      for (const a of permute([0, 1, 2, 3])) for (const b of permute([0, 1, 2, 3])) { const m = { d: a, o: b }; if (c.every((f) => f(m))) s.push(m); }
      const m = only(s);
      single(q, (x) => { const [a, k, o] = x.split(" – "); return m.d[w(a)] === d(k) && m.o[w(a)] === all.indexOf(o); });
    },
    (q) => {
      const t = strip(q.body), I = get(t, /재료는 (.+?)의 6가지/).split(", "), rows = tables(q.body)[0].slice(1), menu = rows.map((x) => x[1].split(", ")), sick = rows.map((x) => x[2].split(", ")), k = menu.findIndex((m) => m.includes("?")), W = [];
      assert.equal(I.length, 6);
      for (const add of choose(I.filter((i) => !menu[k].includes(i)), menu[k].filter((x) => x === "?").length)) {
        const m = menu.map((x, i) => (i === k ? [...x.filter((y) => y !== "?"), ...add] : x)), c = H.slice(0, 4).map((w) => I.filter((i) => m.every((x, d) => x.includes(i) === sick[d].includes(w))));
        for (const a of c[0]) for (const b of c[1]) for (const e of c[2]) for (const f of c[3]) W.push({ add, 甲: a, 乙: b, 丙: e, 丁: f });
      }
      assert.ok(W.length);
      const name = (s) => I.find((i) => s.startsWith(i));
      bogi(q, (s) => {
        let m;
        if ((m = s.match(/^만약 .+ 빵에 (.+?)[이가] 들어 있었다면, (.)의 알레르기 원인은 (.+?)(이?다)\.$/))) return W.filter((w) => w.add.includes(m[1])).every((w) => w[m[2]] === name(m[3]));
        if ((m = s.match(/^(.)의 알레르기 원인은 (.+?)(이?다)\.$/))) return W.every((w) => w[m[1]] === name(m[2]));
        if ((m = s.match(/재료 중에는 (.+?)[이가] 있다/))) return W.every((w) => w.add.includes(m[1]));
        throw new Error(s);
      });
    },
  ],
  liar: [
    (q) => {
      const t = strip(q.body), W = H.slice(0, 5), k = { 한: 1, 두: 2, 세: 3 }[get(t, /이들 중 (한|두|세) 명(?:만|은) 거짓/)], says = [...q.body.matchAll(/<dt>(.):<\/dt><dd>(.*?)<\/dd>/g)].map((m) => [m[1], m[2]]), th = get(q.ask, /때, (.+?)[은는]\?/), s = [];
      for (const c of W) for (let m = 0; m < 32; m++) {
        const T = Object.fromEntries(W.map((w, i) => [w, !!((m >> i) & 1)])), val = ([who, x]) => { let y; if ((y = x.match(/^(.)의 말은 (거짓|참)입니다/))) return T[y[1]] === (y[2] === "참"); if (x.startsWith("저는")) return c !== who; if ((y = x.match(/^(.)[은는] .+ 아닙니다/))) return c !== y[1]; if ((y = x.match(new RegExp(`^${th}[은는] (.)(?: 아니면 (.))?입니다`)))) return c === y[1] || c === y[2]; throw new Error(x); };
        if (sum(W.map((w) => +!T[w])) === k && says.every((x) => val(x) === T[x[0]])) s.push(c);
      }
      assert.equal(says.length, 5);
      is(q, only(s));
    },
    (q) => {
      const t = strip(q.body), X = "ABCDE", V5 = [["삼각형", "사각형", "오각형", "육각형", "원"], ["1위", "2위", "3위", "4위", "5위"], ["세종", "부산", "대전", "광주", "강릉"]].find((v) => t.includes(v[0]) && t.includes(v[4])), says = items(q.body, "dd").map((x) => x.split(", ").map((y) => y.split(" = "))), s = [];
      for (const w of permute(V5)) if (says.every((p) => p.filter(([x, v]) => w[X.indexOf(x)] === v).length === 1)) s.push(w);
      const w = only(s);
      single(q, (c) => c.split(", ").every((y) => { const [x, v] = y.split(" = "); return w[X.indexOf(x)] === v; }));
    },
  ],
  order: [
    (q) => {
      const li = items(q.body), n = q.body.includes("6명") ? 6 : 5, W = H.slice(0, n), at = (o, x) => o.indexOf(x), K = { 한: 1, 두: 2, 세: 3, 네: 4, 첫: 1, 다섯: 5, 여섯: 6 };
      const c = clauses(li, [
        [/^(.)[은는] (.)보다 먼저/, ([a, b]) => (o) => at(o, a) < at(o, b)],
        [/^(.) 바로 다음에 (.)[이가]/, ([a, b]) => (o) => at(o, b) - at(o, a) === 1],
        [/^(.)[과와] (.) 사이에 (.) 명이/, ([a, b, k]) => (o) => Math.abs(at(o, a) - at(o, b)) === K[k] + 1],
        [/^(.)[과와] (.)[은는] 연달아 .*않았다/, ([a, b]) => (o) => Math.abs(at(o, a) - at(o, b)) !== 1],
        [/^(.)[은는] 첫 번째로도 마지막으로도 .*않았다/, ([a]) => (o) => o[0] !== a && o[n - 1] !== a],
        [/^(.)[은는] (짝수|홀수) 번째로/, ([a, k]) => (o) => (at(o, a) + 1) % 2 === (k === "홀수" ? 1 : 0)],
        [/^(.)[은는] (첫|두|세|네|다섯|여섯) 번째로/, ([a, k]) => (o) => at(o, a) === K[k] - 1],
      ]), s = [];
      for (const o of permute(W)) if (c.every((f) => f(o))) s.push(o);
      is(q, only(s)[K[get(q.ask, /때, (첫|두|세|네|다섯|여섯) 번째로/)] - 1]);
    },
    (q) => {
      const W = H.slice(0, 6), g = (o, a, b) => (o.indexOf(b) - o.indexOf(a) + 6) % 6, near = (o, a, b) => [1, 5].includes(g(o, a, b));
      const c = clauses(items(q.body), [
        [/^(.)에서 시계 방향으로 바로 다음 자리에는 (.)[이가]/, ([a, b]) => (o) => g(o, a, b) === 1],
        [/^(.)에서 시계 방향으로 두 번째 자리에는 (.)[이가]/, ([a, b]) => (o) => g(o, a, b) === 2],
        [/^(.)[과와] (.)[은는] 마주 보고 앉아 있지 않다/, ([a, b]) => (o) => g(o, a, b) !== 3],
        [/^(.)[과와] (.)[은는] 마주 보고 앉아 있다/, ([a, b]) => (o) => g(o, a, b) === 3],
        [/^(.)[과와] (.)[은는] 이웃하여 앉아 있지 않다/, ([a, b]) => (o) => !near(o, a, b)],
        [/^(.)[과와] (.)[은는] 이웃하여 앉아 있다/, ([a, b]) => (o) => near(o, a, b)],
        [/^(.)[은는] (.)[과와] (.) 사이에/, ([b, a, e]) => (o) => near(o, a, b) && near(o, b, e)],
      ]), s = [];
      for (const o of permute(W)) if (o[0] === "甲" && c.every((f) => f(o))) s.push(o);
      const o = only(s), a = get(q.ask, /때, (.)/), k = q.ask.includes("마주") ? 3 : q.ask.includes("반대") ? 5 : 1;
      is(q, o[(o.indexOf(a) + k) % 6]);
    },
  ],
  talk: [
    (q) => {
      const all = tables(q.body)[0].slice(1).flatMap(([m, d]) => numbers(d).map((x) => [n1(m), x])), says = items(q.body, "dd"), cnt = (l, i, x) => l.filter((y) => y[i] === x).length;
      let s = all.filter((x) => cnt(all, 0, x[0]) > 1);
      if (says[0].includes("너도 모른다")) s = s.filter((x) => all.filter((y) => y[0] === x[0]).every((y) => cnt(all, 1, y[1]) > 1));
      const a = s;
      s = says[1].includes("이제 회의 날짜를 알겠어") ? a.filter((x) => cnt(a, 1, x[1]) === 1 && cnt(all, 1, x[1]) > 1) : a.filter((x) => cnt(a, 1, x[1]) > 1);
      const b = s, [m, d] = only(b.filter((x) => cnt(b, 0, x[0]) === 1));
      is(q, `${m}월 ${d}일`);
    },
    (q) => {
      const t = strip(q.body), n = +get(t, /1부터 (\d+)까지/), S = +get(t, /합은 (\d+)입니다/), says = items(q.body, "dd");
      let w = [];
      for (let a = 1; a <= n; a++) for (let b = 1; b <= n; b++) { const c = S - a - b; if (c >= 1 && c <= n && a !== b && b !== c && a !== c) w.push([a, b, c]); }
      const rank = (x, i) => x.filter((y) => y > x[i]).length, all = (v, f) => v.every(f), TT = [
        [/누가 가장 큰 수를 받았는지 모르/, (v) => uniq(v.map((x) => [0, 1, 2].find((i) => rank(x, i) === 0))).length > 1], [/누가 가장 작은 수를 받았는지 모르/, (v) => uniq(v.map((x) => [0, 1, 2].find((i) => rank(x, i) === 2))).length > 1],
        [/가장 크다는 것을/, (v, i) => all(v, (x) => rank(x, i) === 0)], [/가장 작다는 것을/, (v, i) => all(v, (x) => rank(x, i) === 2)], [/두 번째로 크다는/, (v, i) => all(v, (x) => rank(x, i) === 1)],
        [/가장 크지는 않다는/, (v, i) => all(v, (x) => rank(x, i) > 0)], [/가장 작지는 않다는/, (v, i) => all(v, (x) => rank(x, i) < 2)], [/수를 모두 알겠어/, (v) => v.length === 1]];
      says.forEach((s, i) => { const f = TT.find(([re]) => re.test(s))[1], now = w; w = now.filter((x) => f(now.filter((y) => y[i] === x[i]), i)); });
      const x = only(w);
      eq(q, q.ask.includes("곱") ? x[0] * x[1] : x[H.indexOf(get(q.ask, /때, (.)/))]);
    },
    (q) => {
      const t = strip(q.body), X = +get(t, /곱하면 (\d+)이고/), M = +get(t, /나는 (\d+)살 이하인/), A = [];
      for (let a = 1; a <= M; a++) for (let b = a; b <= M; b++) for (let c = b; c <= M; c++) if (a * b * c === X) A.push([a, b, c]);
      const amb = A.filter((x) => A.filter((y) => sum(y) === sum(x)).length > 1), h = [[/혼자 논다/, (x) => x[2] > x[1]], [/쌍둥이 동생이 있어서/, (x) => x[2] === x[1]], [/중에 쌍둥이가 있다/, (x) => uniq(x).length < 3], [/중에 쌍둥이는 없다/, (x) => uniq(x).length === 3], [/막내의 나이는 홀수/, (x) => x[0] % 2], [/막내의 나이는 짝수/, (x) => x[0] % 2 === 0], [/차이는 10살이 되지 않는다/, (x) => x[2] - x[0] < 10], [/차이는 10살 이상/, (x) => x[2] - x[0] >= 10]].filter(([re]) => re.test(t));
      assert.equal(h.length, 1);
      const s = only(amb.filter(h[0][1]));
      eq(q, q.ask.includes("맏이") ? s[2] : q.ask.includes("막내") ? s[0] : sum(s));
    },
  ],
  number: [
    (q) => {
      const t = strip(q.body), max = +(t.match(/1부터 (\d+)까지/) || t.match(/이상 (\d+)[명개] 이하/))[1], T = +get(t, /모두 더하면 (\d+)/), N = "ABCDE", ix = (s) => [...s.matchAll(/([A-E])(?:[이가] 고른|부서|상자)/g)].map((m) => N.indexOf(m[1]));
      const c = items(q.body).map((s) => {
        const i = ix(s); let m;
        if ((m = s.match(/의 (\d+)배이다/))) return (w) => w[i[0]] === m[1] * w[i[1]];
        if ((m = s.match(/보다 (\d+)(?:명|개|만큼) (?:많다|크다)/))) return (w) => w[i[0]] - w[i[1]] === +m[1];
        if (/합보다 (많다|크다)/.test(s)) return (w) => w[i[0]] > w[i[1]] + w[i[2]];
        if (i.length === 4) return (w) => w[i[0]] + w[i[1]] === w[i[2]] + w[i[3]];
        if (/합과 같다/.test(s)) return (w) => w[i[0]] === w[i[1]] + w[i[2]];
        if (/가장 (많다|크다)/.test(s)) return (w) => w.every((x) => x <= w[i[0]]);
        if (/가장 (적다|작다)/.test(s)) return (w) => w.every((x) => x >= w[i[0]]);
        if (/홀수|짝수/.test(s)) return (w) => w[i[0]] % 2 === (s.includes("홀수") ? 1 : 0);
        throw new Error(s);
      }), s = [];
      for (const w of permute(seq(1, max), 4)) { const e = T - sum(w); if (e >= 1 && e <= max && !w.includes(e)) { const x = [...w, e]; if (c.every((f) => f(x))) s.push(x); } }
      eq(q, only(s)[ix(q.ask)[0]]);
    },
    (q) => {
      const K = { 첫: 0, 두: 1, 세: 2, 네: 3 }, ix = (s) => [...s.matchAll(/(첫|두|세|네) 번째 숫자/g)].map((m) => K[m[1]]), cnt = (s) => (s.includes("없다") ? 0 : +s.match(/(\d)개이다/)[1]);
      const c = items(q.body).map((s) => {
        const i = ix(s); let m;
        if ((m = s.match(/네 숫자의 합은 (\d+)/))) return (w) => sum(w) === +m[1];
        if (s.startsWith("짝수는")) return (w) => w.filter((x) => x % 2 === 0).length === cnt(s);
        if (s.startsWith("소수")) return (w) => w.filter((x) => "2357".includes(x)).length === cnt(s);
        if (/작은 순서/.test(s)) return (w) => w.join() === [...w].sort((a, b) => a - b).join();
        if (/큰 순서/.test(s)) return (w) => w.join() === [...w].sort((a, b) => b - a).join();
        if ((m = s.match(/차이는 (\d)/))) return (w) => Math.max(...w) - Math.min(...w) === +m[1];
        if (s.startsWith("1, 4, 9")) return (w) => w.filter((x) => "149".includes(x)).length === 1 && "149".includes(w[i[0]]);
        if ((m = s.match(/보다 (\d)만큼 크다/))) return (w) => w[i[0]] - w[i[1]] === +m[1];
        if ((m = s.match(/의 (\d)배이다/))) return (w) => w[i[0]] === m[1] * w[i[1]] && w[i[1]] > 0;
        if (/합은 .*같다/.test(s)) return (w) => w[i[0]] + w[i[1]] === w[i[2]];
        throw new Error(s);
      }), s = [];
      for (const w of permute(seq(0, 9), 4)) if (c.every((f) => f(w))) s.push(w);
      const w = only(s);
      eq(q, q.ask.includes("합은") ? w[0] + w[3] : q.ask.includes("곱은") ? w[1] * w[2] : w[0] * 10 + w[3]);
    },
    (q) => {
      const g = tables(q.body)[0].flat(), P = q.body.includes("1부터 9까지") ? seq(1, 9) : [1, 1, 2, 2, 3, 3, 4, 4, 5], rest = [...P], L = { "첫째 가로": [0, 1, 2], "둘째 가로": [3, 4, 5], "셋째 가로": [6, 7, 8], "첫째 세로": [0, 3, 6], "둘째 세로": [1, 4, 7], "셋째 세로": [2, 5, 8], "왼쪽 위": [0, 4, 8], "오른쪽 위": [2, 4, 6] };
      g.forEach((x) => /^\d$/.test(x) && rest.splice(rest.indexOf(+x), 1));
      const c = items(q.body).map((s) => [L[Object.keys(L).find((k) => s.startsWith(k))], +get(s, /합은 (\d+)/)]), hole = g.map((x, i) => (/^\d$/.test(x) ? -1 : i)).filter((i) => i >= 0), s = [];
      for (const o of permute(rest.map((_, i) => i))) { const w = g.map(Number); hole.forEach((h, i) => (w[h] = rest[o[i]])); if (c.every(([l, v]) => sum(l.map((i) => w[i])) === v)) s.push(w[g.indexOf("㉠")] + w[g.indexOf("㉡")]); }
      eq(q, only(s));
    },
  ],
  range: [
    (q) => {
      const t = strip(q.body), pt = [...t.matchAll(/(\d)위 (\d+)점/g)].map((m) => +m[2]), W = H.slice(0, 4), s = tables(q.body)[0].slice(1).map((r) => sum(r.slice(1).map((x) => pt[n1(x) - 1]))), R = [...permute([0, 1, 2, 3])].map((o) => ({ o, f: W.map((_, a) => s[a] + pt[o[a]]) })); // o[사람]=마지막 경기 순위
      const rank = (w, a) => 1 + w.f.filter((x) => x > w.f[a]).length, solo = (w, a) => rank(w, a) === 1 && w.f.filter((x) => x === w.f[a]).length === 1, w = (x) => W.indexOf(x);
      assert.equal(pt.length, 4);
      bogi(q, (x) => {
        let m;
        if ((m = x.match(/^(.)[이가] 마지막 경기에서 (\d)위를 하면 단독 우승한다/))) return R.filter((r) => r.o[w(m[1])] === m[2] - 1).every((r) => solo(r, w(m[1])));
        if ((m = x.match(/^(.)[이가] 마지막 경기에서 (\d)위를 하면 최종 순위는 4위가 아니다/))) return R.filter((r) => r.o[w(m[1])] === m[2] - 1).every((r) => rank(r, w(m[1])) < 4);
        if ((m = x.match(/^(.)[이가] 마지막 경기에서 (\d)위를 하면 최종 순위는 (\d)위 이상이다/))) return R.filter((r) => r.o[w(m[1])] === m[2] - 1).every((r) => rank(r, w(m[1])) <= +m[3]);
        if ((m = x.match(/^(.)[은는] 어떤 경우에도 최종 순위가 4위가 되지 않는다/))) return R.every((r) => rank(r, w(m[1])) < 4);
        if ((m = x.match(/^(.)[이가] 단독 우승하려면 (.)[은는] 마지막 경기에서 (\d)위 이하여야/))) return R.filter((r) => solo(r, w(m[1]))).every((r) => r.o[w(m[2])] >= m[3] - 1);
        if ((m = x.match(/^단독 우승할 가능성이 있는 사람은 (\d)명/))) return W.filter((_, a) => R.some((r) => solo(r, a))).length === +m[1];
        throw new Error(x);
      });
    },
    (q) => {
      const t = strip(q.body), N = +get(t, /^\S+ (\d+)[개권]/), k = +get(t, /(\d+)명에게/), min = +get(t, /적어도 (\d+)[개권]씩/), cap = t.match(/(\d+)[개권][을를] 넘지/) ? +get(t, /은 (\d+)[개권][을를] 넘지|는 (\d+)[개권][을를] 넘지/) || +t.match(/(\d+)[개권][을를] 넘지/)[1] : N;
      const nth = q.ask.includes("가장 많이") ? 1 : q.ask.includes("가장 적게") ? k : q.ask.includes("두 번째") ? 2 : 3, best = q.ask.includes("최대") ? "max" : "min", ok = [];
      // v가 nth번째일 때 나머지가 채울 수 있는 합의 범위를 구한다(서로 다른 수의 합은 그 사이 값을 모두 만든다)
      for (let v = min; v <= cap; v++) { const up = nth - 1, dn = k - nth; if (v - min < dn || cap - v < up) continue; const lo = v + sum(seq(1, up).map((i) => v + i)) + sum(seq(0, dn - 1).map((i) => min + i)), hi = v + sum(seq(0, up - 1).map((i) => cap - i)) + sum(seq(1, dn).map((i) => v - i)); if (lo <= N && N <= hi) ok.push(v); }
      eq(q, maxOrMin[best](ok));
    },
  ],
  count: [
    (q) => {
      const t = strip(q.body), M = get(t, /\(([^)]*)\)/).split(", "), D = ["월요일", "화요일", "수요일", "목요일", "금요일"], nm = (s) => M.filter((m) => s.includes(m)).sort((a, b) => s.indexOf(a) - s.indexOf(b));
      const c = items(q.body).map((s) => {
        const m = nm(s), d = D.findIndex((x) => s.includes(x)), cnt = (w, x) => w.filter((y) => y === x).length;
        if (/모두 일주일에 한 번 이상/.test(s)) return (w) => M.every((x) => w.includes(x));
        if (/이틀 연속/.test(s)) return (w) => !w.some((x, i) => x === w[i + 1]);
        if (/두 번 편성한다/.test(s)) return (w) => cnt(w, m[0]) === 2;
        if (/보다 먼저/.test(s)) return (w) => w.indexOf(m[0]) < w.indexOf(m[1]);
        if (/또는/.test(s)) return (w) => m.slice(0, 2).includes(w[d]);
        if (/바로 다음 날에는/.test(s)) return (w) => !w.some((x, i) => x === m[0] && w[i + 1] === m[1]);
        if (/편성하지 않는다/.test(s)) return (w) => w[d] !== m[0];
        throw new Error(s);
      });
      let n = 0;
      for (const w of words(M, 5)) if (c.every((f) => f(w))) n++;
      eq(q, n);
    },
    (q) => {
      const t = strip(q.body), k = +get(t, /(\d)발을/), s = numbers(get(t, /따라 (.+?)[을를] 얻는다/)), r = items(q.body)[0] || "", plus = r.includes("더한다") ? +get(r, /총점에 (\d+)점을/) : 0, out = new Set(), lo = q.ask.match(/(\d+)점 이상/);
      for (const w of words(s, k)) { let v = sum(w); if (plus && uniq(w).length === 1 && w[0]) v += plus; if (r.includes("뺀다") && w.includes(0)) v -= Math.max(...w); if (!lo || v >= +lo[1]) out.add(v); }
      eq(q, out.size);
    },
    (q) => {
      const r = tables(q.body)[0].slice(1).map((x) => x[1].split(", ")), A = r.flat(), k = +get(q.ask, /때, (\d)명/), w = (s) => s.match(/[甲乙丙丁戊己庚辛]/g);
      const c = items(q.body).map((s) => {
        const x = w(s);
        if (/각각 (\d)명 이상/.test(s)) { const m = +s.match(/각각 (\d)명/)[1]; return (t) => r.every((g) => t.filter((y) => g.includes(y)).length >= m); }
        if (/함께 선발할 수 없다/.test(s)) return (t) => !(t.includes(x[0]) && t.includes(x[1]));
        if (/선발해야 한다/.test(s)) return (t) => !t.includes(x[0]) || t.includes(x[1]);
        if (/적어도 한 명/.test(s)) return (t) => t.includes(x[0]) || t.includes(x[1]);
        if (/선발하지 않으면/.test(s)) return (t) => t.includes(x[0]) || !t.includes(x[1]);
        throw new Error(s);
      });
      eq(q, choose(A, k).filter((t) => c.every((f) => f(t))).length);
    },
  ],
  weigh: [
    (q) => {
      const c = items(q.body).map((s) => { const [, a, op, b] = s.match(/^([A-E+]+) ([=<>]) ([A-E+]+)$/); return [a.split("+"), op, b.split("+")]; }), s = [];
      for (const w of permute([1, 2, 3, 4, 5])) { const v = (l) => sum(l.map((x) => w["ABCDE".indexOf(x)])); if (c.every(([a, op, b]) => (op === "=" ? v(a) === v(b) : op === "<" ? v(a) < v(b) : v(a) > v(b)))) s.push(w); }
      const w = only(s), m = q.ask.match(/상자 ([A-E])[과와] ([A-E])/);
      m ? eq(q, w["ABCDE".indexOf(m[1])] + w["ABCDE".indexOf(m[2])]) : is(q, "ABCDE"[w.indexOf(+get(q.ask, /무게가 (\d) kg/))]);
    },
    (q) => {
      const t = strip(q.body), c = numbers(get(t, /1개와 (.+?)짜리/)), two = t.includes("양쪽 어디에나"), can = new Set();
      for (const w of words(two ? [-1, 0, 1] : [0, 1], c.length)) { const v = sum(w.map((x, i) => x * c[i])); if (v > 0) can.add(v); }
      q.ask.includes("몇 가지") ? eq(q, can.size) : single(q, (x) => !can.has(n1(x)));
    },
    (q) => {
      const t = strip(q.body), full = !t.includes("모두 더하면"), L = full ? numbers(get(t, /적으면 (.+?) \(kg\)/)) : null, [T, a1, a2, b2, b1] = full ? [sum(L), L[0], L[1], L[8], L[9]] : ["더하면 (\\d+)", "가장 가벼운 값은 (\\d+)", "두 번째로 가벼운 값은 (\\d+)", "두 번째로 무거운 값은 (\\d+)", "가장 무거운 값은 (\\d+)"].map((x) => +get(t, new RegExp(x))), s = [];
      for (let a = 1; a < a1; a++) for (let c = a1 - a + 1; c < b1; c++) for (let d = c + 1; d < b1 - d; d++) { const x = [a, a1 - a, c, d, b1 - d], S = choose(x, 2).map(sum).sort((p, q) => p - q); if (x[0] < x[1] && x[1] < x[2] && sum(S) === T && uniq(S).length === 10 && S[0] === a1 && S[1] === a2 && S[8] === b2 && S[9] === b1 && (!full || S.join() === L.join())) s.push(x); }
      eq(q, only(s)[q.ask.includes("세 번째로 무거운") ? 2 : q.ask.includes("가장 무거운") ? 4 : 1]);
    },
  ],
  weekday: [
    (q) => {
      const t = strip(q.body), m = t.match(/매년 (\d+)월 (첫|두) 번째 (.)요일에 시작하여 \d+월 (\d+)일에 끝나/), M = +m[1], X = D7.indexOf(m[3]), E = +m[4], g = t.match(/(\d{4})년 (\d+)월 (\d+)일은 (.)요일/);
      assert.equal(D7[new Date(Date.UTC(+g[1], g[2] - 1, +g[3])).getUTCDay()], g[4], "기준 요일이 실제 달력과 다름");
      const len = (y) => { let k = 0; for (let d = 1; d <= 31; d++) if (new Date(Date.UTC(y, M - 1, d)).getUTCDay() === X && ++k === (m[2] === "첫" ? 1 : 2)) return E - d + 1; };
      const a = q.ask.match(/(\d{4})년부터 (\d{4})년/);
      if (a) eq(q, sum(seq(+a[1], +a[2]).map(len)));
      else { const from = +get(q.ask, /(\d{4})년 이후/), k = +get(q.ask, /처음으로 (\d+)일이/); eq(q, seq(from, from + 40).find((y) => len(y) === k)); }
    },
    (q) => {
      const t = strip(q.body), g = t.match(/甲은 (\d+)월 (\d+)일 (.)요일부터 ([\d,]+)쪽/), li = items(q.body), [a, b, c] = numbers(li[0]), N = n1(g[4]), trip = li[1].match(/(\d+)월 (\d+)일부터 (\d+)일까지/), ev = li[1].match(/세어 (\d)번째/);
      let left = N, d = +g[2], w = D7.indexOf(g[3]), n = 0;
      for (; ; d++, w = (w + 1) % 7) { let x = [0, a, b, a, b, a, c][w]; if (trip && d >= +trip[2] && d <= +trip[3]) x = 0; if (x && ++n && ev && n % ev[1] === 0) x *= 2; left -= x; if (left <= 0) break; }
      assert.deepEqual(numbers(picked(q)), [+g[1], d]);
    },
    (q) => {
      const t = strip(q.body), M = +get(t, /어느 해 (\d+)월/), c = [...t.slice(0, t.indexOf("있었다")).matchAll(/(.)요일[이가] (다섯|네) 번/g)].map((m) => [D7.indexOf(m[1]), m[2] === "다섯" ? 5 : 4]), e = t.match(/(\d+)월 (\d+)일은 (주말|평일)/), a = q.ask.match(/(\d+)월 (\d+)일/), out = [];
      for (let y = 2001; y < 2099; y++) {
        const leap = y % 4 === 0, D = (m, d) => new Date(Date.UTC(y, m - 1, d)), last = new Date(Date.UTC(y, M, 0)).getUTCDate();
        if (t.includes("윤년인") && !leap) continue;
        if (t.includes("윤년이 아닌") && leap) continue;
        if (c.every(([w, k]) => seq(1, last).filter((d) => D(M, d).getUTCDay() === w).length === k) && (!e || [0, 6].includes(D(+e[1], +e[2]).getUTCDay()) === (e[3] === "주말"))) out.push(D7[D(+a[1], +a[2]).getUTCDay()]);
      }
      is(q, `${only(out)}요일`);
    },
  ],
  clock: [
    (q) => {
      const t = strip(q.body), c = [...t.matchAll(/([甲乙丙])은 ([가-힣]+)(?:,|에서)/g)].slice(0, 3).map((m) => m[2]), gap = { 서울: 0 }, li = items(q.body);
      for (const m of li[0].matchAll(/([가-힣]+)[은는] 서울보다 (\d+)시간 (느리|빠르)/g)) gap[m[1]] = (m[3] === "느리" ? -1 : 1) * m[2];
      const need = ["甲", "乙", "丙"].map((h) => dur(li[2].slice(li[2].indexOf(h)).split(",")[0])), st = clock(li[3].match(/1일 (.+?)에/)[1]);
      let m = 1440 + st - gap[c[0]] * 60; // 서울 시각(0일 0시 기준 분)
      c.forEach((x, i) => { for (let left = need[i]; left > 0; m += 30) { const l = (((m + gap[x] * 60) % 1440) + 1440) % 1440; if (l >= 540 && l < 1080) left -= 30; } });
      const [d] = numbers(picked(q));
      assert.equal(d * 1440 + clock(picked(q).slice(picked(q).indexOf(" ") + 1)), m);
    },
    (q) => {
      const t = strip(q.body), a = +get(t, /한 시간에 (\d+)분씩 빨라/), b = +get(t, /한 시간에 (\d+)분씩 느려/), st = clock(get(t, /어느 날 (.+?)에 甲은/)), u = t.slice(t.indexOf("보니")), g = u.match(/차이는 (.+?)이었다/), s1 = u.match(/손목시계는 (.+?)[을를] 가리키고/), w1 = u.match(/벽시계는 (.+?)[을를] 가리키고/), s = [];
      for (let m = 1; m <= 1440; m++) { const A = st + (m * (60 + a)) / 60, B = st + (m * (60 - b)) / 60; if ((!g || A - B === dur(g[1])) && (!s1 || B === clock(s1[1])) && (!w1 || A === clock(w1[1]))) s.push([st + m, A, B]); }
      assert.equal(clock(picked(q)), only(s)[q.ask.includes("벽시계가") ? 1 : q.ask.includes("손목시계가") ? 2 : 0]);
    },
    (q) => {
      const t = strip(q.body), g = t.match(/시각으로 (\d+)일 (.+?)에/), z = t.match(/서울보다 (\d+)시간 (느리|빠르)다/), walk = dur(get(t, /들어가기까지 (.+?)[이가] 걸린다/)), T = (s) => n1(s) * 1440 + clock(s.slice(s.indexOf(" ") + 1)), meet = g[1] * 1440 + clock(g[2]), off = (z[2] === "느리" ? -60 : 60) * z[1];
      const ok = tables(q.body)[0].slice(1).filter((r) => T(r[1]) + dur(r[2]) + dur(r[3]) + off + walk <= meet).sort((a, b) => T(b[1]) - T(a[1]));
      is(q, ok[0][0]);
    },
  ],
  schedule: [
    (q) => {
      const t = strip(q.body), L = dur(get(t, /사이에 (.+?) 동안/)), li = items(q.body), need = +get(li[0], /(\d)명 이상/), must = li[1].match(/[甲乙丙丁戊]/g), iv = (s) => s.split(", ").map((x) => x.split("~").map(clock)), room = iv(get(li[3], /회의실은 (.+?)에 다른/)), busy = tables(q.body)[0].slice(1).map(([w, x]) => [w, iv(x)]), hit = (l, s) => l.some(([a, b]) => s < b && a < s + L);
      const ok = []; for (let s = 540; s + L <= 1080; s += 30) { if (hit([[720, 780]], s) || hit(room, s)) continue; const f = busy.filter(([, l]) => !hit(l, s)).map((x) => x[0]); if (f.length >= need && must.some((m) => f.includes(m))) ok.push(s); }
      assert.equal(clock(picked(q)), ok[0]);
    },
    (q) => {
      const g = q.ask.match(/(\d+)월 (\d+)일\((.)\)/), s = strip(q.body).match(/(\d+)월 (\d+)일\((.)\)부터 평일/), off = tables(q.body)[0].slice(1).map(([, x]) => [...x.matchAll(/월 (\d+)일/g)].map((m) => +m[1])), W = H.slice(0, 5), late = [];
      let turn = 0, who;
      for (let d = +s[2], w = D7.indexOf(s[3]); d <= +g[2]; d++, w = (w + 1) % 7) {
        if (w === 0 || w === 6) continue;
        const k = late.findIndex((i) => !off[i].includes(d));
        if (k >= 0) { who = late[k]; late.splice(k, 1); continue; }
        while (off[turn % 5].includes(d)) late.push(turn++ % 5);
        who = turn++ % 5;
      }
      is(q, W[who]);
    },
    (q) => {
      const li = items(q.body), t = strip(q.body), n = +get(t, /들어가 (\d)박/), no = get(li[0], /매주 (.)요일/), lim = +get(li[1], /파고가 ([\d.]+) m/), k = { 첫째: 0, 둘째: 1, 셋째: 2 }[get(li[2], /여행 (첫째|둘째|셋째) 날/)], bad = get(li[2], /A섬에서는 (.)요일/), T = Object.fromEntries(tables(q.body)[0].slice(1).flatMap((r) => [[n1(r[0].split("월 ")[1]), { w: r[0].match(/\((.)\)/)[1], h: +r[1] }], [n1(r[2].split("월 ")[1]), { w: r[2].match(/\((.)\)/)[1], h: +r[3] }]]));
      assert.equal(Object.keys(T).length, 14);
      single(q, (c) => { const [a, b] = [...c.matchAll(/월 (\d+)일/g)].map((m) => +m[1]); assert.equal(b - a, n); return [a, b].every((x) => T[x].h < lim && T[x].w !== no) && T[a + k].w !== bad; });
    },
  ],
  age: [
    (q) => {
      const L = [...q.body.matchAll(/<dt>(.):<\/dt><dd>(.*?)<\/dd>/g)].map((m) => [m[1] === "甲" ? 0 : 1, m[2]]);
      const c = L.map(([me, s]) => { const you = 1 - me, n = numbers(s);
        if (/내가 지금 네 나이였을 때 너는/.test(s)) return (w) => w[you] - (w[me] - w[you]) === n[0];
        if (/내 나이가 되면/.test(s)) return (w) => w[me] + (w[me] - w[you]) === n[0];
        if (/내가 지금 네 나이였을 때 丙이 태어났어/.test(s)) return (w) => w[2] - (w[me] - w[you]) === 0;
        if (/丙의 나이였을 때 나는/.test(s)) return (w) => w[me] - (w[you] - w[2]) === n[0];
        if (/더한 것과 같아져/.test(s)) return (w) => w[me] + n[0] === w[you] + w[2] + 2 * n[0];
        if (/년 전에는 내 나이가 네 나이의/.test(s)) return (w) => w[me] - n[0] === n[1] * (w[you] - n[0]);
        if (/년 뒤에는 내 나이가 丙 나이의/.test(s)) return (w) => w[me] + n[0] === n[1] * (w[2] + n[0]);
        if (/모두 더하면/.test(s)) return (w) => sum(w) + 3 * n[0] === n[1];
        throw new Error(s); }), s = [];
      for (let x = 1; x <= 110; x++) for (let y = 1; y < x; y++) for (let z = 0; z < y; z++) if (c.every((f) => f([x, y, z]))) s.push([x, y, z]);
      eq(q, only(s)[H.indexOf(get(q.ask, /때, (.)의/))]);
    },
    (q) => {
      const t = strip(q.body), D = (s) => { const [y, m, d] = numbers(s); return y * 10000 + m * 100 + d; }, now = D(t.match(/(\d{4}\. \d+\. \d+\.) 현재/)[1]), li = items(q.body), [lo, hi] = numbers(li[0]), v = +get(li[1], /전 (\d)년 이내/);
      const ok = tables(q.body)[0].slice(1).filter(([, b, s, c]) => { const age = Math.floor((now - D(b)) / 10000), y = s.match(/(\d)년/), m = s.match(/(\d+)개월/), k = (y ? y[1] * 12 : 0) + (m ? +m[1] : 0); return age >= lo && age <= hi + (k === 0 ? 0 : k < 12 ? 1 : k < 24 ? 2 : 3) && D(c) >= now - v * 10000; }).map((r) => r[0]);
      is(q, ok.join(", "));
    },
  ],
  game: [
    (q) => {
      const t = strip(q.body), up = +get(t, /이긴 사람은 (\d)칸/), dn = +get(t, /진 사람은 (\d)칸/), tie = t.includes("움직이지 않는다") ? 0 : +get(t, /모두 (\d)칸씩/), N = +get(t, /모두 (\d+)번 하였다/), a0 = t.match(/두 사람은 (\d+)번째/), A = a0 ? +a0[1] : +get(t, /甲은 (\d+)번째/), B = a0 ? A : +get(t, /乙은 (\d+)번째 칸에서/), e = t.slice(t.indexOf("그 결과")), EA = +get(e, /甲은 (\d+)번째/), EB = +get(e, /乙은 (\d+)번째/), s = [];
      for (let w = 0; w <= N; w++) for (let l = 0; w + l <= N; l++) { const d = N - w - l; if (A + w * up - l * dn + d * tie === EA && B + l * up - w * dn + d * tie === EB) s.push([w, d, l]); }
      eq(q, only(s)[q.ask.includes("甲이") ? 0 : q.ask.includes("비긴") ? 1 : 2]);
    },
    (q) => {
      const t = strip(q.body), r = t.match(/1개 이상 (\d)개 이하로/), T = r ? seq(1, +r[1]) : numbers(get(t, /차례에는 (.+?)를 가져가야/)), mis = t.includes("가져가는 사람이 진다"), memo = new Map(), win = (n) => { if (n === 0) return mis; if (!memo.has(n)) memo.set(n, T.some((k) => k <= n && !win(n - k))); return memo.get(n); };
      q.ask.includes("처음에 가져가야") ? single(q, (c) => T.includes(n1(c)) && !win(+get(t, /(\d+)개를 놓고/) - n1(c))) : single(q, (c) => !win(n1(c)));
    },
    (q) => {
      const t = strip(q.body), n = +get(t, /까지 (\d+)개의 칸/), E = {}, pos = [0, 0], rest = [0, 0];
      for (const s of items(q.body).slice(0, 3)) { const k = +get(s, /(\d+)번 칸/), m = s.match(/(\d)칸 (앞|뒤)/); E[k] = m ? (m[2] === "앞" ? 1 : -1) * m[1] : "쉼"; }
      tables(q.body)[0][2].slice(1).forEach((x, i) => { const a = i % 2; if (rest[a]) { rest[a] = 0; return; } let p = (pos[a] + +x) % n; if (E[p] === "쉼") rest[a] = 1; else if (E[p]) p = (p + E[p] + n) % n; if (p !== 0 && pos[1 - a] === p) pos[1 - a] = 0; pos[a] = p; });
      assert.deepEqual(picked(q).map(n1), pos);
    },
  ],
  league: [
    (q) => {
      const t = strip(q.body), W = +get(t, /이기면 승점 (\d)점/), Dr = +get(t, /비기면 (\d)점/), T = "ABCD", G = choose([0, 1, 2, 3], 2), goal = tables(q.body)[0][1].slice(1).map(Number), s = [], res = (w, a, b) => { const i = G.findIndex((g) => g.includes(a) && g.includes(b)); return w[i] === 0 ? 0 : (w[i] === 1) === (G[i][0] === a) ? 1 : -1; };
      const say = (x) => { let m; if ((m = x.match(/^(.)[과와] (.)[은는] 비겼다/))) return (w) => res(w, T.indexOf(m[1]), T.indexOf(m[2])) === 0; if ((m = x.match(/^(.)[은는] (.)에 이겼다/))) return (w) => res(w, T.indexOf(m[1]), T.indexOf(m[2])) === 1; const a = T.indexOf(x[0]), o = [0, 1, 2, 3].filter((b) => b !== a); if (/한 경기도 지지/.test(x)) return (w) => o.every((b) => res(w, a, b) >= 0); if (/적어도 한 경기를 졌다/.test(x)) return (w) => o.some((b) => res(w, a, b) < 0); if (/한 경기도 이기지/.test(x)) return (w) => o.every((b) => res(w, a, b) <= 0); if ((m = x.match(/무승부로 끝난 경기는 (\d)/))) return (w) => w.filter((v) => v === 0).length === +m[1]; throw new Error(x); };
      const c = items(q.body).map(say);
      for (const w of words([0, 1, 2], 6)) { const p = [0, 0, 0, 0]; w.forEach((v, i) => { if (!v) G[i].forEach((a) => (p[a] += Dr)); else p[G[i][v - 1]] += W; }); if (p.join() === goal.join() && c.every((f) => f(w))) s.push(w); }
      const w = only(s);
      single(q, (x) => say(x)(w));
    },
    (q) => {
      const T = "ABCD", done = tables(q.body)[0].slice(1).map(([g, r]) => [T.indexOf(g[0]), T.indexOf(g.at(-1)), r]), left = get(strip(q.body), /남은 경기: (.+?) </).split(", ").map((g) => [T.indexOf(g[0]), T.indexOf(g.at(-1))]), base = [0, 0, 0, 0], add = (p, a, b, v) => { if (v === 1) { p[a]++; p[b]++; } else p[v ? b : a] += 3; };
      assert.equal(done.length + left.length, 6);
      done.forEach(([a, b, r]) => add(base, a, b, r === "무승부" ? 1 : r[0] === T[a] ? 0 : 2));
      const R = [...words([0, 1, 2], left.length)].map((w) => { const p = [...base]; w.forEach((v, i) => add(p, ...left[i], v)); return { w, p, r: (a, b) => { const i = left.findIndex((g) => g.includes(a) && g.includes(b)); return w[i] === 1 ? 0 : (w[i] === 0) === (left[i][0] === a) ? 1 : -1; } }; }), rank = (x, a) => 1 + x.p.filter((v) => v > x.p[a]).length, tie = (x, a) => x.p.filter((v) => v === x.p[a]).length > 1;
      bogi(q, (s) => {
        let m;
        if ((m = s.match(/^(.)[이가] (.)에 이기면 .*단독 1위 또는 단독 2위/))) { const [a, b] = [T.indexOf(m[1]), T.indexOf(m[2])]; return R.filter((x) => x.r(a, b) === 1).every((x) => rank(x, a) <= 2 && !tie(x, a)); }
        if ((m = s.match(/^(.)[이가] (.)[과와] 비기면 3위 이하로 떨어지는 경우는 없다/))) { const [a, b] = [T.indexOf(m[1]), T.indexOf(m[2])]; return R.filter((x) => x.r(a, b) === 0).every((x) => rank(x, a) <= 2); }
        if ((m = s.match(/^(.)[이가] (.)에 지면 1위가 될 수 없다/))) { const [a, b] = [T.indexOf(m[1]), T.indexOf(m[2])]; return R.filter((x) => x.r(a, b) === -1).every((x) => rank(x, a) > 1); }
        if ((m = s.match(/^(.)[은는] .*단독 1위를 할 수 없다/))) { const a = T.indexOf(m[1]); return !R.some((x) => rank(x, a) === 1 && !tie(x, a)); }
        if ((m = s.match(/같은 팀이 (\d)팀( 이상)? 나올 수/))) return R.some((x) => x.p.some((v) => { const k = x.p.filter((y) => y === v).length; return m[2] ? k >= +m[1] : k === +m[1]; }));
        throw new Error(s);
      });
    },
  ],
  vote: [
    (q) => {
      const t = strip(q.body), N = +get(t, /의원은 모두 (\d+)명/), fr = (s) => (s.includes("절반") ? [1, 2] : numbers(s).reverse()), li = items(q.body), A = fr(li[0]), Y = fr(li[1]), over = li[1].includes("절반을 넘으면"), ok = (a, y) => a * A[1] < N * A[0] && (over ? y * Y[1] > (N - a) * Y[0] : y * Y[1] >= (N - a) * Y[0]), all = (f) => { for (let a = 0; a <= N; a++) for (let y = 0; y <= N - a; y++) if (!f(a, y, N - a - y)) return false; return true; };
      bogi(q, (s) => {
        const [x, y] = numbers(s);
        if (/기권하더라도/.test(s)) return ok(x, y);
        if (/찬성하면 .*관계없이 안건은 가결/.test(s)) return all((a, v) => v !== x || ok(a, v));
        if (/반대하면 .*관계없이 안건은 부결/.test(s)) return all((a, v, b) => b !== x || !ok(a, v));
        if (/적어도/.test(s)) return all((a, v) => !ok(a, v) || v >= x);
        throw new Error(s);
      });
    },
    (q) => {
      const T = tables(q.body)[0], g = T[0].slice(1).map((k, i) => [n1(k), T.slice(1).map((r) => r[i + 1])]), C = ["A", "B", "C", "D"], cnt = (l) => Object.fromEntries(l.map((c) => [c, sum(g.map(([k, o]) => (o.find((x) => l.includes(x)) === c ? k : 0)))])), best = (o) => { const m = Math.max(...Object.values(o)); return only(Object.keys(o).filter((k) => o[k] === m)); };
      const out = items(q.body).map((s) => {
        if (/가장 적은 안을 하나 떨어뜨리고/.test(s)) { let l = C; while (l.length > 1) { const c = cnt(l), m = Math.min(...Object.values(c)); l = l.filter((x) => x !== only(l.filter((y) => c[y] === m))); } return l[0]; }
        if (/두 안만 남긴/.test(s)) { const c = cnt(C), o = [...C].sort((a, b) => c[b] - c[a]); assert.ok(c[o[1]] > c[o[2]]); return best(cnt(o.slice(0, 2))); }
        if (/점을 주어/.test(s)) { const p = [...s.matchAll(/순위 (\d)점/g)].map((m) => +m[1]); return best(Object.fromEntries(C.map((c) => [c, sum(g.map(([k, o]) => k * p[o.indexOf(c)]))]))); }
        return best(cnt(C));
      });
      assert.deepEqual(picked(q), out);
    },
  ],
  code: [
    (q) => {
      const st = items(q.body).map((s) => {
        let m;
        if ((m = s.match(/숫자에 (\d)[을를] 더한다/))) return (d) => d.map((x) => (x + +m[1]) % 10);
        if (/자리의 순서/.test(s)) return (d) => d.map((x, i) => (x + i + 1) % 10);
        if (/거꾸로/.test(s)) return (d) => d.map((_, i) => d[3 - i]);
        if ((m = s.match(/왼쪽에서 (\d)번째 숫자와 (\d)번째/))) return (d) => { const e = [...d]; [e[m[1] - 1], e[m[2] - 1]] = [d[m[2] - 1], d[m[1] - 1]]; return e; };
        if (/맨 앞의 숫자를 맨 뒤로/.test(s)) return (d) => [d[1], d[2], d[3], d[0]];
        if (/9에서 뺀/.test(s)) return (d) => d.map((x) => 9 - x);
        throw new Error(s);
      }), enc = (x) => st.reduce((d, f) => f(d), [...x].map(Number)).join(""), t = strip(q.body), ex = t.match(/비밀번호가 (\d{4})이라면 수첩에는 (\d{4})이라고/);
      assert.equal(enc(ex[1]), ex[2]);
      single(q, (c) => enc(c) === get(t, /지금 수첩에는 (\d{4})/));
    },
    (q) => {
      const t = strip(q.body), li = items(q.body), n = +get(t, /숫자 (\d)자리와/), w = numbers(get(li[0], /차례로 (.+?)[을를] 곱하여/)), m = +get(li[1], /합을 (\d+)[으로]/), sub = li[2].includes("뺀 수를"), chk = (d) => { const v = sum(d.map((x, i) => x * w[i])) % m; return sub ? (v ? m - v : 0) : v; }, ex = t.match(/자리가 (\d+)이면 .* 검증번호는 (\d+)이다/), code = t.match(/도서번호 ([\d㉠㉡]+)-(\d+)에서/);
      assert.equal(w.length, n);
      assert.equal(chk([...ex[1]].map(Number)), +ex[2]);
      const c = li.slice(3).map((s) => { let y; if ((y = s.match(/합은 (\d+)/))) return (a, b) => a + b === +y[1]; if ((y = s.match(/^([㉠㉡])은 .보다 (\d)만큼 크다/))) return (a, b) => (y[1] === "㉠" ? a - b : b - a) === +y[2]; if ((y = s.match(/^([㉠㉡])은 .의 (\d)배/))) return (a, b) => (y[1] === "㉠" ? a === y[2] * b && b > 0 : b === y[2] * a && a > 0); if (/㉠은 홀수/.test(s)) return (a) => a % 2 === 1; if (/㉠은 짝수/.test(s)) return (a) => a % 2 === 0; if ((y = s.match(/중 ([㉠㉡])이 더 크다/))) return (a, b) => (y[1] === "㉠" ? a > b : b > a); throw new Error(s); }), s = [];
      for (let a = 0; a < 10; a++) for (let b = 0; b < 10; b++) if (c.every((f) => f(a, b)) && chk([...code[1]].map((x) => (x === "㉠" ? a : x === "㉡" ? b : +x))) === +code[2]) s.push([a, b]);
      const [a, b] = only(s);
      eq(q, q.ask.includes("곱") ? a * b : q.ask.includes("㉠에") ? a : b);
    },
  ],
  path: [
    (q) => {
      const T = tables(q.body)[0], N = T[0].slice(1), d = (a, b) => +T[N.indexOf(a) + 1][N.indexOf(b) + 1], back = strip(q.body).includes("구청으로 돌아온다"), s = items(q.body)[0], x = N.filter((n) => s.includes(n)).sort((a, b) => s.indexOf(a) - s.indexOf(b));
      for (const a of N) for (const b of N) if (a !== b) assert.equal(d(a, b), d(b, a));
      const ok = (o) => (s.includes("보다 먼저") ? o.indexOf(x[0]) < o.indexOf(x[1]) : s.includes("연달아") ? Math.abs(o.indexOf(x[0]) - o.indexOf(x[1])) > 1 : o[0] !== x[0] && o[3] !== x[0]);
      let best = Infinity;
      for (const o of permute(N.slice(1))) if (ok(o)) { let at = "구청", v = 0; for (const c of o) { v += d(at, c); at = c; } best = Math.min(best, v + (back ? d(at, "구청") : 0)); }
      eq(q, best);
    },
    (q) => {
      const g = [...q.body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<td([^>]*)>(.*?)<\/td>/g)].map((c) => (c[1].includes("wall") ? "#" : c[2]))), go = (y, x, star) => { const c = g[y]?.[x]; if (c === undefined || c === "#") return 0; if (c === "★") star = true; return c === "도착" ? +star : go(y + 1, x, star) + go(y, x + 1, star); };
      assert.equal(g[0][0], "출발");
      eq(q, go(0, 0, false));
    },
  ],
};

/* ---------- 실행 ---------- */
for (const k of KINDS) k.variants.forEach((name, v) => turn++ % PARTS === PART - 1 && test(`${k.title} / ${name}`, () => {
  assert.ok(V[k.id]?.[v], "검증기가 없음");
  const seen = new Set(), pos = [0, 0, 0, 0, 0];
  for (let s = 0; s < COUNT; s++) {
    const seed = `${v + k.variants.length * s}-t${s}`, q = generate(k.id, seed), all = [q.ask, q.body, q.explain, ...q.choices.flat()].join("\n");
    const where = `${k.id} ${seed}`;
    try {
      assert.equal(q.variant, v);
      assert.equal(q.choices.length, 5);
      assert.equal(uniq(q.choices.map(String)).length, 5, "같은 선지가 있음");
      assert.ok(q.choices.every((c) => String(c).trim()), "빈 선지가 있음");
      if (Array.isArray(q.choices[0])) assert.equal(q.heads.length, q.choices[0].length);
      assert.ok(!/undefined|NaN|null|\[object|Infinity|-\d+[명개번원점]/.test(all), `이상한 글자: ${all.match(/.{0,40}(undefined|NaN|null|\[object|Infinity|-\d+[명개번원점]).{0,20}/)}`);
      for (const tag of ["p", "ul", "ol", "li", "table", "section", "b", "dl", "span", "i", "td", "th", "tr", "small"]) assert.equal((all.match(new RegExp(`<${tag}[ >]`, "g")) || []).length, (all.match(new RegExp(`</${tag}>`, "g")) || []).length, `${tag} 태그가 맞지 않음`);
      assert.ok(!/[甲丙丁庚](는|가|를|와) |[戊己](은|이|을|과) |[甲丙丁庚]로 |乙(는|가|를|와) /.test(strip(all)), `조사 오류: ${strip(all).match(/.{0,20}([甲丙丁庚](는|가|를|와) |[戊己](은|이|을|과) |[甲丙丁庚]로 |乙(는|가|를|와) ).{0,10}/)}`);
      V[k.id][v](q);
    } catch (e) { e.message = `${where}: ${e.message}\n--\n${strip(q.ask)}\n${strip(q.body)}\n${q.choices.map((c, i) => `${i === q.answer ? "*" : " "}${c}`).join("\n")}`; throw e; }
    assert.deepEqual(generate(k.id, seed), q, "같은 번호인데 다른 문제가 나옴");
    seen.add(q.ask + q.body);
    pos[q.answer]++;
  }
  // 가져가기처럼 규칙이 단순한 유형은 만들 수 있는 문제가 수백 개뿐이라 많이 뽑으면 겹친다
  assert.ok(seen.size >= Math.min(COUNT * 0.8, 120), `겹치는 문제가 많음: ${seen.size}/${COUNT}`);
  if (COUNT >= 60) assert.ok(pos.every((x) => x > 0), `정답 위치가 치우침: ${pos}`);
}));
