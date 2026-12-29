import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.bidandbowl.game',
  appName: 'Bid & Bowl',
  webDir: 'dist-app',
  backgroundColor: '#10231d',
  android: { allowMixedContent: false },
};

export default config;
