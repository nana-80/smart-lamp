# Release records

Each distributed APK, OTA update and firmware package needs a traceable record. Copy [the template](TEMPLATE.md) into this directory using `YYYY-MM-DD-<channel>-<app-version>-<short-id>.md` once an actual artifact or update exists. A record may link several compatible artifacts, but give each its own source commit and status; an OTA can come from a different commit than its APK. For later additions, append dated events and corrections rather than silently changing historical facts.

Capture actual EAS metadata and SHA-256 hashes after the artifacts exist. Record whether the source was a clean checkout: an EAS-reported Git commit alone does not prove it included no uncommitted files. Never invent missing values, claim tests passed without evidence, or publish access tokens, signing keys, credentials or sensitive device data. Keep restricted artifact links out of public records if the link grants access the owner does not intend to publish.

The [historical 2026-12-13 staging build](2026-12-13-staging-3.0.0-5febc0e5.md) is a partial record reconstructed from saved EAS metadata. It does not identify the APK currently installed on the tester's phone or connect that APK to a particular OTA or firmware image.
