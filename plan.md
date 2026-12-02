# Development Plan for Find Now

## Phase 1 – Foundations (4 weeks)
1. **Project scaffolding**
   - Initialise Repo (React Native + Expo for cross‑platform, plus a web‑only Vite build).
   - Add CI/CD GitHub Actions (`ci.yml`).
2. **Vision Model**
   - Collect a small dataset of rooms, storage units, and items.
   - Fine‑tune MobileNet‑V3 (or use Google Cloud Vision API for MVP).
   - Implement a wrapper library (`vision.ts`) exposing `detect(image): DetectionResult`.
3. **Basic UI**
   - Camera capture screen with live preview.
   - Show auto‑generated tags and allow quick edit.
4. **Backend**
   - Set up Supabase project (auth + Postgres).
   - Define tables: `areas`, `storages`, `items`, `images`.
5. **Testing**
   - Unit tests for vision wrapper, integration tests for capture flow.

## Phase 2 – Polish & Features (6 weeks)
- Background removal & visual preview (using segmentation model).
- Cloud sync, sharing links, export CSV/JSON.
- Multi‑room navigation, hierarchical view.
- Accessibility improvements.

## Phase 3 – Release & Monetisation (2 weeks)
- Prepare App Store / Play Store listings.
- Implement free‑tier limits and premium subscription.
- Analytics integration (Firebase Analytics).

## Ongoing
- Continuous integration via GitHub Actions.
- Weekly retrospectives logged in `docs/retrospective.md`.
- Community feedback loop via a public Google Form.

---

**Milestones**
- M1 (Week 2): MVP camera + auto‑tag on iOS simulator.
- M2 (Week 5): Web demo with image upload.
- M3 (Week 8): Full sync + sharing.
- M4 (Week 10): Public beta release.

---

*All tasks are tracked in GitHub Issues under the `find-now` repo.*