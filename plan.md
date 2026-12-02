# Development Plan (Find Now)

## Phase 0 – Setup (Week 1)
- Create repository (already done) and initialise CI with GitHub Actions for Flutter builds.
- Add basic project structure (folders: `lib/`, `assets/`, `test/`).
- Commit a placeholder `README.md` describing the project.

## Phase 1 – Vision MVP (Weeks 2‑4)
1. **Select & fine‑tune a model**
   - Start with TensorFlow Lite **EfficientDet‑Lite0** for object detection.
   - Fine‑tune on a small custom dataset of rooms, boxes, and common items (≈ 500 images).
2. **Integrate inference**
   - Use the `tflite_flutter` plugin for Android/iOS.
   - Provide a fallback CoreML model for iOS devices.
3. **Implement capture UI**
   - Single button that launches the camera, captures an image, and immediately runs inference.
4. **Auto‑tag generation**
   - Convert model outputs into a hierarchical label, e.g. `LivingRoom_Shelf_Box_01`.
5. **Local inventory store**
   - Simple SQLite (via `sqflite`) to persist detected items.
6. **Export feature**
   - Generate JSON/CSV for the current inventory.

## Phase 2 – UI Polish & Extras (Weeks 5‑7)
- Add thumbnail preview and swipe‑to‑accept/reject UI.
- Implement background‑removal using OpenCV (optional, for visual appeal).
- Provide a settings screen to toggle cloud sync.

## Phase 3 – Cloud Sync & Sharing (Weeks 8‑10)
- Hook up Firebase Auth (email + Apple/Google sign‑in).
- Sync inventory to Firestore; store photos in Firebase Storage.
- Implement shareable link generation (dynamic link → JSON view).

## Phase 4 – Release & Monetisation (Weeks 11‑12)
- Prepare App Store / Play Store releases (free version).
- Design in‑app purchase for premium features (advanced analytics, multi‑device sync, AI‑enhanced tagging).
- Publish documentation & marketing assets.

## Ongoing – Maintenance & Iteration
- Collect user feedback via in‑app surveys.
- Continuously improve the detection model with crowdsourced images.
- Add support for additional categories (e.g., documents, tools, electronics).

---
*All phases are flexible; the MVP should be ship‑ready by the end of Phase 1 to validate the core concept.*
