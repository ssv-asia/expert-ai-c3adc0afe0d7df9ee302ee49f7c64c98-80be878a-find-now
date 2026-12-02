# Find Now – Roadmap

Honest status: the repo currently contains documentation only. There is no app code, CI workflow or assets. Earlier docs that said otherwise were wrong.

## Blocking questions before Build 1
1. Confirm Expo + TypeScript (recommended).
2. Pick recognition approach (see `03-tech.md`; recommended: hosted vision API behind a backend function).
3. Background removal in Build 1 or later (recommended: later).
4. Complete the UX teardown with screenshots (`02-research.md`) so the UI can be matched to the target feel.

## Build 0 – Foundations
- Expo app skeleton (TypeScript, Expo Router), lint, typecheck, tests.
- GitHub Actions CI; EAS project configured.
- Design tokens and a small set of native-feeling components.

## Build 1 – MVP (local-first)
- SQLite schema and data layer with tests.
- Home → Rooms → nested nodes; breadcrumb navigation.
- Camera capture, photo attach, name suggestion, confirm/edit.
- Search with full path results.
- JSON/CSV export and share sheet.
- Exit criteria: add a room, a shelf, a box and 3 items from photos in under 2 minutes; find an item by search; export and re-read the data.

## Build 2 – Visual polish
- Background-removed cut-outs (iOS first).
- Tactile interactions: haptics, drag to move, swipe to accept/reject suggestions.
- QR labels for containers.

## Build 3 – Cloud and sharing
- Supabase auth, sync, sharing with roles, conflict handling.
- Read-only shared web view.

## Build 4 – Monetisation and release
- RevenueCat subscription, paywall, App Store / Play Store assets, privacy disclosures.

Time estimates are deliberately omitted until scope decisions are made.

## Status update
- **Build 0: done** (Expo skeleton, lint, typecheck, CI workflow, EAS config). Not done: unit tests, design polish against reference screenshots.
- **Build 1: implemented, untested on a device.** Tree of places, camera capture with suggested names, search with paths, tags, quantities, move, delete, QR labels (print/PDF/scan), JSON/CSV export, JSON import.
- **Pulled forward from later builds** because v1 is fully free with no gating: QR labels, file-based sharing and import.
- **Still open:** cut-out thumbnails (native module), cloud sync and live sharing (backend), subscription gating (deliberately deferred), the UX teardown of the reference apps.
- **Minimum iOS:** 16.4 (see `03-tech.md`).

## Web-first update
- **Web target: built and browser-tested**, with a GitHub Pages deploy workflow ready. Waiting on the repo being public and Pages being enabled.
- **Next (from the BoxOrganizer and BoxRay screenshots, see `02-research.md`):**
  1. ~~BoxRay look~~ **done**: monochrome, masonry with no card chrome, floating blurred search bar with a round "+", dashed tag chips, auto box codes (A01), scoped search with a whole-inventory switch.
  2. Typed custom attributes (amount, note, purchase date, user-defined).
  3. ~~Scoped search~~ **done**. Still open: sort options and "last modified" on rows.
  4. Colour-coded projects and a history log.
  5. Label print settings (layout, size, copies).
  6. Cut-outs on web via an in-browser model (see below), then Apple Vision on iOS.
  7. Accounts and cloud sync (Supabase) so web data is not browser-only.

## Status after the v1 web push
Done and browser-tested (see `app/e2e`): instant home with outline search, view filters and sorts, expiring filter; on-device naming (category + OCR + brand dictionary), kind detection, split-into-items, cut-outs; tracking (last seen, status, expiry, people, history); typed fields; QR labels and web QR scanning (decoder served locally); backup zip with photos, cut-outs and tracking; demo library; offline use after one visit; bundled fonts; app icon.

Not done / needs something that does not exist yet:
- **Live sharing between people and phones.** Needs an online backend (accounts, sync). Today everything is on one device; people are names recorded in history, and the backup file is how data moves.
- **Real-device verification** on iPhone Safari (camera, Add to Home Screen, install prompt) and Android Chrome.
- **Naming accuracy on real products** has only been measured on synthetic and single sample photos. Collect real photos before claiming a number.
- **Multi-object splitting** is a heuristic over the cut-out model's mask; unverified on real cluttered photos.
- **iOS app build** (EAS) is not produced; the web app is the product for now.
- **find.ssv.asia**: the DNS record is correct (grey-cloud CNAME to ssv-asia.github.io) and the Pages deploy succeeds; GitHub's custom-domain check could not be inspected from the build sandbox.
