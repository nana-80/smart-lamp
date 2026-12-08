# Architecture direction

The target has a mobile application communicating with independently registered devices over local authenticated transport. Devices expose a versioned protocol and support secure provisioning and discovery. The firmware owns authoritative device state. The design does not rely on a cloud control service, a bridge, rooms or group commands. The legacy code currently does not meet this architecture; the copied baseline must not be treated as a secure implementation.

```mermaid
flowchart LR
  App[Mobile app] -->|authenticated local control| Device[Independent Euphoria device]
  App -->|secure provisioning| Device
  Device -->|local discovery| App
  Device --> LED[LED driver]
```

`apps/mobile` contains the legacy Expo application. `firmware` contains the legacy sketch and a provisional PlatformIO baseline configuration. `packages/api-client` and `packages/protocol-types` are reserved for the typed client and canonical contracts; they are not implemented yet. `protocol` will hold the contract, and `hardware` will record verified configuration and current limits. Board-specific wiring, security and product behaviour are not established by the legacy pin definitions.
