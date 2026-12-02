# Find Now – Technical Spec

Status: draft v2. Replaces the earlier Flutter-based docs. Items marked **[DECISION]** need sign-off.

## Stack
| Concern | Choice | Notes |
|---|---|---|
| App | **Expo (React Native) + TypeScript**, Expo Router | Owner has Expo experience. Needs development builds (not Expo Go) once native modules are added. |
| Builds | EAS Build / EAS Submit | Cloud iOS and Android builds, no local Xcode required. |
| Native look | System fonts, SF Symbols (`expo-symbols`), native stack headers with large titles, formSheet/modal presentation, `expo-haptics`; consider Expo UI (SwiftUI components) where available | Goal: "almost native kit". |
| Lists/animation | FlashList, Reanimated, Gesture Handler | Smooth, tactile feel. |
| Local DB | `expo-sqlite` with a recursive `nodes` table + FTS5 search | Local-first. |
| Camera | `expo-camera` / `expo-image-picker`; `expo-image-manipulator` for resize | |
| Export/share | `expo-file-system`, `expo-sharing` | JSON/CSV. |
| Backend (post-MVP) | **Supabase** (Auth, Postgres, Storage, RLS) | Sharing via membership table + RLS. **[DECISION]** |
| Subscriptions (post-MVP) | RevenueCat | |
| CI | GitHub Actions: lint, typecheck, tests; EAS for builds | |

## Data schema (SQLite)
```sql
CREATE TABLE nodes (
  id TEXT PRIMARY KEY,
  parent_id TEXT REFERENCES nodes(id),
  kind TEXT NOT NULL,             -- home|room|furniture|container|item
  name TEXT NOT NULL,
  notes TEXT,
  photo_uri TEXT,
  cutout_uri TEXT,
  qty INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX nodes_parent ON nodes(parent_id);
CREATE TABLE tags (node_id TEXT, tag TEXT, PRIMARY KEY(node_id, tag));
CREATE VIRTUAL TABLE nodes_fts USING fts5(name, notes, content='nodes');
```
Path = recursive CTE up the parent chain.

## Recognition **[DECISION]**
Earlier docs planned to fine-tune a custom detector on about 500 hand-labelled images producing `Area_Storage_Item` strings. That blocks the MVP on data collection and is hard to do with one detector. Options:

| Option | Pros | Cons |
|---|---|---|
| A. Vision API (hosted multimodal model) via our own backend function | Best names, no training, ships fast | Needs network, per-call cost, privacy disclosure |
| B. On-device general classifier (`react-native-fast-tflite`) | Offline, free per call, fast | Weaker, generic labels; native module |
| C. Apple Vision (iOS) via small Expo module | Offline on iOS | iOS only, labels limited |

**Recommendation:** A for MVP (suggest + confirm), keep the interface behind one `suggestName(image)` function so B/C can replace it later. Never expose API keys in the app; call through a backend function.

## Background removal **[DECISION]**
Gives the BoxRay-style cut-out look (unverified; see research). Options: iOS 17+ Vision "foreground instance mask" through a small custom Expo module (free, on-device, fast, iOS only); a hosted removal service; or a bundled segmentation model. **Recommendation:** iOS-first via Apple's API in build 2, with a plain photo fallback elsewhere. Not required for MVP.

## Web
`react-native-web` for read/share views only. Camera and on-device ML are not targeted on web.

## Testing
Jest + React Native Testing Library for logic/UI; Maestro or Detox for smoke flows later. DB layer tested against in-memory SQLite.

## Privacy
Photos of homes are sensitive. Local-first by default; any upload (recognition, sync) is explicit, disclosed and deletable.

## Implementation status (v0.1 scaffold, in `app/`)
- Expo SDK 58, React Native 0.88, Expo Router with native tabs (SF Symbols, native large-title look). TypeScript strict; typecheck, lint and an iOS Metro bundle pass in CI.
- **Minimum iOS is 16.4, not 16.0.** Expo SDK 58's native core (`ExpoModulesCore`) requires iOS 16.4. Supporting 16.0 to 16.3 would mean an older SDK, which would trade away newer iOS features. Newer iOS versions are not capped; iOS 26+ gets the native glass tab bar automatically.
- Data: `expo-sqlite`, recursive `nodes` plus `tags` tables. Search currently uses `LIKE` (fast enough for thousands of rows); FTS5 is not implemented yet.
- Photos are stored as paths relative to the app document directory so they survive app updates.
- Suggestions: `suggestName()` calls a vision model directly with a user-entered key kept in the Keychain. **Test builds only.** A public release must route this through our own backend.
- QR labels: `qrcode-generator` (pure JS) renders SVG for screen and print; scanning uses `expo-camera`.
- Share/backup: JSON (optionally with embedded photos), CSV, JSON import. This is file-based sharing; there is no cloud sync yet (Build 3).
- Background removal (cut-outs): the UI and data model support a `cutout_uri`, but **nothing generates one yet**. It needs a small native module (iOS Vision foreground mask, iOS 17+) and therefore a custom development build instead of Expo Go.
- Not verified on a device or simulator: the app has been type-checked, linted, bundled and its SQL tested against SQLite, but never launched.

## Web target (added)
- Same Expo codebase; `expo export --platform web` produces a static single-page app deployed to GitHub Pages by `.github/workflows/deploy-web.yml`.
- **Database on web:** `sql.js` (SQLite in WebAssembly), persisted to IndexedDB, instead of `expo-sqlite`'s web build, which needs `SharedArrayBuffer` and cross-origin-isolation headers that GitHub Pages cannot send (and Safari does not support the `credentialless` mode it asks for). Platform-split files: `db/open.ts`, `db/open.web.ts`.
- Other web variants, all with native counterparts of the same interface: `lib/photos(.web)`, `lib/files(.web)`, `lib/settings(.web)`, `components/icon(.web)`, and a web bottom tab bar (`(tabs)/_layout.web.tsx`). `lib/dialog` replaces `Alert.alert`, which does nothing on web.
- **Verified in a real browser** (Chromium with a fake camera): app boots, create place, nest, camera capture and save, reload persistence, search with path, QR label renders. Run `app/e2e/web-smoke.cjs`.
- **Not verified:** real Safari on an iPhone, installing to the Home Screen, camera permission flow on iOS Safari, QR scanning on web (Safari has no `BarcodeDetector`), printing from a phone browser, deployment to GitHub Pages itself (needs a public repo and Pages enabled).
- Web limitations: no haptics, no background removal yet (see the in-browser model plan), the API key is kept in `localStorage` (test builds only).

## BoxRay-style restyle (added)
- Monochrome theme (near-black accent, `onAccent` token), no card chrome: pictures sit directly on the page in a two/three-column masonry with the name and box code underneath.
- Floating blurred search pill (`expo-blur`) with a round "+" button on Places and on every place's page.
- Search is a full-screen route (`/search`), not a tab. From inside a place it defaults to "In <place>" with a "Whole inventory" switch. Results are grouped (Boxes & places, Items), show the matched text highlighted, the full path, and the box code on the right. Dashed tag chips filter.
- Box codes: migration v2 adds `nodes.code`. Containers get `A01`, `A02` ... where the letter is the position of their top-level place and the number is the next free one. Existing boxes are back-filled at start-up. Codes are searchable and shown on tiles and detail pages. Codes do not change when a box is moved.
- Tabs reduced to Places / Scan / Settings.
- Verified in Chromium (`app/e2e/web-smoke.cjs`, 10 checks, 0 console errors) and an iOS bundle export. Not verified on a real device: how the floating bar sits above the iOS 26 glass tab bar.
