# Secure schedule sync

The Android app sends schedule definitions to each selected light over the existing pinned HTTPS connection. A light must acknowledge the write and return the same definition before the app marks that target as synced. Local edits and pending operations share one storage record so an interrupted sync can retry after reconnection. Removal from a schedule is idempotent. Factory reset clears the device's schedule table.

Each light stores up to eight definitions. A selected weekday anchors the on time and the following off time, including an off time after midnight. Fade-in starts at the on time. Fade-out finishes at the off time. Manual controls supersede an in-progress fade. Room scheduling requires authoritative device membership.

The light waits for a valid network clock on startup. In an uninterrupted boot it keeps time and runs schedules while Wi-Fi is down or the app is closed. It skips missed events after startup or a clock jump and keeps an in-memory guard against repeated occurrences during a backward clock change. The app supplies the phone's time-zone offsets when a schedule is saved. The table covers three years including daylight-saving transitions. Saving the schedule again refreshes the table.

Testing on a lamp and strip requires the matching firmware and an Android APK with runtime `3.0.2`. Verify rejection of unauthenticated calls, sync after reconnection, execution after app exit, overnight fades, manual interruption, and reset on hardware.
