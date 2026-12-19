import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.prismstudio.prismgrid',
  appName: 'Prism Grid',
  webDir: 'dist',
  android: {
    backgroundColor: '#F4EFE6',
    allowMixedContent: false,
  },
  plugins: {
    AdMob: {
      // Uses Google's official test configuration by default; see src/services/adConfig.ts
    },
  },
};

export default config;
