# Backend API contract

The frontend (`src/js/api.js`) calls these endpoints when `MODE: 'live'`. Base URL = `CONFIG.API_BASE_URL`. JSON in, JSON out. The demo backend (`mock-backend.js`) is a working reference implementation of every endpoint's request/response shape.

## Conventions

- **Auth**: short-lived access token (JWT or opaque, ~15 min) returned in JSON and kept **in memory only**; sent as `Authorization: Bearer`. A long-lived **refresh token** lives in an `HttpOnly; Secure; SameSite=Lax` cookie, rotated on every use.
- **CSRF**: `GET /auth/csrf` returns `{ csrfToken }`; the client sends it as `X-CSRF-Token` on every non-GET request (double-submit cookie or server-bound token).
- **Errors**: HTTP status + `{ "error": { "code": "invalid_code", "message": "Human readable, safe to show", "details": { "field": "message" } } }`. Codes the UI understands: `validation` (422, with `details` per field), `invalid_credentials` (401), `locked` (429), `invalid_code`, `expired_code`, `too_many_attempts` (429), `media_limit` (409), `call_limit`, `unauthorized` (401), `not_found`.
- **Rate limits**: respond `429` (+ `Retry-After`). Limit per IP **and** per account/phone.
- **IDs** are opaque strings. Dates are ISO-8601 UTC.

## Auth

| Method & path | Body | Response |
|---|---|---|
| `POST /auth/register` | `role` (`mom`/`dad`), `firstName`, `lastName`, `dob`, `phone` (+234...), `email`, `password`, `state`, `city`, `confirmNigerian`, `confirmSingleParent`, `acceptTerms`, `website` (honeypot, must be empty), `captcha` | `{ challengeId, maskedTo }`. Creates a **pending** registration and sends an SMS OTP. Must answer identically whether or not the phone/email already exists |
| `POST /auth/otp/verify` | `challengeId`, `code`, `trustDevice` | `{ accessToken, user }` + sets refresh cookie. Completes registration or a new-device login |
| `POST /auth/otp/resend` | `challengeId` | `{ ok }` (cooldown 60 s, max 5 per hour) |
| `POST /auth/login` | `identifier` (email or phone), `password`, `captcha` | `{ accessToken, user }` for a trusted device, otherwise `{ challengeId, maskedTo }` (OTP step-up) |
| `POST /auth/refresh` | cookie | `{ accessToken, user }` or `401` |
| `POST /auth/logout`, `/auth/logout-all` | | revoke refresh token(s) |
| `POST /auth/password/forgot` | `identifier` | **always** `{ challengeId }` |
| `POST /auth/password/reset` | `challengeId`, `code`, `newPassword` | `{ ok }`; revoke all sessions |
| `POST /auth/recover` | `firstName`, `lastName`, `dob`, `captcha` | **always** `{ ok: true }`. Server silently sends masked hints (e.g. `ad***@gmail.com`, `+234 706 *** 7594`) to the verified contacts on file |
| `POST /me/password` | `current`, `newPassword` | `{ ok }` |
| `DELETE /me` | `password` | `204`; schedule full data erasure |

Password rules (enforce server-side too): 10-128 chars, letter + number, not in a common-password list (e.g. top 100k), not containing the email name. Hash with **Argon2id**.

## Profile

`user` object (own): `id, role, firstName, lastName, age, email, phone, dob, state, city, kids, kidsAges, occupation, religion, intent, openToMoreKids, bio, interests[], verified, emailVerified, phoneVerified, onboarded, settings, media[]`.

| Method & path | Notes |
|---|---|
| `GET /me` | `{ user }` |
| `PATCH /me` | whitelisted profile fields; `onboarded: true` only when bio and basics are valid |
| `PATCH /me/settings` | `{ discovery:{show,minAge,maxAge,state}, paused, notifications:{matches,messages,calls}, privacy:{hideLastActive} }` |

## Media (3 photos + 2 videos, each video <= 60 s)

Direct-to-storage upload using **pre-signed URLs** (files never pass through your API servers).

1. `POST /me/media/uploads` `{ mime, size, kind, durationSec, width, height }` -> `{ mediaId, uploadUrl, headers }`. **Enforce here**: max 3 images, max 2 videos, allowed MIME (`image/jpeg|png|webp`, `video/mp4|quicktime|webm`), max size, `durationSec <= 60`. Presign with `Content-Length-Range` and `Content-Type` conditions.
2. Client `PUT`s the file to `uploadUrl`.
3. `POST /me/media/:id/complete` -> `{ item }`. Server then **verifies the real file** (magic bytes, `ffprobe` duration <= 60 s), strips metadata, transcodes video to H.264/AAC MP4 (+ HLS if desired), generates thumbnails/poster, runs malware and moderation scanning, and sets `status`: `pending | approved | rejected`.
4. `GET /me/media`, `DELETE /me/media/:id` (also delete from storage + CDN).

`item`: `{ id, kind: 'image'|'video', url, thumbUrl, posterUrl, durationSec, status }`. Only `approved` items are visible to others.

## Discovery & matching

- `GET /discover?show=&minAge=&maxAge=&state=&kids=&cursor=` -> `{ items: PublicProfile[], nextCursor }`. Exclude self, blocked, already-swiped, paused. Default to the opposite role. Keyset pagination; never `OFFSET`.
- `POST /swipes` `{ userId, action: 'like'|'pass' }` -> `{ matched, match? }`. Daily like limit if you want one (`429 like_limit`).
- `PublicProfile`: `id, role, firstName, age, state, city, kids, kidsAges, occupation, religion, intent, openToMoreKids, bio, interests, verified, photoUrl, media[]`. **Never** include email, phone, last name, exact location or date of birth.

