# FREQUENCY encrypted crew messaging

Build 0.6 uses Web Crypto AES-256-GCM on the sending/receiving devices. New message text, sender display names and conversation names are encrypted before database insertion. The server stores ciphertext, 96-bit random IVs and version numbers. Authentication data binds each envelope to its crew, conversation, record ID and payload type, preventing moving a valid encrypted message into another conversation.

## Start an encrypted crew

Open the current HTTPS app, enter your name, and choose **Create encrypted crew + QR**. Share the new QR privately. Each friend scans it and chooses **Join crew**. Existing invitations without an encryption key cannot join the new encrypted crew. The original 13-device limit applies.

The 256-bit shared crew key is generated with the browser cryptographic random generator. It travels in the invite URL fragment, which normal HTTP requests do not send to the server. The app stores the invite and key in browser local storage. Keep a private backup of the complete invitation: clearing browser storage loses that device's key; there is no server key recovery. This app does not upload the key or place it in query parameters.

## Boundaries and threat model

- This is shared-key group encryption, not Signal/MLS. Anyone with the QR/key can decrypt all that crew's history, including future messages until the crew moves to a new key. There is no forward secrecy, automatic member removal/rekey, device verification or cryptographic proof of individual sender identity.
- Membership, anonymous user IDs, message IDs, timestamps, sizes, topic IDs and traffic patterns remain visible to Supabase. HTTPS and the database RLS policies still matter.
- Existing plaintext tables and backups remain plaintext. They are preserved separately, not automatically migrated or erased. New encrypted crews use separate ciphertext-only tables, and an RLS rule rejects legacy readable-message writes into them.
- Anyone controlling an unlocked device, compromised browser/extension, or the JavaScript delivered by the app host can access content/key material. Version-pinned external scripts have integrity hashes, but this cannot protect against compromise of the app host itself.
- Location remains device-local. Live PTT uses peer-to-peer WebRTC DTLS-SRTP media encryption and AES-GCM-encrypted SDP/ICE signaling. Audio is not stored as messages or recordings. The same shared-key identity limitations apply.
- This custom implementation has not undergone an independent security audit. Do not treat it as an audited secure messenger.

## Database

Apply migrations 001 through 005 in order. Anonymous Supabase sign-ins must be enabled. Only the Supabase project URL and publishable key belong in frequency-config.js; never use a service-role or secret key.

## Verification

Envelope tests cover round trips, wrong-key rejection, altered ciphertext and cross-conversation substitution. Live tests must cover two-client delivery, history reload, topic switching, and inspecting stored rows for absence of readable message/sender/topic fields.

References: [Web Crypto encrypt](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/encrypt), [AES-GCM parameters](https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams).

## Live push-to-talk (Build 0.7)

Join the encrypted crew, select a conversation and tap **Join voice** on each phone. Allow microphone permission. Wait until voice connections are ready, then hold **Hold to speak**. Release to mute. Leave voice to release the microphone. A 30-second cutoff prevents an indefinitely held button. Switching conversations or hiding the app leaves voice.

Each browser connects directly to the other participating browsers (a mesh). Audio is encrypted between endpoints using WebRTC DTLS-SRTP. Offers, answers and ICE candidates are encrypted with the crew key before Supabase stores/relays them. Voice presence, endpoint addresses after decryption, timings, membership and routing identifiers are metadata, not hidden from every participant or server. Signaling has a short application acceptance window; active clients remove their own stored signals older than two minutes. Crashed clients can leave stale encrypted rows until later cleanup.

The current default uses Cloudflare's documented STUN endpoint, with no TURN relay configured. Direct connections can fail on cellular networks, symmetric NAT or restricted Wi-Fi. Do not consider voice reliable for an event until tested on the actual phones/networks. A future TURN integration must issue short-lived credentials from a trusted backend; never place a provider API secret in browser config.

Validation: mocked-track tests verify no transmit without a connected peer, hold/release mute, the safety cutoff, teardown and encrypted signaling envelopes. Actual microphone/audio quality and mobile autoplay need the two-phone test. Keep phones apart or use headphones during testing.

References: [Cloudflare STUN/TURN endpoints](https://developers.cloudflare.com/realtime/turn/), [WebRTC security](https://www.w3.org/TR/webrtc/#privacy-and-security-considerations).

## App-style mobile UI and presence (Build 0.8)

Chats, People and Settings use separate views with a fixed bottom navigation. The QR is under Settings; voice controls belong to each chat. Returning devices reconnect using their saved encrypted invitation. The shell uses safe-area insets, dynamic viewport/keyboard sizing, independently scrolling conversations and reduced-motion support. No native iOS/Android installation is required.

Apply migration 007_member_presence.sql after 006. People shows members who have opened this version. Names are AES-GCM encrypted; activity, user identifiers and server-stamped heartbeats are metadata. Green means foreground with a recent heartbeat; amber means background or heartbeat older than 45 seconds; red means heartbeat older than 90 seconds or this device is offline. Red is not a physical/geographic zone measurement. Browser throttling, sleep or network delays can make presence approximate. Multiple sessions of one identity are aggregated by best current status. Presence does not bypass the existing crew size limit.

## Owner-approved email access (Build 0.9)

Migration 008 requires verified email identity plus per-crew owner approval. Bootstrap the single owner privately through the SQL console using a verified auth.users ID; never put deployment-specific identities, SMTP credentials, tokens or the encryption key in source. The browser never decides ownership from a typed email or user-editable metadata.

The owner signs in, opens the private crew invitation, then uses Settings → Approve members. Approval does not send email or upload the crew key. Share the QR privately with approved members; they use Email me a sign-in link, verify on the same device, then join. Save/open the private QR on every new device to supply the key. Existing anonymous accounts must sign in with approved email; historical encrypted rows remain intact. Email delivery uses the project's custom SMTP. Default templates use a one-time link rather than an on-screen numeric code.

The cap is now one owner plus 12 approved email accounts per crew, not 13 physical devices: an approved account can sign in on multiple phones. Old anonymous membership rows are preserved but no longer authorize data access. The self-membership RLS policy is approval-gated, so old clients and direct API callers cannot bypass the new restriction for crew messages, topics, presence or signaling. Legacy plaintext crew creation is disabled. Owners/allowlists have no direct browser table grants; bounded SECURITY DEFINER RPCs enforce approval and creation rights. Empty-search-path helpers use confirmed email from auth.users, never editable profile metadata.

Approval prevents new server access; it cannot erase messages or keys already downloaded by former QR holders. There is no automatic rekey/revocation or cryptographic sender verification. New crew/key creation is needed if a shared key is compromised. Emails and approvals are server-visible account metadata, not end-to-end encrypted payloads.
