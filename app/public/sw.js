// Service Worker for More Community PWA
const CACHE_NAME = 'more-community-v5';
const TILE_CACHE_NAME = 'more-community-tiles-v1';
const OFFLINE_URL = '/';

// Assets to pre-cache
const PRECACHE_ASSETS = [
  '/',
  '/logo.png',
  '/favicon.svg',
  '/manifest.json',
  '/icons.svg'
];

// Install event - cache core assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(PRECACHE_ASSETS).catch(() => {});
    })
  );
  self.skipWaiting();
});

// Activate event - clean old caches immediately
self.addEventListener('activate', (event) => {
  const allowedCaches = [CACHE_NAME, TILE_CACHE_NAME];
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => !allowedCaches.includes(name))
          .map((name) => caches.delete(name))
      );
    })
  );
  self.clients.claim();
});

// Fetch event - map tiles caching, network-first for APIs, offline navigation
self.addEventListener('fetch', (event) => {
  // Skip non-GET requests
  if (event.request.method !== 'GET') return;

  // Never intercept during local development
  if (self.location.hostname === 'localhost' || self.location.hostname === '127.0.0.1') return;

  // Cache-first for OpenStreetMap tiles (vital for zero-signal outdoor trails)
  if (event.request.url.includes('tile.openstreetmap.org')) {
    event.respondWith(
      caches.open(TILE_CACHE_NAME).then((tileCache) => {
        return tileCache.match(event.request).then((cachedTile) => {
          if (cachedTile) return cachedTile;
          return fetch(event.request)
            .then((networkRes) => {
              if (networkRes && networkRes.status === 200) {
                tileCache.put(event.request, networkRes.clone());
              }
              return networkRes;
            })
            .catch(() => cachedTile || new Response('', { status: 408, statusText: 'Tile Offline' }));
        });
      })
    );
    return;
  }

  // Navigation requests: fetch from network and cache, fallback to cached page or offline URL
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, clone);
            });
          }
          return response;
        })
        .catch(() => {
          return caches.match(event.request).then((cached) => {
            return cached || caches.match(OFFLINE_URL);
          });
        })
    );
    return;
  }

  // Never cache Next.js bundles, chunks, or HMR assets
  if (event.request.url.includes('/_next/')) return;

  // Skip Supabase API calls (always go to network)
  if (event.request.url.includes('supabase')) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // Clone the response and cache it
        const responseClone = response.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, responseClone);
        });
        return response;
      })
      .catch(() => {
        // Fallback to cache
        return caches.match(event.request).then((cachedResponse) => {
          return cachedResponse || caches.match(OFFLINE_URL);
        });
      })
  );
});

// Push notification handler
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'More Community';
  const targetUrl = data.url || data.link || '/app';
  const options = {
    body: data.body || data.message || 'You have a new notification',
    icon: '/logo.png',
    badge: '/logo.png',
    vibrate: [100, 50, 100],
    tag: data.tag || `more-${targetUrl}`,
    renotify: true,
    data: {
      url: targetUrl,
      actionUrls: data.actionUrls && typeof data.actionUrls === 'object' ? data.actionUrls : {},
    }
  };
  if (Array.isArray(data.actions) && data.actions.length > 0) {
    options.actions = data.actions.slice(0, 2);
  }

  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

// Notification click handler
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const actionUrls = event.notification.data?.actionUrls || {};
  const actionUrl = event.action ? actionUrls[event.action] : null;
  const rawUrl = actionUrl || event.notification.data?.url || event.notification.data?.link || '/app';
  const targetUrl = rawUrl === '/' ? '/app' : rawUrl;
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          try {
            if ('navigate' in client && targetUrl) {
              await client.navigate(targetUrl);
            }
          } catch (e) {}
          return client.focus();
        }
      }
      return clients.openWindow(targetUrl);
    })
  );
});
