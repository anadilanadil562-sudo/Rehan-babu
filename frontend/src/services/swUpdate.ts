import { APP_VERSION } from '../config/appConfig';

export interface UpdateState {
  updateAvailable: boolean;
  newVersion?: string;
  applyUpdate: () => void;
}

export function registerSafeServiceWorker(onUpdate: (state: UpdateState) => void): () => void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return () => {};
  }

  // Only register SW in production HTTPS or localhost
  const isLocalhost =
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  if (window.location.protocol !== 'https:' && !isLocalhost) {
    return () => {};
  }

  let refreshing = false;
  let waitingWorker: ServiceWorker | null = null;
  let intervalId: number | undefined;

  const notify = (newVersion?: string) => {
    onUpdate({
      updateAvailable: true,
      newVersion,
      applyUpdate: () => {
        if (waitingWorker) {
          waitingWorker.postMessage({ type: 'SKIP_WAITING' });
        } else {
          window.location.reload();
        }
      },
    });
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  navigator.serviceWorker
    .register('/sw.js', { scope: '/', updateViaCache: 'none' })
    .then((reg) => {
      if (reg.waiting) {
        waitingWorker = reg.waiting;
        notify();
      }

      reg.addEventListener('updatefound', () => {
        const installing = reg.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            waitingWorker = installing;
            notify();
          }
        });
      });

      const checkVersion = async () => {
        try {
          await reg.update();
          const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
          if (res.ok) {
            const data = (await res.json()) as { version?: string };
            if (data.version && data.version !== APP_VERSION) {
              notify(data.version);
            }
          }
        } catch {
          // Offline or unreachable — fail silently
        }
      };

      // Check for updates every 15 minutes
      intervalId = window.setInterval(checkVersion, 15 * 60 * 1000);
      window.addEventListener('focus', () => {
        void checkVersion();
      });
    })
    .catch(() => {
      // Service worker registration failed — app still works online
    });

  return () => {
    if (intervalId) window.clearInterval(intervalId);
  };
}
