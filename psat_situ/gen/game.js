// 게임: 규칙에 따른 승부, 대회와 승점, 투표 방식, 암호와 검증번호, 이동 경로
import { HAN, ABC, j, list, sum, range, p, ul, ol, table, numeric, texts, pairs, bogi, perms, product, pickClues } from "./kit.js";

/* ========== 게임 규칙 ========== */
/** 계단 가위바위보: 이긴 손에 따라 오르는 칸이 다르다 */
function stairs(r) {
  const N = r.int(8, 14), up = r.int(3, 5), down = r.int(1, 2), tie = r.int(0, 1), S = r.pick([0, 10, 20, 30]), S2 = r.chance(0.5) ? S : S + r.int(2, 6);
  const sols = (a, b) => range(0, N).flatMap((w) => range(0, N - w).map((l) => [w, l, N - w - l])).filter(([w, l, d]) => w * up - l * down + d * tie === a && l * up - w * down + d * tie === b);
  const w = r.int(2, N - 4), l = r.int(1, N - w - 1), d = N - w - l, a = w * up - l * down + d * tie, b = l * up - w * down + d * tie;
  if (w === l || d < 1 || S + a < 1 || S2 + b < 1 || sols(a, b).length !== 1) return null;
  const mode = r.int(0, 2), value = [w, d, l][mode];
  const ch = numeric(r, value, [w, l, d, value + 1, value - 1], { min: 0, max: N, fmt: (x) => `${x}번` });
  if (!ch) return null;
  const s = a + b, k = up - down;
  return {
    ask: `다음 글을 근거로 판단할 때, ${["甲이 이긴 횟수는?", "비긴 횟수는?", "乙이 이긴 횟수는?"][mode]}`,
    body: p(`甲과 乙은 계단에서 가위바위보를 하였다. 이긴 사람은 ${up}칸을 올라가고 진 사람은 ${down}칸을 내려간다. 비기면 ${tie ? `두 사람 모두 ${tie}칸씩 올라간다` : "두 사람 모두 움직이지 않는다"}. 계단은 충분히 길어서 오르내리는 데 제한이 없다.`, `${S === S2 ? `두 사람은 ${S ? `${S}번째` : "0번째(출발점)"} 칸에서 시작하여` : `甲은 ${S ? `${S}번째` : "0번째(출발점)"} 칸, 乙은 ${S2}번째 칸에서 시작하여`} 가위바위보를 모두 ${N}번 하였다. 그 결과 甲은 ${S + a}번째 칸, 乙은 ${S2 + b}번째 칸에 있게 되었다.`),
    ...ch, value, data: { N, up, down, tie, S, S2, endA: S + a, endB: S2 + b, mode },
    explain: p(`甲은 ${a < 0 ? `${-a}칸 내려갔고` : `${a}칸 올라갔고`}, 乙은 ${b < 0 ? `${-b}칸 내려갔다` : `${b}칸 올라갔다`}. 두 사람의 이동을 합하면 ${s}칸이다.`, `승부가 난 판에서는 두 사람의 합이 +${k}칸, 비긴 판에서는 +${2 * tie}칸이다. 비긴 횟수를 d라 하면 ${k}(${N} − d)${tie ? ` + ${2 * tie}d` : ""} = ${s} → ${k === 2 * tie ? "비긴 횟수와 관계없이 성립하므로 차이를 함께 쓴다" : `d = ${d}`}.`, `두 사람의 차이는 승부 한 번에 ${up + down}칸씩 벌어진다. (甲의 승 − 乙의 승) = ${a - b} ÷ ${up + down} = ${w - l}.`, `甲 ${w}번, 乙 ${l}번, 비김 ${d}번. 답은 <b>${value}번</b>.`),
  };
}

/** 가져가기 게임: 한 번에 가져갈 수 있는 수가 정해져 있다 */
export function losing(takes, max, misere) {
  const lose = []; // 자기 차례에 n개가 남으면 지는 수
  const win = Array(max + 1).fill(false);
  win[0] = !!misere; // 마지막을 가져가면 지는 규칙이면 0개가 남은 사람이 이긴다
  for (let n = 1; n <= max; n++) {
    const can = takes.filter((t) => t <= n);
    win[n] = can.length ? can.some((t) => !win[n - t]) : !!misere;
    if (!win[n]) lose.push(n);
  }
  return misere ? lose : [0, ...lose];
}
function nim(r) {
  const takes = r.pick([[1, 2, 3], [1, 2, 3, 4], [1, 3, 4], [1, 2, 5], [1, 2, 4], [1, 2, 3, 4, 5], [1, 4, 5], [1, 2, 3, 6], [1, 3, 5, 6], [1, 3, 6], [1, 2, 6], [1, 4, 6], [1, 2, 4, 5], [1, 2, 3, 5]]), mis = r.chance(0.45), L = losing(takes, 48, mis), lo = r.int(13, 32), th = r.pick(["구슬", "바둑돌", "동전"]);
  const inR = range(lo, lo + 12), bad = inR.filter((x) => L.includes(x)), good = inR.filter((x) => !L.includes(x));
  if (!bad.length) return null;
  const mode = r.int(0, 1);
  const wantLose = mode === 0, value = r.pick(wantLose ? bad : good), others = wantLose ? good : bad;
  if (mode === 1) { // 첫수를 묻는다
    const first = takes.filter((t) => L.includes(value - t));
    if (first.length !== 1) return null;
    const opts = range(1, Math.max(5, ...takes)), ch = opts.length === 5 ? { choices: opts.map((x) => `${x}개`), answer: opts.indexOf(first[0]) } : numeric(r, first[0], takes, { min: 1, max: 7, fmt: (x) => `${x}개` });
    if (!ch || takes.length < 3) return null;
    return make(ch, first[0], `甲이 반드시 이기기 위해 처음에 가져가야 하는 ${th}의 개수는?`, value);
  }
  if (others.length < 4) return null;
  const ch = texts(r, `${value}개`, others.map((x) => `${x}개`), inR.map((x) => `${x}개`));
  return ch && make(ch, value, `乙이 항상 이길 수 있는 처음 ${th}의 개수는?`, null);
  function make(c, v, ask, n) {
    const near = L.filter((x) => x <= lo + 12), t0 = takes.length === takes.at(-1) ? `1개 이상 ${takes.at(-1)}개 이하로` : `${takes.slice(0, -1).map((x) => `${x}개`).join(", ")} 또는 ${takes.at(-1)}개를`;
    return {
      ask: `다음 글을 근거로 판단할 때, ${ask}`,
      body: p(`甲과 乙은 ${n ? `${th} ${n}개` : `${th} 여러 개`}를 놓고 번갈아 가져가는 게임을 한다. 甲이 먼저 시작하며, 자기 차례에는 ${t0} 가져가야 한다. ${takes[0] === 1 ? "차례를 건너뛸 수 없다. " : ""}마지막 ${j(th, "을")} 가져가는 사람이 ${mis ? "진다" : "이긴다"}. 두 사람은 이기기 위해 최선의 선택을 한다.`),
      ...c, value: v, data: { takes, mis, n, mode },
      explain: p(`자기 차례에 남아 있으면 지는 개수를 작은 수부터 찾는다. ${mis ? "1개가 남으면 그것을 가져가야 하므로 진다." : "0개가 남으면 상대가 마지막을 가져간 것이므로 진다."}`, `어떤 수에서 ${list(takes.map((x) => `${x}개`))} 중 무엇을 가져가도 상대에게 이기는 수를 넘겨주게 되면 그 수는 지는 수이다 → ${list(near)}.`, n ? `${n}개에서 지는 수를 상대에게 넘기려면 ${n} − ${v} = ${n - v}개를 남겨야 한다. 답은 <b>${v}개</b>.` : `甲이 지는 수는 선지 중 <b>${v}개</b>뿐이다.`),
    };
  }
}

