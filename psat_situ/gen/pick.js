// 선정: 조건에 맞는 구성, 최적 선택, 우선순위에 따른 배정
import { HAN, ABC, j, num, won, list, sum, range, p, ul, table, box, numeric, combos } from "./kit.js";

/* ========== 조건 충족 ========== */
/** 3명 선발: 선지마다 어긴 조건이 다르다 */
export function teamFaults(t, d) {
  const out = [], has = (f) => t.some(f);
  if (t.some((x) => x.rank === "과장" && !t.some((y) => y !== x && y.dept === x.dept))) out.push(0);
  if (d.depts.some((q) => t.filter((x) => x.rank === "팀장" && x.dept === q).length >= 2)) out.push(1);
  if (!has((x) => x.dept === d.must)) out.push(2);
  if (has((x) => x.score < d.cut)) out.push(3);
  if (has((x) => x.lang === "하") && !has((x) => x.lang === "상")) out.push(4);
  if (has((x) => x.last > d.limit)) out.push(5);
  return out;
}
function team(r) {
  const depts = r.sample(["과학기술과", "자치행정과", "문화정책과", "재난안전과", "교통정책과"], 3), year = 2027;
  const d = { depts, must: r.pick(depts), cut: r.pick([70, 75]), limit: (year - 3) * 12 + 2 }; // 파견 시작이 2024년 3월 이전이어야 2년이 지난다
  const rows = range(0, 6).map((i) => ({ n: ABC[i], rank: i < 2 ? "과장" : i < 5 ? "팀장" : "담당", dept: r.pick(depts), score: r.step(60, 95, 5), lang: r.pick(["상", "중", "중", "하"]), last: 12 * (year - r.int(3, 5)) + r.pick([0, 6]) }));
  if (rows.filter((x) => x.score < d.cut).length !== 1 || rows.filter((x) => x.last > d.limit).length !== 1) return null;
  const all = combos(rows, 3).map((t) => ({ t, f: teamFaults(t, d) }));
  const good = all.filter((x) => !x.f.length);
  if (good.length < 1 || good.length > 4) return null;
  const right = r.pick(good), wrong = [];
  for (const k of r.shuffle(range(0, 5))) {
    const c = all.filter((x) => x.f.length === 1 && x.f[0] === k);
    if (c.length) wrong.push(r.pick(c));
  }
  if (wrong.length < 4) return null;
  const nm = (x) => list(x.t.map((q) => q.n)), opts = [right, ...wrong.slice(0, 4)].sort((a, b) => (nm(a) < nm(b) ? -1 : 1));
  const rule = ["과장을 선발하는 경우 동일 부서에 근무하는 직원을 1명 이상 함께 선발한다.", "동일 부서에 근무하는 2명 이상의 팀장을 선발할 수 없다.", `${d.must} 직원을 1명 이상 선발한다.`, `근무 평정이 ${d.cut}점 이상인 직원만을 선발한다.`, "어학 능력이 ‘하’인 직원을 선발한다면 어학 능력이 ‘상’인 직원도 선발한다.", "직전 인사 파견 기간이 종료된 이후 2년 이상 경과하지 않은 직원을 선발할 수 없다."];
  const short = ["과장과 같은 부서 직원이 없다", "같은 부서 팀장이 2명이다", `${d.must} 직원이 없다`, `근무 평정 ${d.cut}점 미만인 직원이 있다`, "‘하’가 있는데 ‘상’이 없다", "파견이 끝난 지 2년이 지나지 않은 직원이 있다"];
  const date = (m) => `${Math.floor(m / 12)}년 ${(m % 12) + 1}월`;
  return {
    ask: `다음 글을 근거로 판단할 때, ${year}년 3월 인사 파견에서 함께 선발될 수 있는 3명을 옳게 묶은 것은?`,
    body: ul(["△△도청에서는 소속 공무원들의 역량 강화를 위해 정례적으로 인사 파견을 실시한다.", "인사 파견은 지원자 중 3명을 선발하여 1년간 이루어지고 파견 기간은 변경되지 않는다.", "선발 조건은 다음과 같다."]) + `<ul class="dash">${rule.map((x) => `<li>${x}</li>`).join("")}</ul>` +
      table(["직원", "직위", "근무 부서", "근무 평정", "어학 능력", "직전 인사 파견 시작 시점"], rows.map((x) => [x.n, x.rank, x.dept, x.score, x.lang, date(x.last)]), `${year}년 3월 인사 파견 지원자 현황`),
    choices: opts.map(nm), answer: opts.indexOf(right), value: nm(right), data: { d, rows, opts: opts.map((x) => x.t.map((q) => q.n)) },
    explain: p("한 사람만 보고 거를 수 있는 조건(평정, 파견 종료)을 먼저 적용하고, 남은 선지를 조합 조건으로 지운다.", `파견은 1년이므로 ${year - 3}년 3월 이전에 시작한 사람만 2년이 지났다.`) +
      table(["선지", "판단"], opts.map((x) => [nm(x), x === right ? "<b>모든 조건 충족</b>" : `✕ ${short[x.f[0]]}`])),
  };
}

