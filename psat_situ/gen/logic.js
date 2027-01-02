// 논리: 짝 맞추기, 참·거짓, 순서·자리, 대화로 추리하기
import { HAN, ABC, j, list, sum, range, p, ol, table, box, talk, texts, numeric, bogi, perms, combos, product, pickClues, narrow } from "./kit.js";

/* ========== 짝 맞추기 ========== */
/** 4명 × (요일, 업무): 단서로 하나의 배치를 찾는다 */
function pairing(r) {
  const who = HAN.slice(0, 4), day = ["월요일", "화요일", "수요일", "목요일"];
  const th = r.pick([
    { verb: "발표", obj: ["예산", "인사", "홍보", "감사"], intro: (o) => `사무관 4명(甲~丁)은 월요일부터 목요일까지 하루에 한 명씩, ${o.map((x) => `‘${x}’`).join(", ")} 중 서로 다른 주제를 하나씩 맡아 발표하였다.`, of: (o) => `‘${o}’ 발표자` },
    { verb: "당직", obj: ["커피", "녹차", "홍차", "주스"], intro: (o) => `직원 4명(甲~丁)은 월요일부터 목요일까지 하루에 한 명씩 당직을 섰고, 당직 날 ${list(o)} 중 서로 다른 음료를 하나씩 마셨다.`, of: (o) => `${j(o, "을")} 마신 사람` },
    { verb: "출장", obj: ["세종", "부산", "대전", "광주"], intro: (o) => `주무관 4명(甲~丁)은 월요일부터 목요일까지 하루에 한 명씩, ${list(o)} 중 서로 다른 지역으로 출장을 갔다.`, of: (o) => `${j(o, "으로")} 출장 간 사람` },
  ]);
  const P = perms([0, 1, 2, 3]), worlds = product(P, P).map(([d, o]) => ({ d, o })); // d[사람]=요일, o[사람]=업무
  const s = r.pick(worlds), at = (w, o) => w.d[w.o.indexOf(o)]; // 업무 o의 요일
  const T = th.obj, D = day, pool = [];
  for (let a = 0; a < 4; a++) {
    for (let k = 0; k < 4; k++) {
      if (s.d[a] !== k) pool.push({ t: `${j(who[a], "은")} ${D[k]}에 ${th.verb}하지 않았다.`.replace("당직하지", "당직을 서지").replace("출장하지", "출장을 가지"), ok: (w) => w.d[a] !== k });
      if (s.o[a] !== k) pool.push({ t: `${j(who[a], "은")} ${j(th.of(T[k]), "이")} 아니다.`, ok: (w) => w.o[a] !== k });
      if (at(s, k) !== a) pool.push({ t: `${D[a]}에 ${th.verb}한 사람은 ${j(th.of(T[k]), "이")} 아니다.`.replace("당직한", "당직을 선").replace("출장한", "출장을 간"), ok: (w) => at(w, k) !== a });
      const o = k;
      if (s.d[a] < at(s, o)) pool.push({ t: `${j(who[a], "은")} ${th.of(T[o])}보다 먼저 ${th.verb}했다.`.replace("당직했다", "당직을 섰다").replace("출장했다", "출장을 갔다"), ok: (w) => w.d[a] < at(w, o) });
      if (s.d[a] === at(s, o) + 1) pool.push({ t: `${j(who[a], "은")} ${th.of(T[o])}의 바로 다음 날 ${th.verb}했다.`.replace("당직했다", "당직을 섰다").replace("출장했다", "출장을 갔다"), ok: (w) => w.d[a] === at(w, o) + 1 });
    }
    for (let b = a + 1; b < 4; b++) {
      if (Math.abs(s.d[a] - s.d[b]) === 1) pool.push({ t: `${j(who[a], "과")} ${j(who[b], "은")} 이틀 연속으로 이어서 ${th.verb}했다.`.replace("당직했다", "당직을 섰다").replace("출장했다", "출장을 갔다"), ok: (w) => Math.abs(w.d[a] - w.d[b]) === 1 });
      for (let k = 0; k < 4; k++) if (s.o[a] === k || s.o[b] === k) pool.push({ t: `${j(who[a], "과")} ${who[b]} 중 한 명은 ${j(th.of(T[k]), "이다")}.`, ok: (w) => w.o[a] === k || w.o[b] === k });
      if (at(s, a) + 1 === at(s, b)) pool.push({ t: `${j(th.of(T[b]), "은")} ${th.of(T[a])}의 바로 다음 날 ${th.verb}했다.`.replace("당직했다", "당직을 섰다").replace("출장했다", "출장을 갔다"), ok: (w) => at(w, a) + 1 === at(w, b) });
    }
    pool.push({ d: 1, t: `${j(who[a], "은")} ${D[s.d[a]]}에 ${th.verb}했다.`.replace("당직했다", "당직을 섰다").replace("출장했다", "출장을 갔다"), ok: (w) => w.d[a] === s.d[a] });
  }
  const clues = pickClues(r, worlds, pool, { min: 4, max: 6, direct: 1 });
  if (!clues) return null;
  const fact = (a, k, o) => `${who[a]} – ${D[k]} – ${T[o]}`;
  const told = clues.filter((c) => c.d).map((c) => who.findIndex((x) => c.t.startsWith(x)));
  const right = r.pick(range(0, 3).filter((a) => !told.includes(a))), value = fact(right, s.d[right], s.o[right]);
  const wrong = product(range(0, 3), range(0, 3), range(0, 3)).filter(([a, k, o]) => (s.d[a] === k) !== (s.o[a] === o)).map(([a, k, o]) => fact(a, k, o));
  const ch = texts(r, value, r.shuffle(wrong));
  if (!ch) return null;
  ch.choices.sort();
  ch.answer = ch.choices.indexOf(value);
  const facts = (w) => range(0, 3).flatMap((a) => [...(w.every((x) => x.d[a] === w[0].d[a]) ? [`${who[a]} ${D[w[0].d[a]]}`] : []), ...(w.every((x) => x.o[a] === w[0].o[a]) ? [`${who[a]} ${T[w[0].o[a]]}`] : [])]);
  const show = (w) => range(0, 3).map((k) => { const a = w.d.indexOf(k); return `${D[k][0]} ${who[a]}(${T[w.o[a]]})`; }).join(", ");
  return {
    ask: "다음 글을 근거로 판단할 때, 옳게 짝지은 것은?",
    body: p(th.intro(T)) + ol(clues.map((c) => c.t)),
    ...ch, value, data: { sol: s, clues: clues.map((c) => c.t), who, D, T },
    explain: narrow(worlds, clues, { facts, show }) + table(["요일", ...D], [["사람", ...range(0, 3).map((k) => who[s.d.indexOf(k)])], ["내용", ...range(0, 3).map((k) => T[s.o[s.d.indexOf(k)]])]]),
  };
}