/** 말판 놀이: 칸의 효과를 적용하며 따라간다 */
export function playBoard(d) {
  const pos = [0, 0], lap = [0, 0], rest = [0, 0], log = [];
  d.dice.forEach((x, i) => {
    const a = i % 2;
    if (rest[a]) { rest[a] = 0; log.push([i, a, x, "쉼", pos[a]]); return; }
    let q = pos[a] + x, note = [];
    const put = () => { if (q >= d.n) { q -= d.n; lap[a]++; note.push("출발 칸을 지남"); } if (q < 0) { q += d.n; lap[a]--; } };
    put();
    const e = d.cells[q];
    if (e) { if (e[0] === "move") { note.push(`${q}번 칸: ${e[1] > 0 ? `${e[1]}칸 앞으로` : `${-e[1]}칸 뒤로`}`); q += e[1]; put(); } else { note.push(`${q}번 칸: 다음 차례 쉼`); rest[a] = 1; } }
    if (q && q === pos[1 - a]) { note.push(`${HAN[1 - a]}의 말을 출발 칸으로 보냄`); pos[1 - a] = 0; }
    pos[a] = q;
    log.push([i, a, x, note.join(", ") || "–", q]);
  });
  return { pos, lap, log };
}
function board(r) {
  const n = r.int(14, 18), c = r.sample(range(3, n - 3), 4), d = { n, cells: {}, dice: range(1, 2 * r.int(4, 5)).map(() => r.int(1, 6)) };
  d.cells[c[0]] = ["move", r.int(2, 3)];
  d.cells[c[1]] = ["move", -r.int(2, 4)];
  d.cells[c[2]] = ["rest"];
  const x = playBoard(d);
  const kinds = x.log.map((l) => l[3]).join();
  if (x.lap.some((v) => v < 0) || x.lap[0] + x.lap[1] < 1 || !/보냄/.test(kinds) || !/번 칸/.test(kinds) || x.pos[0] === x.pos[1]) return null;
  // 말이 효과로 옮겨 간 칸에 또 효과가 있으면 규칙이 애매하므로 쓰지 않는다
  if (Object.entries(d.cells).some(([k, e]) => e[0] === "move" && d.cells[(Number(k) + e[1] + n) % n])) return null;
  const plain = (a) => sum(d.dice.filter((_, i) => i % 2 === a)) % n, [pa, pb] = x.pos;
  const ch = pairs(r, [pa, pb], [plain(0), pa + 1, pa + 3, pa - 1, pa - 2].filter((v) => v >= 0 && v < n), [plain(1), pb + 1, pb + 2, pb - 1, pb - 3].filter((v) => v >= 0 && v < n), ["甲의 말", "乙의 말"], (v) => (v ? `${v}번 칸` : "출발 칸(0번)"));
  if (!ch) return null;
  const cell = (k) => `${k}번 칸`, es = Object.entries(d.cells).sort((a, b) => a[0] - b[0]);
  return {
    ask: "다음 글을 근거로 판단할 때, 놀이가 끝났을 때 두 사람의 말이 있는 칸을 옳게 짝지은 것은?",
    body: p(`0번(출발 칸)부터 ${n - 1}번까지 ${n}개의 칸이 원 모양으로 이어진 말판이 있다. ${n - 1}번 칸의 다음은 다시 0번 칸이다. 甲과 乙은 각자의 말을 출발 칸에 놓고 甲부터 번갈아 주사위를 던져 나온 수만큼 말을 앞으로 옮긴다.`) +
      ul([...es.map(([k, e]) => (e[0] === "move" ? `말이 ${cell(k)}에 멈추면 곧바로 ${Math.abs(e[1])}칸 ${e[1] > 0 ? "앞으로" : "뒤로"} 옮긴다.` : `말이 ${cell(k)}에 멈추면 자신의 다음 차례에는 주사위를 던지되 말을 옮기지 않는다.`)), "한 차례에서 말이 마지막으로 멈춘 칸에 상대방의 말이 있으면 상대방의 말을 출발 칸으로 돌려보낸다. 출발 칸에서는 이 규칙을 적용하지 않는다."]) +
      table(["순서", ...d.dice.map((_, i) => i + 1)], [["던진 사람", ...d.dice.map((_, i) => HAN[i % 2])], ["나온 수", ...d.dice]]),
    ...ch, value: [pa, pb], data: d,
    explain: table(["순서", "나온 수", "일어난 일", "말의 위치"], x.log.map(([i, a, v, t, q]) => [`${i + 1}. ${HAN[a]}`, v, t, `${q}번`])) + p(`甲 <b>${pa}번</b>, 乙 <b>${pb}번</b>.`),
  };
}

