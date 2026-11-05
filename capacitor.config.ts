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
    // Reemplaza con tu URL de producción fija (ej: https://tu-dominio.com o https://ais-pre-...run.app)
    // Al configurar esta URL, la APK abrirá siempre la versión en vivo de tu web.
    // url: 'https://ais-pre-uez2wxxzteumjsyog5wcaj-414565810723.us-west1.run.app',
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
