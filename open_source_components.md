# Open‑Source & On‑Device Stack

| Layer | Library / SDK | Reason |
|-------|---------------|--------|
| **Cross‑platform UI** | **Flutter** (`camera`, `image_picker`) | One codebase for iOS, Android, Web.
| **Vision inference** | **tflite_flutter** (TensorFlow Lite) | Tiny, fast, works on‑device.
| **CoreML fallback** | **tf_converter** → `.mlmodel` | Optimised for Apple Silicon.
| **Background removal (optional)** | **U²‑Net TFLite** or **OpenCV** (`opencv_4` plugin) | Gives clean thumbnails like BoxRay.
| **Local DB** | **sqflite** (SQLite) | Simple relational store for hierarchical inventory.
| **Cloud sync (later)** | **Firebase Auth + Firestore + Storage** *or* **Supabase** (Postgres + Auth) | Free tier, easy Flutter integration.
| **CI/CD** | **GitHub Actions** (`flutter build ios`, `flutter build apk`, `flutter build web`) | Automated builds per push.
| **Testing** | **flutter_test**, **mockito** | Unit & integration tests for vision wrapper and DB.

All components are permissively licensed (MIT, Apache‑2.0, BSD) and can be bundled in a free MVP.
