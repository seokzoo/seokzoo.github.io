// 온라인이면 항상 최신 파일을 받고, 끊겼을 때만 저장해 둔 사본을 쓴다.
const CACHE = "pubadm-fsrs-v2";
const FILES = ["./", "style.css", "app.js", "core.js", "fsrs.js", "md.js", "icon.svg", "data/exams.json",
  ...Array.from({ length: 10 }, (_, i) => `data/${String(i + 1).padStart(2, "0")}.json`)];

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  e.respondWith(
    fetch(request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put(request, copy)));
        }
        return res;
      })
      .catch(async () => (await caches.match(request, { ignoreSearch: true })) || Response.error()),
  );
});