/** 도시락: 열량·재료비·구성 조건. 선지마다 어긴 조건이 다르다 */
const FOOD = {
  탄수화물: [["현미밥 100 g", 600, 150, 3], ["통밀빵 100 g", 850, 240, 9], ["고구마 1개", 500, 130, 2], ["잡곡밥 100 g", 700, 160, 4], ["감자 1개", 400, 110, 3]],
  단백질: [["닭가슴살 100 g", 1500, 110, 23], ["두부 100 g", 800, 90, 9], ["돼지고기 100 g", 1100, 220, 21], ["달걀 1개", 300, 75, 6], ["우유 200 ml", 900, 125, 6], ["연어 100 g", 2400, 200, 20]],
  채소: [["상추 100 g", 700, 12, 1], ["토마토 1개", 650, 20, 1], ["양파 1개", 500, 40, 1], ["어린잎 100 g", 1400, 25, 2], ["브로콜리 100 g", 900, 30, 3]],
};
function lunch(r) {
  const items = Object.entries(FOOD).flatMap(([kind, l]) => l.map(([n, won, kcal, pro]) => ({ kind, n, won: won + r.step(-50, 100, 50), kcal: kcal + r.step(-10, 10, 5), pro })));
  const d = { kcal: r.step(450, 600, 25), won: r.step(3000, 4000, 100), pro: r.int(22, 32) };
  const mk = () => {
    const kinds = r.chance(0.8) ? Object.keys(FOOD) : r.sample(Object.keys(FOOD), 2);
    return kinds.map((k) => [r.pick(items.filter((x) => x.kind === k)), r.int(1, k === "채소" ? 2 : 3)]);
  };
  const tot = (m, k) => sum(m.map(([x, q]) => x[k] * q));
  const faults = (m) => [tot(m, "kcal") > d.kcal, tot(m, "won") > d.won, tot(m, "pro") < d.pro, new Set(m.map(([x]) => x.kind)).size < 3].map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
  const bag = { ok: [], 0: [], 1: [], 2: [], 3: [] };
  for (let i = 0; i < 160; i++) {
    const m = mk(), f = faults(m);
    if (!f.length) bag.ok.push(m);
    else if (f.length === 1) {
      // 아깝게 어긴 조합만 쓴다
      const near = f[0] === 0 ? tot(m, "kcal") < d.kcal * 1.15 : f[0] === 1 ? tot(m, "won") < d.won * 1.15 : f[0] === 2 ? tot(m, "pro") > d.pro * 0.75 : true;
      if (near) bag[f[0]].push(m);
    }
  }
  if (!bag.ok.length || [0, 1, 2, 3].some((k) => !bag[k].length)) return null;
  const right = r.pick(bag.ok), nm = (m) => m.map(([x, q]) => { const [, name, n, u] = x.n.match(/^(.*) (\d+) ?(.*)$/); return `${name} ${n * q}${/g|ml/.test(u) ? ` ${u}` : u}`; }).join(", ");
  const opts = r.shuffle([right, ...[0, 1, 2, 3].map((k) => r.pick(bag[k]))]);
  if (new Set(opts.map(nm)).size < 5) return null;
  const why = ["열량 초과", "재료비 초과", "단백질 부족", "세 종류를 모두 넣지 않음"];
  return {
    ask: "다음 &lt;조건&gt;과 &lt;표&gt;를 근거로 판단할 때, 화령이가 만들 수 있는 도시락으로 옳은 것은?",
    body: box("조 건", ul(["화령이는 &lt;표&gt;의 3종류(탄수화물, 단백질, 채소)를 모두 넣어서 도시락을 만들려고 한다.", `도시락의 열량은 ${d.kcal} kcal 이하, 재료비는 ${won(d.won)} 이하여야 한다.`, `단백질 함량의 합은 ${d.pro} g 이상이어야 한다.`])) +
      table(["품목", "종류", "가격(원)", "열량(kcal)", "단백질(g)"], items.map((x) => [x.n, x.kind, num(x.won), x.kcal, x.pro])),
    choices: opts.map(nm), answer: opts.indexOf(right), value: nm(right), data: { d, opts: opts.map((m) => m.map(([x, q]) => [x.kind, x.won * q, x.kcal * q, x.pro * q])) },
    explain: table(["도시락", "열량", "재료비", "단백질", "판단"], opts.map((m) => [nm(m), tot(m, "kcal"), num(tot(m, "won")), tot(m, "pro"), m === right ? "<b>가능</b>" : `✕ ${why[faults(m)[0]]}`])),
  };
}

