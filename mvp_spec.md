# Build 1 (MVP) Specification

Scope and rationale: [docs/01-product.md](docs/01-product.md). Stack: [docs/03-tech.md](docs/03-tech.md). Visual design is **pending** the UX teardown; this file defines behaviour only.

## Features
| Feature | Behaviour |
|---|---|
| Tree | Create a Home; add Rooms; add any node inside any node. Moving a node moves its subtree; a node cannot be moved into its own descendants. |
| Capture | One tap opens the camera; the photo attaches to the current node or creates a child. |
| Suggest + confirm | After capture, a suggested name appears; user accepts, edits or skips. If offline or the call fails, the photo is saved with an empty name and a "name later" marker. |
| Search | Name, notes and tag search; each result shows its full path. Responds in under 200 ms for 5,000 nodes. |
| Tags | Free-form tags per node. |
| Export | JSON (full tree) and CSV (flat, with path column) via the native share sheet. |
| Storage | Local SQLite; works fully offline apart from suggestions. |

## Screens
1. **Home** – tree browser with breadcrumb, large title, add button.
2. **Node detail** – photo, name, notes, tags, children, move/delete.
3. **Capture** – camera, shutter.
4. **Confirm** – photo, suggested name, accept/edit.
5. **Search** – field plus results with paths.
6. **Settings** – export, about, privacy.

## Acceptance criteria
- A new user can add a room, a shelf, a box and 3 items from photos in under 2 minutes.
- Any item is findable by search and shows its path.
- Export then re-import reproduces the tree exactly.
- Force-quitting during a save never corrupts the database.
- Suggestion latency is under 2 s on a normal connection; capture itself is never blocked by it.

## Not in Build 1
Cut-out thumbnails, QR labels, cloud sync, sharing, subscription, free-tier enforcement.

## Open product decision
Free-tier limits and premium price are undecided. Earlier drafts quoted BoxRay limits (5 boxes, 15 auto-named items per month) that could not be verified; they are not requirements.
