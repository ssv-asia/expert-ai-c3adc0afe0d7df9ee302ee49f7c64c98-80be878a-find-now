# Find Now – Product Spec

Status: draft v2 (supersedes the earlier overview/plan/mvp docs). Items marked **[DECISION]** need owner sign-off.

## Vision
Find Now is a home/storage inventory app where you **start from areas and rooms**, not boxes, and drill down to the exact item. Capture is a photo; organising is mostly automatic; finding something is one search.

Differentiators vs. the apps studied (see `02-research.md`):
1. **Area-first hierarchy.** Home → Room → Furniture/Zone → Container → Item, to any depth.
2. **Photo at every level.** A room, a shelf and an item each have pictures.
3. **Find-first.** "Where are my passports?" returns the full path (Bedroom › Wardrobe › Top shelf › Blue box).
4. **Fast, tactile capture.** One tap, suggested name, confirm.

## Core model
A single recursive `node` type.

| Field | Notes |
|---|---|
| id, parent_id | tree; `parent_id` null = top-level (Home) |
| kind | home, room, furniture, container, item (a hint for UI and icons; any kind may nest) |
| name, notes | name may be AI-suggested, user-confirmed |
| photo, cutout | original image; optional background-removed image |
| tags[] | free-form |
| qty | for items |
| created_at, updated_at, deleted_at | soft delete, needed for sync |

Moving a node moves its subtree. Path is derived, not stored.

## MVP scope (build 1)
- Create Home; add Rooms; nest anything inside anything.
- Camera capture → photo attached to a node.
- Name suggestion from a vision API or on-device model; user confirms or edits **[DECISION: which, see 03-tech.md]**.
- Search by name/tag; result shows full path.
- Local-first storage (works offline).
- Export JSON/CSV; native share sheet.

## Post-MVP
- Background-removed cut-out thumbnails **[DECISION: in MVP or not]**.
- Cloud sync and sharing (invite by email/link, read-only or edit).
- QR labels for containers (both studied apps support some form of QR/label scanning).
- Subscription (premium: sync, unlimited items, analytics, PDF insurance report).

## Business model **[DECISION]**
Free tier with generous limits, premium subscription. Competitor price points found: BoxRay premium $1.99 (one-time listing as in-app purchase), BoxOrganizer subscription tiers. Exact free limits are **ours to choose**; earlier docs cited BoxRay limits (5 boxes / 15 items) that could not be verified and are dropped.

## Success metrics
- Photo → suggested name in under 2 s on a mid-range phone (network case) or under 1 s on device.
- Add an item in 3 taps or fewer after the photo.
- Search returns results in under 200 ms for 5,000 nodes.
- No data loss across app restarts, offline use and sync conflicts.
