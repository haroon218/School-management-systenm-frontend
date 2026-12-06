import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Native shells for the parents' app (projects/mobile): the Android and iOS projects live in
 * projects/mobile/android and projects/mobile/ios. Build with `npm run build:native` (it runs
 * `cap sync`); open with `npm run cap:android` / `cap:ios`. The Capacitor CLI needs Node 24+.
 * WebView origins: Android https://localhost, iOS capacitor://localhost — the API allows both (D077 in
 * the backend repo).
 */
const config: CapacitorConfig = {
  appId: 'app.campusos.family',
  appName: 'Campus OS',
  webDir: 'dist/mobile/browser',
  backgroundColor: '#1043a5',
  android: { path: 'projects/mobile/android', allowMixedContent: false },
  ios: { path: 'projects/mobile/ios', contentInset: 'never' },
  plugins: {
    SplashScreen: {
      launchAutoHide: false,
      launchShowDuration: 3000,
      backgroundColor: '#1043a5',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
      splashFullScreen: true,
      splashImmersive: false,
    },
  },
};

export default config;
