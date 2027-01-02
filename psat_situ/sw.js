// 온라인이면 항상 최신 파일을 받고, 끊겼을 때만 저장해 둔 사본을 쓴다.
// 기출 이미지는 바뀌지 않으므로 한 번 본 것은 저장해 둔 사본을 바로 쓴다.
const CACHE = "psat_situ-v1";
const FILES = ["./", "style.css", "app.js", "core.js", "fsrs.js", "icon.svg", "data/exam.json",
  "gen/index.js", "gen/kit.js", "gen/calc.js", "gen/pick.js", "gen/logic.js", "gen/num.js", "gen/time.js", "gen/game.js"];

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

async function load(request) {
  const res = await fetch(request);
  if (res.ok) {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(request, copy));
  }
  return res;
}
const saved = (request) => caches.match(request, { ignoreSearch: true });
self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  e.respondWith(request.url.endsWith(".webp") ? saved(request).then((hit) => hit || load(request)) : load(request).catch(async () => (await saved(request)) || Response.error()));
});
