/**
 * Everything that only happens inside the iOS / Android app (Capacitor).
 * main.ts loads this file only when running natively, so the web build never
 * downloads it.
 *
 * - The save is mirrored to Capacitor Preferences (UserDefaults / SharedPreferences)
 *   and restored from there if the WebView's localStorage was cleared.
 * - Vibration patterns play through the native haptics engine (iOS has no navigator.vibrate).
 * - Android's back button closes a sheet, then steps back, then sends the app to the background.
 * - Pausing the app flushes the save and silences the room.
 * - The launch screen stays up until the first screen has drawn, then fades.
 */
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { App as NativeApp } from '@capacitor/app';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Preferences } from '@capacitor/preferences';
import { SplashScreen } from '@capacitor/splash-screen';
import type { App } from '../app.ts';
import { restoreSave, SAVE_KEY, setSaveMirror } from '../core/storage.ts';
import { schedule, setHapticDriver, weight } from '../core/haptics.ts';
import { closeReel } from '../fx/rite-reel.ts';

export const isNative = () => Capacitor.isNativePlatform();

/** Runs before the App is constructed, so a restored save is what it loads. */
export async function beforeBoot(): Promise<void> {
  try {
    const { value } = await Preferences.get({ key: SAVE_KEY });
    if (restoreSave(value)) console.info('[nhuum] save restored from native storage');
  } catch {
    /* no mirror yet */
  }

  let pending: string | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (pending === null) return;
    const value = pending;
    pending = null;
    Preferences.set({ key: SAVE_KEY, value }).catch(() => {});
  };
  setSaveMirror({
    // Saves can arrive several times a second while playing; the mirror trails by a moment.
    write(raw) {
      pending = raw;
      timer ??= setTimeout(flush, 400);
    },
    clear() {
      pending = null;
      if (timer) clearTimeout(timer);
      timer = null;
      Preferences.remove({ key: SAVE_KEY }).catch(() => {});
    },
  });
  mirrorFlush = flush;

  const style = { light: ImpactStyle.Light, medium: ImpactStyle.Medium, heavy: ImpactStyle.Heavy } as const;
  setHapticDriver((steps) => {
    for (const { at, ms } of schedule(steps)) {
      const fire = () => Haptics.impact({ style: style[weight(ms)] }).catch(() => {});
      if (at === 0) fire();
      else setTimeout(fire, at);
    }
  });

  document.documentElement.classList.add('native', `native-${Capacitor.getPlatform()}`);
}

let mirrorFlush: () => void = () => {};

/** Runs once the App has rendered its first screen. */
export function afterBoot(app: App): void {
  const listen = (p: Promise<unknown>) => p.catch(() => {});
  // Capacitor uses light status icons on a Dark surface and vice versa.
  const syncBars = () => listen(SystemBars.setStyle({
    style: app.theme === 'ink' || app.theme === 'swiss' ? SystemBarsStyle.Light : SystemBarsStyle.Dark,
  }));
  syncBars();
  new MutationObserver(syncBars).observe(document.documentElement, {
    attributes: true, attributeFilter: ['data-theme'],
  });
  listen(
    NativeApp.addListener('pause', () => {
      app.flush();
      mirrorFlush();
      app.sound.background(true);
    }),
  );
  listen(
    NativeApp.addListener('resume', () => {
      if (!document.hidden) app.sound.background(false);
    }),
  );

  listen(NativeApp.addListener('backButton', () => handleAndroidBack(app)));

  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      SplashScreen.hide({ fadeOutDuration: 600 }).catch(() => {});
    }),
  );
}

/** Back dismisses one overlay, just like Escape. Route changes alone discard sheets silently. */
export function handleAndroidBack(app: App): void {
  const dialog = Array.from(document.querySelectorAll<HTMLDialogElement>('dialog[open]')).at(-1);
  if (dialog) {
    // Older Android WebViews lack requestClose(). Honour the same cancel handlers there.
    if (typeof dialog.requestClose === 'function') dialog.requestClose();
    else if (dialog.dispatchEvent(new Event('cancel', { cancelable: true })) && dialog.open) dialog.close();
    return;
  }
  if (document.querySelector('.reel')) {
    closeReel();
    return;
  }
  if (app.route.name !== 'terminal') {
    if (history.length > 1) history.back();
    else app.go({ name: 'terminal' }, true);
    return;
  }
  void NativeApp.minimizeApp().catch(() => {});
}
