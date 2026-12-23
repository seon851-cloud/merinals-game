
const cacheName = 'merry-nurse-shell-v61';
const files = ['./', './app.webmanifest', './april-consent-original.png', './april-chemo-record.png', './april-remark-scenario.png', './april-remark-review.png', './april-chemo-infusion.webp', './april-pump-di6000.png', './april-pump-di2000.png', './closet.css', './closet.js', './education.js', './may.js', './game-navigation.js', './game-navigation.css', './daily-quizzes.json', './may-first-nursing-record.webp', './may-routine-nursing-record.webp', './may-automatic-high-risk.png', './may-fall-risk-scores.webp', './questions.js', './icon-192.png', './icon-512.png', './feb-prescription.webp', './feb-bag-normal.webp', './feb-bag-patient.webp', './feb-bag-dose.webp', './feb-bag-time.webp', './feb-pda-mismatch.png', './march-question-a.webp', './march-question-b.webp', './march-question-c.webp', './march-question-d.webp', './march-solution-panel.webp'].map(path => new URL(path, self.registration.scope).href);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('merry-nurse-shell-') && key !== cacheName).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !files.includes(event.request.url)) return;
  event.respondWith(fetch(event.request).catch(() => caches.open(cacheName).then(cache => cache.match(event.request))));
});
