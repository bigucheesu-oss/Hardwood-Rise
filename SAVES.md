# Hardwood Rivals saves

Career and Commissioner use independent keys and the existing version 3 JSON format. The installed web app and a browser can have separate storage containers. A save belongs to its container and origin. Clearing website data can delete it.

The browser loads saves.js before the simulation. Await HR.Saves.init before reading either slot. Reads include pending changes. Sim.save reports that it captured the snapshot. Await HR.Saves.flush() and check its boolean result before claiming persistence or initiating an update. A failed transaction preserves the last committed record and keeps the latest snapshot available in memory for retry. A conflicting revision requires reopening the current save in a single window. Retrying a stale revision will never overwrite a newer one.

On first launch the adapter imports legacy localStorage JSON into IndexedDB, then removes only matching legacy entries after readback. Reset stores a null record to prevent reimport. Legacy backups are untouched. IndexedDB is still subject to device space, browser policy and site data eviction.

## Future iOS release

Keep the same slot keys and portable payloads. A native adapter can implement the HR.Saves interface using transactional app storage. A bundled app has its own sandbox. Plan explicit import and export for both modes before distributing a native build. Test process termination during a save, low storage, upgrades, backup restoration and offline relaunch on physical devices. The web update does not provide cloud sync.

## Regression checks

Run `python tests/storage.py` from the repository root with Python Playwright and Chromium installed. Optionally pass a test Commissioner JSON snapshot at the beginning of a regular season. The test uses an isolated browser profile, imports both slots, exceeds the localStorage quota, forces a failed transaction, retries, resets Career, simulates a night and verifies persistence offline.
