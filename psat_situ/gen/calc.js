// 규칙·계산: 요금과 비용, 단위 환산, 일률·속력, 방정식, 점수 산정
import { HAN, ABC, j, num, won, list, sum, range, hm, span, p, ul, table, box, talk, numeric, texts, pairs } from "./kit.js";

/* ========== 요금·비용 ========== */
const PEAK = [7, 8], WINTER = [12, 1, 2];

/** 휴양림 이용 요금: 입장료 면제, 성수기, 할인이 겹친다 */
export function resortCost(g, d, o = {}) {
  const f = d.fac[g.fac], days = g.nights + (o.days ? 0 : 1), peak = PEAK.includes(g.month);
  const off = (g.multi || g.dis) && (!peak || o.anySeason) && !o.noOff;
  const room = ((peak && !o.noPeak ? f.hi : f.lo) * g.nights * (off ? 100 - d.off : 100)) / 100;
  const free = f.stay || WINTER.includes(g.month);
  const adm = free && !o.noFree ? 0 : sum(g.ages.map((a) => (a >= 19 ? d.adm[0] : a >= 13 ? d.adm[1] : d.adm[2]))) * days;
  return room + adm;
}
function resort(r) {
  const adm = r.pick([[1000, 600, 300], [2000, 1200, 800], [3000, 2000, 1000], [2000, 1500, 500]]);
  const lo = [r.step(10, 16, 2), r.step(24, 40, 4), r.step(40, 60, 4), r.step(70, 96, 4)];
  const fac = [["야영 데크", 0], ["캐빈", 0], ["4인실", 1], ["6인실", 1]].map(([n, stay], i) => ({ n, stay: !!stay, lo: lo[i] * 1000, hi: (lo[i] + r.pick([6, 10, 16, 20]) * (i > 1 ? 2 : 1)) * 1000 }));
  const off = r.pick([30, 50]);
  const kids = (n, big) => Array.from({ length: n }, (_, i) => (i === 0 && big ? r.int(19, 21) : r.int(5, 18))).sort((a, b) => b - a);
  const make = {
    // 다자녀인데 성수기라 할인이 없다 / 비수기라 할인된다
    multi: () => {
      const k = kids(3, false), a = r.int(41, 50), b = a - r.int(0, 4);
      return { ages: [a, b, ...k], multi: true, text: `(만 ${a}세)은 배우자(만 ${b}세), 자녀 3명(만 ${k.join("세, ")}세)과 함께`, fac: 3 };
    },
    // 첫째가 만 19세 이상이라 다자녀 가정이 아니다
    almost: () => {
      const k = kids(3, true), a = r.int(46, 54), b = a - r.int(0, 4);
      return { ages: [a, b, ...k], text: `(만 ${a}세)은 배우자(만 ${b}세), 자녀 3명(만 ${k.join("세, ")}세)과 함께`, fac: 3 };
    },
    dis: () => {
      const a = r.int(24, 33), m = r.int(52, 60), f = m + r.int(0, 5);
      return { ages: [a, m, f], dis: true, text: `(만 ${a}세)은 어머니(만 ${m}세, 장애인), 아버지(만 ${f}세)와 함께`, fac: r.pick([0, 1, 2]) };
    },
    friends: () => {
      const a = r.int(21, 29), n = r.int(2, 3);
      return { ages: Array(n + 1).fill(a), text: `(만 ${a}세)은 동갑인 친구 ${n}명과 함께`, fac: r.pick([0, 1]) };
    },
  };
  const kinds = r.shuffle([r.pick(["multi", "almost"]), "dis", "friends"]);
  const groups = kinds.map((k, i) => {
    const g = make[k]();
    const month = k === "multi" ? r.pick([5, 7, 8, 10]) : k === "almost" ? r.pick([4, 5, 9, 10]) : k === "dis" ? r.pick([1, 2, 6, 8, 12]) : r.pick([1, 5, 7, 10, 12]);
    return { ...g, who: HAN[i], month, nights: r.int(2, 6) };
  });
  const d = { adm, fac, off, groups };
  const c = groups.map((g) => resortCost(g, d));
  if (new Set(c).size < 3) return null;
  const traps = ["days", "anySeason", "noFree", "noOff", "noPeak"].map((k) => groups.map((g) => resortCost(g, d, { [k]: 1 })));
  // 놓치기 쉬운 규칙이 두 개 이상 결과에 영향을 주는 경우만 낸다
  if (traps.filter((t) => t.some((v, i) => v !== c[i])).length < 3) return null;
  const [ask, get] = r.pick([
    ["甲, 乙, 丙 일행이 각각 지불한 총요금 중 가장 큰 금액과 가장 작은 금액의 차이는?", (x) => Math.max(...x) - Math.min(...x)],
    ["甲, 乙, 丙 일행이 지불한 총요금의 합은?", sum],
    ["총요금을 두 번째로 많이 지불한 일행의 총요금은?", (x) => [...x].sort((a, b) => a - b)[1]],
  ]);
  const value = get(c);
  const ch = numeric(r, value, traps.map(get), { fmt: won, step: 10000, min: 1000 });
  if (!ch) return null;
  const why = (g) => {
    const f = fac[g.fac], peak = PEAK.includes(g.month), offed = (g.multi || g.dis) && !peak, free = f.stay || WINTER.includes(g.month);
    const n = [g.ages.filter((a) => a >= 19).length, g.ages.filter((a) => a >= 13 && a < 19).length, g.ages.filter((a) => a < 13).length];
    const room = `${f.n} ${num(peak ? f.hi : f.lo)} × ${g.nights}박${offed ? ` × ${(100 - off) / 100}` : ""}`;
    const a = free ? `입장료 면제(${f.stay ? "숙박시설" : `${g.month}월`})` : `입장료 (${n.map((x, i) => (x ? `${num(adm[i])} × ${x}명` : "")).filter(Boolean).join(" + ")}) × ${g.nights + 1}일`;
    const note = (g.multi || g.dis) && peak ? " 성수기라 할인은 없다." : g.ages.length === 5 && !g.multi ? " 첫째가 만 19세 이상이라 다자녀 가정이 아니다." : "";
    return `<b>${g.who}</b>: ${room} + ${a} = ${won(resortCost(g, d))}.${note}`;
  };
  return {
    ask: `다음 글과 &lt;상황&gt;을 근거로 판단할 때, ${ask}`,
    body: p("○○휴양림의 이용 요금은 다음과 같다.") +
      table(["구분", "입장료(1인당 1일)"], [["어른(만 19세 이상)", won(adm[0])], ["청소년(만 13세 이상 19세 미만)", won(adm[1])], ["어린이(만 13세 미만)", won(adm[2])]]) +
      table(["시설", "성수기(7~8월)", "비수기(그 외)"], fac.map((f) => [`${f.n} (${f.stay ? "숙박시설" : "야영시설"})`, won(f.hi), won(f.lo)]), "시설 요금 (1개당 1박)") +
      ul(["총요금은 입장료와 시설 요금의 합이다. 입장료는 머문 일수만큼, 시설 요금은 숙박 일수만큼 계산한다. (예: 2박 3일이면 머문 일수는 3일, 숙박 일수는 2일)",
        "숙박시설을 이용하는 경우와 동절기(12월~2월)에는 입장료를 면제한다.",
        `일행 중 장애인이 있거나 다자녀 가정(만 19세 미만 자녀가 3명 이상)인 경우 비수기에 한해 시설 요금의 ${off}%를 할인한다.`]) +
      box("상 황", ul(groups.map((g) => `${g.who}${g.text} ${g.month}월에 ${g.nights}박 ${g.nights + 1}일간 머물며 ${j(fac[g.fac].n, "을")} 1개 이용하였다.`))),
    ...ch, value, explain: p(...groups.map(why)) + p(`구하는 값은 <b>${won(value)}</b>이다.`), data: d,
  };
}

