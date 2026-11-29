# Store listing kit

Everything needed to list Nhuum on the App Store and Google Play, prepared Nov 29 2026. Nothing has been submitted and no account has been created.

| File | What |
|---|---|
| `CHECKLIST.md` | Step by step, for when you sign up (US$25 Play, US$99 Apple) |
| `LISTING.md` | Names, subtitle, short and long descriptions, keywords, categories, URLs |
| `AGE-RATING.md` | Age rating questionnaires, Play data safety, Apple App Privacy |
| `screenshots/` | Phone and tablet screenshots at each store's required size |
| `graphics/` | Play feature graphic (1024×500), Play icon (512×512), App Store icon (1024×1024) |
| `../../public/privacy.html` | The privacy policy, live at https://woeman.github.io/nhuum/privacy.html |

## Screenshots

Taken from the real build by `scripts/store-shots.cjs`, which plays a genuine first day (a Kakuro seal, then the other rituals). No mock-ups, no people, none of the retired pack-1 paintings. JPEG, quality 90, no transparency, which both stores accept.

| Folder | Pixels | Store slot |
|---|---|---|
| `ios-6.9/` | 1320 × 2868 | App Store iPhone 6.9" (required) |
| `ios-6.5/` | 1284 × 2778 | App Store iPhone 6.5" (optional) |
| `ipad-13/` | 2064 × 2752 | App Store iPad 13" (only if the app stays universal) |
| `play-phone/` | 1080 × 1920 | Google Play phone (9:16) |

| # | File | Shows |
|---|---|---|
| 1 | `01-home-seals` | The terminal on a fresh day: three open seals, the window over Orrin |
| 2 | `02-tribute-kakuro` | The Tribute (Kakuro), half answered, in glyphs with small numerals |
| 3 | `03-acceptance` | The acceptance glyph after a solve |
| 4 | `04-order-sudoku` | The Order (Sudoku 9×9) |
| 5 | `05-conduit` | The Conduit, path half drawn |
| 6 | `06-precedence-futoshiki` | The Precedence (Futoshiki) |
| 7 | `07-archive` | What the Dark Kept, the archive after day one |
| 8 | `08-tribute-accepted` | "Transmission accepted", with the go-deeper layer |
| 9 | `09-record` | A recovered record and its photograph |
| 10 | `10-home-one-sealed` | The terminal with the first seal pressed |

Suggested upload order: Apple takes up to 10, so use 1 to 10 as numbered. Play takes up to 8: use 1, 2, 3, 4, 5, 6, 7, 9.

To regenerate after the game changes:

```
npm run build && npx vite preview --port 4173 &
node scripts/store-shots.cjs                 # all four sizes, about 5 minutes
DEVICES=play-phone node scripts/store-shots.cjs
```

The feature graphic is `graphics/feature-graphic.html` (the window art, the sigil and the Workbench wordmark), screenshotted at 1024×500. The icons are the in-house masters in `art/originals/icon/`.
