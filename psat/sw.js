// 온라인이면 항상 최신 파일을 받고, 끊겼을 때만 저장해 둔 사본을 쓴다.
const CACHE = "psat-v6"
const FILES = [
  "./",
  "style.css",
  "app.js",
  "store.js",
  "constitution.js",
  "calc/number.js",
  "calc/kinds.js",
  "calc/generate.js",
  "calc/explain.js",
  "calc/exam.js",
  "calc/view.js",
  "data.js",
  "10_19_prob.json",
  "manifest.json",
]

self.addEventListener("install", (event) => {
  self.skipWaiting()
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)))
})

self.addEventListener("activate", (event) => {
  // 캐시는 도메인 전체가 공유하므로 이 앱의 옛 캐시만 지운다.
  const isOld = (key) => key.startsWith("psat-") && key !== CACHE
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter(isOld).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener("fetch", (event) => {
  const { request } = event
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone()
          event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)))
        }
        return response
      })
      .catch(async () => (await caches.match(request, { ignoreSearch: true })) ?? Response.error()),
  )
})