/** 출장 여비: 일비 반액, 제공 식사 감액, 숙박비 총액 한도 */
export function tripCost(t, d, o = {}) {
  const days = t.hotel.length + 1, cap = d.cap[t.region];
  const day = d.day * days * (t.car && !o.noCar ? 0.5 : 1);
  const meal = d.meal * days - (o.noMeal ? 0 : (d.meal / 3) * t.fed);
  const bed = o.each ? sum(t.hotel.map((h) => Math.min(h, cap))) : o.noCap ? sum(t.hotel) : Math.min(sum(t.hotel), cap * t.hotel.length);
  return day + meal + bed + t.fare;
}
function trip(r) {
  const d = { day: r.pick([20000, 24000, 30000]), meal: r.pick([24000, 27000, 30000]), cap: { 서울: r.step(90, 110, 10) * 1000, 광역시: r.step(70, 80, 10) * 1000, "그 밖의 지역": r.step(50, 60, 10) * 1000 } };
  d.trips = HAN.slice(0, 3).map((who) => {
    const region = r.pick(Object.keys(d.cap)), n = r.int(1, 3);
    return { who, region, car: r.chance(0.45), fed: r.int(0, 3), fare: r.step(20, 90, 2) * 1000, hotel: Array.from({ length: n }, () => d.cap[region] + r.step(-30, 30, 5) * 1000) };
  });
  if (d.trips.filter((t) => t.car).length !== 1) return null;
  d.trips.forEach((t) => t.car && (t.fare = 0));
  const c = d.trips.map((t) => tripCost(t, d));
  const traps = ["noCar", "noMeal", "each", "noCap"].map((k) => d.trips.map((t) => tripCost(t, d, { [k]: 1 })));
  if (traps.some((t) => t.every((v, i) => v === c[i])) || new Set(c).size < 3) return null;
  const [ask, get] = r.pick([
    ["甲~丙이 지급받는 출장 여비의 합은?", sum],
    ["출장 여비를 가장 많이 지급받는 사람의 여비는?", (x) => Math.max(...x)],
    ["출장 여비를 가장 많이 지급받는 사람과 가장 적게 지급받는 사람의 여비 차이는?", (x) => Math.max(...x) - Math.min(...x)],
  ]);
  const value = get(c);
  const ch = numeric(r, value, traps.map(get), { fmt: won, step: 5000, min: 1000 });
  if (!ch) return null;
  return {
    ask: `다음 글과 &lt;상황&gt;을 근거로 판단할 때, ${ask}`,
    body: p("A부처는 국내 출장자에게 다음 기준에 따라 출장 여비(일비, 식비, 숙박비, 운임의 합)를 지급한다.") +
      ul([`일비는 출장 일수에 따라 1일당 ${j(won(d.day), "을")} 지급한다. 다만 공용차량을 이용한 경우에는 일비의 50%만 지급한다.`,
        `식비는 출장 일수에 따라 1일당 ${j(won(d.meal), "을")} 지급한다. 다만 출장지에서 식사를 제공받은 경우 한 끼당 1일 식비의 3분의 1을 뺀다.`,
        "숙박비는 1박당 상한액의 범위에서 실제로 쓴 금액을 지급한다. 다만 2박 이상인 경우에는 1박당 상한액에 숙박 일수를 곱한 금액의 범위에서 실제로 쓴 총액을 지급한다.",
        "운임은 실제로 쓴 금액을 지급한다."]) +
      table(["지역", ...Object.keys(d.cap)], [["숙박비 상한액(1박)", ...Object.values(d.cap).map(won)]]) +
      box("상 황", ul(d.trips.map((t) => `${j(t.who, "은")} ${j(t.region, "으로")} ${t.hotel.length}박 ${t.hotel.length + 1}일 출장을 다녀왔다. 숙박비로 ${t.hotel.length > 1 ? `차례로 ${t.hotel.map(won).join(", ")}을` : `${won(t.hotel[0])}을`} 썼고, ${t.car ? "공용차량을 이용하여 운임은 들지 않았으며" : `운임으로 ${won(t.fare)}을 썼으며`}, 출장지에서 식사를 ${t.fed ? `${t.fed}끼 제공받았다` : "제공받지 않았다"}.`))),
    ...ch, value, data: d,
    explain: table(["", "일비", "식비", "숙박비", "운임", "합"], d.trips.map((t) => {
      const n = t.hotel.length, day = d.day * (n + 1) * (t.car ? 0.5 : 1), meal = d.meal * (n + 1) - (d.meal / 3) * t.fed, real = sum(t.hotel), cap = d.cap[t.region] * n;
      return [t.who, num(day), num(meal), `${num(Math.min(real, cap))}<br><small>실비 ${num(real)}, 한도 ${num(cap)}</small>`, num(t.fare), num(tripCost(t, d))];
    })) + p("숙박비는 하루씩 상한과 비교하지 않고 전체 숙박 일수의 총액끼리 비교한다.", `구하는 값은 <b>${won(value)}</b>이다.`),
  };
}

