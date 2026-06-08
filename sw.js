/**
 * Service Worker — Matriz de Comunicación
 * Estrategia: Network-first con fallback a caché para el shell de la app.
 * La API de Anthropic (recomendaciones IA) siempre requiere red — no se cachea.
 */

const CACHE_NAME  = 'matriz-comm-v1';
const SHELL_FILES = [
  './index.html',
  'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.0/chart.umd.min.js'
];

// ── Instalación: precaché del shell ──
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(SHELL_FILES))
      .then(() => self.skipWaiting())   // activar inmediatamente sin esperar recarga
  );
});

// ── Activación: limpiar cachés antiguas ──
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => k !== CACHE_NAME)
          .map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())  // tomar control de las pestañas abiertas
  );
});

// ── Fetch: network-first para el shell, pass-through para la API ──
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // Nunca interceptar llamadas a la API de Anthropic
  if (url.hostname === 'api.anthropic.com') return;

  // Para todo lo demás: intentar red primero, caché como fallback
  event.respondWith(
    fetch(event.request)
      .then(response => {
        // Si la respuesta es válida, actualizar caché y devolver
        if (response && response.status === 200 && response.type !== 'opaque') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() =>
        // Sin red: servir desde caché
        caches.match(event.request).then(cached => {
          if (cached) return cached;
          // Si ni siquiera hay caché (recurso externo no cacheado), devolver una respuesta mínima
          return new Response(
            '<div style="font-family:sans-serif;padding:2rem;text-align:center">' +
            '<h2>Sin conexión</h2>' +
            '<p>La aplicación necesita conexión para cargar por primera vez. ' +
            'Tu historial y sesión guardados siguen disponibles una vez cargada.</p>' +
            '</div>',
            { headers: { 'Content-Type': 'text/html' } }
          );
        })
      )
  );
});

// ── Mensaje desde el cliente: forzar actualización ──
self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});
