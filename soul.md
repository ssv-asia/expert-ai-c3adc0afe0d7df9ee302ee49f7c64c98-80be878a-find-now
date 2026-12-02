# Vision & AI Specification (Soul)

## Overview
The core intelligence of **Find Now** is instant image recognition that maps visual input to a hierarchical inventory model:

```
Area (Room, Hall, Zone)
 └─ Storage (Box, Cabinet, Shelf, Drawer)
      └─ Item (Book, Tool, Device, Misc)
```

## Model Architecture
- **Base:** MobileNet‑V3 Small (≈ 5 M params) – lightweight for on‑device inference.
- **Head:** Three‑stage classifier:
  1. **Scene classifier** → predicts `Area`.
  2. **Object detector** (YOLO‑v5 tiny) → locates storage units.
  3. **Fine‑grained classifier** → identifies specific items inside the storage.
- **Segmentation:** DeepLab‑v3 tiny for background removal (optional, improves UI).

## Training Data
- Public datasets: Open Images, COCO (filtered for storage‑related classes).
- Custom collection: 500‑1,000 user‑generated photos of typical home/office spaces, manually annotated.
- Augmentation: random cropping, lighting variations, background blur.

## Performance Targets
| Metric | Target |
|--------|--------|
| Area accuracy | ≥ 94 % |
| Storage detection mAP | ≥ 85 % |
| Item classification top‑1 | ≥ 90 % |
| Inference latency (iOS) | ≤ 150 ms per frame |
| Model size (iOS) | ≤ 12 MB |

## Edge vs Cloud
- **Edge (on‑device)** for real‑time tagging, privacy‑first.
- **Cloud fallback** (optional) using Google Cloud Vision for edge‑case images or when model confidence < 0.6.

## Data Flow
1. User captures image.
2. Vision Agent runs model → returns JSON.
3. UI displays tags; user can confirm or edit.
4. Metadata saved to Supabase, image stored in bucket.
5. Background removal applied, thumbnail generated.

## Future Extensions (Soul Vision)
- Multi‑object grouping for batch scans.
- Voice‑guided tagging.
- AR overlay to visualize inventory in‑situ.

---

*This “soul” file captures the AI mindset and technical specifications that all agents reference.*