/** 누진 요금: 구간별 단가, 여름철 구간 확대, 할인 한도 */
export function powerCost(h, d, o = {}) {
  const [a, b] = h.summer && !o.noSummer ? d.summer : d.normal;
  const k = h.use <= a ? 0 : h.use <= b ? 1 : 2;
  const use = o.flat ? h.use * d.unit[k] : Math.min(h.use, a) * d.unit[0] + Math.max(0, Math.min(h.use, b) - a) * d.unit[1] + Math.max(0, h.use - b) * d.unit[2];
  const gross = d.base[k] + use;
  const off = h.big && !o.noOff ? Math.min((gross * d.off) / 100, o.noCap ? Infinity : d.cap) : 0;
  return gross - off;
}
function power(r) {
  const d = { normal: [200, 400], summer: [300, 450], unit: r.pick([[100, 180, 280], [90, 180, 270], [120, 200, 300]]), base: r.pick([[1000, 2000, 7000], [900, 1600, 7300], [1000, 1500, 6000]]), off: r.pick([20, 30]), cap: r.pick([12000, 15000, 16000]) };
  const bigOne = r.int(0, 2), sum1 = r.int(0, 2);
  d.homes = range(0, 2).map((i) => ({ who: ABC[i], use: r.step(210, 560, 10), summer: i === sum1 || r.chance(0.3), big: i === bigOne, month: 0 }));
  d.homes.forEach((h) => (h.month = h.summer ? r.pick([7, 8]) : r.pick([3, 4, 5, 10, 11])));
  const c = d.homes.map((h) => powerCost(h, d));
  if (c.some((x) => x % 10) || new Set(c).size < 3) return null;
  const big = d.homes[bigOne];
  const traps = ["flat", "noSummer", "noOff", "noCap"].map((k) => d.homes.map((h) => powerCost(h, d, { [k]: 1 })));
  if (traps.filter((t) => t.some((v, i) => v !== c[i])).length < 3) return null;
  const [ask, get] = r.pick([["A~C가구가 내야 할 전기요금의 합은?", sum], ["전기요금이 가장 많은 가구와 가장 적은 가구의 요금 차이는?", (x) => Math.max(...x) - Math.min(...x)], [`${big.who}가구가 내야 할 전기요금은?`, (x) => x[bigOne]]]);
  const value = get(c);
  const ch = numeric(r, value, traps.map(get), { fmt: won, step: 1000, min: 1000 });
  if (!ch) return null;
  const line = (h) => {
    const [a, b] = h.summer ? d.summer : d.normal, k = h.use <= a ? 0 : h.use <= b ? 1 : 2;
    const parts = [`${Math.min(h.use, a)} × ${d.unit[0]}`];
    if (k > 0) parts.push(`${Math.min(h.use, b) - a} × ${d.unit[1]}`);
    if (k > 1) parts.push(`${h.use - b} × ${d.unit[2]}`);
    const gross = powerCost(h, d, { noOff: 1 }), cut = (gross * d.off) / 100;
    return `<b>${h.who}</b>(${h.month}월, ${h.use} kWh): ${num(d.base[k])} + ${parts.join(" + ")} = ${won(gross)}${h.big ? `. 할인은 ${d.off}%인 ${num(cut)}원${cut > d.cap ? `이 한도를 넘어 ${num(d.cap)}원` : ""} → ${won(powerCost(h, d))}` : ""}`;
  };
  return {
    ask: `다음 글과 &lt;상황&gt;을 근거로 판단할 때, ${ask}`,
    body: p("甲국의 월 전기요금은 기본요금과 전력량요금의 합이다. 사용량이 속한 구간의 기본요금을 내고, 전력량요금은 사용량을 구간별로 나누어 각 구간의 단가를 적용한다.") +
      table(["구간", "기본요금(원)", "전력량 단가(원/kWh)"], [["1단계 (200 kWh 이하)", num(d.base[0]), d.unit[0]], ["2단계 (200 kWh 초과 400 kWh 이하)", num(d.base[1]), d.unit[1]], ["3단계 (400 kWh 초과)", num(d.base[2]), d.unit[2]]]) +
      ul(["7월과 8월에는 1단계를 300 kWh 이하, 2단계를 300 kWh 초과 450 kWh 이하, 3단계를 450 kWh 초과로 한다.",
        `대가족 가구는 기본요금과 전력량요금을 합한 금액의 ${d.off}%를 할인받는다. 다만 할인액은 월 ${j(won(d.cap), "을")} 넘을 수 없다.`]) +
      box("상 황", ul(d.homes.map((h) => `${h.who}가구${h.big ? "(대가족 가구)" : ""}는 ${h.month}월에 ${h.use} kWh를 사용하였다.`))),
    ...ch, value, data: d, explain: p(...d.homes.map(line), `구하는 값은 <b>${won(value)}</b>이다.`),
  };
}

/* ========== 단위 환산 ========== */
/** 낯선 부피 단위: 관계가 건너뛰어 주어진다 */
function volume(r) {
  const U = r.pick([["방울", "모금", "종지", "사발", "동이"], ["톨", "줌", "되", "말", "섬"], ["치", "뼘", "자", "길", "마장"]]);
  const a = r.int(3, 6), b = r.int(3, 8), c = r.pick([4, 5, 6, 8, 10]), d = r.pick([4, 6, 8, 10]);
  const keep = r.int(2, d - 2), give = d - keep; // 사발 단위
  const use1 = r.int(2, keep * c - 2), left1 = (keep * c - use1) * b; // 종지로 쓰고 모금으로 남는다
  const use2 = r.int(1, give - 1), use3 = r.int(1, c - 1), left2 = ((give - use2) * c - use3) * b;
  const len = U[0] === "치", thing = len ? "끈" : U[0] === "톨" ? "곡식" : "물";
  const way = r.int(0, 1);
  const rel = r.shuffle([`1${j(U[1], "은")} ${a}${U[0]}`, way ? `1${j(U[3], "은")} ${num(b * c)}${U[1]}` : `1${j(U[3], "은")} ${num(a * b * c)}${U[0]}`, `1${j(U[2], "은")} ${num(a * b)}${U[0]}`, `1${j(U[4], "은")} ${d}${U[3]}`]);
  const value = [use1, left2];
  const ch = pairs(r, value, [use1 + c, use1 - c, use1 + b, use1 - b, use1 - 1, use1 + 1].filter((x) => x > 0), [left2 * a, left2 / b, left2 + b, left2 - b, left2 + c * b, left2 - c * b].filter((x) => x > 0), ["(가)", "(나)"], (x) => num(x));
  if (!ch) return null;
  return {
    ask: "다음 글을 근거로 판단할 때, (가)와 (나)에 들어갈 수를 옳게 짝지은 것은?",
    body: p(`甲국에서는 ${len ? "길이" : "부피"}를 ${list(U.map((u) => `‘${u}’`))}${U[4] === "동이" ? "라는" : "이라는"} 단위로 나타낸다. ${rel.join("이고, ")}이다.`) +
      box("상 황", p(`처음에 A는 ${j(thing, "을")} 1${U[4]} 가지고 있었고, B는 가지고 있지 않았다. A는 ${keep}${U[3]}만 남기고 나머지를 모두 B에게 주었다.`, `그 뒤 A는 <b>(가)</b>${j(U[2], "을")} 써서 ${num(left1)}${j(U[1], "이")} 남았다. B는 ${use2}${j(U[3], "과")} ${use3}${j(U[2], "을")} 써서 <b>(나)</b>${j(U[1], "이")} 남았다.`)),
    ...ch, value, data: { a, b, c, d, keep, left1, use2, use3 },
    explain: p(`${way ? `1${U[2]} = ${a * b}${U[0]} = ${b}${U[1]}이고 1${U[3]} = ${b * c}${U[1]}이므로 1${U[3]} = ${c}${U[2]}이다.` : `1${U[2]} = ${a * b}${U[0]}, 1${U[3]} = ${num(a * b * c)}${U[0]}이므로 1${U[3]} = ${c}${U[2]}이고, 1${U[2]} = ${a * b} ÷ ${a} = ${b}${U[1]}이다.`}`,
      `A: ${keep}${U[3]} = ${keep * c}${U[2]}. 남은 ${num(left1)}${U[1]} = ${left1 / b}${U[2]}이므로 쓴 양은 ${keep * c} − ${left1 / b} = <b>${use1}</b>${U[2]}.`,
      `B: ${give}${U[3]}에서 ${use2}${j(U[3], "을")} 빼면 ${give - use2}${U[3]} = ${(give - use2) * c}${U[2]}, ${use3}${j(U[2], "을")} 더 빼면 ${(give - use2) * c - use3}${U[2]} = <b>${num(left2)}</b>${U[1]}.`),
  };
}

