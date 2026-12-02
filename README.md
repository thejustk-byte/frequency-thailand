# Silent Frequency

A lightweight, installable crew portal for Thailand 2026. Build 0.2 adds a phone-to-phone text relay; push-to-talk, live location, accounts, and end-to-end encryption are not included yet.

## What is working

- Mobile-first PWA app shell and offline caching
- Opt-in, device-local location lookup
- Supabase-backed real-time text messages after the setup below
- A room code and display name remembered only on each device

## Important privacy boundary

The first relay is a small crew test, not a secure messenger. The room code chooses a shared stream but is **not** encryption or identity verification. Do not send sensitive information. Anyone with the public project configuration can attempt to read or send messages, subject to the database rules.

Never put a Supabase **service-role** key in this repository, browser, or `frequency-config.js`. The project URL and publishable/anon key are intended to be present in browser apps; they are not secret.

## One-time Supabase setup

1. Create a new Supabase project in your own account.
2. In **SQL Editor**, run [supabase/001_crew_messages.sql](supabase/001_crew_messages.sql).
3. In **Project Settings → API**, copy the Project URL and the publishable/anon key.
4. Edit [frequency-config.js](frequency-config.js), replacing the two placeholder values. Do not add a service-role key.
5. Deploy this branch to GitHub Pages, or merge it into the branch your existing GitHub Pages site serves.

The SQL enables Postgres Changes for `crew_messages`. If Supabase says the table is already in the realtime publication, that final statement has already been applied.

## Two-phone test

1. Open the deployed HTTPS site on phone A and phone B.
2. Refresh once after a deploy so the service worker loads Build 0.2.
3. Enter different names but the **same** room code (at least four characters), then tap **Connect**.
4. Wait for “Live relay connected” on both devices.
5. Send a short message from each phone. It should appear immediately on both phones and persist after reload.

If messages do not arrive, confirm the project URL/key, that the SQL ran successfully, that Realtime is enabled for `crew_messages`, and that both phones have internet access.

## Next milestone: push-to-talk

Voice should be a separate milestone: authenticated membership, WebRTC signaling, STUN/TURN service, microphone permission UX, and background/mobile reliability. A static GitHub Pages app alone cannot safely deliver that transport.

## Collaboration

Make changes on a separate branch and open a pull request for review. Do not commit private credentials or change repository visibility as part of app deployment.