/** 알레르기 원인: 증상이 나온 날과 나오지 않은 날을 비교 */
function allergy(r) {
  const I = r.sample(["밀가루", "우유", "달걀", "아몬드", "옥수수가루", "식용유", "대두", "참깨"], 6), who = HAN.slice(0, 4), D = ["월요일", "화요일", "수요일", "목요일", "금요일"];
  const menu = D.map(() => r.sample(range(0, 5), r.int(2, 4)).sort()), cause = r.sample(range(0, 5), 4).map((x, i) => (i === 3 && r.chance(0.4) ? null : x));
  cause[3] ??= cause[r.int(0, 2)];
  const q = r.int(1, 3), known = [menu[q][0]], hide = menu[q].length - 1;
  if (hide < 1 || hide > 2) return null;
  const sick = D.map((_, k) => range(0, 3).filter((a) => menu[k].includes(cause[a])));
  if (who.some((_, a) => sick.every((x) => !x.includes(a)) || sick.every((x) => x.includes(a)))) return null;
  // 가능한 세계: 모르는 재료 × 사람별 원인
  const worlds = combos(range(0, 5).filter((i) => !known.includes(i)), hide).flatMap((h) => {
    const m = menu.map((x, k) => (k === q ? [...known, ...h] : x));
    const c = range(0, 3).map((a) => range(0, 5).filter((i) => m.every((x, k) => x.includes(i) === sick[k].includes(a))));
    return product(...c).map((cs) => ({ h, c: cs }));
  });
  if (worlds.length < 2 || worlds.length > 12) return null;
  const all = (f) => worlds.every(f), day = D[q], stm = [];
  range(0, 3).forEach((a) => {
    const c = [...new Set(worlds.map((w) => w.c[a]))];
    const t = r.pick(c), names = c.map((i) => I[i]).join(" 또는 ");
    stm.push({ t: `${who[a]}의 알레르기 원인은 ${I[t]}이다.`.replace(`${I[t]}이다`, j(I[t], "이다")), ok: c.length === 1, why: c.length === 1 ? `증상이 나온 날에는 모두 있고 나오지 않은 날에는 없는 재료는 ${I[t]}뿐이다.` : `${names}일 수 있어 확정할 수 없다.` });
    if (c.length === 1) { const o = r.pick(range(0, 5).filter((i) => i !== t)); stm.push({ t: `${who[a]}의 알레르기 원인은 ${j(I[o], "이다")}.`, ok: false, why: `${who[a]}의 증상과 일치하는 재료는 ${I[t]}이다.`.replace(`${I[t]}이다`, j(I[t], "이다")) }); }
  });
  range(0, 5).filter((i) => !known.includes(i)).forEach((i) => {
    const n = worlds.filter((w) => w.h.includes(i)).length;
    stm.push({ t: `${day}에 제공된 빵의 확인되지 않은 재료 중에는 ${j(I[i], "이")} 있다.`, ok: n === worlds.length, why: n === worlds.length ? `증상을 설명하려면 ${day} 빵에 ${j(I[i], "이")} 꼭 있어야 한다.` : n ? "들어 있지 않아도 증상이 모두 설명된다." : `${j(I[i], "이")} 들어 있었다면 ${day}에 나타난 증상과 맞지 않는다.` });
    if (n && n < worlds.length) range(0, 3).forEach((a) => {
      const sub = [...new Set(worlds.filter((w) => w.h.includes(i)).map((w) => w.c[a]))], full = new Set(worlds.map((w) => w.c[a]));
      if (sub.length < full.size) { const t = r.pick([...full]); stm.push({ hard: 1, t: `만약 ${day} 빵에 ${j(I[i], "이")} 들어 있었다면, ${who[a]}의 알레르기 원인은 ${j(I[t], "이다")}.`, ok: sub.length === 1 && sub[0] === t, why: sub.length === 1 ? `그 경우 ${who[a]}의 원인은 ${j(I[sub[0]], "으로")} 정해진다.` : `그래도 ${sub.map((x) => I[x]).join(" 또는 ")} 중 하나로 정해지지 않는다.` }); }
    });
  });
  const hard = stm.filter((x) => x.hard), easy = stm.filter((x) => !x.hard);
  if (!hard.length) return null;
  const pick = [r.pick(hard), ...r.sample(easy, 2)];
  if (new Set(pick.map((x) => x.t.slice(0, 14))).size < 3) return null;
  const b = bogi(r, pick);
  if (!b) return null;
  return {
    ask: "다음 글을 근거로 판단할 때, &lt;보기&gt;에서 옳은 것만을 모두 고르면?",
    body: p("A회사의 모든 직원은 매일 아침 회사에서 요일별로 제공되는 빵을 먹었다. 직원 甲, 乙, 丙, 丁은 각각 한 가지 재료에 대해서만 알레르기가 있으며, 그 재료가 든 빵을 먹은 날에는 반드시 당일에 증상이 나타나고 그 밖의 날에는 증상이 없다. " + `빵의 재료는 ${list(I)}의 6가지 중 일부이다. 요일별 빵의 재료와 증상이 나타난 사람은 다음과 같으나, ${day} 빵의 재료 중 ${["", "한", "두"][hide]} 가지는 확인되지 않았다.`) +
      table(["요일", "재료", "증상이 나타난 사람"], menu.map((m, k) => [D[k], list(k === q ? [...known.map((i) => I[i]), ...Array(hide).fill("?")] : m.map((i) => I[i])), list(sick[k].map((a) => who[a])) || "없음"])) + b.body,
    choices: b.choices, answer: b.answer, value: b.value, data: { I, menu: menu.map((m, k) => (k === q ? known : m)), q, hide, sick },
    explain: p("각 사람마다 ‘증상이 나온 날에는 모두 들어 있고, 나오지 않은 날에는 들어 있지 않은’ 재료를 찾는다.") + table(["", "가능한 원인"], who.map((w, a) => [w, [...new Set(worlds.map((x) => x.c[a]))].map((i) => I[i]).join(" 또는 ")])) + b.explain,
  };
}

