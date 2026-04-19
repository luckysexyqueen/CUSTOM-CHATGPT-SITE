// Service Worker - Offline Cache v1.0
const CACHE_NAME = 'nsfw-ai-chat-v1';
const OFFLINE_URL = '/offline.html';

// Files to cache for offline use
const STATIC_CACHE_FILES = [
  '/',
  '/index.html',
  '/aionspace-vip.js',
  '/offline.html',
  '/manifest.json',
  '/icon.png',
];

// External CDN resources to cache
const CDN_CACHE_FILES = [
  'https://cdn.tailwindcss.com',
  'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap',
];

// Install - pre-cache static files
self.addEventListener('install', (event) => {
  console.log('[SW] Installing Service Worker...');
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[SW] Pre-caching static files');
      return cache.addAll(STATIC_CACHE_FILES).catch((err) => {
        console.warn('[SW] Some files failed to cache:', err);
      });
    }).then(() => {
      self.skipWaiting();
    })
  );
});

// Activate - clean up old caches
self.addEventListener('activate', (event) => {
  console.log('[SW] Activating Service Worker...');
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => {
          if (name !== CACHE_NAME) {
            console.log('[SW] Deleting old cache:', name);
            return caches.delete(name);
          }
        })
      );
    }).then(() => {
      self.clients.claim();
      console.log('[SW] Service Worker activated!');
    })
  );
});

// Fetch - serve from cache, fallback to network
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Skip non-GET requests
  if (event.request.method !== 'GET') return;

  // Skip API/Edge function calls (need network)
  if (
    url.pathname.includes('/functions/v1/') ||
    url.pathname.includes('/rest/v1/') ||
    url.hostname.includes('backend.onspace.ai') ||
    url.hostname.includes('supabase') ||
    url.hostname.includes('googleapis.com') && url.pathname.includes('generate')
  ) {
    return; // Let network handle API calls
  }

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        // Serve from cache
        console.log('[SW] Serving from cache:', event.request.url);
        return cachedResponse;
      }

      // Try network
      return fetch(event.request).then((networkResponse) => {
        // Cache successful responses
        if (networkResponse && networkResponse.status === 200) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return networkResponse;
      }).catch(() => {
        // Network failed - serve offline page for navigation
        if (event.request.mode === 'navigate') {
          return caches.match('/index.html');
        }
        // For other requests, return offline response
        return new Response('오프라인 상태입니다', {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      });
    })
  );
});

// Background sync for queued messages (optional future feature)
self.addEventListener('sync', (event) => {
  if (event.tag === 'background-sync') {
    console.log('[SW] Background sync triggered');
  }
});

// Push notifications (optional future feature)
self.addEventListener('push', (event) => {
  const options = {
    body: event.data ? event.data.text() : '새 메시지가 있습니다',
    icon: '/icon.png',
    badge: '/icon.png',
    vibrate: [200, 100, 200],
  };
  event.waitUntil(
    self.registration.showNotification('NSFW AI Chat', options)
  );
});
