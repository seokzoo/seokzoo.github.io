// IndexedDB 저장소. history(회차 점수), wrong_answers(오답), attempts(계산 문제별 풀이 기록).

const DAY = 24 * 60 * 60 * 1000
const REVIEW_DAYS = 7

let db

const done = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

const objectStore = (name, mode = "readonly") => db.transaction(name, mode).objectStore(name)

export async function open(onBlocked) {
  const request = indexedDB.open("PSAT_DB", 3)
  request.onblocked = onBlocked
  request.onupgradeneeded = () => {
    const create = (name, options, indexes) => {
      if (request.result.objectStoreNames.contains(name)) return
      const store = request.result.createObjectStore(name, options)
      indexes.forEach((index) => store.createIndex(index, index, { unique: false }))
    }
    create("history", { keyPath: "id" }, ["date", "score", "subject"])
    create("wrong_answers", { keyPath: "id" }, ["date", "subject"])
    create("attempts", { autoIncrement: true }, ["date"])
  }
  db = await done(request)
  // 다른 탭이 새 버전으로 올리려 하면 길을 비켜 준다.
  db.onversionchange = () => db.close()
}

export const addHistory = (record) => done(objectStore("history", "readwrite").add(record))
export const addAttempt = (record) => done(objectStore("attempts", "readwrite").add(record))
export const attempts = () => done(objectStore("attempts").getAll())

// 과목 표시가 없는 아주 오래된 기록은 헌법 기록이다.
export async function history(subject) {
  const all = await done(objectStore("history").getAll())
  return all.filter((rec) => (rec.subject ?? "constitution") === subject)
}

export const putWrong = (problem, subject) =>
  done(
    objectStore("wrong_answers", "readwrite").put({
      id: problem.id,
      date: Date.now(),
      subject,
      problemData: subject === "calc" ? problem : null,
    }),
  )

export const removeWrong = (id) => done(objectStore("wrong_answers", "readwrite").delete(id))

const OLD_CALC_ID = /^(div|mul|add_sub|prob1019)-/

export async function recentWrong(subject) {
  const range = IDBKeyRange.lowerBound(Date.now() - REVIEW_DAYS * DAY)
  const records = await done(objectStore("wrong_answers").index("date").getAll(range))
  return records.filter(
    (rec) => (rec.subject ?? (OLD_CALC_ID.test(rec.id) ? "calc" : "constitution")) === subject,
  )
}
