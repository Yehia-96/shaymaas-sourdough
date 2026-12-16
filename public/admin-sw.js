/*
 * The admin's service worker: shows new-order alerts sent by the site (Web
 * Push), and opens the order when one is tapped. Registered by the dashboard
 * (src/components/admin/useAlerts.ts) for /admin only. It caches nothing.
 */

const FALLBACK = { title: "Shaymaa's Sourdough", body: "Something new came in. Open the dashboard to see it.", url: "/admin" };

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

function isAdminPage(url) {
  return url.origin === self.location.origin && (url.pathname === "/admin" || url.pathname.startsWith("/admin/"));
}

/** Only pages of the admin on this site, whatever an alert says. */
function adminPath(value) {
  try {
    const url = new URL(typeof value === "string" ? value : "/admin", self.location.origin);
    return isAdminPage(url) ? url.pathname : "/admin";
  } catch {
    return "/admin";
  }
}

function readAlert(data) {
  if (!data) return FALLBACK;
  try {
    const alert = data.json();
    return {
      title: typeof alert.title === "string" ? alert.title : FALLBACK.title,
      body: typeof alert.body === "string" ? alert.body : FALLBACK.body,
      tag: typeof alert.tag === "string" ? alert.tag : undefined,
      url: adminPath(alert.url),
    };
  } catch {
    return FALLBACK;
  }
}

self.addEventListener("push", (event) => {
  const alert = readAlert(event.data);
  event.waitUntil(
    self.registration.showNotification(alert.title, {
      body: alert.body,
      tag: alert.tag,
      icon: "/admin-icons/icon-192.png",
      badge: "/admin-icons/badge-96.png",
      data: { url: alert.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = adminPath(event.notification.data && event.notification.data.url);

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((client) => isAdminPage(new URL(client.url)));
      if (open) {
        try {
          await open.focus();
          await open.navigate(url);
          return;
        } catch {
          // A window this worker doesn't control can't be sent elsewhere:
          // open the order in a new one instead.
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
