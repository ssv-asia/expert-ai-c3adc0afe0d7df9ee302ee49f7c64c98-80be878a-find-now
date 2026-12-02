# Vision Specification

## Model choice
- **TensorFlow Lite EfficientDet‑Lite0** (or MobileNet‑V3) – < 5 MB, fast on‑device inference.
- Export to **CoreML** for iOS‑specific optimisation.

## Training data
- Collect ~500‑800 labelled images covering:
  - Rooms / areas (kitchen, living‑room, garage, etc.)
  - Storage units (shelf, cupboard, cabinet, box)
  - Individual items (bottle, book, tool, etc.)
- Labels follow a hierarchy: `<area>_<storage>_<item>`.

## Post‑processing pipeline
1. Run detection → bounding boxes + class.
2. **U²‑Net** (optional) to remove background for a clean thumbnail.
3. Convert model output to a tag string.
4. Auto‑populate SQLite entry.

## On‑device inference wrapper (Flutter)
```dart
Future<DetectionResult> detect(Uint8List image) async {
  final interpreter = await TfliteHelper.loadModel('assets/model.tflite');
  final List<dynamic> raw = await interpreter.runInference(image);
  return DetectionResult.fromRaw(raw);
}
```

---
*All model files are stored under `assets/`.*