/* ========== 최적 선택 ========== */
/** 예산 안에서 효과 최대: 필수·배타·시너지 조건 */
export function planValue(s, d) {
  const on = (i) => s.includes(i);
  if (on(d.need[0]) && !on(d.need[1])) return null;
  if (on(d.ban[0]) && on(d.ban[1])) return null;
  if (sum(s.map((i) => d.cost[i])) > d.budget) return null;
  return sum(s.map((i) => d.eff[i])) + (on(d.syn[0]) && on(d.syn[1]) ? d.plus : 0);
}
function plan(r) {
  const n = 6, d = { cost: range(1, n).map(() => r.step(20, 90, 10)), eff: [], budget: r.step(160, 260, 10) };
  d.eff = d.cost.map((c) => Math.max(2, Math.round(c / 10 + r.int(-2, 4))));
  const q = r.shuffle(range(0, n - 1));
  d.need = [q[0], q[1]];
  d.ban = [q[2], q[3]];
  d.syn = r.pick([[q[0], q[2]], [q[4], q[2]], [q[4], q[5]], [q[0], q[4]]]);
  d.syn.sort();
  d.ban.sort();
  d.plus = r.int(2, 5);
  const all = range(0, 2 ** n - 1).map((m) => range(0, n - 1).filter((i) => (m >> i) & 1));
  const val = all.map((s) => ({ s, v: planValue(s, d) })).filter((x) => x.v !== null).sort((a, b) => b.v - a.v);
  const best = val[0];
  if (val[1].v === best.v || best.s.length < 3 || sum(d.cost) <= d.budget + 40) return null;
  const best2 = (f) => Math.max(...all.filter((s) => sum(s.map((i) => d.cost[i])) <= d.budget).map(f));
  const plain = (s) => sum(s.map((i) => d.eff[i]));
  const noSyn = best2(plain), noRule = best2((s) => plain(s) + (d.syn.every((i) => s.includes(i)) ? d.plus : 0));
  if (noRule === best.v) return null; // 조건을 무시해도 답이 같으면 쓰지 않는다
  const value = best.v, name = (s) => list(s.map((i) => ABC[i]));
  const ch = numeric(r, value, [noSyn, noRule, val.find((x) => x.v < value).v], { fmt: (x) => `${x}점`, step: 1, min: 1 });
  if (!ch) return null;
  return {
    ask: "다음 글을 근거로 판단할 때, 甲부서가 얻을 수 있는 효과 점수의 최댓값은?",
    body: p(`甲부서는 ${d.budget}백만 원의 예산으로 아래 홍보사업(A~F) 중 일부를 골라 시행하려고 한다. 각 사업은 한 번만 시행할 수 있고, 일부만 시행할 수는 없다.`) +
      table(["구분", ...ABC.slice(0, n)], [["비용(백만 원)", ...d.cost], ["효과(점)", ...d.eff]]) +
      ul([`${j(ABC[d.need[0]], "을")} 시행하려면 ${ABC[d.need[1]]}도 시행해야 한다.`, `${j(ABC[d.ban[0]], "과")} ${j(ABC[d.ban[1]], "은")} 함께 시행할 수 없다.`, `${j(ABC[d.syn[0]], "과")} ${j(ABC[d.syn[1]], "을")} 모두 시행하면 효과 점수 ${d.plus}점이 추가된다.`]),
    ...ch, value, data: d,
    explain: p(`비용이 ${d.budget}백만 원 이하이면서 두 조건을 지키는 조합을 효과가 큰 순서로 비교한다.`) +
      table(["조합", "비용", "효과"], val.slice(0, 4).map((x) => [name(x.s), sum(x.s.map((i) => d.cost[i])), `${x.v}점${d.syn.every((i) => x.s.includes(i)) ? ` (추가 ${d.plus}점 포함)` : ""}`])) + p(`최댓값은 ${name(best.s)}의 <b>${value}점</b>. 조건을 놓치면 ${noRule}점으로 잘못 계산하게 된다.`),
  };
}

