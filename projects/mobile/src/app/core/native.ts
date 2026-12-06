import { Capacitor } from '@capacitor/core';
import type { Platform } from '@ionic/angular';

/** Pages where Android's back button leaves the app instead of going back. */
const ROOTS = [
  '/login',
  '/tabs/home',
  '/tabs/fees',
  '/tabs/messages',
  '/tabs/notices',
  '/tabs/more',
];

export function isRootPath(path: string): boolean {
  return ROOTS.includes(path.split(/[?#]/)[0]);
}

/**
 * Native shell set-up (Android/iOS only; a no-op in the browser): an edge-to-edge status bar that
 * follows light/dark, the splash screen hidden once the first page is ready, and Android's back
 * button closing the app from a tab's root. The plugins load lazily, off the start-up bundle.
 */
export async function setupNative(platform: Platform, currentPath: () => string): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const [{ StatusBar, Style }, { SplashScreen }, { App }] = await Promise.all([
    import('@capacitor/status-bar'),
    import('@capacitor/splash-screen'),
    import('@capacitor/app'),
  ]);

  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  const paint = () =>
    StatusBar.setStyle({ style: dark.matches ? Style.Dark : Style.Light }).catch(() => undefined);
  if (Capacitor.getPlatform() === 'android')
    await StatusBar.setOverlaysWebView({ overlay: true }).catch(() => undefined);
  await paint();
  dark.addEventListener('change', () => void paint());

  // Ionic's outlet goes back first (priority 0); this only runs when there's nowhere to go back to.
  platform.backButton.subscribeWithPriority(-1, () => {
    if (isRootPath(currentPath())) void App.exitApp();
  });

  // Give the first page a frame to paint before the splash fades.
  requestAnimationFrame(() => void SplashScreen.hide({ fadeOutDuration: 250 }));
}
