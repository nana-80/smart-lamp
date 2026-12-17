# Euphoria mobile app

The mobile app uses Expo SDK 58, React Native 0.88, React 19, Expo Router and TypeScript. Android includes native Bluetooth provisioning and certificate-pinned local HTTPS/WSS modules. The intended minimum supported Android version is Android 10; compatibility across devices still requires testing. iOS configuration exists, but its onboarding and device control are not yet validated.

## Develop and check

Use Node 24.23.0 and run these from this directory:

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run build:web
```

For development, use `npx expo start` and a compatible development build. Native Android modules and permission changes require a new APK; Expo Go and browser previews cannot validate the complete BLE or local-control flow. The project maintains `android/` directly. See `eas.json` for EAS Cloud profiles; `staging` and `production` produce internal Android APKs, with separate package IDs and channels.

## Structure

- `app/`, `screens/`, `components/`, `theme/`: navigation and UI.
- `services/`, `context/`, `hooks/`, `utils/`: device operations and app state.
- `android/`: native Android app, provisioning and secure local transport.
- `tests/`: application and native integration tests.
- `assets/`: approved visual assets and fonts.

The device contract is in `../../protocol/`, with shared code in `../../packages/`. Browser previews may use sample data; verify actual behaviour on hardware. See [architecture](../../docs/ARCHITECTURE.md), [onboarding](../../docs/CODE_FREE_ONBOARDING.md), and [app versioning](../../docs/APP-VERSIONING.md).