/** 제한된 시간의 생산: 유료 도구를 쓸지까지 비교 */
export function craftBest(d, f) {
  let best = 0;
  for (let x = 0; x * d.time[0] * f <= d.H * 60 + 1e-9; x++) {
    const y = Math.floor((d.H * 60 - x * d.time[0] * f) / (d.time[1] * f) + 1e-9);
    best = Math.max(best, x * d.pay[0] + y * d.pay[1]);
  }
  return best;
}
function craft(r) {
  const d = { H: r.pick([15, 16, 18, 20, 22, 24, 25]), time: [r.pick([150, 180, 200, 210, 240]), r.pick([50, 60, 75, 80, 90])], pay: [r.step(90, 180, 5) * 100, r.step(25, 60, 5) * 100], cut: r.pick([10, 20, 25, 30]), fee: r.step(80, 240, 10) * 100 };
  const f = 1 - d.cut / 100, a = craftBest(d, 1), b = craftBest(d, f) - d.fee, value = Math.max(a, b);
  const rate = d.pay.map((x, i) => x / d.time[i]), only = d.pay.map((x, i) => Math.floor((d.H * 60) / (d.time[i] * (b > a ? f : 1)) + 1e-9) * x - (b > a ? d.fee : 0));
  if (Math.abs(a - b) < 1000 || Math.abs(rate[0] / rate[1] - 1) > 0.25 || only.some((x) => x === value) || d.time.some((t) => (t * f) % 1)) return null;
  const ch = numeric(r, value, [a, b, b + d.fee, ...only], { fmt: won, step: 3000, min: 1000 });
  if (!ch) return null;
  const mix = (g, top) => { for (let x = 0; x * d.time[0] * g <= d.H * 60 + 1e-9; x++) { const y = Math.floor((d.H * 60 - x * d.time[0] * g) / (d.time[1] * g) + 1e-9); if (x * d.pay[0] + y * d.pay[1] === top) return [x, y]; } };
  const t = (m) => `${m >= 60 ? `${Math.floor(m / 60)}시간` : ""}${m % 60 ? ` ${m % 60}분` : ""}`.trim();
  const [x1, y1] = mix(1, a), [x2, y2] = mix(f, b + d.fee);
  return {
    ask: "다음 글을 근거로 판단할 때, 甲이 한 달 동안 얻을 수 있는 최대 수익금은?",
    body: p(`甲은 이모티콘을 제작하여 A업체에 납품한다. 甲은 한 달 동안 최대 ${d.H}시간을 투자하여 이모티콘을 제작할 계획이며, 종류별 1개당 제작 소요시간과 대금은 다음과 같다. 완성하지 못한 이모티콘은 납품할 수 없다.`) +
      table(["구분", "동작 이모티콘", "정지 이모티콘"], [["1개당 제작 소요시간", t(d.time[0]), t(d.time[1])], ["1개당 대금", won(d.pay[0]), won(d.pay[1])]]) +
      p(`甲이 월 사용료 ${won(d.fee)}인 유료 프로그램을 사용하면 이모티콘 1개당 제작 소요시간이 ${d.cut}% 단축된다. 이때 수익금은 그 달에 받은 총대금에서 프로그램 사용료를 뺀 금액이다.`),
    ...ch, value, data: d,
    explain: p(`프로그램을 쓰지 않으면: 동작 ${x1}개 + 정지 ${y1}개 (${t(x1 * d.time[0] + y1 * d.time[1])}) → ${won(a)}`, `프로그램을 쓰면 1개당 ${t(d.time[0] * f)}, ${t(d.time[1] * f)}: 동작 ${x2}개 + 정지 ${y2}개 (${t(x2 * d.time[0] * f + y2 * d.time[1] * f)}) → ${won(b + d.fee)} − ${won(d.fee)} = ${won(b)}`, `시간당 대금이 높은 ${rate[0] > rate[1] ? "동작" : "정지"} 이모티콘만 만들면 시간이 남는다. 남는 시간을 다른 이모티콘으로 채우는 조합까지 비교해야 한다.`, `최대 수익금은 <b>${won(value)}</b>.`),
  };
}

