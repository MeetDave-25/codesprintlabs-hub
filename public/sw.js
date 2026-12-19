/* CodeSprint Labs Hub service worker: shows push notifications, opens the hub when tapped. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    (async () => {
      // Hub open and in front: it already shows its own pop-up, so don't double up.
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      if (windows.some((w) => w.focused && w.visibilityState === "visible")) return;
      await self.registration.showNotification(data.title || "CodeSprint Labs Hub", {
        body: data.body || "",
        tag: data.tag,
        renotify: !!data.tag,
        icon: "/icons/192",
        badge: "/icons/72",
        data: { url: data.url || "/hub" },
      });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/hub", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const hub = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (hub) {
        await hub.focus();
        hub.postMessage({ type: "navigate", url });
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});