## Chat (text + voice notes ONLY)

- `GET /matches` -> `{ items: [{ id, user, createdAt, lastMessage, unread }] }`
- `GET /matches/:id/messages?before=` -> `{ items, nextCursor }`
- `POST /matches/:id/messages`
  - `{ type:'text', text, clientId }` (<= 1000 chars; idempotent on `clientId`)
  - `{ type:'voice', mediaId, durationSec }`
  - **Any other `type` must return 422.** Photos/videos can never be sent in chat. Do not accept attachment fields.
- `POST /matches/:id/voice-uploads` `{ mime, size, durationSec }` -> `{ mediaId, uploadUrl, headers }`. Allow only `audio/webm|mp4|ogg`, <= 3 MB, <= 120 s; verify with `ffprobe` after upload.
- `POST /matches/:id/read`, `DELETE /matches/:id` (unmatch)
- Scam defence (recommended): flag/limit messages containing links, bank/OTP keywords, or phone numbers sent in the first messages.

Message: `{ id, matchId, from:'me'|'them', type, text?, durationSec?, audioUrl?, createdAt }`. `audioUrl` is a short-lived signed URL.

## Calls (fixed 60 seconds)

- `POST /matches/:id/calls` `{ type:'voice'|'video' }` -> `{ callId, maxSeconds: 60, iceServers }`. Check both users are matched, not blocked, not already in a call; apply per-pair daily limits (`429 call_limit`). `iceServers` must include **short-lived TURN credentials** (TTL ~90 s) so media cannot continue past the limit.
- Server pushes `call:incoming` to the callee (see WebSocket).
- `POST /calls/:id/end` `{ reason }`.
- The **server starts a 60-second timer** when the call connects and sends `call:signal` `{kind:'end', payload:{reason:'limit'}}` to both sides, then revokes TURN credentials. The client countdown is only UX.

## Safety

- `POST /reports { userId, reason, details }` -> `{ ok, reportId, status:'pending' }`. Reports receive an opaque ID, UTC creation/update timestamps, a moderation status, and private review metadata.
- `GET /me/reports` -> `{ items: [{ id, reason, createdAt, status, resolution }] }`. Returns only the authenticated reporter's own reports; never exposes moderator identity, internal notes, or another member's reports.
- `POST /blocks { userId }`, `DELETE /blocks/:userId`, `GET /blocks`.

### Staff moderation API (production contract; not implemented by the browser mock)

Staff identities are provisioned out-of-band and authenticate through a separate staff sign-in flow with mandatory MFA. Member registration/login must never accept a staff role, permission, or scope. Staff access tokens carry server-issued scopes such as `moderation:read`, `moderation:decide`, and `audit:read`; the server checks the scope and recent MFA on every request.

- `GET /admin/moderation/reports?status=pending&cursor=` -> paginated queue with report ID, timestamps, reason/details, reporter and subject IDs, and minimal safe profile context.
- `POST /admin/moderation/reports/:id/decision` with `{ action:'dismiss'|'warn'|'suspend'|'ban'|'remove_media', reason }` -> updated status. Require `moderation:decide`, a non-empty reason, and an idempotency key.
- `GET /admin/audit?cursor=` -> immutable, append-only staff action history; require `audit:read`.

Every decision must be written to a server-side append-only audit log with actor, scope, target, report, timestamp, reason, and outcome. Enforce least privilege, separation of duties for high-impact actions, rate limits, and retention controls. Never implement staff elevation or moderation authorization in client-side code.

## Realtime (WebSocket)

1. `POST /realtime/ticket` -> `{ ticket }` (single-use, 30 s).
2. Connect `wss://.../realtime?ticket=...`. Frames are JSON `{ type, data }`.

Server -> client: `message:new {matchId, message}`, `message:status {matchId, messageId, status}` (`sent | delivered | read | failed`), `match:new {id,user}`, `call:incoming {callId, type, maxSeconds, iceServers, matchId, peer}`, `call:signal {callId, kind, payload}`. The client accepts only these known event types and validates their minimum required fields.
Client -> server: `call:signal {callId, kind, payload}` where `kind` is `accept | decline | offer | answer | ice | end`.

Validate that every frame's `callId`/`matchId` belongs to the authenticated user.

## One account per email and phone number
- Put `UNIQUE` constraints on the normalised email and phone columns.
- `POST /auth/register` answers the same way whether or not either is taken. If taken, send no code; SMS or email the existing owner instead. Verifying must then answer like a wrong code.
- Require CAPTCHA and rate limits on registration (`429`).

## Privacy controls (must be enforced by the server)
- `settings.privacy`: `blurPhotos` (default true), `hideArea` (default true), `privateMode` (default false).
- Until two members match, a blurred profile returns only a server-made, very low resolution image and no video. Never send the original URL and blur it in the browser. Signed media URLs must check the same rule.
- `hideArea`: omit `city` for everyone but the owner.
- `privateMode`: return the profile only to people the member has liked, in discovery and in every profile endpoint.
- `phone`, `email`, `lastName`, `dob` and `incomeRange` are returned to the owner only. Encrypt `incomeRange` at rest and keep it out of logs and analytics.
