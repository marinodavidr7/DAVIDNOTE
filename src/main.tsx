import {createRoot} from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { initNativePush } from './services/nativePush.ts';
import './index.css';

// Limpia Service Workers obsoletos en desarrollo y dentro de la app nativa (APK):
// en Capacitor sobran y pueden servir builds antiguas.
if ('serviceWorker' in navigator && (import.meta.env.DEV || Capacitor.isNativePlatform())) {
  navigator.serviceWorker.getRegistrations().then((registrations) => {
    for (const registration of registrations) {
      registration.unregister().catch(() => {});
    }
  }).catch(() => {});
} else if ('serviceWorker' in navigator && !import.meta.env.DEV && !Capacitor.isNativePlatform()) {
  let hadController = Boolean(navigator.serviceWorker.controller);
  let isReloading = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !isReloading) {
      isReloading = true;
      window.location.reload();
    }
    hadController = true;
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((registration) => {
        const activateWaiting = (worker: ServiceWorker | null) => {
          if (worker) {
            try {
              worker.postMessage({ type: 'SKIP_WAITING' });
            } catch {}
          }
        };

        if (registration.waiting) {
          activateWaiting(registration.waiting);
        }

        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          if (!newWorker) return;
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              activateWaiting(newWorker);
            }
          });
        });

        const checkUpdate = () => {
          registration.update().catch(() => {});
        };

        checkUpdate();
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            checkUpdate();
          }
        });
        window.addEventListener('focus', checkUpdate);
        setInterval(checkUpdate, 5 * 60 * 1000);
      })
      .catch(() => {});
  });
}

// Notificaciones Push nativas (FCM). Inerte hasta activar la bandera y configurar google-services.json.
void initNativePush();

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
