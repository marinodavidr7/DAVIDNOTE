import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Configuración de Capacitor para Colmapp.
 *
 * Para que la APK cargue siempre la versión más reciente desde tu servidor
 * (actualizaciones en vivo sin tener que recompilar la APK), se configura `server.url`.
 */
const config: CapacitorConfig = {
  appId: 'com.colmapp.app',
  appName: 'Colmapp',
  webDir: 'dist',
  server: {
    // URL de producción fija (puedes descomentarla si deseas que la APK cargue en vivo desde la web):
    // url: 'https://colmapp.cloud.run',
    allowNavigation: [
      'colmapp.cloud.run',
      '*.cloud.run',
      '*.firebaseapp.com',
      'accounts.google.com'
    ],
    cleartext: false,
    androidScheme: 'https'
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false
  },
  plugins: {
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert']
    }
  }
};

export default config;
