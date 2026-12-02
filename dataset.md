# Dataset Collection Plan

## Goal
Create a labeled image dataset (~500 images) covering:
- **Areas**: LivingRoom, Kitchen, Bedroom, Office, Garage, etc.
- **Storages**: Shelf, Cabinet, Cupboard, Drawer, Box.
- **Items**: Generic objects (book, bottle, tool) – optional for later phases.

## Label format
```
area_storage_item
```
Example: `LivingRoom_Shelf_Box_01`

## Collection steps
1. Use a smartphone to photograph each storage location from multiple angles.
2. Annotate with the hierarchical label using the simple `label_map.yaml` (see `soul.md`).
3. Store raw images in `data/raw/` and labeled JSON files in `data/labels/`.
4. Split 80 % training / 20 % validation.

## Tools
- **LabelImg** (MIT) for bounding‑box annotation.
- **Roboflow** (free tier) for dataset versioning and export to TFRecord/TFLite.
```