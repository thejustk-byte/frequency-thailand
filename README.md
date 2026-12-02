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
- Location remains device-local. Voice/PTT is disabled and is not covered by this text encryption implementation.
- This custom implementation has not undergone an independent security audit. Do not treat it as an audited secure messenger.

## Database

Apply migrations 001 through 005 in order. Anonymous Supabase sign-ins must be enabled. Only the Supabase project URL and publishable key belong in frequency-config.js; never use a service-role or secret key.

## Verification

Envelope tests cover round trips, wrong-key rejection, altered ciphertext and cross-conversation substitution. Live tests must cover two-client delivery, history reload, topic switching, and inspecting stored rows for absence of readable message/sender/topic fields.

References: [Web Crypto encrypt](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/encrypt), [AES-GCM parameters](https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams).
