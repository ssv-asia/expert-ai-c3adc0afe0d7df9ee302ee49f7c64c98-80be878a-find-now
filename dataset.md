# Evaluation Image Set

With the suggest-and-confirm approach ([vision_spec.md](vision_spec.md)) we do **not** need a training set before Build 1. We need a small, honest **evaluation set** to measure suggestion quality and compare implementations.

## Goal
About 200 photos covering typical captures, each with the name a person would expect:
- Rooms and zones (kitchen counter, garage shelf)
- Furniture and containers (wardrobe, plastic box, drawer)
- Items (books, tools, bottles, cables, documents, electronics)
- Hard cases: dim light, clutter, partial views, handwritten labels, reflective surfaces

## Format
One folder per image batch plus a `labels.json`:
```json
[{ "file": "garage_shelf_01.jpg", "expected_name": "Garage shelf", "kind": "furniture", "acceptable": ["Shelving unit", "Storage shelf"] }]
```
Per-image labels describe **one node**. There is no composite `Area_Storage_Item` label; hierarchy comes from placement in the tree.

## Scoring
A suggestion counts as accepted if it equals `expected_name` or is in `acceptable`. Report acceptance rate overall and per hard-case category, plus latency.

## Collection
- Photograph your own spaces from several angles; remove or blur faces and sensitive documents.
- Keep raw images out of git (use storage outside the repo); commit only `labels.json` and a README with counts.
- Optional later: opt-in user corrections as additional data, with consent.

## If we later train our own model
Revisit this plan then: bounding-box annotation (for example LabelImg or Roboflow), an 80/20 split and a held-out test set kept separate from the evaluation set above.