/* ========== 대회와 승점 ========== */
/** 모든 팀이 한 번씩 겨룬 대회: 승점으로 경기 결과를 거꾸로 찾는다 */
const GAMES4 = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
function robin(r) {
  const who = ABC.slice(0, 4), [W, D] = r.pick([[3, 1], [3, 1], [2, 1], [4, 1], [5, 2]]), all = product(...GAMES4.map(() => [0, 1, 2])); // 0 앞 팀 승, 1 무, 2 뒤 팀 승
  const pt = (g) => { const s = [0, 0, 0, 0]; g.forEach((x, i) => { const [a, b] = GAMES4[i]; if (x === 1) (s[a] += D), (s[b] += D); else s[x ? b : a] += W; }); return s; };
  const rec = (g, t) => { const c = [0, 0, 0]; g.forEach((x, i) => { const q = GAMES4[i].indexOf(t); if (q >= 0) c[x === 1 ? 1 : (x === 0) === (q === 0) ? 0 : 2]++; }); return c; };
  const g = r.pick(all), s = pt(g), draws = g.filter((x) => x === 1).length;
  if (draws < 1 || draws > 4) return null;
  const sig = (w) => pt(w).join(), same = all.filter((w) => sig(w) === s.join());
  if (same.length < 2) return null;
  const pool = [{ t: `무승부로 끝난 경기는 ${draws}경기이다.`, ok: (w) => w.filter((x) => x === 1).length === draws }];
  GAMES4.forEach(([a, b], i) => pool.push({ d: 1, i, t: g[i] === 1 ? `${j(who[a], "과")} ${j(who[b], "은")} 비겼다.` : `${j(who[g[i] ? b : a], "은")} ${who[g[i] ? a : b]}에 이겼다.`, ok: (w) => w[i] === g[i] }));
  range(0, 3).forEach((t) => { const c = rec(g, t); pool.push(c[2] === 0 ? { t: `${j(who[t], "은")} 한 경기도 지지 않았다.`, ok: (w) => rec(w, t)[2] === 0 } : { t: `${j(who[t], "은")} 적어도 한 경기를 졌다.`, ok: (w) => rec(w, t)[2] > 0 }); if (c[0] === 0) pool.push({ t: `${j(who[t], "은")} 한 경기도 이기지 못했다.`, ok: (w) => rec(w, t)[0] === 0 }); });
  const clues = pickClues(r, same, pool, { min: 1, max: 3, direct: 1 });
  if (!clues) return null;
  // 정답은 경기 결과 하나: 네 개는 틀린 결과
  const say = (i, x) => { const [a, b] = GAMES4[i]; return x === 1 ? `${j(who[a], "과")} ${j(who[b], "은")} 비겼다.` : `${j(who[x ? b : a], "은")} ${who[x ? a : b]}에 이겼다.`; };
  const told = clues.filter((c) => c.d).map((c) => c.i), free = range(0, 5).filter((i) => !told.includes(i)), k = r.pick(free), wrongs = free.flatMap((i) => [0, 1, 2].filter((x) => x !== g[i]).map((x) => say(i, x)));
  const ch = texts(r, say(k, g[k]), wrongs);
  if (!ch) return null;
  return {
    ask: "다음 글을 근거로 판단할 때 옳은 것은?",
    body: p(`4개 팀(A~D)이 서로 한 번씩 겨루는 대회에 참가하여 모든 경기를 마쳤다. 한 경기에서 이기면 승점 ${W}점, 비기면 ${D}점, 지면 0점을 얻는다. 최종 승점과 알려진 사실은 다음과 같다.`) + table(["팀", ...who], [["승점", ...s]]) + ul(clues.map((c) => c.t)),
    ...ch, value: say(k, g[k]), data: { W, D, s, clues: clues.map((c) => c.t) },
    explain: p(`팀마다 3경기를 하므로 승점으로 가능한 전적을 먼저 적는다. 전체 승점의 합은 ${sum(s)}점이고, 승부가 난 경기는 ${W}점, 비긴 경기는 ${2 * D}점씩 더해진다.${2 * D === W ? "" : ` ${W}(6 − d) + ${2 * D}d = ${sum(s)}에서 무승부 d = ${draws}경기.`}`) + table(["팀", "승점", "가능한 전적", "실제 전적"], range(0, 3).map((t) => [who[t], s[t], product([0, 1, 2, 3], [0, 1, 2, 3]).filter(([a, b]) => a + b <= 3 && a * W + b * D === s[t]).map(([a, b]) => `${a}승 ${b}무 ${3 - a - b}패`).join(", "), rec(g, t).map((x, i) => `${x}${["승", "무", "패"][i]}`).join(" ")])) + p(`승점만 맞추면 ${same.length}가지가 있고, 알려진 사실까지 쓰면 하나로 정해진다: ${g.map((x, i) => `${GAMES4[i].map((t) => who[t]).join("–")} ${x === 1 ? "무" : `${who[GAMES4[i][x ? 1 : 0]]} 승`}`).join(", ")}.`),
  };
}

