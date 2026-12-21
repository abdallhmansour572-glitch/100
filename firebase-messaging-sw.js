/* خدمة الإشعارات — ضعه في جذر المستودع بجانب index.html */
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');
firebase.initializeApp({
  apiKey: "AIzaSyCkFGuMDYUjPve4mxOIjrj27NOAfEuw2LA",
  authDomain: "my--wallet-8f566.firebaseapp.com",
  projectId: "my--wallet-8f566",
  storageBucket: "my--wallet-8f566.firebasestorage.app",
  messagingSenderId: "267548204781",
  appId: "1:267548204781:web:cf7d0d5095e88b7a9bb6e4"
});
const messaging = firebase.messaging();
/* الرسائل بيانات فقط، فنعرضها بأنفسنا للتحكم بالشكل والرابط */
messaging.onBackgroundMessage(p => {
  const d = p.data || {};
  self.registration.showNotification(d.title || 'حياتي', {
    body: d.body || '', icon: 'icon-192.png', badge: 'icon-192.png', tag: d.tag || 'hayati', dir: 'rtl', lang: 'ar',
    data: { url: d.url || './' }
  });
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.location.href).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    for (const c of cs) { if ('focus' in c) { c.focus(); return; } }
    return clients.openWindow(url);
  }));
});

/* ===== العمل دون إنترنت: تخزين التطبيق وملفاته مؤقتاً ===== */
const CACHE = 'hayati-v1';
const HOSTS = ['cdn.tailwindcss.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com', 'www.gstatic.com'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'])).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil(clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url); if (u.origin !== self.location.origin && !HOSTS.includes(u.hostname)) return;
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); return res; }).catch(() => caches.match(r).then(m => m || caches.match('index.html') || caches.match('./'))));
    return;
  }
  e.respondWith(caches.match(r).then(m => { const n = fetch(r).then(res => { if (res && (res.ok || res.type === 'opaque')) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); } return res; }).catch(() => m); return m || n; }));
});