/** 음료의 양과 컵 크기 */
function cups(r) {
  const base = { 싱글: r.pick([25, 30]), 리스트레토: r.pick([15, 20]), 룽고: r.pick([40, 45]), 도피오: r.pick([50, 60]) };
  const menu = [["아메리카노", r.int(6, 9), "물"], ["카페라떼", r.int(4, 7), "우유"], ["마키아토", r.pick([1, 1.5, 2]), "우유 거품"]];
  const [lo, hi] = r.pick([[100, 200], [120, 240], [150, 250]]);
  const two = [r.int(2, 4), r.int(1, 2)]; // 아인슈페너 물, 크림
  const opts = [...menu.flatMap(([n, k]) => Object.keys(base).map((b) => ({ n, b, ml: base[b] * (1 + k), t: `${j(b, "으로")} 만든 ${n}` }))),
    ...["싱글", "도피오"].map((b) => ({ n: "아인슈페너", b, ml: base[b] * (1 + two[0] + two[1]), t: `${j(b, "으로")} 만든 아인슈페너` })),
    ...Object.keys(base).map((b) => ({ n: "에스프레소", b, ml: base[b], t: `에스프레소 ${b}` }))];
  const order = r.sample(opts, 5).map((o, i) => ({ ...o, who: HAN[i], q: r.int(1, 3) }));
  const size = (ml) => (ml < lo ? 0 : ml < hi ? 1 : 2);
  const cnt = [0, 1, 2].map((s) => sum(order.filter((o) => size(o.ml) === s).map((o) => o.q)));
  if (cnt.some((c) => c === 0) || !order.some((o) => o.ml === lo || o.ml === hi || Math.abs(o.ml - lo) <= 20 || Math.abs(o.ml - hi) <= 20)) return null;
  const s = r.int(0, 2), name = ["작은 컵", "중간 컵", "큰 컵"][s], value = cnt[s];
  // 원액을 빼고 넣은 재료만 센 경우를 함정으로 쓴다
  const wrong = [0, 1, 2].map((k) => sum(order.filter((o) => size(o.ml - (o.n === "에스프레소" ? 0 : base[o.b])) === k).map((o) => o.q)))[s];
  const ch = numeric(r, value, [wrong, order.filter((o) => size(o.ml) === s).length], { min: 0, step: 1, fmt: (x) => `${x}개` });
  if (!ch) return null;
  return {
    ask: `다음 글과 &lt;상황&gt;을 근거로 판단할 때, 甲~戊 일행에게 제공되는 ${name}의 개수는?`,
    body: p("A카페의 음료는 에스프레소 1잔을 바탕으로 만든다.") +
      ul([`에스프레소 1잔의 양은 ${Object.entries(base).map(([k, v]) => `${k} ${v} ml`).join(", ")}이다.`,
        ...menu.map(([n, k, w]) => `${n}: 에스프레소와 ${j(w, "을")} 1 : ${k}의 부피 비율로 섞는다.`),
        `아인슈페너: 에스프레소, 물, 크림을 1 : ${two[0]} : ${two[1]}의 부피 비율로 섞는다.`,
        `음료 한 잔의 양이 ${lo} ml 미만이면 작은 컵, ${lo} ml 이상 ${hi} ml 미만이면 중간 컵, ${hi} ml 이상이면 큰 컵에 담는다.`]) +
      box("상 황", ul(order.map((o) => `${o.who}: ${o.t} ${o.q}잔`))),
    ...ch, value, data: { lo, hi, s, order: order.map((o) => [o.ml, o.q]) },
    explain: table(["", "음료", "한 잔의 양", "컵"], order.map((o) => [o.who, `${o.t} ${o.q}잔`, o.n === "에스프레소" ? `${o.ml} ml` : `${base[o.b]} × ${o.ml / base[o.b]} = ${o.ml} ml`, `${["작은 컵", "중간 컵", "큰 컵"][size(o.ml)]} ${o.q}개`])) + p(`비율 1 : k로 섞으면 전체 양은 에스프레소의 (1 + k)배다. ${name}은 <b>${value}개</b>.`),
  };
}

/** 표기가 다른 연비 */
function mileage(r) {
  const mi = r.pick([10, 15, 20, 25, 30, 35, 40]), per = r.pick([4, 5, 8, 10]), km = r.pick([9, 11, 12, 14, 15, 16, 18]);
  const eff = [mi * 0.4, 100 / per, km]; // km/L
  const price = [r.step(1500, 1800, 20), r.step(1400, 1700, 20), r.step(900, 1200, 20)];
  const D = r.pick([120, 180, 200, 240, 300, 360, 400, 600]);
  const cost = eff.map((e, i) => (D / e) * price[i]);
  if (cost.some((c) => Math.abs(c - Math.round(c)) > 1e-9) || new Set(eff).size < 3 || eff.some((e) => e < 6)) return null;
  const c = cost.map(Math.round), best = c.indexOf(Math.min(...c));
  if (Math.max(...c) > Math.min(...c) * 2.6 || new Set(c).size < 3) return null;
  const get = (x) => Math.max(...x) - Math.min(...x), value = get(c);
  const bad = [[(D / mi) * price[0], c[1], c[2]], [c[0], (D / per) * price[1], c[2]], [(D / (mi * 1.6)) * price[0], c[1], c[2]]].map((x) => Math.round(get(x)));
  const ch = numeric(r, value, bad, { fmt: won, step: r.pick([600, 900, 1200]), min: 100 });
  if (!ch) return null;
  return {
    ask: `다음 글을 근거로 판단할 때, ${D} km를 주행하는 데 드는 연료비가 가장 많은 차와 가장 적은 차의 연료비 차이는?`,
    body: p("연비는 나라마다 다르게 표기한다. ‘km/L’는 연료 1 L로 주행할 수 있는 거리(km), ‘L/100km’는 100 km를 주행하는 데 필요한 연료의 양(L), ‘mpg’는 연료 1갤런으로 주행할 수 있는 거리(마일)를 뜻한다. 1마일은 1.6 km, 1갤런은 4 L로 계산한다.") +
      table(["차", "연비", "연료 가격(1 L당)"], [["A", `${mi} mpg`, won(price[0])], ["B", `${per} L/100km`, won(price[1])], ["C", `${km} km/L`, won(price[2])]]),
    ...ch, value, data: { mi, per, km, price, D },
    explain: p("모두 km/L로 맞춘다.", `A: ${mi} × 1.6 ÷ 4 = ${+eff[0].toFixed(2)} km/L → ${+(D / eff[0]).toFixed(3)} L × ${num(price[0])} = ${won(c[0])}`, `B: 100 ÷ ${per} = ${eff[1]} km/L → ${+(D / eff[1]).toFixed(3)} L × ${num(price[1])} = ${won(c[1])}`, `C: ${km} km/L → ${+(D / km).toFixed(3)} L × ${num(price[2])} = ${won(c[2])}`, `가장 적은 것은 ${ABC[best]}, 차이는 <b>${won(value)}</b>.`),
  };
}

