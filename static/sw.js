// 보고서 알림을 받아 띄우고, 누르면 그 보고서를 엽니다.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(d.title || '오늘의 뉴스 보고서', { body: d.body || '눌러서 확인해 보세요.', icon: '/icon-192.png', tag: 'report', renotify: true, lang: 'ko', data: { id: d.id || '' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL('/' + (e.notification.data?.id ? '#' + e.notification.data.id : ''), self.location.origin).href;
  e.waitUntil((async () => {
    const [w] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (w) try { await w.focus(); if (await w.navigate(url)) return; } catch {}
    await self.clients.openWindow(url);
  })());
});
