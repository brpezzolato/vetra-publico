const CACHE = 'vetra-publico-v6';
const STATIC_ASSETS = [
  '/offline',
  '/logos/vetra-icon-180.png',
  '/logos/vetra-mark-sm-dark.png',
  '/logos/vetra-mark-sm-light.png',
  '/logos/vetra-mark-md-dark.png',
  '/logos/vetra-mark-md-light.png',
  '/logos/vetra-pig-ui.webp',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(STATIC_ASSETS)),
  );
  self.skipWaiting();
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('vetra-') && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      ),
  );
  self.clients.claim();
});

// Em desenvolvimento o mesmo caminho /_next/static/ muda de conteúdo a cada
// recompilação, e o cache abaixo é "primeiro o guardado": sairia CSS velho por
// cima de código novo. Em produção os nomes dos arquivos levam
// hash e isso não acontece, então o desvio é só aqui.
const DEV =
  self.location.hostname === 'localhost' ||
  self.location.hostname === '127.0.0.1';

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    DEV ||
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/')
  )
    return;
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => await caches.match('/offline')),
    );
    return;
  }
  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request).then((response) => {
          if (response.ok && url.pathname.startsWith('/_next/static/')) {
            const copy = response.clone();
            void caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        }),
    ),
  );
});
