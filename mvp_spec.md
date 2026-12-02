# Find Now – Complete MVP Specification (Based on BoxRay & Box Organiser)

---
## 1. Project Overview
- **Goal:** Build a fast, iOS‑first (web‑compatible) app that uses on‑device image recognition to automatically tag and organise physical storage items (rooms, shelves, boxes, individual objects).
- **Inspiration:**
  - **BoxRay** – camera‑driven catalogue, automatic background removal, free tier (5 boxes, 15 auto‑named items/month), premium for unlimited boxes.
  - **Box Organiser** – cloud sync, sharing, inventory insurance support.
- **Business model:** Free tier for unlimited personal use, premium subscription ($1.99 / month) for unlimited boxes, multi‑device cloud sync, and advanced analytics.

---
## 2. Core MVP Features (Instantly Buildable)

| Feature | Description | Implementation Snapshot |
|---------|-------------|--------------------------|
| **Camera Capture** | One‑tap “Scan” button opens live camera view; photo is taken and sent directly to the inference engine. | Flutter `camera` plugin; `await controller.takePicture()`. |
| **On‑Device Image Recognition** | Runs a tiny TensorFlow‑Lite model (EfficientDet‑Lite0) to detect **Area → Storage → Item** hierarchy. | `tflite_flutter` loads `assets/model.tflite`; wrapper returns `DetectionResult` with label string like `LivingRoom_Shelf_Box_01`. |
| **Automatic Background Removal (optional)** | Cuts out the detected object for a clean thumbnail, mirroring BoxRay’s visual polish. | U²‑Net TFLite model (or OpenCV `grabCut`) executed after detection. |
| **Local Inventory Store** | SQLite database stores hierarchical records (areas, storages, items) with optional image path. | `sqflite` tables: `areas(id, name)`, `storages(id, areaId, name)`, `items(id, storageId, name, imagePath)`. |
| **Export / Share** | Export current inventory as JSON or CSV; share via native share sheet. | `path_provider` to write file, `share_plus` to open system share dialog. |
| **UI Flow** | Simple three‑screen flow – Home > Scan > Result > Save. | Flutter `MaterialApp` with named routes. |
| **Free‑Tier Limits** (mirroring BoxRay) | Enforce 5 boxes / 15 auto‑named items per month in the free version. | Count entries in DB; block further auto‑naming after limits, prompt upgrade. |
| **Premium Upgrade** | In‑app purchase unlocks unlimited boxes and auto‑naming. | `in_app_purchase` plugin; subscription SKU `$1.99/mo`. |

---
## 3. Open‑Source Stack (All Free, MIT/Apache/BSD Licenses)

| Layer | Library / SDK | Why It Fits |
|------|---------------|------------|
| **UI / Cross‑Platform** | **Flutter** (`camera`, `image_picker`, `share_plus`) | Single code base for iOS, Android, Web. |
| **ML Inference** | **tflite_flutter** (TensorFlow Lite) | Tiny model, fast on‑device, works on both Android & iOS. |
| **iOS Optimisation** | **CoreML** (converted from TFLite) | Apple‑native performance for the iOS build. |
| **Background Removal** | **U²‑Net TFLite** or **OpenCV** (`opencv_4`) | Gives BoxRay‑style cut‑out thumbnails. |
| **Local DB** | **sqflite** | Simple relational storage for hierarchical inventory. |
| **Cloud Sync (later)** | **Firebase Auth + Firestore + Storage** *or* **Supabase** | Free tier, easy Flutter integration, supports sharing. |
| **CI/CD** | **GitHub Actions** (`flutter build ios`, `flutter build apk`, `flutter build web`) | Automates builds for each platform on every push. |
| **Testing** | **flutter_test**, **mockito** | Unit tests for vision wrapper; integration tests for UI flow. |
| **In‑App Purchase** | **in_app_purchase** | Handles subscription for premium tier. |

---
## 4. Data & Model Preparation

1. **Collect ~600 images** covering:
   - Rooms/areas (kitchen, garage, attic, etc.)
   - Storage units (shelf, cupboard, box, drawer)
   - Items (bottles, books, tools, electronics)
2. **Label hierarchy** using the format `area_storage_item` (e.g., `Garage_Shelf_Box_02`).
3. **Fine‑tune EfficientDet‑Lite0** on this dataset (few‑shot transfer learning). Export:
   - `model.tflite` (for Android & generic Flutter)
   - `model.mlmodel` (CoreML for iOS)
4. **Optional background‑removal model**: train U²‑Net on the same images (no extra labeling needed).

All assets go under `assets/` in the Flutter project.

---
## 5. MVP Development Checklist (4‑6 weeks)

| Sprint | Tasks | Done? |
|-------|-------|------|
| **Sprint 1** | Repository init, CI workflow (`ci.yml`), folder structure, `pubspec.yaml` dependencies. | ✅ |
| **Sprint 2** | Data collection & labeling; model fine‑tuning; export `.tflite` & `.mlmodel`. | ☐ |
| **Sprint 3** | Vision wrapper (`vision.dart`) + unit tests. | ☐ |
| **Sprint 4** | UI scaffold: Home → Scan → Result screen; integrate camera plugin. | ☐ |
| **Sprint 5** | SQLite schema & auto‑store logic; export JSON/CSV feature. | ☐ |
| **Sprint 6** | Free‑tier enforcement, premium in‑app purchase flow. | ☐ |
| **Sprint 7** | Bug‑fixes, performance profiling (target < 2 s inference), final QA. | ☐ |

**Success metrics**
- **Inference latency** ≤ 2 s on a mid‑range phone.
- **Detection accuracy** ≥ 90 % on a held‑out test set.
- No crashes when exporting or sharing inventory.

---
## 6. Future Phases (Post‑MVP)

1. **UI Polish** – thumbnail galleries, swipe‑to‑accept/reject detections, dark mode.
2. **Cloud Sync** – integrate Firebase or Supabase for multi‑device inventory sharing.
3. **Collaboration** – email‑based sharing of boxes (like BoxRay’s “share a list”).
4. **Analytics Dashboard** – usage stats, move‑in/out history, insurance‑ready PDF reports.
5. **Marketing & Release** – App Store & Play Store assets, demo video, press kit.

---
## 7. Immediate Next Steps for a Coding Agent Sprint

- **Create the Flutter project skeleton** (`flutter create find_now_app`).
- **Add dependencies** (`tflite_flutter`, `camera`, `sqflite`, `share_plus`, `in_app_purchase`).
- **Commit CI workflow** (`.github/workflows/ci.yml`) that runs `flutter pub get` and builds for iOS, Android, and Web on each push.
- **Upload placeholder assets** (`model.tflite`, `mlmodel`) and a small sample dataset for early testing.
- **Implement `vision.dart`** with a stub that returns a fixed hierarchical tag; later replace with the real model once training is done.
- **Write the first UI screens** (Home with “Scan" button, Result page showing detected hierarchy).
- **Add SQLite helper** (`db_helper.dart`) and a simple DAO for areas, storages, items.

All of the above can be started immediately by the coding agent, using the files already present in the **Find Now** archive as the project foundation.

---
**Summary**
You now have a complete, ready‑to‑code specification that mirrors the best practices from BoxRay (instant photo‑driven tagging, background removal, free‑tier limits) and Box Organiser (cloud sync & sharing). The stack is fully open‑source, the MVP can be built within a single two‑week coding sprint, and the repository already contains the CI pipeline and documentation needed to begin development right away.
