// Service Worker for More Community PWA
const CACHE_NAME = 'more-community-v6';
const TILE_CACHE_NAME = 'more-community-tiles-v1';
const OFFLINE_URL = '/';

// Private/authenticated route prefixes that must NEVER be written to the shared SW cache
const NO_CACHE_NAV_PREFIXES = [
  '/api/',
  '/admin',
  '/dashboard',
  '/council-dashboard',
  '/chat',
  '/settings',
  '/notifications',
  '/profile',
  '/onboarding',
  '/my-communities',
  '/create-community',
  '/checkout',
  '/update-password',
  '/login',
];

function isCacheableNavigationPath(pathname) {
  return !NO_CACHE_NAV_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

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

  // Navigation requests: network-first; only cache public pages, never private/authenticated routes
  if (event.request.mode === 'navigate') {
    const reqUrl = new URL(event.request.url);
    const shouldCacheNav =
      reqUrl.origin === self.location.origin && isCacheableNavigationPath(reqUrl.pathname);

    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (shouldCacheNav && response && response.ok && response.type === 'basic') {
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

  const reqUrl = new URL(event.request.url);

  // Never intercept cross-origin fetches (Supabase, Stripe, Google APIs, external images, etc.)
  if (reqUrl.origin !== self.location.origin) return;

  // Never cache Next.js bundles, HMR assets, or dynamic /api/* JSON endpoints
  if (reqUrl.pathname.startsWith('/_next/') || reqUrl.pathname.startsWith('/api/')) return;

  // Same-origin static assets: network-first, cache only successful basic responses, never return HTML fallback
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const responseClone = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }
        return response;
      })
      .catch(() => {
        return caches.match(event.request).then((cachedResponse) => {
          return cachedResponse || Response.error();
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
