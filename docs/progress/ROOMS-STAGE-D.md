# Rooms Stage D

Settings and Room control open the same Room settings route. Rooms management supports search, a sticky creation action and a standalone local living-room hero shared with Room settings. Lamp and strip management each keep their add action above the bottom safe area.

Room metadata and membership changes are revision checked inside the local room store. Manage lights uses square checkboxes to stage changes and commits only on Save changes. A move updates both rooms together after validating destination capacity. Leaving or removing a room keeps lights registered and preserves individual schedules. Restart snapshots members on confirmation, uses at most three concurrent workers and requires both the authenticated acknowledgement and a changed boot ID. Partial results show unavailable and unconfirmed lights.

The central Schedules Rooms tab opens with the room selected as a filter. Stage E owns device-side room schedule installation and cleanup. The store blocks room membership changes or deletion when existing room schedule definitions require reconciliation, so Stage D cannot silently abandon those definitions. Bulk power-on and transition preferences are deferred until their per-device behaviour is approved.

The shared feedback provider handles bottom notices, accessibility announcements, deduplication and reduced motion. Room actions keep important errors visible and use in-button progress for confirmed operations. The generated hero is a local WebP with interface text rendered by the app.

The phone-width browser check used an isolated registry and verified rename, shared feedback, staged removal, the Schedules entry point, explicit device moves and deleting a room while preserving registered lights. Type checking, all 90 tests and the web export passed. Lint reported no errors and 21 existing warnings. Restart confirmation, keyboard position and firmware behaviour on physical devices remain to be tested. Stage D has no firmware or native Android changes. Existing native artwork changes still require a compatible APK.
