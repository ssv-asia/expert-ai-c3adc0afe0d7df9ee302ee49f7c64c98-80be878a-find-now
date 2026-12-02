# Engineering Task Checklist

Task-level breakdown of [plan.md](plan.md). Tick items as they land.

## Build 0 – Foundations
- [ ] `npx create-expo-app` with TypeScript and Expo Router
- [ ] ESLint, Prettier, `tsc --noEmit`, Jest + React Native Testing Library
- [ ] `.github/workflows/ci.yml`: install, lint, typecheck, test on every push and PR
- [ ] EAS project and `eas.json` (development, preview, production profiles)
- [ ] Design tokens (colour, spacing, type scale, light/dark) and base components using system fonts and SF Symbols

## Build 1 – MVP
- [ ] SQLite schema and migrations (`nodes`, `tags`, FTS5) per [docs/03-tech.md](docs/03-tech.md)
- [ ] Data layer: create, rename, move (subtree), soft delete, path lookup; unit tests including cycle prevention on move
- [ ] Screens: Home tree, Node detail, Capture, Confirm name, Search, Settings/Export
- [ ] Camera capture, resize and store photo
- [ ] `suggestName(image)` interface with a stub, then the hosted-API implementation behind a backend function (no keys in the app)
- [ ] Search with path results
- [ ] JSON/CSV export and share sheet; round-trip import test
- [ ] Offline behaviour: all of the above works without network except suggestions
- [ ] Manual QA script and first development build on a real device

## Build 2 – Polish
- [ ] Cut-out thumbnails (iOS Vision foreground mask via small Expo module; plain photo fallback)
- [ ] Haptics, drag-to-move, swipe accept/reject
- [ ] QR label generation and scan for containers

## Build 3 – Cloud
- [ ] Supabase schema mirroring `nodes`; RLS with membership table
- [ ] Sync with updated_at/deleted_at and conflict rule
- [ ] Invite and role handling; read-only web view

## Build 4 – Release
- [ ] RevenueCat, paywall, free-tier limits (to be decided)
- [ ] Store listings, privacy policy, data-deletion flow