/** 남은 경기: 진출 가능성과 확정 여부 */
function remain(r) {
  const who = ABC.slice(0, 4), g = range(0, 5).map(() => r.pick([0, 0, 1, 2, 2])), left = r.sample(range(0, 5), r.int(2, 3)).sort();
  const tally = (x, skip) => { const s = [0, 0, 0, 0]; x.forEach((v, i) => { if (skip?.includes(i)) return; const [a, b] = GAMES4[i]; if (v === 1) s[a]++, s[b]++; else s[v ? b : a] += 3; }); return s; };
  const now = tally(g, left), res = product(...left.map(() => [0, 1, 2])).map((l) => { const x = [...g]; left.forEach((i, k) => (x[i] = l[k])); return { l, s: tally(x) }; });
  const out = (w, a) => w.s.filter((v) => v > w.s[a]).length >= 2, sure = (w, a) => w.s.filter((v) => v > w.s[a]).length <= 1 && w.s.filter((v) => v === w.s[a]).length === 1;
  const game = (i) => `${who[GAMES4[i][0]]}–${who[GAMES4[i][1]]}`, say = (i, v) => (v === 1 ? `${game(i)}전 무승부` : `${who[GAMES4[i][v ? 1 : 0]]}의 승리(${game(i)}전)`);
  const ex = (w) => `${left.map((i, k) => say(i, w.l[k])).join(", ")}이면 승점은 ${who.map((t, i) => `${t} ${w.s[i]}`).join(", ")}이다`, stm = [];
  const win = (i, t) => (GAMES4[i][0] === t ? 0 : 2);
  const add = (kind, t, f, yes) => { const bad = res.find((w) => !f(w)); stm.push({ kind, t, ok: !bad, why: bad ? `반례: ${ex(bad)}.` : yes }); };
  for (let a = 0; a < 4; a++) {
    const mine = left.filter((i) => GAMES4[i].includes(a));
    if (mine.length === 1) {
      const i = mine[0], b = GAMES4[i].find((x) => x !== a), k = left.indexOf(i);
      const sub = (v) => res.filter((w) => w.l[k] === v), min = (v, f) => f(...sub(v).map((w) => w.s[a]));
      if (!res.every((w) => sure(w, a))) {
        add(`w${a}`, `${j(who[a], "이")} ${who[b]}에 이기면 다른 경기 결과와 관계없이 단독 1위 또는 단독 2위가 확정된다.`, (w) => w.l[k] !== win(i, a) || sure(w, a), `${j(who[a], "은")} ${min(win(i, a), Math.min)}점 이상이 되고, 어떤 경우에도 승점이 같은 팀은 없으며 더 높은 팀은 1팀 이하이다.`);
        add(`d${a}`, `${j(who[a], "이")} ${j(who[b], "과")} 비기면 3위 이하로 떨어지는 경우는 없다.`, (w) => w.l[k] !== 1 || !out(w, a), `${j(who[a], "은")} ${min(1, Math.max)}점이 되고, 이보다 승점이 높은 팀은 어떤 경우에도 1팀 이하이다.`);
      }
      add(`l${a}`, `${j(who[a], "이")} ${who[b]}에 지면 1위가 될 수 없다.`, (w) => w.l[k] !== 2 - win(i, a) || w.s.some((v) => v > w.s[a]), `${j(who[a], "은")} ${now[a]}점에 머물고, 어떤 경우에도 승점이 더 높은 팀이 있다.`);
    }
    add(`t${a}`, `${j(who[a], "은")} 남은 경기 결과와 관계없이 단독 1위를 할 수 없다.`, (w) => w.s.some((v, i) => i !== a && v >= w.s[a]), `${j(who[a], "이")} 남은 경기를 모두 이겨도 승점이 같거나 더 높은 팀이 반드시 있다.`);
  }
  for (const k of [3, 4]) {
    const hit = res.find((w) => Math.max(...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((v) => w.s.filter((x) => x === v).length)) >= k);
    stm.push({ kind: "e", t: `최종 승점이 같은 팀이 ${k}팀${k === 3 ? " 이상" : ""} 나올 수 있다.`, ok: !!hit, why: hit ? `${ex(hit)}.` : `남은 경기의 ${res.length}가지 결과 중 그런 경우는 없다.` });
  }
  const good = stm.filter((x) => x.ok), bad = stm.filter((x) => !x.ok), q = r.pick([1, 1, 1, 2, 2, 2, 3, 3]), pick = [...r.sample(good, q), ...r.sample(bad, 3 - q)];
  if (pick.length < 3 || new Set(pick.map((x) => x.kind)).size < 3 || new Set(pick.map((x) => x.kind[0])).size < 2) return null;
  const b = bogi(r, pick);
  if (!b) return null;
  return {
    ask: "다음 글을 근거로 판단할 때, &lt;보기&gt;에서 옳은 것만을 모두 고르면?",
    body: p(`4개 팀(A~D)이 서로 한 번씩 겨루는 대회에서 모두 6경기 중 ${6 - left.length}경기가 끝났다. 한 경기에서 이기면 승점 3점, 비기면 1점, 지면 0점을 얻으며, 모든 경기가 끝난 뒤 승점이 높은 순으로 순위를 정한다. 승점이 같은 팀은 같은 순위로 한다.`) + table(["끝난 경기", "결과"], range(0, 5).filter((i) => !left.includes(i)).map((i) => [`${GAMES4[i].map((t) => who[t]).join(" 대 ")}`, g[i] === 1 ? "무승부" : `${who[GAMES4[i][g[i] ? 1 : 0]]} 승`])) + p(`남은 경기: ${list(left.map((i) => GAMES4[i].map((t) => who[t]).join(" 대 ")))}`) + b.body,
    choices: b.choices, answer: b.answer, value: b.value, data: { g, left },
    explain: p(`현재 승점: ${list(who.map((t, i) => `${t} ${now[i]}점`))}. 남은 경기 ${left.length}개의 결과는 ${res.length}가지이다.`) + b.explain,
  };
}

