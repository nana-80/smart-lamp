# Euphoria workspace

This workspace contains the Euphoria mobile app, firmware and shared protocol. It is under active development and is not a validated release.

- `apps/mobile`: Expo application and Android native integration.
- `firmware`: ESP32 firmware, provisioning and test configurations.
- `packages/api-client`, `packages/protocol-types`, `protocol`, `design`, `hardware`, `.github/workflows`: shared client, contracts, design references, hardware notes and checks.
- `docs`: audit and progress records.

The original `project` and `SmartLamp` source trees have been moved outside this workspace into a private legacy archive. They contain original files, including Git history and local environment data, and must not be published. Install mobile dependencies from its lockfile in `apps/mobile` before building. GPIO settings in legacy code are assumptions, not verified wiring instructions.

## Local checks

From `apps/mobile`, run `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build:web`. Node 20.20.2 was used for the recorded baseline. On this Windows machine a project-local npm cache was needed: `npm ci --cache ../../.npm-cache`. From `firmware`, install PlatformIO Core 6.1.18 and select a documented PlatformIO environment. The secure hardware test does not drive LED pins. The GitHub workflow has not yet been verified on GitHub.

`npm test` runs the mobile regression tests. `npm run lint` checks the application source folders as well as routes. Refer to the progress records for actual build results and outstanding security and hardware verification.