/* ========== 일률·속력 ========== */
/** 직선 구간 왕복: 마주친 횟수 */
function shuttle(r) {
  const L = r.pick([6, 8, 10, 12]), n = r.chance(0.5) ? 3 : 4, T = r.pick([90, 100, 120, 150, 160, 180]);
  const v = r.sample([6, 7, 8, 9, 10, 11, 12, 13, 14, 15], n);
  const meet = (a, b) => ((a + b) * T) / 60 / (2 * L);
  const pairsOf = range(0, n - 1).flatMap((a) => range(a + 1, n - 1).map((b) => [a, b]));
  for (const [a, b] of pairsOf) {
    const m = meet(v[a], v[b]);
    if (Math.abs(m - Math.round(m)) < 0.02 || m < 1) return null;
    for (let k = 1; k < m; k++) {
      const pos = (v[a] * ((2 * L * k) / (v[a] + v[b]))) / L;
      if (Math.abs(pos - Math.round(pos)) < 0.02) return null; // 끝점에서 만나면 애매하다
    }
  }
  const each = range(0, n - 1).map((i) => sum(pairsOf.filter((q) => q.includes(i)).map(([a, b]) => Math.floor(meet(v[a], v[b])))));
  const [x, y] = r.sample(range(0, n - 1), 2).sort((a, b) => a - b);
  const value = [each[x], each[y]];
    const ch = pairs(r, value, [-2, -1, 1, 2].map((q) => each[x] + q).filter((q) => q > 0), [-2, -1, 1, 2].map((q) => each[y] + q).filter((q) => q > 0), [HAN[x], HAN[y]], (q) => `${q}회`);
  if (!ch) return null;
  const who = HAN.slice(0, n);
  return {
    ask: `다음 글을 근거로 판단할 때, 훈련시간 동안 ${j(HAN[x], "과")} ${j(HAN[y], "이")} 각각 외친 ‘파이팅’의 횟수를 옳게 짝지은 것은?`,
    body: p(`A달리기 동호회는 ${L} km인 하나의 직선구간을 쉬지 않고 왕복하여 달리는 훈련을 한다. 회원들은 그 구간의 한쪽 끝에서 동시에 출발하며, 훈련 중 반대 방향으로 달리는 회원을 마주쳐 지날 때마다 두 사람이 서로 ‘파이팅’을 한 번씩 외친다.`, `회원 ${n}명(${who.join(", ")})이 ${T}분 동안 훈련에 참가하였고, 각각 ${list(who.map((h, i) => `${h} ${v[i]} km/h`))}의 일정한 속력으로 달렸다.`),
    ...ch, value, data: { L, T, v, x, y },
    explain: p(`같은 끝에서 출발한 두 사람은 달린 거리의 합이 ${2 * L} km(왕복 거리)의 배수가 될 때마다 마주친다.`) +
      table(["두 사람", `${T}분 동안 달린 거리의 합`, "마주친 횟수"], pairsOf.map(([a, b]) => [`${HAN[a]}·${HAN[b]}`, `${v[a] + v[b]} × ${+(T / 60).toFixed(2)} = ${+(((v[a] + v[b]) * T) / 60).toFixed(1)} km`, `${Math.floor(meet(v[a], v[b]))}회`])) + p(`${HAN[x]} ${each[x]}회, ${HAN[y]} ${each[y]}회.`),
  };
}

/** 여러 사람이 드나드는 공동 작업 */
function teamwork(r) {
  const [W, h] = r.pick([[60, [10, 12, 15]], [60, [12, 15, 20]], [72, [9, 12, 18]], [72, [12, 18, 24]], [120, [10, 15, 24]], [120, [12, 20, 24]], [90, [10, 15, 18]], [36, [9, 12, 18]], [84, [12, 14, 21]], [60, [10, 15, 20]], [60, [12, 15, 30]], [72, [12, 18, 36]], [120, [12, 15, 20]], [90, [9, 15, 18]], [180, [12, 15, 18]], [144, [12, 16, 18]], [84, [12, 21, 28]], [120, [10, 12, 15]]]);
  const hours = r.shuffle(h), rate = hours.map((x) => W / x);
  const join = 30 * r.int(19, 23), leave = 30 * r.int(28, 33), third = 30 * r.int(26, 29);
  const on = (i, t) => (i === 0 ? t >= 540 && t < leave : i === 1 ? t >= join : t >= third) && !(t >= 720 && t < 780);
  let done = 0, t = 540;
  while (done < W * 60 - 1e-9 && t < 24 * 60) {
    done += sum(rate.filter((_, i) => on(i, t)));
    t++;
      }
  if (Math.abs(done - W * 60) > 1e-9 || t % 10 || t <= leave || t > 20 * 60 || t - leave < 20) return null;
  const value = t;
  // 점심을 빼먹거나 甲이 계속 일한다고 본 경우
  const sim = (f) => { let q = 0, m = 540; while (q < W * 60 - 1e-9 && m < 2000) { q += sum(rate.filter((_, i) => f(i, m))); m++; } return m; };
  const noLunch = sim((i, m) => (i === 0 ? m < leave : i === 1 ? m >= join : m >= third));
  const stay = sim((i, m) => on(i, m) || (i === 0 && m >= leave));
  const ch = numeric(r, value, [noLunch, stay, t + 60, t - 30].filter((x) => x % 5 === 0), { step: 20, fmt: (x) => hm(x), min: 600 });
  if (!ch) return null;
  const clock = (m) => hm(m);
  const seg = [];
  const cuts = [...new Set([540, join, 720, 780, third, leave, t])].filter((x) => x <= t).sort((a, b) => a - b);
  let acc = 0;
  for (let i = 0; i + 1 < cuts.length; i++) {
    const a = cuts[i], b = cuts[i + 1], who = range(0, 2).filter((k) => on(k, a)), q = (sum(who.map((k) => rate[k])) * (b - a)) / 60;
    acc += q;
    seg.push([`${clock(a)}~${clock(b)}`, who.length ? who.map((k) => `${HAN[k]} ${rate[k]}`).join(" + ") : "점심시간", +q.toFixed(2), +acc.toFixed(2)]);
  }
  return {
    ask: "다음 글을 근거로 판단할 때, 작업이 끝나는 시각은?",
    body: p(`甲, 乙, 丙은 A기관의 문서 정리 작업을 한다. 이 작업을 혼자서 하면 쉬지 않고 일할 때 ${list(hours.map((x, i) => `${j(HAN[i], "은")} ${x}시간`))}이 걸린다. 각자 일하는 속도는 일정하며, 함께 일해도 속도는 변하지 않는다.`) +
      ul([`甲은 오전 9시에 혼자 작업을 시작하였다.`, `乙은 ${clock(join)}에 합류하였고, 丙은 ${clock(third)}에 합류하였다.`, `甲은 ${clock(leave)}에 다른 업무로 떠나 돌아오지 않았고, 乙과 丙은 작업이 끝날 때까지 일하였다.`, "12시부터 13시까지는 점심시간으로 모두 일하지 않았다. 그 밖에는 쉬지 않았다."]),
    ...ch, value, data: { W, hours, join, leave, third },
    explain: p(`전체 작업량을 ${W}이라 하면 1시간에 ${list(hours.map((x, i) => `${HAN[i]} ${rate[i]}`))}씩 한다.`) + table(["시간", "1시간당", "한 일", "누적"], seg) + p(`누적이 ${W}이 되는 시각은 <b>${clock(value)}</b>.`),
  };
}

