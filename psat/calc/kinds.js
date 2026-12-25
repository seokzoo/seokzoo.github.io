// 유형 정의와 난이도(레벨) 조절 규칙.

// goal: 목표 시간(초). 이 안에 맞히면 레벨이 오른다.
export const KINDS = {
  frac: { group: "compare", name: "분수", goal: 20 },
  mul: { group: "compare", name: "곱셈", goal: 20 },
  sum: { group: "compare", name: "다항 덧셈", goal: 30 },
  growth: { group: "compare", name: "증가율", goal: 25 },
  wavg: { group: "compare", name: "가중 평균", goal: 30 },
  mixed: { group: "compare", name: "기준값·혼합식", goal: 25 },
  max: { group: "rank", name: "최댓값", goal: 40 },
  order: { group: "rank", name: "순서 정렬", goal: 45 },
  trend: { group: "trend", name: "증감 추이", goal: 40 },
  table: { group: "table", name: "표 빈칸", goal: 100 },
}

// count: 한 번에 푸는 문항 수. weights: 섞어 풀 때 세부 유형의 비율.
export const GROUPS = {
  compare: {
    name: "대소 비교",
    icon: "⚖️",
    count: 20,
    weights: { frac: 1, mul: 1, sum: 1, growth: 1, wavg: 1, mixed: 1 },
  },
  rank: { name: "최댓값·순위", icon: "🏆", count: 10, weights: { max: 1, order: 1 } },
  trend: { name: "증감 추이", icon: "📈", count: 10, weights: { trend: 1 } },
  table: { name: "표 빈칸", icon: "➕", count: 5, weights: { table: 1 } },
  all: {
    name: "전체 혼합",
    icon: "🎲",
    count: 20,
    weights: {
      frac: 3,
      mul: 3,
      sum: 3,
      growth: 2,
      wavg: 1,
      mixed: 2,
      max: 2,
      order: 2,
      trend: 2,
      table: 1,
    },
  },
}

export const MIN_LEVEL = 1
export const MAX_LEVEL = 10
export const START = { level: 3, n: 0 }

// 레벨 → 비교하는 두 값의 목표 차이. Lv 1은 12%, Lv 10은 0.5%.
export const gapForLevel = (level) =>
  0.12 * (0.005 / 0.12) ** ((level - MIN_LEVEL) / (MAX_LEVEL - MIN_LEVEL))

export const roundLevel = (level) => Math.round(level * 2) / 2

// 현재 레벨의 문제를 맞힐 확률을 80%로 두고, 결과가 그보다 좋으면 올리고 나쁘면 내린다.
// - 목표 시간 안에 맞힘: 오름  - 늦게 맞힘: 거의 그대로  - 틀림: 내려감
// 자기 레벨과 다른 난이도(번호 세트)의 문제는 난이도 차이만큼 덜/더 반영된다.
export function updateSkill(skill, { kind, level, correct, ms }) {
  const { level: now, n } = skill ?? START
  const expected = 1 / (1 + Math.exp(-(0.5 * (now - level) + Math.log(4))))
  const outcome = !correct ? 0 : ms <= KINDS[kind].goal * 1000 ? 1 : 0.8
  const step = correct && n < 10 ? 2 : 1 // 처음 10문제는 두 배로 올려 제 레벨을 빨리 찾는다
  const next = now + step * (outcome - expected)
  return { level: Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, next)), n: n + 1 }
}
