const DEFAULT_TITLE = 'LaifOS';
const DEFAULT_BODY = 'Hola, aquí anda tu bóveda. Sin afán.';
const DEFAULT_URL = '/?return=gentle';

self.addEventListener('push', (event) => {
  let title = DEFAULT_TITLE;
  let body = DEFAULT_BODY;
  let url = DEFAULT_URL;

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        if (typeof parsed.title === 'string' && parsed.title.trim()) title = parsed.title.trim();
        if (typeof parsed.body === 'string' && parsed.body.trim()) body = parsed.body.trim();
        if (typeof parsed.url === 'string' && parsed.url.startsWith('/')) url = parsed.url;
      }
    } catch {
      const text = event.data.text();
      if (text && text.trim()) body = text.trim();
    }
  }

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/pwa-192.png',
      badge: '/pwa-192.png',
      tag: 'laifos-reminder',
      renotify: false,
      silent: false,
      data: { url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    event.notification.data && typeof event.notification.data.url === 'string'
      ? event.notification.data.url
      : DEFAULT_URL;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
