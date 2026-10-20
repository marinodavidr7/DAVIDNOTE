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
}

// Notificaciones Push nativas (FCM). Inerte hasta activar la bandera y configurar google-services.json.
void initNativePush();

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
