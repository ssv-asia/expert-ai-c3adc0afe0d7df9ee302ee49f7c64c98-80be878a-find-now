# Libraries and Components

Matches the stack in [docs/03-tech.md](docs/03-tech.md). Licence column is the expected licence; verify each when added (and re-check at release).

| Layer | Library | Notes | Licence |
|---|---|---|---|
| App framework | Expo, React Native, TypeScript, Expo Router | Single codebase for iOS and Android | MIT |
| Camera / images | `expo-camera`, `expo-image-picker`, `expo-image-manipulator` | Capture, pick, resize | MIT |
| Local DB | `expo-sqlite` (with FTS5) | Recursive `nodes` table, search | MIT |
| Files / sharing | `expo-file-system`, `expo-sharing` | Export JSON/CSV | MIT |
| Native feel | `expo-symbols`, `expo-haptics`, native stack/large titles | System look; Expo UI (SwiftUI) optional | MIT |
| Lists / motion | FlashList, Reanimated, Gesture Handler | Smooth, tactile interaction | MIT |
| Recognition (MVP) | Hosted vision API via backend function | Not open source; cost and privacy apply | n/a |
| Recognition (later) | `react-native-fast-tflite` or Apple Vision | On-device, offline | MIT / platform |
| Cut-outs (Build 2) | iOS Vision foreground mask via small Expo module | iOS 17+ | platform |
| Backend (Build 3) | Supabase (Auth, Postgres, Storage) | RLS-based sharing | Apache-2.0 |
| Subscriptions (Build 4) | RevenueCat SDK | | MIT |
| Testing | Jest, React Native Testing Library, Maestro (smoke) | | MIT / Apache-2.0 |
| CI/CD | GitHub Actions, EAS Build/Submit | | service |

Replaced from earlier drafts: Flutter, `tflite_flutter`, `sqflite`, `share_plus`, `in_app_purchase`, U²-Net/OpenCV, CoreML conversion. Firebase remains an alternative to Supabase but is not planned.