/* ========== 참·거짓 ========== */
/** 5명 중 범인 1명, 거짓말쟁이 k명 */
export function liarWorlds(says, k) {
  const n = says.length, out = [];
  for (let c = 0; c < n; c++) for (let m = 0; m < 2 ** n; m++) {
    const truth = range(0, n - 1).map((i) => !!((m >> i) & 1));
    const val = (s) => (s.k === "is" ? s.a.includes(c) : s.k === "not" ? !s.a.includes(c) : s.k === "lie" ? !truth[s.a[0]] : truth[s.a[0]]);
    if (says.every((s, i) => val(s) === truth[i]) && truth.filter((x) => !x).length === k) out.push({ c, truth });
  }
  return out;
}
function liar(r) {
  const n = 5, who = HAN.slice(0, n), k = r.int(1, 3);
  const th = r.pick([["비품 창고의 유리창을 깬 사람은 이들 중 한 명이다.", "유리창을 깬 사람"], ["이들 중 한 명이 회의실 열쇠를 가져갔다.", "열쇠를 가져간 사람"], ["이들 중 한 명이 기밀문서를 유출하였다.", "문서를 유출한 사람"], ["이들 중 한 명만 승진하였다.", "승진한 사람"]]);
  const others = (i) => range(0, n - 1).filter((x) => x !== i);
  const says = range(0, n - 1).map((i) => {
    const t = r.pick(["is", "is2", "not", "not", "self", "lie", "lie", "true"]);
    if (t === "is") return { k: "is", a: [r.pick(others(i))] };
    if (t === "is2") return { k: "is", a: r.sample(others(i), 2).sort() };
    if (t === "not") return { k: "not", a: [r.pick(others(i))] };
    if (t === "self") return { k: "not", a: [i] };
    return { k: t, a: [r.pick(others(i))] };
  });
  const key = says.map((s) => s.k + s.a);
  if (new Set(key).size < n || says.filter((s) => s.k === "lie" || s.k === "true").length < 1 || says.filter((s) => s.k === "lie" || s.k === "true").length > 2) return null;
  const w = liarWorlds(says, k);
  if (new Set(w.map((x) => x.c)).size !== 1 || w.length !== 1) return null;
  // 거짓말 수 조건을 빼면 범인이 정해지지 않아야 한다
  if (new Set([0, 1, 2, 3, 4, 5].flatMap((q) => liarWorlds(says, q)).map((x) => x.c)).size < 3) return null;
  const line = (s, i) => (s.k === "lie" ? `${who[s.a[0]]}의 말은 거짓입니다.` : s.k === "true" ? `${who[s.a[0]]}의 말은 참입니다.` : s.a[0] === i ? `저는 ${j(th[1], "이")} 아닙니다.` : s.k === "is" ? `${j(th[1], "은")} ${s.a.map((x) => who[x]).join(" 아니면 ")}입니다.` : `${j(who[s.a[0]], "은")} ${j(th[1], "이")} 아닙니다.`);
  const { c, truth } = w[0];
  const rows = range(0, n - 1).map((x) => {
    const fixed = says.map((s) => (s.k === "is" ? s.a.includes(x) : s.k === "not" ? !s.a.includes(x) : null));
    for (let t = 0; t < n; t++) says.forEach((s, i) => { if (fixed[i] === null && fixed[s.a[0]] !== null) fixed[i] = s.k === "lie" ? !fixed[s.a[0]] : fixed[s.a[0]]; });
    const un = fixed.some((v) => v === null), lies = fixed.filter((v) => v === false).length;
    return [`${j(who[x], "이라")}면`, ...fixed.map((v) => (v === null ? "?" : v ? "참" : "거짓")), un ? "말이 서로 맞물려 모순" : `${lies}명${lies === k ? " ○" : " ✕"}`];
  });
  return {
    ask: `다음 글을 근거로 판단할 때, ${j(th[1], "은")}?`,
    body: p(`甲~戊 5명이 다음과 같이 말하였다. ${th[0]} 5명은 모두 누가 그 사람인지 알고 있으며, 이들 중 ${k === 1 ? "한 명만 거짓을 말하고 나머지 4명은 참을" : `${["", "", "두", "세"][k]} 명은 거짓을 말하고 나머지 ${n - k}명은 참을`} 말하였다.`) + talk(says.map((s, i) => [who[i], line(s, i)])),
    choices: who, answer: c, value: who[c], data: { says, k },
    explain: p("한 사람씩 그 사람이라고 가정하고 각자의 말이 참인지 거짓인지 표로 정리한다.") + table(["가정", ...who.map((x) => `${x}의 말`), "거짓말한 사람"], rows) + p(`거짓말한 사람이 정확히 ${k}명인 경우는 ${who[c]}일 때뿐이다. 거짓을 말한 사람은 ${list(who.filter((_, i) => !truth[i]))}.`),
  };
}