/** 요금제: 속도·제공량·부가 서비스 */
export function phoneCost(x, d) {
  return x.fee + (x.gb === Infinity ? 0 : Math.max(0, d.use - x.gb) * d.extra) + (x.ott ? 0 : d.ott);
}
function phone(r) {
  const d = { extra: r.pick([200, 300, 400, 500]), ott: r.step(10, 18, 2) * 1000, use: r.step(150, 450, 10), speed: r.pick([200, 300]) };
  const gb = [50, 100, r.pick([150, 200, 250]), r.pick([300, 350, 400]), Infinity];
  const fee = [r.step(30, 40, 5), r.step(45, 55, 5), r.step(60, 80, 5), r.step(85, 110, 5), r.step(120, 145, 5)].map((x) => x * 1000);
  const sp = [100, 200, 200, 300, 500], spd = r.shuffle(sp), ottAt = r.pick([2, 3, 4]);
  const rows = r.shuffle(gb.map((g, i) => ({ gb: g, fee: fee[i], sp: spd[i], ott: i === ottAt }))).map((x, i) => ({ ...x, n: ABC[i] }));
  const cost = rows.map((x) => phoneCost(x, d)), ok = rows.map((x) => x.sp >= d.speed), fine = rows.filter((_, i) => ok[i]).map((x) => phoneCost(x, d)).sort((a, b) => a - b);
  if (fine.length < 3 || fine[0] === fine[1] || fine[1] - fine[0] > 15000) return null;
  const k = cost.findIndex((c, i) => ok[i] && c === fine[0]), low = cost.indexOf(Math.min(...cost));
  const noOtt = rows.map((x) => phoneCost({ ...x, ott: true }, d)), k2 = noOtt.indexOf(Math.min(...noOtt.filter((_, i) => ok[i])));
  if (low === k && k2 === k) return null;
  return {
    ask: "다음 글과 &lt;상황&gt;을 근거로 판단할 때, 甲이 2월에 이용할 통신사는?",
    body: p("통신사(A~E)의 데이터 제공량과 전송 속도에 따른 월 기본요금은 다음과 같다.") + table(["구분", "데이터 제공량(GB)", "전송 속도(Mbps)", "기본요금(원)"], rows.map((x) => [x.n, x.gb === Infinity ? "무제한" : x.gb, x.sp, num(x.fee)])) +
      ul([`데이터 제공량을 초과하여 사용하는 경우, 추가로 사용한 데이터 1 GB당 ${d.extra}원의 추가 요금이 발생한다.`, `OTT 콘텐츠를 구독하는 경우 월 ${won(d.ott)}의 추가 요금이 부과된다. 단, ${rows.find((x) => x.ott).n}통신사의 기본요금에는 OTT 콘텐츠 구독료가 포함되어 있다.`]) +
      box("상 황", p(`甲은 월 요금 총액이 가장 저렴할 것으로 예상되는 통신사를 2월에 이용하려고 한다. 다만 전송 속도가 ${d.speed} Mbps 미만인 통신사는 이용하지 않는다. 甲의 1월 데이터 사용량은 ${d.use} GB이고, 2월에도 같은 양을 사용하려고 한다. 그리고 1월까지 구독하지 않았던 OTT 콘텐츠를 2월부터 구독하려고 한다.`)),
    choices: rows.map((x) => x.n), answer: k, value: rows[k].n, data: { ...d, rows: rows.map((x) => [x.gb === Infinity ? -1 : x.gb, x.sp, x.fee, x.ott]) },
    explain: table(["통신사", "계산", "합"], rows.map((x, i) => [x.n, ok[i] ? `${num(x.fee)}${x.gb !== Infinity && d.use > x.gb ? ` + ${d.use - x.gb} × ${d.extra}` : ""}${x.ott ? " (OTT 포함)" : ` + ${num(d.ott)}`}` : `속도 ${x.sp} Mbps로 제외`, ok[i] ? won(cost[i]) : "–"])) + p(`가장 저렴한 통신사는 <b>${rows[k].n}</b>.`),
  };
}