/* ========== 방정식 ========== */
/** 사료 과부족: 두 번의 가정으로 마릿수와 일수를 구한다 */
function stock(r) {
  const cases = [];
  for (let n = 60; n <= 600; n += 20) for (let d = 12; d <= 90; d += 2) {
    const less = [], more = [];
    for (let a = 10; a < n / 2; a += 5) if ((n * d) % (n - a) === 0) less.push([a, (n * d) / (n - a) - d]);
    for (let c = 10; c < n; c += 5) if ((n * d) % (n + c) === 0) more.push([c, d - (n * d) / (n + c)]);
    if (less.length && more.length) cases.push({ n, d, less, more });
  }
  const k = r.pick(cases), [a, b] = r.pick(k.less), [c, e] = r.pick(k.more), { n, d } = k;
  if (a === c || b < 2 || e < 2) return null;
  const s = r.pick([["甲농장은 사육 중인 닭에게 모두 같은 양의 사료를 매일 준다.", "사료", "닭", "마리", "기르는"], ["A부대는 모든 대원에게 매일 같은 양의 식량을 나누어 준다.", "식량", "대원", "명", "있는"], ["B복지관은 이용자에게 매일 1인당 같은 양의 쌀로 밥을 지어 준다.", "쌀", "이용자", "명", "있는"]]);
  const askN = r.chance(0.5), value = askN ? n : d;
  const traps = askN ? [n + a, n - a, n + c, a + c, n * 2] : [d + b, d - e, b + e, d + e, d - b];
  const ch = numeric(r, value, traps, { step: askN ? 20 : 5, min: 2, fmt: (x) => `${x}${askN ? s[3] : "일"}` });
  if (!ch) return null;
  return {
    ask: `다음 글을 근거로 판단할 때, ${askN ? `현재 ${s[2]}의 수는?` : `${s[2]}의 수가 그대로 유지된다면 지금 있는 ${j(s[1], "으로")} 버틸 수 있는 기간은?`}`,
    body: p(`${s[0]} 지금 있는 ${s[1]}의 양은 정해져 있고 더 들어오지 않는다.`) +
      talk([["갑", `${j(s[2], "을")} ${a}${s[3]} 줄이면 지금 있는 ${j(s[1], "으로")} 원래 계획보다 ${b}일 더 버틸 수 있습니다.`], ["을", `반대로 ${j(s[2], "이")} ${c}${s[3]} 늘면 원래 계획보다 ${e}일 일찍 떨어집니다.`]]),
    ...ch, value, data: { a, b, c, e, askN },
    explain: p(`현재 ${s[2]} 수를 n, 버틸 수 있는 날수를 d라 하면 ${s[1]}의 총량은 nd로 일정하다.`, `(n − ${a})(d + ${b}) = nd → ${b}n − ${a}d = ${num(a * b)}`, `(n + ${c})(d − ${e}) = nd → −${e}n + ${c}d = ${num(c * e)}`, `두 식을 풀면 n = ${n}, d = ${d}. 구하는 값은 <b>${value}${askN ? s[3] : "일"}</b>.`),
  };
}

/** 주고받기: 마지막 비율에서 처음 양을 거꾸로 구한다 */
function swap(r) {
  const n = r.int(3, 4);
  const f = range(1, n).map(() => r.pick([[1, 2], [1, 3], [1, 4], [1, 5], [2, 3], [3, 4], [2, 5], [3, 5]])); // 준 비율
  const g = range(1, n).map(() => r.step(10, 60, 10)), A = r.step(100, 400, 50), x = r.step(60, 600, 10);
  if (new Set(f.map(String)).size < 2 || new Set(g).size < 2) return null;
  let b = x, a = A;
  const log = [[x, A]];
  for (let i = 0; i < n; i++) {
    const out = (b * f[i][0]) / f[i][1];
    if (!Number.isInteger(out)) return null;
    b += g[i] - out;
    a += out - g[i];
    if (a < 0) return null;
    log.push([b, a]);
  }
  const k = a / b, part = f.reduce((m, q) => (m * (q[1] - q[0])) / q[1], 1);
  if (Math.abs(part * (k + 1) - 1) < 1e-9) return null; // 처음 양과 관계없이 늘 k배가 되면 답이 정해지지 않는다
  if (!Number.isInteger(k) || k < 2 || k > 9 || x === A) return null;
  const naive = log.at(-1)[0] * k;
  const ch = numeric(r, x, [x + g[0], x - g[0], naive, A, x + 50].filter((v) => v > 0), { step: r.pick([10, 20, 30]), min: 10, fmt: (v) => String(v) });
  if (!ch) return null;
  const fr = ([u, v]) => `<span class="fr"><i>${u}</i><i>${v}</i></span>`, day = ["첫째", "둘째", "셋째", "넷째"];
  const cut = (u, v) => { const d = ((a, b) => { while (b) [a, b] = [b, a % b]; return a; })(u, v); return [u / d, v / d]; };
  const show = ([u, v]) => (v === 1 ? num(u) : fr([u, v]));
  let P = [1, 1], Q = [0, 1];
  const lines = f.map((q, i) => {
    P = cut(P[0] * (q[1] - q[0]), P[1] * q[1]);
    Q = cut(Q[0] * (q[1] - q[0]) + g[i] * Q[1] * q[1], Q[1] * q[1]);
    return `${day[i]} 날이 끝나면 ${show(P)}x + ${show(Q)}`;
  });
  return {
    ask: "다음 &lt;대화&gt;를 근거로 판단할 때, (가)에 들어갈 수는?",
    body: box("대 화", talk([
      ["형", `내일부터 ${["", "", "이틀", "사흘", "나흘"][n]} 동안 내가 가진 쌀 중 ${g.map((v, i) => `${day[i]} 날에 ${v}석`).join(", ")}을 너에게 주마. 너는 네가 가진 쌀의 ${f.map((q, i) => `${day[i]} 날은 ${fr(q)}`).join(", ")}을 나에게 다오.`],
      ["아우", "예, 저는 매일 오전 9시에 갖고 있는 양을 기준으로 오전 중에 가져다드리겠습니다."],
      ["형", "나는 네가 준 쌀을 받은 뒤 매일 저녁에 가져다주마."],
      ["아우", `그러면 ${day[n - 1]} 날 밤에 형님이 가진 쌀은 제가 가진 쌀의 ${k}배가 됩니다. 지금 형님에게는 쌀이 ${A}석, 저에게는 <b>(가)</b>석 있으니까요.`],
      ["형", "우리가 그동안 쌀을 한 톨도 쓰지 않는다면 그렇지."]])),
    ...ch, value: x, data: { f, g, A, k },
    explain: p(`아우의 쌀을 x석이라 하고 하루씩 따라간다. 준 만큼 빼고 받은 만큼 더한다.`, ...lines, `두 사람이 가진 쌀의 합은 ${A} + x로 변하지 않는다. 형이 아우의 ${k}배이므로 아우는 전체의 1/${k + 1}이다.`, `${show(P)}x + ${show(Q)} = (${A} + x) ÷ ${k + 1} → x = <b>${x}</b>`, `확인: ${log.map(([u, v]) => `(아우 ${u}, 형 ${v})`).join(" → ")}`),
  };
}

/** 두 팀 배분: 상한이 걸린 부등식 */
function budget(r) {
  const N = r.step(60, 160, 10), a0 = r.step(300, 700, 50), a1 = r.int(2, 6), b0 = r.step(100, 400, 50), b1 = r.int(7, 15), capA = r.step(600, 1000, 50), capB = capA + r.step(0, 300, 50);
  const A = (b, cap = capA) => Math.min(cap, a0 + a1 * (N - b)), B = (b, cap = capB) => Math.min(cap, b0 + b1 * b);
  const first = (f) => range(1, N - 1).find(f);
  const value = first((b) => B(b) > A(b));
  if (!value || value < 8 || value > N - 8) return null;
  const naive = first((b) => B(b, Infinity) > A(b, Infinity));
  if (A(value) !== capA && r.chance(0.7)) return null; // 상한이 결과를 바꾸는 문제를 더 자주 낸다
  const equal = first((b) => B(b) >= A(b));
  const ch = numeric(r, value, [naive, equal, value - 1, N - value, value + 1].filter((v) => v > 0 && v < N), { step: r.pick([1, 2, 3]), min: 1, max: N - 1, fmt: (v) => `${v}명` });
  if (!ch) return null;
  const capped = A(value) === capA;
  return {
    ask: "다음 글을 근거로 판단할 때, B팀이 A팀보다 업무추진비를 더 많이 받을 수 있는 경우의 B팀 최소 인원은?",
    body: p(`甲부서는 직원 ${N}명 전원을 A팀과 B팀 중 한 팀에 배정하고, 다음 규칙에 따라 팀별 업무추진비를 지급하려고 한다. 각 팀에는 1명 이상을 배정한다.`) +
      ul([`A팀은 기본금액 ${a0}만 원에 배정된 직원 1명당 ${a1}만 원을 더한다. 다만 ${num(capA)}만 원을 넘을 수 없다.`, `B팀은 기본금액 ${b0}만 원에 배정된 직원 1명당 ${b1}만 원을 더한다. 다만 ${num(capB)}만 원을 넘을 수 없다.`]),
    ...ch, value, data: { N, a0, a1, b0, b1, capA, capB },
    explain: p(`B팀이 b명이면 A팀은 ${N} − b명. 상한이 없다면 A팀은 ${a0} + ${a1}(${N} − b) = ${num(a0 + a1 * N)} − ${a1}b, B팀은 ${b0} + ${b1}b(만 원).`,
      `상한을 무시하면 ${b0} + ${b1}b &gt; ${num(a0 + a1 * N)} − ${a1}b에서 ${naive ? `b는 ${naive}명 이상` : "답이 없다"}.`,
      capped ? `그런데 A팀은 ${num(capA)}만 원이 상한이다. B팀이 ${value}명일 때 A팀의 계산액은 ${num(A(value, Infinity))}만 원이므로 실제로는 ${num(capA)}만 원이고, B팀은 ${num(B(value))}만 원으로 이를 넘는다. 1명 적으면 B팀은 ${num(B(value - 1))}만 원이라 부족하다.` : `이때 A팀 ${num(A(value))}만 원, B팀 ${num(B(value))}만 원으로 상한에 걸리지 않는다.`, `따라서 <b>${value}명</b>.`),
  };
}