/** 두 진술 중 하나만 맞다 */
function halfTrue(r) {
  const X = ABC.slice(0, 5), th = r.pick([{ v: ["삼각형", "사각형", "오각형", "육각형", "원"], i: "5개의 도형 A~E는 각각 삼각형, 사각형, 오각형, 육각형, 원 중 서로 다른 하나의 모양이다. 학생들에게 아주 짧은 시간 동안 도형을 보여 준 뒤 모양을 2개씩 말하게 하였더니", n: ["지영", "종형", "미석", "길원", "수연"], t: "도형의 모양" },
    { v: ["1위", "2위", "3위", "4위", "5위"], i: "육상 대회 결승에 5명의 선수 A~E가 출전하여 1위부터 5위까지 순위가 정해졌고 동순위는 없었다. 관중들에게 순위를 2개씩 예측하게 하였더니", n: ["민서", "현우", "지아", "도윤", "서준"], t: "선수의 순위" },
    { v: ["세종", "부산", "대전", "광주", "강릉"], i: "5명의 직원 A~E는 각각 세종, 부산, 대전, 광주, 강릉 중 서로 다른 지역으로 발령받았다. 동료들에게 발령지를 2개씩 추측하게 하였더니", n: ["은비", "태오", "하늘", "주원", "유나"], t: "직원의 발령지" }]);
  const P = perms([0, 1, 2, 3, 4]), s = r.pick(P), n = r.int(4, 5);
  const says = range(1, n).map(() => {
    const a = r.int(0, 4), b = r.pick(range(0, 4).filter((x) => x !== a)), v = r.pick(range(0, 4).filter((x) => x !== s[b] && x !== s[a]));
    return [[a, s[a]], [b, v]].sort((x, y) => x[0] - y[0]);
  });
  const ok = (w) => says.every((q) => q.filter(([x, v]) => w[x] === v).length === 1);
  const sol = P.filter(ok);
  if (sol.length !== 1 || new Set(says.map(String)).size < n || new Set(says.map((q) => String(q.find(([x, v]) => s[x] === v)))).size < 3) return null;
  const f = (x, v) => `${X[x]} = ${th.v[v]}`, [a, b] = r.sample(range(0, 4), 2).sort();
  const value = `${f(a, s[a])}, ${f(b, s[b])}`, wrong = [];
  for (const [x, y] of combos(range(0, 4), 2)) for (let u = 0; u < 5; u++) for (let v = 0; v < 5; v++) if (u !== v && (s[x] === u) !== (s[y] === v)) wrong.push(`${f(x, u)}, ${f(y, v)}`);
  const seen = says.flat().map(([x, v]) => f(x, v));
  const ch = texts(r, value, r.shuffle(wrong.filter((w) => w.split(", ").every((q) => seen.includes(q) || q === f(Number(ABC.indexOf(q[0])), s[ABC.indexOf(q[0])])))));
  if (!ch) return null;
  // 첫 사람의 두 진술로 경우를 나눈다
  const branch = says[0].map(([x, v], k) => {
    const other = says[0][1 - k], rest = P.filter((w) => w[x] === v && w[other[0]] !== other[1]);
    let left = rest, used = [];
    for (let i = 1; i < n && left.length; i++) { const nx = left.filter((w) => says[i].filter(([y, u]) => w[y] === u).length === 1); if (nx.length < left.length) used.push(th.n[i]); left = nx; }
    return `${th.n[0]}의 말 중 ‘${f(x, v)}’ 쪽이 맞다면: ${left.length ? `${list(used)}의 말까지 모두 성립한다.` : `${used.at(-1)}의 말에서 모순이 생긴다.`}`;
  });
  return {
    ask: `다음 글을 근거로 판단할 때, ${j(th.t, "으로")} 옳게 짝지은 것은?`,
    body: p(`${th.i} 다음과 같이 대답하였고, 모두 2개 중 하나씩만 정확하게 맞혔다.`) + talk(says.map((q, i) => [th.n[i], q.map(([x, v]) => f(x, v)).join(", ")])),
    ...ch, value, data: { says, v: th.v },
    explain: p("한 사람의 말에서 어느 쪽이 맞는지 나누어 가정하고, 같은 값을 둘이 가질 수 없다는 점으로 모순을 찾는다.", ...branch, `확정: ${list(s.map((v, x) => f(x, v)))}`),
  };
}

