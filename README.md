# Silent Frequency

A lightweight, installable crew portal for Thailand 2026. Build 0.3 adds private room-based text relay. Push-to-talk, live location sharing, and end-to-end encryption are not included yet.

## What is working

- Mobile-first PWA app shell and offline caching
- Opt-in, device-local location lookup
- Supabase-backed, real-time text messages for authenticated room members
- Anonymous device accounts: no email or password required for the test crew
- Room codes stored only as one-way hashes in the database

## Privacy boundary

Each phone gets an anonymous Supabase identity. Only a user who has joined a room can read or send that room’s messages. A room code is still not end-to-end encryption: Supabase hosts message content, and room-code holders can join. Use a long, private code and do not send highly sensitive information.

Never put a Supabase **secret** or service-role key in this repository, browser, or `frequency-config.js`. The project URL and publishable key are intended to be present in browser apps; they are not secret.

## One-time Supabase setup

1. Create a Supabase project.
2. In **Authentication → Providers**, enable **Anonymous sign-ins**.
3. In **SQL Editor**, run [001_crew_messages.sql](supabase/001_crew_messages.sql), then [002_private_rooms.sql](supabase/002_private_rooms.sql).
4. In **Project Settings → API Keys**, copy the Project URL and the **publishable** key into [frequency-config.js](frequency-config.js). Do not use a secret key.
5. Deploy this branch to GitHub Pages, or merge it into the branch your existing Pages site serves.

## Two-phone test

1. Open the deployed HTTPS site on phone A and phone B.
2. On phone A, enter a name and a long room code, then tap **Create room**.
3. On phone B, enter a different name and the identical room code, then tap **Join room**.
4. Wait for “Private room connected” on both phones.
5. Send a short message from each phone. It should appear immediately on both phones and persist after reload.

If either phone cannot connect, confirm anonymous sign-ins are enabled, the migrations completed, Realtime is enabled for `crew_messages_secure`, and both phones have internet access.

## Next milestone: push-to-talk

Voice should be separate: authenticated membership, WebRTC signaling, a STUN/TURN service, microphone-permission UX, and background/mobile reliability. A static GitHub Pages app alone cannot safely deliver that transport.
