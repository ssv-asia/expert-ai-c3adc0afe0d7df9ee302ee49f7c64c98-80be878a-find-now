# Delivery Plan

Summarises [docs/04-roadmap.md](docs/04-roadmap.md). No calendar estimates until scope decisions are made.

## Current state
Docs only. No app code, CI workflow, assets or dataset exist yet.

## Decisions needed before Build 1
1. Expo + TypeScript (recommended).
2. Recognition: hosted vision API behind our own backend function (recommended), with a swappable `suggestName` interface. See [vision_spec.md](vision_spec.md).
3. Background removal: after Build 1, iOS first (recommended).
4. Screenshots of both reference apps to finish the UX teardown.

## Builds
| Build | Outcome |
|---|---|
| 0 Foundations | Expo skeleton, lint/typecheck/tests, GitHub Actions, EAS project, design tokens |
| 1 MVP | Local-first tree, capture, suggest + confirm, search with path, export |
| 2 Polish | Cut-out thumbnails, haptics, drag-to-move, swipe accept/reject, QR labels |
| 3 Cloud | Supabase auth, sync, sharing with roles, read-only web view |
| 4 Release | RevenueCat subscription, paywall, store assets, privacy disclosures |

## Ongoing
Collect feedback, fix stability issues first (reviewers of comparable apps cite bugs and slow support), improve suggestions with confirmed user corrections (opt-in).
