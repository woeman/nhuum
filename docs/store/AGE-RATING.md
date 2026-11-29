# Age rating and privacy answers (drafts)

These are the answers to give in each console's forms. The forms change wording now and then, so read each question as it appears; the facts below are what to answer from. Nothing here has been submitted.

## The facts

- Logic puzzles with a horror atmosphere: a dark room, a planet through a window, mist that gathers when you stop moving, an occasional low groan and a full-screen glyph when a puzzle is accepted.
- No violence, no blood or gore, no weapons, no injury shown. No people are shown (removed on purpose, see `RETIRED_ART` in `src/assets/manifest.ts`).
- No sexual content, nudity, profanity, drugs, alcohol, tobacco or gambling.
- No chat, no other players, no user-generated content shared with anyone, no web browsing.
- No ads, no purchases, no account, no network use at all in the app. (The Android manifest still declares `INTERNET`, which Capacitor adds by default; nothing uses it. Removing that line is a safe follow-up, and Play would then stop listing "full network access".)
- The only thing a player types is an optional callsign, which never leaves the device.

## Apple: Age Rating questionnaire (App Store Connect › App Information › Age Rating)

| Question | Answer |
|---|---|
| Cartoon or fantasy violence | None |
| Realistic violence | None |
| Prolonged graphic or sadistic realistic violence | None |
| Profanity or crude humour | None |
| Mature or suggestive themes | None |
| **Horror / fear themes** | **Infrequent / Mild** (see note) |
| Medical or treatment information | None |
| Alcohol, tobacco or drug use or references | None |
| Simulated gambling | None |
| Sexual content or nudity | None |
| Graphic sexual content and nudity | None |
| Contests | No |
| Unrestricted web access | No |
| User-generated content, messaging or chat | No |
| Advertising | No |
| In-app parental controls / age assurance | No / No |
| Gambling (real money) | No |
| Loot boxes | No |

Note on horror: the mood is constant but quiet. Nothing jumps out, and there is no gore. "Infrequent / Mild" is the honest reading of *intensity*; expect a rating around 9+. If Apple's reviewer or you feel the atmosphere is more than mild, answer "Frequent / Intense", which should give 13+. Either is defensible. 13+ also matches the Play target audience below.

## Google Play: content rating (IARC questionnaire, Policy › App content › Content rating)

- Category: **Game**.
- Violence: No. Blood: No. Sexuality: No. Language: No. Controlled substances: No. Crude humour: No. Gambling: No.
- "Does the game contain content that may frighten young children?" (or similar fear question): **Yes**, mild horror atmosphere, no gore.
- Users can interact or exchange content: No. Shares location: No. Digital purchases: No. Unrestricted internet: No.

Expected result: PEGI 7 / ESRB Everyone 10+ / USK 6 or similar. The certificates are issued instantly when the form is sent.

## Google Play: other App content forms

| Form | Answer |
|---|---|
| Privacy policy | https://woeman.github.io/nhuum/privacy.html |
| Ads | No, the app has no ads |
| App access | All functionality is available without special access (no login) |
| Target audience | **13–15, 16–17 and 18+** (leave the under-13 bands unticked, so the Families policy does not apply) |
| Appeals to children? | No |
| Data safety | See below |
| Government app | No |
| Financial features | None |
| Health | None |
| News app | No |

## Google Play: Data safety

- Does your app collect or share any of the required user data types? **No.**
- That is the whole form: answering No skips the data type list. Play then shows "No data collected" and "No data shared".
- Is all data encrypted in transit? Not applicable (nothing is transmitted). Can users request deletion? The data never leaves the phone; Settings › Reset (Erase everything) deletes it, and so does uninstalling.

## Apple: App Privacy ("nutrition label", App Store Connect › App Privacy)

- "Do you or your third-party partners collect data from this app?" **No, we do not collect data from this app.**
- Result: **Data Not Collected**.
- Privacy policy URL: https://woeman.github.io/nhuum/privacy.html

Why that is true: the save lives in the WebView's localStorage and is mirrored to on-device preferences (UserDefaults / SharedPreferences) so iOS cannot lose it. Neither is sent anywhere. The app has no analytics, crash reporting, ads SDK or network calls (`src/native/index.ts`, `docs/NATIVE.md`). On iOS, `ITSAppUsesNonExemptEncryption` is already false, so there is no export compliance question.

If analytics, crash reporting, cloud saves or anything online is ever added, every answer on this page and the privacy policy must be revised before that build ships.