/* ========== 투표 ========== */
/** 기권·찬성 요건 */
export function passes(n, abs, yes, d) {
  const cast = n - abs;
  if (abs * d.a[1] >= n * d.a[0]) return false;
  return d.over ? yes * d.y[1] > cast * d.y[0] : yes * d.y[1] >= cast * d.y[0];
}
function quorum(r) {
  const d = { a: r.pick([[1, 3], [1, 4], [2, 5], [1, 2]]), y: r.pick([[1, 2], [1, 2], [2, 3], [3, 5]]) }, N = r.pick([60, 120, 180, 210, 240, 300]);
  d.over = d.y[1] === 2;
  const lim = Math.ceil((N * d.a[0]) / d.a[1]), all = (f) => { for (let a = 0; a <= N; a++) for (let y = 0; y <= N - a; y++) if (!f(a, y)) return [a, y]; return null; };
  const ok = (a, y) => passes(N, a, y, d), stm = [], min = (a) => range(0, N - a).find((y) => ok(a, y));
  const say = ([a, y]) => `기권 ${a}명, 찬성 ${y}명, 반대 ${N - a - y}명이면 ${ok(a, y) ? "가결" : "부결"}된다`;
  const frac = ([u, v]) => (v === 2 ? "절반" : `${v}분의 ${u}`), need = (c) => `기권한 사람을 뺀 ${c}명의 ${d.over ? "절반을 넘는" : `${frac(d.y)} 이상인`} ${d.over ? Math.floor(c / 2) + 1 : Math.ceil((c * d.y[0]) / d.y[1])}명`;
  // 1) 기권 a명일 때 찬성 y명이면 가결
  const a1 = r.pick([lim - 1, lim, r.int(5, lim - 2)]), m1 = min(a1) ?? Math.floor((N - a1) / 2) + 1, y1 = m1 + r.pick([0, 0, -1, 1]);
  stm.push({ t: `${a1}명이 기권하더라도 ${y1}명이 찬성하면 안건은 가결된다.`, ok: ok(a1, y1), why: a1 >= lim ? `기권이 ${lim}명 이상이면 찬성 인원과 관계없이 부결된다.` : `기권이 ${lim}명보다 적으므로 찬성 비율을 본다. ${need(N - a1)} 이상이 찬성해야 한다.` });
  // 2) 찬성 y명이면 기권에 관계없이 가결
  const most = range(1, N).find((y) => !all((a, q) => q !== y || a > N - y || ok(a, y))), y2 = (most ?? N) + r.pick([0, 0, -1, -5]), c2 = all((a, q) => q !== y2 || ok(a, y2));
  stm.push({ t: `${y2}명이 찬성하면 기권한 사람의 수에 관계없이 안건은 가결된다.`, ok: !c2, why: c2 ? `${say(c2)}.` : `남은 ${N - y2}명이 모두 기권해도 ${lim}명에 이르지 않고, 모두 반대해도 찬성 요건을 채운다.` });
  // 3) 반대 b명이면 무조건 부결
  const least = range(1, N).find((b) => !range(0, N - b).some((a) => ok(a, N - a - b))), b3 = least + r.pick([0, 0, -1, -3]), c3 = range(0, N - b3).find((a) => ok(a, N - a - b3));
  stm.push({ t: `${b3}명이 반대하면 기권한 사람의 수에 관계없이 안건은 부결된다.`, ok: c3 === undefined, why: c3 !== undefined ? `${say([c3, N - c3 - b3])}.` : `기권이 없어 찬성이 가장 많을 때(${N - b3}명)에도 찬성 요건을 채우지 못한다.` });
  // 4) 가결되기 위한 최소 찬성 인원
  let low = N;
  for (let a = 0; a < lim; a++) low = Math.min(low, min(a) ?? N);
  const y4 = low + r.pick([0, 0, 1, -1, 3]);
  stm.push({ t: `안건이 가결되었다면 찬성한 사람은 적어도 ${y4}명이다.`, ok: y4 <= low, why: `기권이 가장 많은 ${lim - 1}명일 때 필요한 찬성 인원이 가장 적다. ${N - lim + 1}명 중 ${min(lim - 1)}명이 찬성하면 가결되므로 최소 인원은 ${low}명이다.` });
  const pick = r.sample(stm, r.chance(0.5) ? 4 : 3), b = bogi(r, pick);
  if (!b) return null;
  return {
    ask: "다음 글을 근거로 판단할 때, &lt;보기&gt;에서 옳은 것만을 모두 고르면?",
    body: p(`A국 의회의 의원은 모두 ${N}명이며, 안건을 표결할 때 모든 의원이 출석하여 찬성, 반대, 기권 중 하나를 선택한다. 표결 결과는 다음에 따라 정한다.`) + ul([`기권한 의원이 전체 의원의 ${frac(d.a)} 이상이면 안건은 부결된다.`, `위에 해당하지 않는 경우, 찬성한 의원이 기권한 의원을 제외한 나머지 의원의 ${d.over ? "절반을 넘으면" : `${frac(d.y)} 이상이면`} 안건은 가결되고, 그렇지 않으면 부결된다.`]) + b.body,
    choices: b.choices, answer: b.answer, value: b.value, data: { N, d },
    explain: p(`기권이 ${lim}명 이상이면 부결이다. 기권이 ${lim - 1}명 이하이면 나머지 중 찬성 비율만 본다.`) + b.explain,
  };
}

/** 같은 표로 방식마다 다른 결과 */
export function voteResults(groups, n, pts) {
  const S = (f) => range(0, n - 1).map(f), top = (a) => { const m = Math.max(...a); return a.filter((x) => x === m).length === 1 ? a.indexOf(m) : -1; };
  const first = S((c) => sum(groups.map(([k, o]) => (o[0] === c ? k : 0)))), rank = S((c) => c).sort((a, b) => first[b] - first[a]);
  const over = (a, b) => sum(groups.map(([k, o]) => (o.indexOf(a) < o.indexOf(b) ? k : 0)));
  const total = sum(groups.map((g) => g[0]));
  const run = first[rank[1]] === first[rank[2]] ? -1 : first[rank[0]] * 2 > total ? rank[0] : over(rank[0], rank[1]) * 2 === total ? -1 : over(rank[0], rank[1]) * 2 > total ? rank[0] : rank[1];
  const score = S((c) => sum(groups.map(([k, o]) => k * pts[o.indexOf(c)])));
  // 가장 표가 적은 후보를 하나씩 떨어뜨린다
  let alive = S((c) => c), drop = [];
  while (alive.length > 1) { const v = alive.map((c) => sum(groups.map(([k, o]) => (o.find((x) => alive.includes(x)) === c ? k : 0)))), m = Math.min(...v); if (v.filter((x) => x === m).length > 1) { drop = null; break; } drop.push([alive, v]); alive = alive.filter((_, i) => i !== v.indexOf(m)); }
  return { first, score, rank, over, drop, win: [top(first), run, top(score), drop ? alive[0] : -1] };
}
function ballots(r) {
  const n = 4, pts = r.pick([[3, 2, 1, 0], [4, 3, 2, 1], [5, 3, 1, 0]]), P = perms(range(0, n - 1)), groups = r.sample(P, r.int(4, 5)).map((o) => [r.int(4, 18), o]), x = voteResults(groups, n, pts), use = r.sample([0, 1, 2, 3], 3).sort();
  const win = use.map((i) => x.win[i]);
  if (win.includes(-1) || new Set(win).size < 2 || !use.includes(2)) return null;
  if (use.includes(1) && x.first[x.rank[0]] * 2 > sum(groups.map((g) => g[0]))) return null;
  const nm = (l) => l.map((c) => ABC[c]).join("-"), all = product(range(0, 3), range(0, 3), range(0, 3)).filter((w) => String(w) !== String(win)).sort((a, b) => b.filter((v, i) => v === win[i]).length - a.filter((v, i) => v === win[i]).length);
  const wrong = r.sample(all.slice(0, 9), 3).concat(r.sample(all.slice(9, 30), 1)), opts = [win, ...wrong].sort((a, b) => (nm(a) < nm(b) ? -1 : 1));
  const total = sum(groups.map((g) => g[0])), rule = ["1순위로 적힌 표가 가장 많은 안을 선정한다.", "1순위로 적힌 표가 많은 두 안만 남긴 뒤, 직원마다 둘 중 더 높은 순위로 적은 안에 한 표씩 주어 표가 많은 안을 선정한다.", `1순위 ${pts[0]}점, 2순위 ${pts[1]}점, 3순위 ${pts[2]}점, 4순위 ${pts[3]}점을 주어 합계가 가장 높은 안을 선정한다.`, "1순위 표가 가장 적은 안을 하나 떨어뜨리고, 떨어진 안을 선호 순위에서 지운 뒤 다시 1순위 표를 센다. 한 안이 남을 때까지 되풀이하여 마지막에 남은 안을 선정한다."];
  const why = [`1순위 표: ${list(x.first.map((v, c) => `${ABC[c]} ${v}`))}`, `1순위 표 상위 두 안은 ${j(ABC[x.rank[0]], "과")} ${ABC[x.rank[1]]}. 둘만 비교하면 ${x.over(x.rank[0], x.rank[1])} 대 ${x.over(x.rank[1], x.rank[0])}`, `점수: ${list(x.score.map((v, c) => `${ABC[c]} ${v}`))}`, x.drop ? x.drop.map(([a, v]) => a.map((c, i) => `${ABC[c]} ${v[i]}`).join("·")).join(" → ") : ""];
  return {
    ask: "다음 글을 근거로 판단할 때, 방식 1~3에 따라 선정되는 안을 순서대로 옳게 나열한 것은?",
    body: p(`A기관은 청사 이전 후보지 4개 안(A~D) 중 하나를 선정하기 위해 직원 ${total}명에게 선호 순위를 적게 하였다. 같은 순위로 적은 직원들을 묶어 정리한 결과는 다음과 같다.`) + table(["순위", ...groups.map(([k]) => `${k}명`)], range(0, n - 1).map((i) => [`${i + 1}순위`, ...groups.map(([, o]) => ABC[o[i]])])) + `<ul class="o">${use.map((u, i) => `<li><b>방식 ${i + 1}</b>: ${rule[u]}</li>`).join("")}</ul>`,
    heads: ["방식 1", "방식 2", "방식 3"], choices: opts.map((w) => w.map((c) => ABC[c])), answer: opts.indexOf(win), value: win.map((c) => ABC[c]), data: { groups, pts, use },
    explain: p(...use.map((u, i) => `방식 ${i + 1} — ${why[u]} → <b>${ABC[x.win[u]]}</b>`)),
  };
}

