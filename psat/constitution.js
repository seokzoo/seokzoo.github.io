// 헌법 기출 문제. 데이터는 data.js가 전역 상수 PSAT_DATA로 제공한다.
/* global PSAT_DATA */

export const years = () => Object.keys(PSAT_DATA).sort((a, b) => b - a)
export const questionsOf = (year) => PSAT_DATA[year]
export const allQuestions = () => Object.values(PSAT_DATA).flat()
export const findQuestion = (id) => PSAT_DATA[id.split("-")[0]]?.find((q) => q.id === id)
export const correctIndex = (q) => q.answer - 1

// response가 있으면 답한 상태. reveal이면 정답까지 표시한다(학습 모드).
export function questionHtml(q, response, reveal) {
  const answered = response !== undefined
  const mark = (i) => {
    if (!answered) return ""
    if (!reveal) return i === response ? "selected" : ""
    if (i === correctIndex(q)) return "correct"
    return i === response ? "selected-wrong" : ""
  }
  const image = q.image
    ? `<div class="q-image-container"><img src="${q.image}" class="q-image" alt="문제 그림"></div>`
    : ""
  const choices = q.choices
    .map(
      (choice, i) => `
        <div class="choice-item ${mark(i)}" data-act="answer" data-value="${i}">
          <span class="choice-num">${i + 1}.</span><span>${choice}</span>
        </div>`,
    )
    .join("")
  return `<div class="q-title">${q.question}</div>${image}
    <div class="choice-list ${answered ? "locked" : ""}">${choices}</div>`
}
