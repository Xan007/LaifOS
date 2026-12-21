import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.laifos.vault',
  appName: 'LaifOS',
  webDir: '../web/dist',
  server: { androidScheme: 'https', cleartext: false },
  android: {
    loggingBehavior: 'none',
    webContentsDebuggingEnabled: false,
    adjustMarginsForEdgeToEdge: 'disable',
    backgroundColor: '#18191e',
    allowMixedContent: false,
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_laifos',
      iconColor: '#8d9bb8',
    },
    Keyboard: {
      resizeOnFullScreen: false,
    },
  },
};

export default config;
