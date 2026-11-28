# Wrapping Nhuum as a native app (prepared, not published)

Nothing here has been built, signed or submitted. This is the groundwork so a wrap takes an afternoon.

## Why it is already close

- The build uses a relative base (`base: './'` in vite.config.ts), so `dist/` runs from any origin, including a native WebView.
- Everything is local: no backend, no accounts, saves in localStorage. Nothing needs a server.
- The layout already respects safe areas (`env(safe-area-inset-*)`), and the manifest is portrait.
- The service worker is skipped inside a native wrapper (see `src/main.ts`), because the app ships its own files.
- `capacitor.config.json` is in the repo root (app id `com.thedismalstudio.nhuum`, web dir `dist`, dark background so there is no white flash).

## Steps (when Will decides to do it)

1. `npm i -D @capacitor/cli && npm i @capacitor/core @capacitor/android @capacitor/ios`
2. `npm run build && npx cap add android && npx cap add ios`
3. `npx cap sync` after every build.
4. Icons and splash: generate from `public/icons/icon-maskable-512.png` with `@capacitor/assets`.
5. Optional plugins worth adding: `@capacitor/haptics` (iOS has no `navigator.vibrate`), `@capacitor/status-bar` (dark, overlay), `@capacitor/preferences` as a sturdier home for the save than WebView localStorage, which iOS can evict under storage pressure.
6. Open in Android Studio / Xcode, test on real devices (WebGL window performance and battery especially), then sign.

## Things to decide before a store release

- Whether to keep the save in localStorage or move it to Preferences (recommended), with a one-time migration.
- Store listing copy, age rating (horror themes, no gore), privacy label (no data collected).
- Whether the arcade easter egg and any later puzzle types land before release.