/* ========== 점수·순위 ========== */
const AWARDS = [
  { title: "사회적 가치 우수기업", who: "기업", items: [["고용 증가율", "%", 1, [15, 10, 5]], ["지역사회 공헌도", "%", 1, [2, 1.5, 1]], ["탄소배출 감소율", "%", 1, [25, 20, 15]], ["협력업체 분쟁 건수", "건", -1, [1, 3, 6]]] },
  { title: "청사 구내식당 운영업체", who: "업체", items: [["위생 점검", "점", 1, [90, 80, 70]], ["1식 단가", "원", -1, [5500, 6000, 6500]], ["운영 경력", "년", 1, [10, 7, 4]], ["이용자 만족도", "점", 1, [85, 75, 65]]] },
  { title: "시범사업 지역", who: "지역", items: [["대상 인구", "명", 1, [3000, 2000, 1000]], ["사업 예산", "억 원", 1, [200, 150, 100]], ["주민 동의율", "%", 1, [80, 70, 60]], ["기존 지원 횟수", "회", -1, [1, 2, 4]]] },
];
/** 항목별 배점표 + 결격 + 동점 규칙 */
function award(r) {
  const w = r.pick(AWARDS), pts = r.pick([[20, 17, 14, 11], [25, 20, 15, 10], [20, 16, 12, 8]]), tie = r.sample([0, 1, 2, 3], 3), ban = r.int(0, 3);
  const val = ([, unit, dir, t]) => {
    const k = r.int(0, 3), lo = Math.abs(t[1] - t[0]), e = lo >= 500 ? 50 : lo >= 5 ? 1 : lo >= 1 ? (unit === "%" ? 0.1 : 1) : 0.1;
    const edge = k < 3 && r.chance(0.35);
    const v = dir > 0 ? (k === 3 ? t[2] - e * r.int(1, 3) : k === 0 ? t[0] + (edge ? 0 : e * r.int(1, 4)) : t[k] + (edge ? 0 : e * r.int(1, Math.max(1, Math.round((t[k - 1] - t[k]) / e) - 1))))
      : k === 3 ? t[2] + e * r.int(1, 2) : k === 0 ? Math.max(0, t[0] - (edge ? 0 : e * r.int(0, 1))) : t[k] - (edge ? 0 : Math.min(e * r.int(1, 3), t[k] - t[k - 1] - e));
    return +v.toFixed(1);
  };
  const score = ([, , dir, t], v) => pts[dir > 0 ? (v >= t[0] ? 0 : v >= t[1] ? 1 : v >= t[2] ? 2 : 3) : v <= t[0] ? 0 : v <= t[1] ? 1 : v <= t[2] ? 2 : 3];
  const rows = HAN.slice(0, 5).map((n) => ({ n, raw: w.items.map(val) }));
  rows.forEach((x) => ((x.s = w.items.map((it, i) => score(it, x.raw[i]))), (x.sum = sum(x.s)), (x.out = x.s[ban] === pts[3])));
  const cmp = (a, b) => b.sum - a.sum || tie.map((i) => b.s[i] - a.s[i]).find(Boolean) || 0;
  const ok = rows.filter((x) => !x.out).sort(cmp), all = [...rows].sort(cmp);
  if (ok.length < 3 || ok.length > 4 || cmp(ok[0], ok[1]) === 0 || ok[0].sum !== ok[1].sum || cmp(ok[1], ok[2]) === 0) return null;
  const second = r.chance(0.3), value = second ? ok[1].n : ok[0].n;
  if (!second && all[0].n === value && r.chance(0.6)) return null;
  const fmtBand = ([, unit, dir, t], i) => { const f = (x) => `${num(x)}${unit}`; return dir > 0 ? (i === 3 ? `${f(t[2])} 미만` : i === 0 ? `${f(t[0])} 이상` : `${f(t[i])} 이상 ${f(t[i - 1])} 미만`) : i === 3 ? `${f(t[2])} 초과` : i === 0 ? `${f(t[0])} 이하` : `${f(t[i - 1])} 초과 ${f(t[i])} 이하`; };
  const name = w.items.map((it) => it[0]);
  const order = HAN.slice(0, 5);
  return {
    ask: `다음 글과 &lt;상황&gt;을 근거로 판단할 때, 甲~戊 중 ${second ? `${w.title}의 예비 선정 대상(2순위)이` : j(w.title, "으로")} ${second ? "될" : "선정될"} ${j(w.who, "은")}?`,
    body: p(`A부처는 아래 평가 기준에 따른 항목별 점수를 합산하여 총점이 가장 높은 ${j(w.who, "을")} ${j(w.title, "으로")} 선정한다.`) +
      ul([`${name[ban]} 항목에서 가장 낮은 점수를 받은 ${j(w.who, "은")} 선정 대상에서 제외한다.`, `총점이 같은 경우 ${tie.map((i) => name[i]).join(", ")} 순으로 해당 항목의 점수가 높은 ${j(w.who, "을")} 우선한다.`, ...(second ? [`선정된 ${w.who} 다음으로 순위가 높은 ${j(w.who, "을")} 예비 선정 대상(2순위)으로 한다.`] : [])]) +
      table(["항목", ...pts.map((x) => `${x}점`)], w.items.map((it) => [it[0], ...range(0, 3).map((i) => fmtBand(it, i))]), "평가 기준") +
      box("상 황", table([w.who, ...w.items.map(([n, u]) => `${n}(${u})`)], rows.map((x) => [x.n, ...x.raw.map(num)]))),
    choices: order, answer: order.indexOf(value), value, data: { items: w.items.map(([, , dir, t]) => [dir, t]), pts, tie, ban, second, raw: rows.map((x) => x.raw) },
    explain: table([w.who, ...name, "총점"], rows.map((x) => [x.n, ...x.s, `${x.sum}${x.out ? " (제외)" : ""}`])) +
      p(`제외: ${list(rows.filter((x) => x.out).map((x) => x.n))} (${name[ban]} 최하 점수).`, `남은 ${w.who} 중 최고점은 ${ok[0].sum}점으로 ${j(list(ok.filter((x) => x.sum === ok[0].sum).map((x) => x.n)), "이")} 같다. ${list(tie.map((i) => name[i]))} 순으로 비교하면 1순위는 ${ok[0].n}, 2순위는 ${ok[1].n}.`, `정답은 <b>${value}</b>.`),
  };
}

