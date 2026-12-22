// 화면에 보이는 수식 문자열(LaTeX 일부 문법)을 다루는 순수 함수 모음.
// 정답은 항상 여기의 evaluate()로 "보이는 그대로" 정확히 계산한다(부동소수점 오차 없음).

// ---------- 난수 ----------

function hash(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

// 같은 seed 문자열이면 항상 같은 순서의 난수를 낸다.
export function createRng(seedText) {
  let s = hash(seedText)
  const next = () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const rng = {
    next,
    chance: (p) => next() < p,
    real: (a, b) => a + next() * (b - a),
    int: (a, b) => a + Math.floor(next() * (b - a + 1)),
    // 로그 균등 분포: 자릿수가 고르게 섞인다.
    log: (a, b) => a * Math.exp(next() * Math.log(b / a)),
    sign: () => (next() < 0.5 ? -1 : 1),
    pick: (list) => list[Math.floor(next() * list.length)],
    shuffle: (list) => {
      const out = [...list]
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1))
        ;[out[i], out[j]] = [out[j], out[i]]
      }
      return out
    },
  }
  return rng
}

// ---------- 정확한 유리수 계산 ----------

const abs = (n) => (n < 0n ? -n : n)
const gcd = (a, b) => (b === 0n ? abs(a) : gcd(b, a % b))

function rat(n, d = 1n) {
  if (d === 0n) throw new Error("0으로 나눔")
  if (d < 0n) [n, d] = [-n, -d]
  const g = gcd(n, d) || 1n
  return { n: n / g, d: d / g }
}

function parseNumber(text) {
  const [whole, frac = ""] = text.replace(/,/g, "").split(".")
  return rat(BigInt(whole + frac), 10n ** BigInt(frac.length))
}

function tokenize(source) {
  const text = source.replace(/\\text\{[^}]*\}/g, " ").replace(/\^\d/g, " ")
  const pattern = /\s+|(\d[\d,]*(?:\.\d+)?)|(\\frac|\\times|\\div|\\%)|([-+/()[\]{}|])/y
  const tokens = []
  while (pattern.lastIndex < text.length) {
    const at = pattern.lastIndex
    const m = pattern.exec(text)
    if (!m) throw new Error(`해석할 수 없는 수식: ${source} (${at})`)
    if (m[1] || m[2] || m[3]) tokens.push(m[1] || m[2] || m[3])
  }
  return tokens
}

// 수식 문자열 → { n, d } (BigInt 분수)
export function evaluate(source) {
  const tokens = tokenize(source)
  let i = 0
  const eat = (t) => {
    if (tokens[i++] !== t) throw new Error(`'${t}'가 필요함: ${source}`)
  }
  const group = (open, close) => {
    eat(open)
    const v = sum()
    eat(close)
    return v
  }
  function primary() {
    const t = tokens[i]
    if (t === "-") {
      i++
      const v = primary()
      return rat(-v.n, v.d)
    }
    if (t === "(") return group("(", ")")
    if (t === "[") return group("[", "]")
    if (t === "|") {
      const v = group("|", "|")
      return rat(abs(v.n), v.d)
    }
    if (t === "\\frac") {
      i++
      const a = group("{", "}")
      const b = group("{", "}")
      return rat(a.n * b.d, a.d * b.n)
    }
    if (t === undefined || !/^\d/.test(t)) throw new Error(`숫자가 필요함: ${source}`)
    i++
    return parseNumber(t)
  }
  function factor() {
    let v = primary()
    while (tokens[i] === "\\%") {
      i++
      v = rat(v.n, v.d * 100n)
    }
    return v
  }
  function product() {
    let v = factor()
    while (tokens[i] === "\\times" || tokens[i] === "\\div" || tokens[i] === "/") {
      const op = tokens[i++]
      const w = factor()
      v = op === "\\times" ? rat(v.n * w.n, v.d * w.d) : rat(v.n * w.d, v.d * w.n)
    }
    return v
  }
  function sum() {
    let v = product()
    while (tokens[i] === "+" || tokens[i] === "-") {
      const s = tokens[i++] === "+" ? 1n : -1n
      const w = product()
      v = rat(v.n * w.d + s * w.n * v.d, v.d * w.d)
    }
    return v
  }
  const value = sum()
  if (i !== tokens.length) throw new Error(`남은 토큰이 있음: ${source}`)
  return value
}