/* ========== 순서·자리 ========== */
function order(r) {
  const n = r.chance(0.6) ? 6 : 5, who = HAN.slice(0, n), P = perms(range(0, n - 1)); // w[사람] = 순위(0부터)
  const s = r.pick(P), th = r.pick([{ i: `${n}명(${who[0]}~${who[n - 1]})이 마라톤 대회에 참가하여 모두 완주하였으며, 동시에 들어온 사람은 없었다.`, v: "들어왔다", q: "들어온 사람" }, { i: `민원실에 ${n}명(${who[0]}~${who[n - 1]})이 한 명씩 차례로 도착하였다.`, v: "도착하였다", q: "도착한 사람" }, { i: `${n}명(${who[0]}~${who[n - 1]})이 면접장에 한 명씩 차례로 들어갔다.`, v: "들어갔다", q: "들어간 사람" }]);
  const ord = ["첫", "두", "세", "네", "다섯", "여섯"].map((x) => `${x} 번째`), pool = [];
  for (let a = 0; a < n; a++) {
    for (let b = 0; b < n; b++) if (a !== b) {
      const g = s[b] - s[a];
      if (g > 0) pool.push({ t: `${j(who[a], "은")} ${who[b]}보다 먼저 ${th.v}.`, ok: (w) => w[a] < w[b] });
      if (g === 1) pool.push({ t: `${who[a]} 바로 다음에 ${j(who[b], "이")} ${th.v}.`, ok: (w) => w[b] - w[a] === 1 });
      if (a < b && Math.abs(g) > 1) pool.push({ t: `${j(who[a], "과")} ${who[b]} 사이에 ${["", "한", "두", "세", "네"][Math.abs(g) - 1]} 명이 ${th.v}.`, ok: (w) => Math.abs(w[a] - w[b]) === Math.abs(g) });
      if (a < b && Math.abs(g) > 1) pool.push({ t: `${j(who[a], "과")} ${j(who[b], "은")} 연달아 ${th.v.replace("왔다", "오지 않았다").replace("하였다", "하지 않았다").replace("갔다", "가지 않았다")}.`, ok: (w) => Math.abs(w[a] - w[b]) !== 1 });
    }
    if (s[a] > 0 && s[a] < n - 1) pool.push({ t: `${j(who[a], "은")} 첫 번째로도 마지막으로도 ${th.v.replace("왔다", "오지 않았다").replace("하였다", "하지 않았다").replace("갔다", "가지 않았다")}.`, ok: (w) => w[a] > 0 && w[a] < n - 1 });
    pool.push({ t: `${j(who[a], "은")} ${s[a] % 2 ? "짝수" : "홀수"} 번째로 ${th.v}.`, ok: (w) => w[a] % 2 === s[a] % 2 });
    pool.push({ d: 1, t: `${j(who[a], "은")} ${ord[s[a]]}로 ${th.v}.`, ok: (w) => w[a] === s[a] });
  }
  const clues = pickClues(r, P, pool, { min: 4, max: n === 6 ? 6 : 5, direct: 1 });
  if (!clues) return null;
  // 단서가 답을 그대로 말해 주는 자리는 묻지 않는다
  const told = clues.filter((c) => c.d).map((c) => range(0, n - 1).find((a) => c.t.startsWith(who[a])));
  const spots = range(1, n - 2).filter((q) => !told.includes(s.indexOf(q)));
  const k = r.pick(spots), ans = s.indexOf(k), ch = texts(r, who[ans], who, who);
  const facts = (w) => range(0, n - 1).filter((a) => w.every((x) => x[a] === w[0][a])).map((a) => `${who[a]} ${w[0][a] + 1}번째`);
  const show = (w) => range(0, n - 1).map((q) => who[w.indexOf(q)]).join("");
  return {
    ask: `다음 글을 근거로 판단할 때, ${ord[k]}로 ${j(th.q, "은")}?`,
    body: p(th.i) + ol(clues.map((c) => c.t)), ...ch, value: who[ans], data: { n, k, clues: clues.map((c) => c.t) },
    explain: narrow(P, clues, { facts, show, limit: 8 }) + p(`순서는 ${range(0, n - 1).map((q) => who[s.indexOf(q)]).join(" → ")}. ${ord[k]}는 <b>${who[ans]}</b>.`),
  };
}

