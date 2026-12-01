# FREQUENCY — Thailand 2026

A mobile-first, offline-capable crew portal prototype for a 10-person festival group.

## Works in build 0.1
- Installable web-app shell with offline caching after the first visit.
- Local-only message pad/history on this device.
- Local GPS readout when browser permission is granted.
- Explicit online/offline status and honest capability labels.

## Not implemented yet
- Cross-device message transport.
- Live push-to-talk audio transport.
- Bluetooth mesh or radio-frequency transmission.
- Remote location sharing.

A browser-only app cannot provide reliable, cross-platform offline Bluetooth voice across iOS Safari and Android. A native iOS/Android transport layer and real-device testing are required for Bluetooth/local peer networking. Any radio hardware or frequency use in Thailand must be checked against NBTC rules and festival policy.

## Run
Serve this folder over HTTPS or localhost. Open `index.html` in a modern browser. PWA installation and service workers require HTTPS or localhost.

Repository: https://github.com/thejustk-byte/frequency-thailand
