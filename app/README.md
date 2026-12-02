# Find Now (app)

Expo (SDK 58) + TypeScript app. Local-first: everything is stored on the device in SQLite.

## Run it
```bash
cd app
npm install
npx expo start
```
Open the QR code in **Expo Go** on an iPhone (iOS 16.4 or later). Every module used is bundled in Expo Go, so no custom build is needed for local testing.

Optional: for automatic naming from photos, open **Settings** in the app and paste an Anthropic API key (stored in the iOS Keychain). Test builds only; a public release must call our own server instead.

## Checks
```bash
npm run typecheck
npm run lint
npx expo export --platform ios   # bundle check
```

## Layout
- `src/app/` routes (Expo Router): `(tabs)` Places / Find / Scan / Settings, `node/[id]`, `capture`, `edit`, `move`, `label`
- `src/db/` SQLite schema, queries, change notifications
- `src/lib/` photos, QR, suggestions, export/import/print, settings
- `src/components/` shared UI (press-scale tiles, chips, empty states)
- `src/constants/theme.ts` design tokens