/** 원탁 6자리: 시계 방향 0~5, 첫 사람을 0에 고정 */
function round(r) {
  const n = 6, who = HAN.slice(0, n), P = perms([1, 2, 3, 4, 5]).map((x) => [0, ...x]), s = r.pick(P);
  const gap = (w, a, b) => (w[b] - w[a] + n) % n, pool = [];
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (a !== b) {
    const g = gap(s, a, b), near = (w) => [1, 5].includes(gap(w, a, b));
    if (g === 1) pool.push({ t: `${who[a]}에서 시계 방향으로 바로 다음 자리에는 ${j(who[b], "이")} 앉아 있다.`, ok: (w) => gap(w, a, b) === 1 });
    if (g === 2) pool.push({ t: `${who[a]}에서 시계 방향으로 두 번째 자리에는 ${j(who[b], "이")} 앉아 있다.`, ok: (w) => gap(w, a, b) === 2 });
    if (a < b) {
      if (g === 3) pool.push({ t: `${j(who[a], "과")} ${j(who[b], "은")} 마주 보고 앉아 있다.`, ok: (w) => gap(w, a, b) === 3 });
      else pool.push({ t: `${j(who[a], "과")} ${j(who[b], "은")} 마주 보고 앉아 있지 않다.`, ok: (w) => gap(w, a, b) !== 3 });
      if (near(s)) pool.push({ t: `${j(who[a], "과")} ${j(who[b], "은")} 이웃하여 앉아 있다.`, ok: near });
      else pool.push({ t: `${j(who[a], "과")} ${j(who[b], "은")} 이웃하여 앉아 있지 않다.`, ok: (w) => !near(w) });
      for (let c = 0; c < n; c++) if (c !== a && c !== b && near(s) && gap(s, a, c) !== 0 && [1, 5].includes(gap(s, c, b)) && [2, 4].includes(gap(s, a, c))) pool.push({ t: `${j(who[b], "은")} ${j(who[a], "과")} ${who[c]} 사이에 앉아 있다.`, ok: (w) => [1, 5].includes(gap(w, a, b)) && [1, 5].includes(gap(w, c, b)) });
    }
  }
  const clues = pickClues(r, P, pool, { min: 4, max: 6 });
  if (!clues) return null;
  const a = r.int(0, n - 1), [label, g] = r.pick([["시계 방향으로 바로 다음 자리에", 1], ["시계 반대 방향으로 바로 다음 자리에", 5], ["마주 보는 자리에", 3]]);
  const b = range(0, n - 1).find((x) => gap(s, a, x) === g);
  // 물음의 답을 단서가 그대로 말해 주면 쓰지 않는다
  if (clues.some((c) => c.t.includes(who[a]) && c.t.includes(who[b]) && !/않다/.test(c.t))) return null;
  const order = who.filter((_, i) => i !== a), ch = { choices: order, answer: order.indexOf(who[b]) };
  const show = (w) => range(0, n - 1).map((q) => who[w.indexOf(q)]).join("–");
  return {
    ask: `다음 글을 근거로 판단할 때, ${who[a]}${g === 3 ? j(who[a], "과").slice(1) : "에서"} ${label} 앉아 있는 사람은?`,
    body: p("6명(甲~己)이 정육각형 탁자의 각 변에 한 명씩, 모두 탁자의 가운데를 바라보고 앉아 있다.") + ol(clues.map((c) => c.t)), ...ch, value: who[b], data: { a, g, clues: clues.map((c) => c.t) },
    explain: p("甲의 자리를 고정하고 나머지를 시계 방향으로 적는다.") + narrow(P, clues, { facts: () => [], show, limit: 6 }) + p(`시계 방향으로 ${show(s)}. 따라서 <b>${who[b]}</b>.`),
  };
}