/** 두 단계 선발: 과락, 최저점 제외, 합산 */
function twoStage(r) {
  const cut = r.pick([55, 60, 65]), keep = 3, n = 5;
  const rows = HAN.slice(0, n).map((w) => ({ w, a: range(1, 3).map(() => r.step(50, 95, 5)), b: range(1, 3).map(() => r.step(60, 95, 5)) }));
  rows.forEach((x) => ((x.out = x.a.some((v) => v <= cut)), (x.one = sum(x.a) - Math.min(...x.a)), (x.sa = sum(x.a)), (x.sb = sum(x.b)), (x.t = x.sa + x.sb)));
  const pass = rows.filter((x) => !x.out).sort((a, b) => b.one - a.one);
  if (pass.length !== 4 || pass[2].one === pass[3].one) return null;
  const fin = pass.slice(0, keep).sort((a, b) => b.t - a.t || b.sb - a.sb);
  if (fin[0].t === fin[1].t ? fin[0].sb === fin[1].sb : r.chance(0.8)) return null;
  const naive = [...rows].sort((a, b) => b.t - a.t || b.sb - a.sb)[0];
  if (naive.w === fin[0].w) return null; // 1단계를 건너뛰면 틀리는 문제만 낸다
  const order = HAN.slice(0, n), value = fin[0].w;
  return {
    ask: "다음 글과 &lt;상황&gt;을 근거로 판단할 때, 채용후보자(甲~戊) 중 최종 합격자는?",
    body: p("△△부처는 실무평가와 면접평가를 거쳐 채용후보자(甲~戊) 중 1명을 최종 합격자로 선발한다.") +
      ul([`실무평가: 심사위원(A~C) 3인의 점수 중 하나라도 ${cut}점 이하인 후보자는 제외한다. 남은 후보자마다 가장 낮은 점수 하나를 빼고 나머지 두 점수의 합이 높은 ${keep}명을 뽑는다.`, "면접평가: 심사위원(D~F) 3인의 점수를 합산한다.", `최종 선발: 실무평가에서 뽑힌 ${keep}명을 대상으로 실무평가 3인의 점수 합계와 면접평가 3인의 점수 합계를 모두 더한 최종 점수가 가장 높은 1명을 선발한다. 최종 점수가 같으면 면접평가 점수 합계가 높은 사람을 선발한다.`]) +
      box("상 황", table(["후보자", "A", "B", "C", "D", "E", "F"], rows.map((x) => [x.w, ...x.a, ...x.b]))),
    choices: order, answer: order.indexOf(value), value, data: { cut, rows: rows.map((x) => [x.a, x.b]) },
    explain: table(["후보자", "실무(최저 제외)", "실무 합", "면접 합", "최종"], rows.map((x) => [x.w, x.out ? "제외" : x.one, x.sa, x.sb, x.out ? "–" : pass.indexOf(x) >= keep ? "탈락" : x.t])) +
      p(`${list(rows.filter((x) => x.out).map((x) => x.w))}: ${cut}점 이하가 있어 제외. 실무평가에서 ${j(list(pass.slice(0, keep).map((x) => x.w)), "이")} 뽑힌다.`, fin[0].t === fin[1].t ? `최종 점수는 ${fin[0].w}·${j(fin[1].w, "이")} ${fin[0].t}점으로 같고, 면접 점수가 ${fin[0].sb} &gt; ${fin[1].sb}이므로 <b>${value}</b>.` : `최종 점수는 ${fin[0].w} ${fin[0].t}점, ${fin[1].w} ${fin[1].t}점이므로 <b>${value}</b>.`, `1단계를 무시하고 총점만 보면 ${naive.t}점인 ${j(naive.w, "을")} 고르게 된다.`),
  };
}

/** 반영 비율과 가산점, 분야 중복 확인 */
function program(r) {
  const P = r.sample([["미술", "내 손으로 만드는 동물"], ["미술", "창의 예술학교"], ["인문", "세상을 바꾼 생각들"], ["인문", "역사랑 놀자"], ["무용", "스스로 창작"], ["음악", "연주하는 교실"], ["연극", "연출노트"], ["진로", "항공체험 캠프"], ["과학", "별 보는 밤"], ["과학", "로봇 공작소"], ["체육", "함께 달리기"]], 7);
  const cnt = (f) => P.filter((x) => x[0] === f).length;
  const solo = P.filter((x) => cnt(x[0]) === 1).length;
  if (solo < 3 || solo > 5) return null;
  const [wa, wb] = r.pick([[3, 2], [2, 3], [7, 3], [4, 1], [1, 1]]), plus = r.pick([10, 20, 30]);
  const rows = P.map(([f, n]) => ({ f, n, a: r.int(24, 40), b: r.int(20, 40) }));
  rows.forEach((x) => ((x.v = (x.a * wa + x.b * wb) / (wa + wb)), (x.solo = cnt(x.f) === 1), (x.t = +(x.v * (x.solo ? 1 + plus / 100 : 1)).toFixed(4))));
  const best = [...rows].sort((a, b) => b.t - a.t), raw = [...rows].sort((a, b) => b.v - a.v);
  if (best[0].t - best[1].t < 0.05 || raw[0] === best[0] || best[0].t - best[1].t > 3) return null;
  const even = [...rows].sort((a, b) => (b.a + b.b) * (b.solo ? 1 + plus / 100 : 1) - (a.a + a.b) * (a.solo ? 1 + plus / 100 : 1))[0];
  const ch = texts(r, best[0].n, [raw[0].n, best[1].n, even.n, best[2].n, best[3].n].filter((x, i, a) => a.indexOf(x) === i).slice(0, 5), rows.map((x) => x.n));
  if (!ch) return null;
  return {
    ask: "다음 글을 근거로 판단할 때, A시가 ‘창의 테마파크’에서 운영할 프로그램은?",
    body: p("A시는 ‘창의 테마파크’에서 운영할 프로그램 1개를 아래 후보 중에서 선정하고자 한다.") + table(["프로그램명", "분야", "전문가 점수", "학생 점수"], rows.map((x) => [x.n, x.f, x.a, x.b])) +
      ul([`전문가 점수와 학생 점수의 반영 비율을 ${wa} : ${j(wb, "으로")} 적용하여 합산한다.`, `후보 중 하나밖에 없는 분야에 속한 프로그램에는 합산한 점수의 ${plus}%를 가산점으로 준다.`, "가산점까지 더한 점수가 가장 높은 프로그램을 선정한다."]),
    ...ch, value: best[0].n, data: { wa, wb, plus, rows: rows.map((x) => [x.n, x.f, x.a, x.b]) },
    explain: table(["프로그램", "합산", "가산", "최종"], best.map((x) => [x.n, +x.v.toFixed(2), x.solo ? `${plus}%` : "없음", +x.t.toFixed(2)])) + p(`합산 점수만 보면 ${raw[0].n}이 가장 높지만 같은 분야에 다른 후보가 있는지에 따라 가산점이 달라진다. 정답은 <b>${best[0].n}</b>.`.replace(`${raw[0].n}이`, j(raw[0].n, "이"))),
  };
}

export default { fee: [resort, trip, power], unit: [volume, cups, mileage], work: [shuttle, teamwork], equation: [stock, swap, budget], score: [award, twoStage, program] };