/* ========== 암호와 검증번호 ========== */
const STEP = {
  add: (k) => ({ t: `각 자리의 숫자에 ${k}${j(String(k), "을").slice(-1)} 더한다. 더한 값이 10 이상이면 일의 자리 숫자만 쓴다.`, f: (d) => d.map((x) => (x + k) % 10), b: (d) => d.map((x) => (x + 10 - k) % 10), s: `각 자리에서 ${k}${j(String(k), "을").slice(-1)} 뺀다(모자라면 10을 더한 뒤 뺀다)` }),
  place: () => ({ t: "각 자리의 숫자에 그 자리의 순서(왼쪽부터 1, 2, 3, 4)를 더한다. 더한 값이 10 이상이면 일의 자리 숫자만 쓴다.", f: (d) => d.map((x, i) => (x + i + 1) % 10), b: (d) => d.map((x, i) => (x + 9 - i) % 10), s: "각 자리에서 차례로 1, 2, 3, 4를 뺀다(모자라면 10을 더한 뒤 뺀다)" }),
  flip: () => ({ t: "숫자를 거꾸로 늘어놓는다.", f: (d) => [...d].reverse(), b: (d) => [...d].reverse(), s: "다시 거꾸로 늘어놓는다" }),
  swap: (a, b) => ({ t: `왼쪽에서 ${a + 1}번째 숫자와 ${b + 1}번째 숫자의 자리를 서로 바꾼다.`, f: (d) => d.map((x, i) => (i === a ? d[b] : i === b ? d[a] : x)), b: (d) => d.map((x, i) => (i === a ? d[b] : i === b ? d[a] : x)), s: `${a + 1}번째와 ${b + 1}번째를 다시 바꾼다` }),
  shift: () => ({ t: "맨 앞의 숫자를 맨 뒤로 옮긴다.", f: (d) => [...d.slice(1), d[0]], b: (d) => [d.at(-1), ...d.slice(0, -1)], s: "맨 뒤의 숫자를 맨 앞으로 옮긴다" }),
  nine: () => ({ t: "각 자리의 숫자를 9에서 뺀 수로 바꾼다.", f: (d) => d.map((x) => 9 - x), b: (d) => d.map((x) => 9 - x), s: "각 자리를 9에서 뺀 수로 바꾼다" }),
};
function cipher(r) {
  const d = range(1, 4).map(() => r.int(0, 9));
  if (new Set(d).size < 4 || d[0] === 0) return null;
  const mix = [r.pick([STEP.flip(), STEP.swap(...r.sample([0, 1, 2, 3], 2).sort()), STEP.shift()]), r.pick([STEP.add(r.int(3, 8)), STEP.nine()]), STEP.place()], st = r.shuffle(mix);
  const enc = (l, x) => l.reduce((a, s) => s.f(a), x), dec = (l, x) => [...l].reverse().reduce((a, s) => s.b(a), x), c = enc(st, d), S = (x) => x.join("");
  const wrong = [...perms([0, 1, 2]).map((q) => dec(q.map((i) => st[i]), c)), enc(st, c), ...range(0, 2).map((i) => dec(st.filter((_, k) => k !== i), c))].map(S).filter((x) => x !== S(d));
  const ch = texts(r, S(d), wrong);
  if (!ch || S(c) === S(d)) return null;
  ch.choices.sort();
  ch.answer = ch.choices.indexOf(S(d));
  const ex = range(1, 4).map(() => r.int(1, 9)), log = [c];
  [...st].reverse().forEach((s) => log.push(s.b(log.at(-1))));
  return {
    ask: "다음 글을 근거로 판단할 때, 甲이 정한 비밀번호는?",
    body: p("甲은 네 자리 비밀번호를 다음 순서에 따라 암호로 바꾸어 수첩에 적어 둔다.") + `<ol class="n">${st.map((s) => `<li>${s.t}</li>`).join("")}</ol>` + p(`예를 들어 비밀번호가 ${S(ex)}이라면 수첩에는 ${S(enc(st, ex))}이라고 적는다. 지금 수첩에는 <b>${S(c)}</b>이라고 적혀 있다.`),
    ...ch, value: S(d), data: { c, ex, exc: enc(st, ex), steps: st.map((s) => s.t) },
    explain: p("마지막 단계부터 거꾸로 되돌린다.") + `<ol class="steps">${[...st].reverse().map((s, i) => `<li>${S(log[i])} → ${s.s} → <b>${S(log[i + 1])}</b></li>`).join("")}</ol>`,
  };
}

