import type { CapacitorConfig } from '@capacitor/cli';

/** Native shells (Android/iOS) wrap the built web app. Run from projects/mobile: `npx cap add android`. */
const config: CapacitorConfig = {
  appId: 'app.campusos.family',
  appName: 'Campus OS',
  webDir: '../../dist/mobile/browser',
};

export default config;
