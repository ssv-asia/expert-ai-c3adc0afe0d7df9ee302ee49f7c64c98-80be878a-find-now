# Automation and Agent Roles

Defines the automated pieces around the project. Stack: [docs/03-tech.md](docs/03-tech.md). Nothing below exists yet; each role is created in the build noted.

## 1. Suggestion service (Build 1)
- A backend function exposing `suggestName` ([vision_spec.md](vision_spec.md)).
- Input: downscaled image plus optional parent context. Output: `{ name, tags, confidence }`.
- Holds API keys; rate-limits per user; stores no images by default.

## 2. CI (Build 0)
- GitHub Actions workflow `ci.yml` on push and pull request: install, lint, typecheck, unit tests.
- Mobile builds run on **EAS Build** (development, preview, production profiles), not on custom Xcode/Gradle jobs.
- Web (read-only shared view, Build 3) built separately and deployed as static assets.

## 3. Sync (Build 3)
- Supabase (Postgres, Auth, Storage) with row-level security and a membership table for sharing.
- Conflict rule: last write wins per node by `updated_at`, deletes win via `deleted_at`; revisit if real conflicts appear.

## 4. Monetisation (Build 4)
- RevenueCat for subscriptions and entitlements. Free-tier limits are an open product decision.

## Earlier drafts
The previous version assumed CoreML plus TensorFlow.js, a Vite/React web app, fastlane and Stripe. Those conflicted with the single-codebase Expo decision and are dropped.
