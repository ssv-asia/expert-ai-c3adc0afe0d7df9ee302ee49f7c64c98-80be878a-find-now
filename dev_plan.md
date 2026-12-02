# Development Plan – Phased Roadmap

## Phase 0 – Repository & CI (Done)
- Archive created (`find now`).
- Placeholder GitHub Actions workflow (`ci.yml`) ready for Flutter builds.

## Phase 1 – MVP (4‑6 weeks)
1. **Data collection** – capture & label ~500 images (rooms, shelves, boxes, items).
2. **Model fine‑tuning** – EfficientDet‑Lite0 on the custom dataset; export `.tflite` + `.mlmodel`.
3. **Flutter scaffold** – camera preview, single "Scan" button.
4. **Vision wrapper** – `vision.dart` (uses `tflite_flutter`).
5. **SQLite schema** – tables `areas`, `storages`, `items`.
6. **Auto‑tag pipeline** – detection → tag → DB insert.
7. **Export** – JSON/CSV generator + platform share sheet.
8. **Testing** – unit tests for wrapper; UI smoke test.

## Phase 2 – UI Polish & Optional BG Removal (2‑3 weeks)
- Thumbnail previews with background‑removed images (U²‑Net).
- Swipe‑to‑accept/reject detections.
- Settings screen (toggle cloud sync).

## Phase 3 – Cloud Sync & Sharing (3‑4 weeks)
- Integrate Firebase Auth (email/Google) or Supabase.
- Sync SQLite to Firestore / Supabase tables.
- Shareable inventory links (read‑only view).

## Phase 4 – Monetisation & Release (2 weeks)
- In‑app purchase for premium cloud sync & analytics.
- Prepare App Store & Play Store assets.
- Launch marketing (blog post, demo video).

---
**Success criteria**
- < 2 seconds inference per frame on a mid‑range phone.
- > 90 % detection accuracy on test set.
- Inventory export works without crashes.
