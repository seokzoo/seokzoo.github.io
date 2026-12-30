// 앱처럼 바로 열리도록 저장해 둔 사본을 먼저 보여 준다. 내용이 바뀌면 VERSION이 달라져 새 사본을 통째로 받는다.
// VERSION과 FILES는 `node version.mjs`가 채운다. 직접 고치지 않는다.
const VERSION = "5385ebf8734d";
const FILES = ["./","index.html","style.css","app.js","parse.js","guides.js","guide-data.js","g1.js","g2.js","g3.js","g4.js","manifest.json","icon.svg","icons/icon-180.png","icons/icon-192.png","icons/icon-512.png","data/01.txt","data/02.txt","data/03.txt","data/04.txt","data/05.txt","data/06.txt","data/07.txt","data/08.txt","data/09.txt","data/10.txt","data/11.txt","data/12.txt","data/13.txt","data/14.txt","data/15.txt","data/16.txt","data/17.txt","data/18.txt","data/19.txt","data/20.txt","data/21.txt","data/22.txt","data/23.txt","data/24.txt","data/25.txt","data/26.txt","data/27.txt","data/28.txt","data/29.txt","data/30.txt","data/31.txt","data/32.txt","data/33.txt","data/34.txt","data/35.txt","data/36.txt","data/37.txt","data/38.txt","data/39.txt","data/40.txt","data/41.txt","data/constitution.json","data/exam.json","data/toc.json"];
const CACHE = `learn_constitution-${VERSION}`;

self.addEventListener("install", (e) => {
  self.skipWaiting();
  // 브라우저가 들고 있던 옛 파일이 섞이지 않도록 서버에서 새로 받는다.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))));
});
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("learn_constitution-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ));
self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE).then(async (c) => (await c.match(request, { ignoreSearch: true })) ?? fetch(request)));
});