/** 검증번호로 가려진 숫자를 찾는다 */
export function checkDigit(d, k) {
  const s = sum(d.map((x, i) => x * k.w[i % k.w.length])), m = s % k.m;
  return k.sub ? (k.m - m) % k.m : m;
}
function checksum(r) {
  const k = { w: r.pick([[1, 3], [2, 1], [1, 2, 3], [3, 1, 2], [7, 3, 1]]), m: r.pick([10, 10, 7, 9]), sub: r.chance(0.5) }, n = r.int(6, 7), d = range(1, n).map(() => r.int(0, 9)), [a, b] = r.sample(range(0, n - 1), 2).sort((x, y) => x - y), cd = checkDigit(d, k);
  const W = product(range(0, 9), range(0, 9)).filter(([x, y]) => { const e = [...d]; e[a] = x; e[b] = y; return checkDigit(e, k) === cd; }), [x, y] = [d[a], d[b]], pool = [];
  pool.push({ t: `㉠과 ㉡의 합은 ${j(String(x + y), "이다")}.`, ok: (w) => w[0] + w[1] === x + y });
  if (x !== y) pool.push({ t: `${x > y ? "㉠은 ㉡" : "㉡은 ㉠"}보다 ${Math.abs(x - y)}만큼 크다.`, ok: (w) => w[0] - w[1] === x - y });
  for (const m of [2, 3, 4]) { if (y && x === m * y) pool.push({ t: `㉠은 ㉡의 ${m}배이며 ㉡은 0이 아니다.`, ok: (w) => w[1] && w[0] === m * w[1] }); if (x && y === m * x) pool.push({ t: `㉡은 ㉠의 ${m}배이며 ㉠은 0이 아니다.`, ok: (w) => w[0] && w[1] === m * w[0] }); }
  pool.push({ t: `㉠은 ${x % 2 ? "홀수" : "짝수(0 포함)"}이다.`, ok: (w) => w[0] % 2 === x % 2 }, { t: `㉠과 ㉡ 중 ${x > y ? "㉠이" : "㉡이"} 더 크다.`, ok: (w) => Math.sign(w[0] - w[1]) === Math.sign(x - y) });
  if (x === y) return null;
  const clues = pickClues(r, W, pool, { min: 1, max: 2 });
  if (!clues) return null;
  const mode = r.int(0, 2), value = [x, y, x * y][mode], ch = numeric(r, value, W.map((w) => [w[0], w[1], w[0] * w[1]][mode]), { min: 0, max: mode === 2 ? 81 : 9 });
  if (!ch) return null;
  const ws = d.map((_, i) => k.w[i % k.w.length]), known = sum(d.map((v, i) => (i === a || i === b ? 0 : v * ws[i]))), T = (v) => range(0, n - 1).map((i) => (i === a ? "㉠" : i === b ? "㉡" : v[i])).join("");
  const ex = range(1, n).map(() => r.int(0, 9)), es = sum(ex.map((v, i) => v * ws[i])), rem = k.sub ? (k.m - cd) % k.m : cd;
  return {
    ask: `다음 글을 근거로 판단할 때, ${["㉠에 들어갈 숫자는?", "㉡에 들어갈 숫자는?", "㉠과 ㉡에 들어갈 숫자의 곱은?"][mode]}`,
    body: p(`A도서관의 도서번호는 숫자 ${n}자리와 맨 뒤의 검증번호 1자리로 이루어진다. 검증번호는 다음과 같이 정한다.`) + `<ol class="n"><li>앞의 ${n}자리 숫자에 왼쪽부터 차례로 ${ws.join(", ")}${j(String(ws.at(-1)), "을").slice(-1)} 곱하여 모두 더한다.</li><li>그 합을 ${j(String(k.m), "으로")} 나눈 나머지를 구한다.</li><li>${k.sub ? `${k.m}에서 나머지를 뺀 수를 검증번호로 한다. 다만 나머지가 0이면 검증번호는 0이다.` : "그 나머지를 검증번호로 한다."}</li></ol>` +
      p(`예를 들어 앞의 ${n}자리가 ${ex.join("")}이면 곱하여 더한 값은 ${es}이고 나머지는 ${es % k.m}이므로 검증번호는 ${j(String(checkDigit(ex, k)), "이다")}.`, `어떤 책의 도서번호 <b>${T(d)}-${cd}</b>에서 두 숫자가 지워져 보이지 않는다. 지워진 숫자에 대해 다음 사실이 알려져 있다.`) + ul(clues.map((c) => c.t)),
    ...ch, value, data: { k, n, a, b, cd, d: d.map((v, i) => (i === a || i === b ? null : v)), clues: clues.map((c) => c.t), mode, ex, es },
    explain: p(`보이는 숫자만 곱하여 더하면 ${known}. 여기에 ${ws[a] > 1 ? ws[a] : ""}㉠ + ${ws[b] > 1 ? ws[b] : ""}㉡을 더한 값을 ${j(String(k.m), "으로")} 나눈 나머지가 ${rem}이어야 한다.`, `(${known} + ${ws[a] > 1 ? ws[a] : ""}㉠ + ${ws[b] > 1 ? ws[b] : ""}㉡) ÷ ${k.m}의 나머지가 ${rem} → 알려진 사실까지 만족하는 것은 ㉠ = ${x}, ㉡ = ${y}뿐이다. (㉠, ㉡을 정하지 않으면 ${W.length}가지가 가능하다)`, `답은 <b>${value}</b>.`),
  };
}

