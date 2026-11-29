# Nhuum as an iOS and Android app

The same build that runs on GitHub Pages is wrapped with [Capacitor 8](https://capacitorjs.com) as a native app for each platform. Nothing has been signed for a store, uploaded or published. The steps that need Will's own accounts are at the end.

| | |
|---|---|
| App id | `com.thedismalstudio.nhuum` (iOS bundle id and Android package) |
| Name on the home screen | Nhuum |
| Version | 0.1.0 (Android `versionCode` = CI run number) |
| Orientation | Portrait only |
| Minimum OS | iOS 15, Android 7 (API 24); targets Android 16 (API 36) |
| Permissions | None, not even `INTERNET` (removed Nov 29 2026; Capacitor serves the bundle from inside the app, so nothing goes online). No tracking, no data collected. |

## What the wrapper adds

All of it lives in `src/native/index.ts`, which `main.ts` loads only inside the app. The website never downloads it.

- **Offline bundle.** Every file in `dist/` (code, fonts, all art, audio) ships inside the app, about 16 MB. The service worker is skipped natively, since there is nothing to fetch.
- **Haptics.** iPhones have no `navigator.vibrate`, so the board was silent to the touch on iOS. `src/core/haptics.ts` is now the one place that vibrates. In the app it plays the same patterns through the Taptic Engine / Android haptics: short pulses are light, conflicts medium, completions heavy, with the same timing. The Vibration setting still turns it off.
- **A sturdier save.** iOS can clear a WebView's localStorage when the phone runs short of space. Every save is also mirrored (about 0.4 s behind) to Capacitor Preferences (UserDefaults / SharedPreferences), and flushed immediately when the app is backgrounded. On launch, if localStorage has lost the save, it is put back from the mirror before the game loads. "Wipe progress" clears both.
- **Android back button.** Closes an open sheet first, then steps back a screen, and from the Terminal sends the app to the background rather than quitting. The room does not close.
- **Pause and resume.** Backgrounding flushes the save and silences every sound. Resuming brings the room back.
- **Status bar and safe areas.** Light status bar text over the dark room, drawn edge to edge; the layout's existing `env(safe-area-inset-*)` padding keeps everything clear of notches and gesture bars. `html` gets `native native-ios` / `native native-android` classes for any future platform-only styling.
- **Icon and launch screen.** Drawn by `scripts/make-icon.py` (the Eye glyph in a broken ring, stamped in faded bone on near-black; masters in `art/originals/icon/`), then sized for every device by `@capacitor/assets`. iOS uses the full icon; Android's adaptive icon puts the sigil inside the safe zone on the plain ground. (Nov 29 2026: replaces the pack-1 icon.) The launch screen is the sigil, small, on the app's near-black. It stays until the first screen has drawn, then fades over 0.6 s (with a 4 s safety net).

## Commands

```
npm run native:sync      # web build + copy into ios/ and android/
npm run android:apk      # sideload APK at android/app/build/outputs/apk/debug/ (needs the Android SDK)
npm run ios:open         # build, sync and open the project in Xcode (Mac only)
npm run native:assets    # regenerate icons and launch screens after the icon art changes
```

Run `npm run native:sync` after any change to the game before building in Xcode or Android Studio. `ios/` and `android/` are committed; the copied web files inside them are not.

## CI (`.github/workflows/native.yml`)

On every pull request and push to `main` that touches the app:

- **android**: runs the tests, builds, and produces `nhuum-<run>.apk` as the artifact **nhuum-android-apk** (kept 30 days).
- **ios**: compiles the Xcode project for the simulator with signing off, to prove it builds. It does not make something you can install on a phone; that needs an Apple account (below).

Run it by hand from **Actions > Native apps > Run workflow**. Tick **prerelease** to also attach the APK to a GitHub prerelease, which gives a plain download link you can open on the phone. The repository is public, so that link is public too; leave it unticked to keep the APK behind your GitHub sign-in.

### The sideload key

The APK is signed with `android/app/sideload.keystore`, a throwaway key committed on purpose (password `android`). Because every build uses the same key, a new APK installs over the old one and keeps your progress. Anyone can read this key, so it must never be used for the Play Store; the Play build uses your own upload key, below.

## Install the Android APK on your phone

1. On GitHub, open **Actions > Native apps**, pick the latest green run, and download **nhuum-android-apk** under Artifacts (it arrives as a zip with the `.apk` inside). Or use a prerelease link if you made one.
2. Open the `.apk` on the phone. Android asks to allow installs from that app (Chrome or Files): allow it, then Install.
3. Play Protect may warn that the app is from an unknown developer. Tap **More details > Install anyway**. This is expected for any sideloaded build.

## What Will needs to do (accounts and signing)

Nothing below has been attempted. Each step needs your own account.

### iOS: run it on your iPhone, then TestFlight

1. On a Mac with Xcode 16 or later: clone the repo, `npm ci`, then `npm run ios:open`.
2. In Xcode, select the **App** target > **Signing & Capabilities**, tick *Automatically manage signing*, and choose your Team. With a free Apple ID you can run it on your own iPhone over a cable (the install expires after 7 days). Plug the phone in, pick it as the destination, press Run, then trust the developer under **Settings > General > VPN & Device Management** on the phone.
3. For TestFlight you need the **Apple Developer Program** ($99 a year). Then:
   - In [App Store Connect](https://appstoreconnect.apple.com), create an app with bundle id `com.thedismalstudio.nhuum` (register the id under Certificates, Identifiers & Profiles if Xcode has not).
   - In Xcode: **Product > Archive**, then **Distribute App > TestFlight & App Store**. `ITSAppUsesNonExemptEncryption` is already set to false, so there is no export compliance question.
   - Add yourself as an internal tester in TestFlight and install from the TestFlight app.
4. If the bundle id `com.thedismalstudio.nhuum` is taken or you want another, change `appId` in `capacitor.config.json`, the bundle id in Xcode, and `applicationId`/`namespace` in `android/app/build.gradle`.

### Android: Play Store (only when you decide to)

1. Create a Google Play Console developer account (one-time $25; new personal accounts must run a closed test with testers for 14 days before production).
2. Make an upload key on your own machine and keep it safe:
   `keytool -genkeypair -v -keystore nhuum-upload.keystore -alias nhuum -keyalg RSA -keysize 2048 -validity 10000`
3. Add four repository secrets (**Settings > Secrets and variables > Actions**): `NHUUM_KEYSTORE_BASE64` (the output of `base64 -i nhuum-upload.keystore`), `NHUUM_KEYSTORE_PASSWORD`, `NHUUM_KEY_ALIAS` (`nhuum`), `NHUUM_KEY_PASSWORD`.
4. The next CI run also produces **nhuum-android-play-bundle** (`.aab`), signed with your key. Upload that to an internal testing track in Play Console, with Play App Signing on.

### Before any store release

- Store listing copy and screenshots, age rating (horror themes, no gore), and the privacy answers: no data collected, no tracking.
- A privacy policy URL is required by both stores even when nothing is collected; a short page on the Pages site would do.
- Test on real devices, the animated observation window above all: frame rate and battery over a 20-minute session.
