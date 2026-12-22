// Shows pushed trade signals. Nothing is cached on purpose: an old copy of this page would show an
// old action.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let m = {};
  try {
    m = event.data.json();
  } catch {
    // every push has to show something, or the browser may withdraw the permission
  }
  event.waitUntil(
    self.registration.showNotification(m.title ?? "Action Now", {
      body: m.body ?? "새 판정이 있습니다. 페이지에서 확인하세요.",
      tag: m.tag,
      renotify: Boolean(m.tag),
      icon: "icons/icon-192.png",
      data: { url: m.url ?? "./" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url ?? "./", self.registration.scope).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((w) => w.url.startsWith(self.registration.scope)); // other apps share this origin
      if (!open) return self.clients.openWindow(url);
      await open.focus();
      return open.navigate(url).catch(() => self.clients.openWindow(url));
    })(),
  );
});