/* ========== 이동 경로 ========== */
/** 모두 들르고 돌아오는 가장 짧은 경로 */
function tour(r) {
  const P = ["구청", ...r.sample(["우체국", "은행", "도서관", "보건소", "세무서", "경찰서", "시장"], 4)], m = 5, xy = P.map(() => [r.int(0, 9), r.int(0, 9)]), D = range(0, 4).map(() => Array(5).fill(0));
  for (let a = 0; a < m; a++) for (let b = a + 1; b < m; b++) D[a][b] = D[b][a] = Math.max(2, Math.round(Math.hypot(xy[a][0] - xy[b][0], xy[a][1] - xy[b][1]) * 1.3) + r.int(0, 2));
  const back = r.chance(0.6), all = perms([1, 2, 3, 4]).map((q) => ({ q, d: sum(q.map((c, i) => D[i ? q[i - 1] : 0][c])) + (back ? D[q.at(-1)][0] : 0) }));
  const [a, b] = r.sample([1, 2, 3, 4], 2), last = r.int(1, 4), kind = r.int(0, 2), ok = (q) => (kind === 0 ? q.indexOf(a) < q.indexOf(b) : kind === 1 ? Math.abs(q.indexOf(a) - q.indexOf(b)) !== 1 : q[3] !== last && q[0] !== last);
  const fine = all.filter((x) => ok(x.q)).sort((x, y) => x.d - y.d), free = [...all].sort((x, y) => x.d - y.d)[0];
  if (free.d === fine[0].d || fine[0].d > free.d * 1.5) return null; // 조건이 답을 바꾸는 경우만
  // 늘 가장 가까운 곳으로만 갈 때의 거리
  const greedy = (() => { let at = 0, left = [1, 2, 3, 4], t = 0; while (left.length) { const c = [...left].sort((x, y) => D[at][x] - D[at][y])[0]; t += D[at][c]; at = c; left = left.filter((x) => x !== c); } return t + (back ? D[at][0] : 0); })();
  const value = fine[0].d, ch = numeric(r, value, [free.d, greedy, fine.find((x) => x.d > value)?.d, value - 1, value + 2], { min: 1, fmt: (x) => `${x} km` });
  if (!ch) return null;
  const nm = (q) => ["구청", ...q.map((i) => P[i]), ...(back ? ["구청"] : [])].join(" → ");
  const rule = [`${j(P[a], "은")} ${P[b]}보다 먼저 방문한다.`, `${j(P[a], "과")} ${j(P[b], "은")} 연달아 방문하지 않는다.`, `${j(P[last], "은")} 첫 번째로도 네 번째로도 방문하지 않는다.`][kind];
  return {
    ask: "다음 글을 근거로 판단할 때, 甲이 이동하는 거리의 최솟값은?",
    body: p(`甲은 구청을 출발하여 ${list(P.slice(1))}${j(P[4], "을").slice(P[4].length)} 한 번씩 모두 방문${back ? "하고 구청으로 돌아온다" : "한다. 마지막으로 방문한 곳에서 업무를 마치며 구청으로 돌아오지 않는다"}. 장소 사이의 거리는 다음과 같고, 다른 장소를 거쳐 돌아가는 길은 생각하지 않는다.`) + table(["거리(km)", ...P], P.map((x, i) => [x, ...D[i].map((v, k) => (i === k ? "–" : v))])) + ul([rule]),
    ...ch, value, data: { P, D, back, kind, a, b, last },
    explain: p(`방문 순서는 24가지이고, 조건에 맞는 것은 ${fine.length}가지이다. 짧은 구간을 많이 쓰는 순서부터 확인한다.`) + table(["순서", "거리"], fine.filter((x, i, l) => i < 4).map((x) => [nm(x.q), `${[0, ...x.q, ...(back ? [0] : [])].slice(1).map((v, i) => D[[0, ...x.q][i]][v]).join(" + ")} = ${x.d}`])) + p(`조건을 무시하면 ${free.d} km(${nm(free.q)})로 잘못 구한다. 답은 <b>${value} km</b>.`),
  };
}

/** 막힌 칸과 꼭 지날 칸이 있는 격자의 최단 경로 수 */
export function gridPaths(d) {
  const go = (x0, y0, x1, y1) => { const f = range(0, d.h - 1).map(() => Array(d.w).fill(0)); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) f[y][x] = d.block.some(([a, b]) => a === x && b === y) ? 0 : x === x0 && y === y0 ? 1 : (x > x0 ? f[y][x - 1] : 0) + (y > y0 ? f[y - 1][x] : 0); return f; };
  const [vx, vy] = d.via, A = go(0, 0, vx, vy), B = go(vx, vy, d.w - 1, d.h - 1);
  return { a: A[vy][vx], b: B[d.h - 1][d.w - 1], A, B };
}
function grid(r) {
  const d = { w: r.int(5, 6), h: r.int(4, 5) }, cells = product(range(0, d.w - 1), range(0, d.h - 1)).filter(([x, y]) => x + y > 0 && x + y < d.w + d.h - 2);
  const via = r.pick(cells.filter(([x, y]) => x > 0 && y > 0 && x < d.w - 1 && y < d.h - 1)), block = r.sample(cells.filter(([x, y]) => x !== via[0] || y !== via[1]), r.int(3, 4));
  Object.assign(d, { via, block });
  const g = gridPaths(d), value = g.a * g.b, full = gridPaths({ ...d, block: [] }), all = gridPaths({ ...d, via: [0, 0] }).b;
  if (g.a < 2 || g.b < 2 || value < 6 || value > 60) return null;
  const ch = numeric(r, value, [g.a + g.b, full.a * full.b, all, value + g.a, value - g.b].filter((x) => x < value * 4), { min: 2, step: r.pick([1, 2, 3]), fmt: (x) => `${x}가지` });
  if (!ch) return null;
  const draw = (f) => `<table class="grid"><tbody>${range(0, d.h - 1).map((y) => `<tr>${range(0, d.w - 1).map((x) => { const b = block.some(([a, c]) => a === x && c === y); return `<td${b ? ' class="wall"' : x === via[0] && y === via[1] ? ' class="via"' : ""}>${b ? "" : f(x, y)}</td>`; }).join("")}</tr>`).join("")}</tbody></table>`;
  const s = (x, y) => x === 0 && y === 0, e = (x, y) => x === d.w - 1 && y === d.h - 1, v = (x, y) => x === via[0] && y === via[1];
  return {
    ask: "다음 글을 근거로 판단할 때, 로봇이 출발 칸에서 도착 칸까지 이동하는 방법은 모두 몇 가지인가?",
    body: p("로봇이 아래 그림의 출발 칸에서 도착 칸까지 이동한다. 로봇은 한 번에 오른쪽 또는 아래쪽으로 바로 이웃한 칸으로만 이동할 수 있다. 빗금 친 칸에는 들어갈 수 없고, ★ 칸에서는 물건을 실어야 하므로 반드시 ★ 칸을 지나야 한다.") + draw((x, y) => (s(x, y) ? "출발" : e(x, y) ? "도착" : v(x, y) ? "★" : "")),
    ...ch, value, data: d,
    explain: p("각 칸에 ‘왼쪽 칸의 수 + 위쪽 칸의 수’를 적어 나간다. ★까지와 ★부터를 따로 세어 곱한다.") + draw((x, y) => (x <= via[0] && y <= via[1] ? g.A[y][x] : x >= via[0] && y >= via[1] ? g.B[y][x] : "")) + p(`출발 → ★ ${g.a}가지, ★ → 도착 ${g.b}가지. (★ 다음 칸들은 ★을 1로 두고 다시 센 수이다)`, `${g.a} × ${g.b} = <b>${value}가지</b>`),
  };
}

export default { game: [stairs, nim, board], league: [robin, remain], vote: [quorum, ballots], code: [cipher, checksum], path: [tour, grid] };
