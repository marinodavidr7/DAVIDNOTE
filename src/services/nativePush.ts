// src/services/nativePush.ts
// Puente entre las notificaciones Push nativas de Android (FCM) y el historial local.
//
// Por defecto está DESACTIVADO (NATIVE_PUSH_ENABLED = false) para que la app no falle
// sin la configuración de Firebase. Para activarlo:
//   1. Coloca `google-services.json` (de tu proyecto Firebase) en `android/app/`.
//   2. Añade el plugin Google Services en `android/app/build.gradle` (ver README).
//   3. Cambia NATIVE_PUSH_ENABLED a true y vuelve a compilar el APK.
import { Capacitor } from '@capacitor/core';
import { notificationService, type NotificationType } from './notificationService';

export const NATIVE_PUSH_ENABLED = false;

let initialized = false;

/**
 * Inicializa las notificaciones push nativas (solo Android/iOS vía Capacitor).
 * En web no hace nada. Es seguro llamarla siempre: si la bandera está apagada
 * o no hay configuración de FCM, simplemente retorna sin lanzar errores.
 */
export async function initNativePush(): Promise<void> {
  if (!NATIVE_PUSH_ENABLED || initialized) return;
  if (!Capacitor.isNativePlatform()) return;
  initialized = true;

  try {
    const { PushNotifications } = await import('@capacitor/push-notifications');
    const perm = await PushNotifications.requestPermissions();
    if (perm.receive !== 'granted') return;

    await PushNotifications.register();

    await PushNotifications.addListener('registration', (token) => {
      console.log('[NativePush] Token FCM:', token.value);
      // TODO: si quieres notificaciones desde tu servidor, envía token.value a tu backend.
    });

    await PushNotifications.addListener('registrationError', (err) => {
      console.warn('[NativePush] Error de registro:', err.error);
    });

    await PushNotifications.addListener('pushNotificationReceived', (n) => {
      void notificationService.sendNotification({
        tipo: (n.data?.tipo as NotificationType) || 'sistema',
        titulo: n.title || 'Súper Colmado DAVID',
        cuerpo: n.body || '',
        targetRol: 'todos',
        url: n.data?.url || '/',
        data: n.data,
      });
    });

    await PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
      console.log('[NativePush] Notificación tocada:', action);
    });
  } catch (e) {
    console.warn('[NativePush] No se pudo inicializar:', e);
  }
}