export const toNumber = (r) => {
  const whole = r.n / r.d
  return Number(whole) + Number(r.n % r.d) / Number(r.d)
}

export const valueOf = (source) => toNumber(evaluate(source))

// 두 수식을 정확히 비교: 1, 0, -1
export function compareExpr(left, right) {
  const a = evaluate(left)
  const b = evaluate(right)
  const diff = a.n * b.d - b.n * a.d
  return diff > 0n ? 1 : diff < 0n ? -1 : 0
}

export const relationOf = (left, right) => ["<", "=", ">"][compareExpr(left, right) + 1]

export const relativeGap = (x, y) =>
  x === y ? 0 : Math.abs(x - y) / Math.max(Math.abs(x), Math.abs(y))

// ---------- 어림으로 판정되는지 ----------
// 유효숫자 k자리만 보고(내림~올림 구간) 대소가 갈리는 가장 작은 k.
// 1이면 맨 앞자리만 봐도 풀리는 뻔한 문제다.

export function digitBounds(x, k) {
  const p = 10 ** (Math.floor(Math.log10(x) + 1e-12) - k + 1)
  return [Math.floor(x / p + 1e-9) * p, Math.ceil(x / p - 1e-9) * p]
}

const separated = (l, r) => l[0] > r[1] || l[1] < r[0]

export function digitsNeeded(leftBounds, rightBounds) {
  for (let k = 1; k <= 7; k++) if (separated(leftBounds(k), rightBounds(k))) return k
  return Infinity
}

export const fractionBounds = (num, den) => (k) => {
  const [a, b] = [digitBounds(num, k), digitBounds(den, k)]
  return [a[0] / b[1], a[1] / b[0]]
}

export const productBounds = (x, y) => (k) => {
  const [a, b] = [digitBounds(x, k), digitBounds(y, k)]
  return [a[0] * b[0], a[1] * b[1]]
}

// 여러 수의 합을 place 자리에서 내림/올림해 더한 구간
export function sumBounds(terms, place) {
  const low = terms.reduce((s, x) => s + Math.floor(x / place), 0) * place
  const high = terms.reduce((s, x) => s + Math.ceil(x / place), 0) * place
  return [low, high]
}

// ---------- 표시 ----------

export const formatNumber = (x, decimals) =>
  x.toLocaleString("en-US", {
    minimumFractionDigits: decimals ?? 0,
    maximumFractionDigits: decimals ?? 4,
  })

export const fracExpr = (a, b) => `\\frac{${formatNumber(a)}}{${formatNumber(b)}}`

const escapeHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

// 이 앱이 쓰는 문법만 지원하는 가벼운 수식 렌더러(외부 라이브러리·네트워크 불필요).
export function renderMath(source) {
  const text = String(source)
  let html = ""
  let i = 0
  const braces = () => {
    let depth = 0
    const start = i + 1
    for (; i < text.length; i++) {
      if (text[i] === "{") depth++
      if (text[i] === "}" && --depth === 0) return text.slice(start, i++)
    }
    throw new Error(`괄호가 닫히지 않음: ${source}`)
  }
  while (i < text.length) {
    if (text.startsWith("\\frac", i)) {
      i += 5
      const num = braces()
      const den = braces()
      html += `<span class="frac"><span>${renderMath(num)}</span><span>${renderMath(den)}</span></span>`
    } else if (text.startsWith("\\text", i)) {
      i += 5
      html += escapeHtml(braces())
    } else if (text.startsWith("\\times", i)) {
      i += 6
      html += " × "
    } else if (text.startsWith("\\div", i)) {
      i += 4
      html += " ÷ "
    } else if (text.startsWith("\\%", i)) {
      i += 2
      html += "%"
    } else if (text[i] === "^") {
      html += `<sup>${text[i + 1]}</sup>`
      i += 2
    } else if (text[i] === "+") {
      i++
      html += " + "
    } else if (text[i] === "-") {
      // 앞에 값이 있으면 뺄셈, 없으면 음수 부호
      const unary = /(^|[([{|+\-])\s*$/.test(text.slice(0, i))
      i++
      html += unary ? "−" : " − "
    } else {
      html += escapeHtml(text[i++])
    }
  }
  return html.replace(/ {2,}/g, " ").trim()
}
