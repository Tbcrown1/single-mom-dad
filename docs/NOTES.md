# Implementation notes

## Architecture

- **No framework, no build tooling.** ES modules served as-is. This keeps the attack surface tiny (zero runtime dependencies), removes build fragility and makes the code easy for any developer to audit.
- **`h()` hyperscript** (`utils.js`) builds the DOM. It never parses HTML, so user text can't become markup.
- **Router** (`router.js`): hash based, guards (`guest` | `auth` | `any`), lazy page loading, cleanup hooks so listeners, timers, microphones and cameras are released on navigation.
- **API layer** (`api.js`): the only module that does network I/O. Handles bearer token, CSRF, refresh-on-401, timeouts, error normalisation, presigned uploads with progress.
- **Mock backend** (`mock-backend.js`): loaded lazily only in `MODE: 'mock'`. Mirrors `docs/API.md`, so every screen works before the real backend exists. Use it as an executable spec.
- **Realtime** (`realtime.js`): WebSocket with single-use ticket, exponential backoff and jitter. Events are dispatched on a small bus (`message:new`, `match:new`, `call:incoming`, `call:signal`).

## User journeys

1. **Sign up**: role -> details -> password/state -> confirmations -> SMS OTP -> onboarding (about you, photos/videos) -> Discover.
2. **Login**: email or phone + password -> (OTP on a new device; "trust this device" option) -> Discover.
3. **Forgot password**: identifier -> code -> new password.
4. **Forgot email or phone**: name + date of birth -> masked reminders sent to the contacts on file; support email fallback.
5. **Match**: like in Discover -> if mutual, celebration modal -> chat.
6. **Chat**: text and voice notes; 1-minute voice or video call from the header; report/block/unmatch in the menu.

## Media rules (profile)

- 3 photos max, 2 videos max. Each slot shows add/delete; deleting frees the slot for a new upload.
- Photos: JPG/PNG/WebP up to 15 MB in; re-encoded to max 1600 px JPEG (EXIF/GPS removed); 480 px thumbnail created locally.
- Videos: MP4/MOV/WebM up to 100 MB; duration read in the browser and rejected if > 60 s (with a clear message); poster frame generated locally. HEIC photos and unreadable codecs give friendly errors.
- Upload: `POST /me/media/uploads` (limits enforced) -> `PUT` to presigned URL with a progress bar -> `POST .../complete`. Items can be `pending` (shown with an "In review" badge), `approved` or `rejected`.
- All limits live in `config.js` (`LIMITS`).

## Chat rules

- Only `text` and `voice` message types exist. There is no attach button, no drag-and-drop, no image paste handler, and the API contract requires the backend to reject other types.
- Messages render as plain text (no links, no HTML).
- Voice notes: `MediaRecorder` (WebM/Opus, MP4 on Safari), live level bars, 1 s minimum, 120 s maximum, 3 MB cap, one note plays at a time, seekable waveform.
- Optimistic sending with retry on failure; unread badges; mark-read.

## Calls (fixed 1 minute)

- `startCall()` asks the API for a call (gets ICE servers and `maxSeconds`, clamped to 60), requests mic/camera, rings, and negotiates WebRTC through WebSocket signalling.
- When connected, a countdown runs from 1:00 (based on `performance.now`, so it stays correct when a tab is throttled), a warning appears at 10 s, and the call ends automatically at 0 with an end screen ("Back to chat" / "Call again").
- Controls: mute, camera on/off (video), end. Clear messages for blocked permissions, no device, no answer, declined and connection failures.
- In mock mode the "other person" answers after ~2.4 s so the whole flow can be reviewed.
- The backend must enforce the same limit (short-lived TURN credentials + a server timer). See `docs/API.md`.

## Accessibility and UX

- Semantic HTML, labelled inputs, error text linked with `aria-describedby`, `role="alert"` messages, focus management and focus trap in dialogs, Escape to close, skip link, visible focus ring, 44px+ touch targets.
- `prefers-reduced-motion` disables animations. Dark mode follows the device and can be overridden in Settings.
- Swipe deck also works with buttons and arrow keys.
- Layout: bottom tab bar on phones, sidebar on desktop, two-pane chat on desktop.

## Customising

- Brand colours and spacing: CSS variables at the top of `styles.css`.
- Limits and copy: `config.js`, `data.js`.
- Add a page: create `src/js/pages/x.js` exporting a function returning an element (or `withShell(...)`), then `route('/x', () => import('./pages/x.js').then(m => m.default), { auth: 'auth' })` in `app.js`.

## Known boundaries (by design)

- The demo backend is not secure and not persistent beyond localStorage; demo videos/voice notes do not survive a page reload.
- Self-declared eligibility (Nigerian, single parent) needs backend verification and moderation to be trustworthy.
- Push notifications, payments/subscriptions, an admin/moderation dashboard and email templates are backend/ops work and are not part of this frontend.
- Not yet included, good next steps: PWA service worker + web push, i18n (Yoruba, Hausa, Igbo, Pidgin), selfie/liveness verification UI from your KYC provider, "who liked you" premium list, read receipts and typing indicators (add events to the WebSocket contract).

## Testing done on this build

Automated browser run (Chromium with a fake microphone/camera) covering: registration wizard, OTP, onboarding, photo upload, swipe and match, text message, voice note, 1-minute video call, delete photo, logout, failed login, login with OTP, desktop chat layout, form validation (under-18, bad phone, weak password), the 3-photo limit and rejection of a 75-second video. No console errors or CSP violations. `npm run check` passes.
