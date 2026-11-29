# Store submission checklist (for Will)

Nothing in this list has been done. Every step needs your own account, and nothing is sent to a store until you press the final submit button yourself. Technical build steps are in `docs/NATIVE.md`; this list points to them where needed.

Work through Google Play first if you want testers sooner: new personal Play accounts must run a 14-day closed test before production, so starting that clock early helps.

## Before either store

- [ ] Decide the public developer name: "The Dismal Studio", or your own name. On a personal Play account Google shows your legal name unless you register an organisation (which needs a D-U-N-S number). On Apple, an individual account also shows your legal name as the seller.
- [ ] Decide on a public support contact. Both stores show one. The kit uses the GitHub issues page; Play also requires an email address, which is shown publicly. A dedicated address (not your personal one) is worth setting up first.
- [ ] Open https://woeman.github.io/nhuum/privacy.html on your phone and read it once. It is the URL both stores ask for.
- [ ] Raise the version to 1.0.0 for the first public release (`package.json`, `MARKETING_VERSION` in Xcode, `versionName` in `android/app/build.gradle`), or ask a thread to do it.
- [ ] Optional: make the iOS app iPhone-only (Xcode › App target › General › Supported Destinations, remove iPad). The game is a phone column and looks small on an iPad. If you keep iPad, the iPad 13" screenshots in `screenshots/ipad-13/` are ready.

## Google Play (US$25, one time)

1. [ ] Sign up at https://play.google.com/console/signup. Choose **Personal** unless you have a registered company. Pay the US$25 fee. Google verifies your identity (ID document) and, for new accounts, an Android device; this can take a few days.
2. [ ] Make your upload key and add the four GitHub secrets: `docs/NATIVE.md` › *Android: Play Store*, steps 2 and 3. Keep the keystore file and passwords somewhere safe and backed up.
3. [ ] Run **Actions › Native apps › Run workflow** on `main`. Download the **nhuum-android-play-bundle** artifact (the `.aab`).
4. [ ] In Play Console: **Create app**. Name `Nhuum: Logic Puzzles`, default language English (United Kingdom) or (United States), **Game**, **Free**. Tick the declarations.
5. [ ] **Main store listing**: paste from `LISTING.md` (title, short description, full description). Upload:
   - App icon: `graphics/play-icon-512.png`
   - Feature graphic: `graphics/play-feature-graphic-1024x500.png`
   - Phone screenshots: the eight from `screenshots/play-phone/` listed in `README.md`.
6. [ ] **Store settings**: category Game › Puzzle, tags from `LISTING.md`, contact email and website.
7. [ ] **App content** (Policy › App content): fill every form from `AGE-RATING.md` (privacy policy, ads, app access, content rating, target audience, data safety, government, financial, health, news).
8. [ ] **Testing › Closed testing**: create a track, upload the `.aab`, accept **Play App Signing**, add at least 12 testers by email (Google's current minimum for new personal accounts) and send them the opt-in link. They must stay opted in for 14 days.
9. [ ] After 14 days, apply for production access from the Dashboard (Google asks a few questions about the test). Then create a production release with the same or a newer `.aab`, choose countries, and **Send for review**. Reviews usually take a few days.

## Apple App Store (US$99 a year)

1. [ ] Enrol at https://developer.apple.com/programs/enroll/ with your Apple ID (two-factor on). Choose **Individual** unless you have a company with a D-U-N-S number. Pay US$99. Approval can take from hours to a couple of days.
2. [ ] In **App Store Connect › Agreements, Tax and Banking**, accept the Free Apps agreement (no banking needed for a free app).
3. [ ] On a Mac with Xcode 16+: follow `docs/NATIVE.md` › *iOS*, steps 1 to 3 (signing with your Team, registering `com.thedismalstudio.nhuum`).
4. [ ] In App Store Connect: **My Apps › + › New App**. Platform iOS, name `Nhuum` (fallback `Nhuum: Number Rituals`), primary language, bundle id `com.thedismalstudio.nhuum`, SKU `nhuum-ios`.
5. [ ] **App Information**: subtitle, category Games › Puzzle (secondary Board), content rights (no third-party content), age rating questionnaire from `AGE-RATING.md`.
6. [ ] **App Privacy**: privacy policy URL, then "Data Not Collected" (`AGE-RATING.md`).
7. [ ] **Pricing and Availability**: Free, all territories (or your choice).
8. [ ] **Version page (1.0)**: promotional text, description, keywords, support and marketing URLs, copyright, all from `LISTING.md`. Screenshots: drag in `screenshots/ios-6.9/` (required) and, if you kept iPad, `screenshots/ipad-13/`. The 6.5" set is optional; Apple scales the 6.9" set down.
9. [ ] In Xcode: **Product › Archive › Distribute App › App Store Connect**. Wait for the build to finish processing (an email arrives), then test it on your phone through **TestFlight**.
10. [ ] Back on the version page, pick that build, fill **App Review Information** (your contact details; no sign-in needed, so no demo account; a note such as "A logic-puzzle game. No account, no network. The first puzzle is on the home screen."), then **Add for Review › Submit**. Reviews usually take one to three days.

## Things a reviewer might question, and the answer

- **"Minimum functionality" (Apple 4.2) or "web wrapper"**: the app is fully offline, bundles all puzzles, art and audio, uses native haptics, native save storage and the Android back button (`docs/NATIVE.md`). Mention this in the review note if asked.
- **Horror rating**: see the note in `AGE-RATING.md`. Accept a higher rating rather than argue it.
- **Name clash**: if "Nhuum" is taken on the App Store, use the fallback name; the home-screen name can stay "Nhuum".

## After launch

- [ ] Screenshots, copy and promotional text can be regenerated or edited without a new build (`node scripts/store-shots.cjs`, `LISTING.md`). Apple's promotional text changes without review.
- [ ] If anything online is ever added (analytics, cloud save, crash reports), update `AGE-RATING.md`, the privacy page and both consoles' privacy forms **before** that build ships.
