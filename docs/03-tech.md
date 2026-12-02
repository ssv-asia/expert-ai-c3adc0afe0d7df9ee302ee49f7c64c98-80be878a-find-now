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
