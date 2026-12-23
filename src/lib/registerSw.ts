/**
 * Registers the PWA Service Worker and schedules periodic update checks.
 */
export function registerServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    console.warn('[PWA] Service Worker not supported in this browser');
    return;
  }

  // Only reload on controllerchange if there was already a controller
  // (avoids reload loop on very first SW activation).
  const hadController = !!navigator.serviceWorker.controller;
  let refreshing = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !refreshing) {
      refreshing = true;
      console.log('[PWA] SW controller changed (update). Reloading...');
      window.location.reload();
    }
  });

  const register = () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((registration) => {
        console.log('[PWA] Service Worker registered:', registration.scope);

        // Delay first update check to avoid reload loops during initial PWA install.
        setTimeout(() => {
          registration.update().catch(() => {});
        }, 30000);

        setInterval(() => {
          registration.update().catch(() => {});
        }, 60 * 60 * 1000);
      })
      .catch((error) => {
        console.error('[PWA] Service Worker registration failed:', error);
      });
  };

  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }
}
