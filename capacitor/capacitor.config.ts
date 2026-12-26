import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'ai.rehan.assistant',
  appName: 'REHAN AI',
  webDir: '../frontend/dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#090b14',
  },
};

export default config;