/* ========== 우선순위 배정 ========== */
/** 지망 순서가 점수보다 앞서는 배정 */
export function boston(pp, cap) {
  const left = [...cap], at = pp.map(() => -1);
  for (let c = 0; c < 3; c++) {
    const order = range(0, pp.length - 1).filter((i) => at[i] < 0).sort((a, b) => pp[b].score - pp[a].score);
    for (const i of order) if (left[pp[i].want[c]] > 0) (at[i] = pp[i].want[c]), left[pp[i].want[c]]--;
  }
  for (const i of range(0, pp.length - 1).filter((q) => at[q] < 0).sort((a, b) => pp[b].score - pp[a].score)) {
    if (left.filter((x) => x > 0).length > 1 && at.filter((x) => x < 0).length > 0) return null; // 남은 부서가 둘 이상이면 어디로 갈지 정해지지 않는다
    at[i] = left.findIndex((x) => x > 0);
    left[at[i]]--;
  }
  return at;
}
export function serial(pp, cap) {
  const left = [...cap], at = pp.map(() => -1);
  for (const i of range(0, pp.length - 1).sort((a, b) => pp[b].score - pp[a].score)) {
    let w = pp[i].want.find((x) => left[x] > 0);
    if (w === undefined) {
      if (left.filter((x) => x > 0).length > 1) return null;
      w = left.findIndex((x) => x > 0);
    }
    at[i] = w;
    left[w]--;
  }
  return at;
}
function assign(r) {
  const D = ["기획부", "홍보부", "재무부", "인사부", "국제부"], cap = r.shuffle([2, 2, 1, 1, 1]);
  const scores = r.sample(range(70, 98), 7), pp = range(0, 6).map((i) => ({ n: HAN[i], score: scores[i], want: r.sample([0, 0, 1, 1, 2, 3, 4], 7).filter((x, k, a) => a.indexOf(x) === k).slice(0, 3) }));
  const mode = r.chance(0.6), at = mode ? boston(pp, cap) : serial(pp, cap), other = mode ? serial(pp, cap) : boston(pp, cap);
  if (!at || !other) return null;
  const nth = pp.map((x, i) => x.want.indexOf(at[i]));
  if (nth.filter((x) => x === 0).length > 4 || nth.filter((x) => x === 0).length < 2 || nth.filter((x) => x < 0).length > 1) return null;
  const cand = range(0, 6).filter((i) => at[i] !== other[i] && nth[i] !== 0);
  if (!cand.length) return null;
  const k = r.pick(cand);
  const show = mode
    ? [0, 1, 2].map((c) => [`${c + 1}지망`, D.map((_, q) => list(pp.filter((x, i) => at[i] === q && nth[i] === c).map((x) => x.n)) || "–")])
    : null;
  return {
    ask: `다음 글을 근거로 판단할 때, ${j(HAN[k], "이")} 배정되는 부서는?`,
    body: p("A기관은 신입직원 7명(甲~庚)을 다음 기준에 따라 5개 부서에 배정한다.") +
      ul(mode ? ["먼저 모든 신입직원을 1지망 부서에 배정하되, 1지망한 인원이 정원보다 많은 부서는 입사 성적이 높은 순으로 정원까지만 배정한다.", "1지망 부서에 배정되지 못한 신입직원을 대상으로, 남은 정원의 범위에서 2지망 부서에 입사 성적이 높은 순으로 배정한다. 그래도 배정되지 못한 신입직원은 같은 방법으로 3지망 부서에 배정한다.", "3지망까지 배정되지 못한 신입직원은 정원이 남은 부서에 배정한다."]
        : ["입사 성적이 높은 신입직원부터 한 명씩 차례로 배정한다.", "차례가 된 신입직원은 1지망, 2지망, 3지망 순으로 살펴 그때까지 정원이 남아 있는 첫 번째 부서에 배정한다.", "3지망 부서까지 모두 정원이 찼다면 정원이 남은 부서에 배정한다."]) +
      table(["부서", ...D], [["정원(명)", ...cap]]) + table(["신입직원", "입사 성적", "1지망", "2지망", "3지망"], pp.map((x) => [x.n, x.score, ...x.want.map((w) => D[w])])),
    choices: D, answer: at[k], value: D[at[k]], data: { mode, cap, pp, k },
    explain: (mode ? p("지망 순서가 성적보다 먼저다. 1지망에서 모두 배정한 뒤에야 2지망으로 넘어간다.") + table(["단계", ...D], show.map(([c, l]) => [c, ...l])) + (nth.some((x) => x < 0) ? p(`남은 부서 배정: ${list(pp.filter((_, i) => nth[i] < 0).map((x) => `${x.n} → ${D[at[pp.indexOf(x)]]}`))}`) : "")
      : p("성적이 높은 사람부터 한 명씩 끝까지 배정한다.") + table(["순서", "배정"], range(0, 6).sort((a, b) => pp[b].score - pp[a].score).map((i) => [`${pp[i].n} (${pp[i].score})`, `${D[at[i]]}${nth[i] < 0 ? " (남은 부서)" : ` (${nth[i] + 1}지망)`}`]))) +
      p(`${HAN[k]}은 <b>${D[at[k]]}</b>에 배정된다. ${mode ? "성적순으로 한 명씩 배정한다고" : "1지망끼리 먼저 배정한다고"} 착각하면 ${j(D[other[k]], "이")} 된다.`.replace(`${HAN[k]}은`, j(HAN[k], "은"))),
  };
}

