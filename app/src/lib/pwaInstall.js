// Global PWA Install Prompt helper — captures beforeinstallprompt once on app load
// so post-RSVP install cards can trigger the native Android/Chrome install sheet on demand.

const DISMISS_KEY = 'more_pwa_install_dismissed_at';
const INSTALLED_KEY = 'more_pwa_installed';
const COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

let deferredPrompt = null;
let listenerInitialized = false;
const listeners = new Set();

function notifyListeners() {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {}
  });
}

export function initPwaInstallListener() {
  if (typeof window === 'undefined' || listenerInitialized) return;
  listenerInitialized = true;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    try {
      window.localStorage.setItem(INSTALLED_KEY, '1');
    } catch {}
    notifyListeners();
  });
}

export function subscribePwaInstall(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function getDeferredInstallPrompt() {
  return deferredPrompt;
}

export function isRunningStandalonePwa() {
  if (typeof window === 'undefined') return false;
  try {
    if (window.matchMedia?.('(display-mode: standalone)')?.matches) return true;
    if (window.navigator?.standalone === true) return true;
    if (window.localStorage.getItem(INSTALLED_KEY) === '1') return true;
  } catch {}
  return false;
}

export function isIosSafari() {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator?.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && 'ontouchend' in document);
  const isCriOS = /CriOS|FxiOS|EdgiOS/.test(ua);
  return isIos && !isCriOS;
}

export function isIosDevice() {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator?.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && 'ontouchend' in document);
}

export function shouldShowInstallPrompt() {
  if (typeof window === 'undefined') return false;
  if (isRunningStandalonePwa()) return false;
  try {
    const dismissedAt = Number(window.localStorage.getItem(DISMISS_KEY) || 0);
    if (dismissedAt && Date.now() - dismissedAt < COOLDOWN_MS) return false;
  } catch {}
  // Show when native prompt is ready, or on iOS/mobile where Add to Home Screen works cleanly
  if (deferredPrompt) return true;
  if (isIosDevice()) return true;
  const isTouchMobile = typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 768px)').matches;
  return isTouchMobile;
}

export function dismissInstallPrompt() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
  } catch {}
}

export async function triggerNativeInstall() {
  if (!deferredPrompt) return { outcome: 'unavailable' };
  try {
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice?.outcome === 'accepted') {
      deferredPrompt = null;
      try {
        window.localStorage.setItem(INSTALLED_KEY, '1');
      } catch {}
      notifyListeners();
    }
    return { outcome: choice?.outcome || 'dismissed' };
  } catch {
    return { outcome: 'error' };
  }
}
