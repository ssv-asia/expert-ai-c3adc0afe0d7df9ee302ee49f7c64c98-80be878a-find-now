# Agent Configuration for Find Now

This file defines the background agents (workers) that will support the development pipeline.

## 1. Vision Agent
- **Purpose:** Process uploaded images, run object detection, classify into hierarchical tags (Area → Storage → Item).
- **Model:** CoreML (iOS) + TensorFlow.js (Web) using a fine‑tuned MobileNet‑V3 backbone.
- **Output:** JSON payload `{area: string, storage: string, item: string, confidence: number}`.
- **Actions:**
  - Auto‑rename captured images.
  - Remove background via segmentation mask.
  - Store metadata in the cloud database.

## 2. Build Agent (GitHub Actions)
- **Workflow:** `ci.yml`
  - **Trigger:** Push to `main` or pull‑request.
  - **Jobs:**
    - `ios_build`: Xcode 15, fastlane, export .ipa.
    - `web_build`: Vite + React, produce static assets.
    - `android_build`: Gradle, generate .apk.
  - **Artifacts:** Upload to GitHub releases and optionally to Firebase App Distribution.

## 3. Sync Agent
- **Purpose:** Keep local dev environment and cloud DB in sync.
- **Tools:** Supabase or Firebase Realtime DB, with serverless functions for conflict resolution.

## 4. Monetisation Agent (future)
- **Features:** Subscription handling, in‑app purchases for premium inventory analytics.
- **Implementation:** RevenueCat integration, Stripe backend.

---

*Agents are defined in plain‑text; the `plan.md` file will reference them for execution steps.*