/* ========== 대화로 추리 ========== */
/** 달과 날짜를 나눠 아는 두 사람 */
export function cheryl(c, mode) {
  const M = (x) => c.filter((y) => y[0] === x), D = (x, l = c) => l.filter((y) => y[1] === x);
  const s1 = c.filter(([m]) => M(m).length > 1 && (mode === 2 || M(m).every(([, d]) => D(d).length > 1)));
  const s2 = s1.filter(([, d]) => (mode === 2 || D(d).length > 1) && D(d, s1).length === (mode === 2 ? D(d, s1).length : 1) && (mode !== 2 || D(d, s1).length > 1));
  const s3 = s2.filter(([m]) => s2.filter((y) => y[0] === m).length === 1);
  return [s1, s2, s3];
}
function meeting(r) {
  const months = r.sample([3, 4, 5, 6, 7, 8, 9, 10, 11], 4).sort((a, b) => a - b), days = r.sample(range(3, 28), 6).sort((a, b) => a - b);
  const all = product(months, days), c = r.sample(all, r.int(10, 13)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (months.some((m) => c.filter((x) => x[0] === m).length < 2)) return null;
  const mode = r.chance(0.65) ? 1 : 2, [s1, s2, s3] = cheryl(c, mode);
  if (s3.length !== 1 || s2.length < 3 || s1.length === c.length && mode === 1 || s1.length < 4) return null;
  const f = ([m, d]) => `${m}월 ${d}일`, value = f(s3[0]);
  const same = c.filter((x) => x[0] === s3[0][0] || x[1] === s3[0][1]).map(f), ch = texts(r, value, [...s2.map(f), ...same], c.map(f));
  if (!ch) return null;
  const T = (l) => table(["월", "일"], months.filter((m) => l.some((x) => x[0] === m)).map((m) => [`${m}월`, l.filter((x) => x[0] === m).map((x) => `${x[1]}일`).join(", ")]));
  const lines = mode === 1
    ? [["甲", "나는 회의 날짜를 아직 모르겠어. 그렇지만 너도 모른다는 것은 확실히 알아."], ["乙", "처음에는 나도 몰랐는데, 네 말을 들으니 이제 회의 날짜를 알겠어."], ["甲", "그래? 그럼 나도 이제 회의 날짜를 알겠어."]]
    : [["甲", "나는 회의 날짜를 아직 모르겠어."], ["乙", "네 말을 듣고도 나는 회의 날짜를 모르겠어."], ["甲", "그래? 네 말을 들으니 나는 이제 회의 날짜를 알겠어."]];
  const why = mode === 1
    ? [`甲이 乙도 모른다고 확신하려면, 그 달의 모든 날짜가 다른 달에도 있어야 한다. 한 달에만 나오는 날짜(${list([...new Set(days)].filter((d) => c.filter((x) => x[1] === d).length === 1).map((d) => `${d}일`))})가 있는 달은 제외한다.`, "남은 날짜 가운데 일(日)이 한 번만 나오는 것만 남긴다.", "그중 그 달에 하나만 남은 날짜가 답이다."]
    : ["각 달에 날짜가 2개 이상이므로 甲은 모른다. 이 말에서 제외되는 날짜는 없다.", "乙이 모르므로 일(日)이 한 번만 나오는 날짜를 지운다.", "남은 날짜 중 그 달에 하나만 남은 날짜가 답이다."];
  return {
    ask: "다음 글을 근거로 판단할 때, 회의 날짜는?",
    body: p(`A과는 회의 날짜를 아래 ${c.length}개 날짜 중 하나로 정하고, 甲에게는 월(月)만, 乙에게는 일(日)만 알려 주었다. 甲과 乙은 아래 표와 상대방이 무엇을 들었는지 알고 있으며, 논리적으로 추론하여 다음과 같이 차례로 말하였다.`) + T(c) + talk(lines),
    ...ch, value, data: { c, mode },
    explain: p(`① ${why[0]}`) + T(s1) + p(`② ${why[1]}`) + T(s2) + p(`③ ${why[2]} → <b>${value}</b>`),
  };
}

/** 세 장의 카드: 합만 알고 서로의 말을 듣는다. v는 말하는 사람이 자기 수를 보고 생각하는 경우들 */
const big = (x) => x.indexOf(Math.max(...x)), small = (x) => x.indexOf(Math.min(...x));
const SAY = {
  noMax: { t: "나는 누가 가장 큰 수를 받았는지 모르겠어.", ok: (v) => new Set(v.map(big)).size > 1 },
  noMin: { t: "나는 누가 가장 작은 수를 받았는지 모르겠어.", ok: (v) => new Set(v.map(small)).size > 1 },
  iMax: { t: "내 수가 셋 중에서 가장 크다는 것을 확실히 알겠어.", ok: (v, i) => v.every((x) => big(x) === i) },
  iMin: { t: "내 수가 셋 중에서 가장 작다는 것을 확실히 알겠어.", ok: (v, i) => v.every((x) => small(x) === i) },
  iMid: { t: "내 수가 셋 중에서 두 번째로 크다는 것을 확실히 알겠어.", ok: (v, i) => v.every((x) => big(x) !== i && small(x) !== i) },
  notMax: { t: "내 수가 셋 중에서 가장 크지는 않다는 것을 확실히 알겠어.", ok: (v, i) => v.every((x) => big(x) !== i) },
  notMin: { t: "내 수가 셋 중에서 가장 작지는 않다는 것을 확실히 알겠어.", ok: (v, i) => v.every((x) => small(x) !== i) },
  all: { t: "이제 나는 세 사람의 수를 모두 알겠어.", ok: (v) => v.length === 1 },
};
const TELL = Object.keys(SAY).filter((k) => k !== "all"), memo = new Map();
export const cardWorlds = (S, n) => product(range(1, n), range(1, n), range(1, n)).filter((x) => sum(x) === S && new Set(x).size === 3);
export function announce(w, i, key) {
  const by = new Map();
  for (const x of w) by.set(x[i], [...(by.get(x[i]) || []), x]);
  const say = new Map([...by].map(([v, l]) => [v, SAY[key].ok(l, i)]));
  return w.filter((x) => say.get(x[i]));
}
/** 합 S, 수 1~n일 때 세 마디로 답이 하나로 정해지는 대화를 모두 찾는다 */
function cardTalks(S, n) {
  const id = `${S}-${n}`, out = [];
  if (memo.has(id)) return memo.get(id);
  const all = cardWorlds(S, n);
  for (const a of TELL) {
    const w1 = announce(all, 0, a);
    if (w1.length === all.length || w1.length > 24) continue;
    for (const b of TELL) {
      const w2 = announce(w1, 1, b);
      if (w2.length < 3 || w2.length > 14 || w2.length > w1.length - 2) continue;
      const w3 = announce(w2, 2, "all");
      if (w3.length === 1) out.push([[0, a, w1], [1, b, w2], [2, "all", w3]]);
    }
  }
  memo.set(id, out);
  return out;
}
function cards(r) {
  const n = r.int(7, 12), S = r.int(8, 3 * n - 4), talks = cardTalks(S, n);
  if (!talks.length) return null;
  const log = r.pick(talks), s = log[2][2][0], mode = r.int(0, 3), get = (x) => (mode === 3 ? x[0] * x[1] : x[mode]), value = get(s);
  const ch = numeric(r, value, log[1][2].map(get), { min: 1, max: mode === 3 ? n * (n - 1) : n });
  if (!ch) return null;
  return {
    ask: `다음 글을 근거로 판단할 때, ${mode === 3 ? "甲과 乙이 받은 카드에 적힌 수의 곱은?" : `${j(HAN[mode], "이")} 받은 카드에 적힌 수는?`}`,
    body: p(`1부터 ${n}까지의 자연수가 하나씩 적힌 카드 ${n}장이 있다. 甲, 乙, 丙은 카드를 한 장씩 받아 자신의 카드에 적힌 수만 확인하였다. 진행자는 세 사람에게 “세 사람이 받은 카드에 적힌 수의 합은 ${S}입니다.”라고 알려 주었다. 세 사람은 모두 논리적으로 추론하며, 다음과 같이 차례로 말하였다.`) + talk(log.map(([i, k]) => [HAN[i], SAY[k].t])),
    ...ch, value, data: { n, S, says: log.map(([i, k]) => SAY[k].t), mode },
    explain: p(`합이 ${S}인 (甲, 乙, 丙)은 모두 ${cardWorlds(S, n).length}가지이다. 말한 사람이 자기 수를 보고 그렇게 말할 수 있는 경우만 남긴다.`) + `<ol class="steps">${log.map(([i, , l]) => { const v = [...new Set(l.map((x) => x[i]))].sort((a, b) => a - b); return `<li><b>${HAN[i]}의 말</b> → ${HAN[i]}의 수는 ${list(v)}${v.length > 1 ? " 중 하나" : ""}: ${l.map((x) => `(${x.join(", ")})`).join(" ")}</li>`; }).join("")}</ol>` + p(`甲 ${s[0]}, 乙 ${s[1]}, 丙 ${s[2]}. 구하는 값은 <b>${value}</b>.`),
  };
}

/** 나이의 곱과 합: [말, 그 말에 맞는 나이(작은 순)] */
const HINT = {
  one: ["맏이는 다른 두 아이와 나이 차이가 나서 집에서는 혼자 논다", (x) => x[2] > x[1]],
  twin: ["맏이는 쌍둥이 동생이 있어서 둘이 나이가 같다", (x) => x[2] === x[1]],
  some: ["아이들 중에 쌍둥이가 있다", (x) => x[0] === x[1] || x[1] === x[2]],
  none: ["아이들 중에 쌍둥이는 없다", (x) => x[0] < x[1] && x[1] < x[2]],
  odd: ["막내의 나이는 홀수이다", (x) => x[0] % 2 === 1],
  even: ["막내의 나이는 짝수이다", (x) => x[0] % 2 === 0],
  near: ["맏이와 막내의 나이 차이는 10살이 되지 않는다", (x) => x[2] - x[0] < 10],
  far: ["맏이와 막내의 나이 차이는 10살 이상이다", (x) => x[2] - x[0] >= 10],
};
let FAMILY; // 힌트 하나로 답이 정해지는 (나이 상한, 곱, 힌트). 처음 쓸 때 한 번만 찾는다
function families() {
  return [13, 15, 17, 19].flatMap((max) => {
    const by = new Map();
    for (const a of range(1, max)) for (const b of range(a, max)) for (const c of range(b, max)) by.set(a * b * c, [...(by.get(a * b * c) || []), [a, b, c]]);
    return [...by].filter(([, all]) => all.length >= 4).flatMap(([P, all]) => {
      const amb = all.filter((x) => all.filter((y) => sum(y) === sum(x)).length > 1);
      return Object.keys(HINT).filter((k) => amb.length && amb.filter(HINT[k][1]).length === 1).map((key) => ({ max, P, all, amb, key }));
    });
  });
}
function ages(r) {
  const { max, P, all, amb, key } = r.pick((FAMILY ??= families())), s = amb.find(HINT[key][1]), mode = r.int(0, 2), get = (x) => (mode === 0 ? x[2] : mode === 1 ? x[0] : sum(x));
  const value = get(s), ch = numeric(r, value, [...amb, ...all].map(get), { min: 1, max: mode === 2 ? 3 * max : max, fmt: (x) => (mode === 2 ? String(x) : `${x}살`) });
  if (!ch || (ch.answer === 0 && r.chance(0.6))) return null;
  const tell = HINT[key][0], sub = /^맏이|^막내|^아이들/.test(tell) ? `우리 ${tell}` : tell;
  return {
    ask: `다음 &lt;대화&gt;를 근거로 판단할 때, ${["甲의 맏이의 나이는?", "甲의 막내의 나이는?", "甲의 세 아이 나이의 합은?"][mode]}`,
    body: box("대 화", talk([["甲", `나는 ${max}살 이하인 아이가 셋 있어. 아이들 나이를 모두 곱하면 ${P}이고, 모두 더하면 우리 집 주소의 건물번호와 같아.`], ["乙", "내가 너희 집 건물번호를 알고 있는데, 그것만으로는 아이들의 나이를 정확히 알 수가 없네."], ["甲", `그래? ${sub}는 것도 알려 줄게.`.replace("이다는", "라는")], ["乙", "이제야 너희 아이들의 나이를 모두 알겠다."]])) + p("※ 나이는 자연수이고, 쌍둥이는 나이가 같으며, 쌍둥이가 아닌 형제자매의 나이는 서로 다르다."),
    ...ch, value, data: { max, P, key, mode },
    explain: p(`곱이 ${P}인 ${max} 이하의 세 수: ${all.map((x) => `${x.join("·")}(합 ${sum(x)})`).join(", ")}.`, `합을 알아도 모르려면 합이 같은 조합이 둘 이상이어야 한다 → ${amb.map((x) => `${x.join("·")}(합 ${sum(x)})`).join(", ")}.`, `이 가운데 ‘${tell}’에 맞는 것은 ${s.join("·")}뿐이다. 구하는 값은 <b>${value}</b>.`),
  };
}

export default { match: [pairing, allergy], liar: [liar, halfTrue], order: [order, round], talk: [meeting, cards, ages] };