/** 우선순위대로 예산을 소진할 때까지 지급 */
export function grants(d) {
  const order = range(0, d.rows.length - 1).sort((a, b) => d.rows[b].safe - d.rows[a].safe || d.rows[b].rate - d.rows[a].rate || d.rows[a].ask - d.rows[b].ask);
  const got = d.rows.map(() => 0);
  let left = d.total;
  const log = [];
  order.forEach((i, k) => {
    const want = (d.rows[i].ask * (k < 2 ? 100 : d.cut)) / 100;
    const give = want <= left ? want : d.part ? left : 0;
    got[i] = give;
    left -= give;
    log.push({ i, want, give, left });
  });
  return { order, got, log };
}
function grant(r) {
  const n = 6, rows = range(0, n - 1).map((i) => ({ n: ABC[i], safe: r.chance(0.3) ? 1 : 0, rate: r.pick([50, 60, 60, 70, 70, 80]), ask: r.step(40, 180, 10) }));
  const d = { rows, cut: r.pick([70, 80, 90]), part: r.chance(0.5), total: 0 };
  d.total = Math.round((sum(rows.map((x) => x.ask)) * r.pick([0.55, 0.6, 0.65, 0.7])) / 10) * 10;
  const a = grants(d);
  const key = (x) => `${x.safe}-${x.rate}-${x.ask}`;
  if (new Set(rows.map(key)).size < n || new Set(rows.map((x) => `${x.safe}-${x.rate}`)).size === n || rows.filter((x) => x.safe).length !== 1 && rows.filter((x) => x.safe).length !== 2) return null;
  const short = a.log.filter((x) => x.give < x.want);
  if (!short.length || a.log.at(-1).want > 0 && a.log.slice(0, 3).some((x) => x.give < x.want) || a.log.some((x) => x.want % 1)) return null;
  const first = a.log.findIndex((x) => x.give < x.want);
  if (!d.part && !a.log.slice(first + 1).some((x) => x.give > 0)) return null; // 건너뛰고 다음 사업에 지급하는 경우가 있어야 한다
  const k = d.part ? a.log[first].i : a.log.slice(first + 1).find((x) => x.give > 0).i;
  const mode = d.part ? 1 : r.int(0, 1), value = mode ? a.got[k] : sum(a.got);
  const flip = grants({ ...d, part: !d.part }), full = grants({ ...d, cut: 100 });
  const ch = numeric(r, value, mode ? [flip.got[k], full.got[k], rows[k].ask, (rows[k].ask * d.cut) / 100] : [sum(flip.got), d.total, sum(full.got)], { fmt: (x) => `${x}백만 원`, step: 10, min: 0 });
  if (!ch) return null;
  return {
    ask: `다음 글을 근거로 판단할 때, ${mode ? `${ABC[k]}사업에 지급되는 보조금은?` : "A부처가 지급하는 보조금의 총액은?"}`,
    body: p(`A부처는 ${d.total}백만 원의 예산으로 다음 사업(A~F)에 보조금을 지급한다.`) +
      ul(["지급 순서는 안전 관련 사업을 우선하고, 그다음은 보조율이 높은 순으로 한다. 이에 따라서도 순서가 같으면 신청액이 적은 사업을 먼저 한다.", `지급 순서가 1, 2번째인 사업에는 신청액 전액을, 3번째부터는 신청액의 ${d.cut}%를 지급한다.`, d.part ? "남은 예산이 지급할 금액보다 적으면 남은 예산을 모두 지급하고 지급을 마친다." : "남은 예산이 지급할 금액보다 적은 사업에는 지급하지 않고, 다음 순서의 사업으로 넘어간다."]) +
      table(["사업", "안전 관련", "보조율(%)", "신청액(백만 원)"], rows.map((x) => [x.n, x.safe ? "○" : "×", x.rate, x.ask])),
    ...ch, value, data: { ...d, mode, k },
    explain: table(["순서", "지급할 금액", "지급액", "남은 예산"], a.log.map((x, i) => [`${i + 1}. ${rows[x.i].n}`, i < 2 ? x.want : `${rows[x.i].ask} × ${d.cut / 100} = ${x.want}`, x.give === x.want ? x.give : x.give ? `${x.give} (남은 예산 전부)` : "0", x.left])) + p(`구하는 값은 <b>${value}백만 원</b>.`),
  };
}

export default { filter: [team, lunch], best: [plan, craft, phone], priority: [assign, grant] };
