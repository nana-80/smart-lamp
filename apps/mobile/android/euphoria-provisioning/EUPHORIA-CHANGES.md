# Espressif provisioning library

Derived from Espressif's `esp-idf-provisioning-android` tag `lib-2.4.4`, commit `b83b78543fcd7ae24c9acbefdc17cad3ed4a3607`, Apache-2.0; see LICENSE.

Euphoria removes library diagnostic logging and stack traces, because the upstream code logs provisioning secrets and Wi-Fi information. Session initialization accepts only Security 1 with a non-empty 64-character proof of possession, rejects `no_pop` and advertised incompatible security, and never falls back to Security 0. These changes do not constitute a complete independent security audit. The dependency and its transitive dependencies require review and build verification before release.
