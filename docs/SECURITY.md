# Security

**Important honesty note:** a frontend can only *help* security. No website can promise "no vulnerabilities". Real security comes from the backend, infrastructure and ongoing testing. This document lists what the frontend already does, and what your backend **must** do before launch.

## What the frontend already does

| Risk | Defence in this code |
|---|---|
| XSS | **No `innerHTML` anywhere** (enforced by `npm run check`). All user text is inserted as text nodes via `h()`. URLs in `href/src` pass an allow-list (`safeUrl`). Chat messages never auto-link |
| Script injection | Strict CSP: `script-src 'self'`, no inline scripts, no `eval`, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'` |
| Token theft | Access token in memory only; refresh token is an HttpOnly cookie; nothing sensitive in localStorage/sessionStorage (check enforces) |
| CSRF | `X-CSRF-Token` header on all state-changing requests, cookies `SameSite` |
| Clickjacking | `frame-ancestors 'none'` + `X-Frame-Options: DENY` |
| Open redirects | `?next=` restricted to in-app paths (`safeNext`) |
| Account enumeration | Forgot-password and recovery never reveal whether an account exists. Registration does say "User already exists" (product decision), so it must be protected by CAPTCHA and strict rate limits |
| Brute force UX | Attempt counters, resend cooldown (60 s), lockout messages, captcha hook (`CAPTCHA_SITE_KEY`, `getCaptchaToken()`), honeypot field |
| Weak passwords | 10+ chars, letter + number, common-password and email-name checks, live strength meter |
| Malicious uploads | Files identified by **magic bytes** not extension; photos re-encoded to JPEG in-browser (strips EXIF/GPS); size limits; video length measured before upload |
| Privacy leaks | Phone/email never shown to others (UI masks them); chat has no media attachments |
| Clipboard/paste | OTP paste handled safely (digits only) |
| Permissions | `Permissions-Policy`: camera/microphone only for this origin; geolocation blocked |

## What the backend MUST do (non-negotiable)

1. **Never trust the client.** Re-validate everything: age >= 18, Nigerian phone, state list, password policy, field lengths, media limits (3 images, 2 videos), video duration <= 60 s, chat type = text|voice only, call length = 60 s.
2. **Password hashing**: Argon2id (or bcrypt cost >= 12). Never log passwords/OTPs.
3. **OTP**: 6 digits from a CSPRNG, stored hashed, 5-minute expiry, max 5 attempts, single use, rate limit per phone + IP. Use a reputable Nigerian-capable SMS provider (e.g. Termii, Africa's Talking, Twilio) with a fallback; protect against SMS-pumping fraud (per-IP/country limits, captcha before sending).
4. **Sessions**: rotating refresh tokens with reuse detection, `HttpOnly; Secure; SameSite`, revoke on password change/reset, device list.
5. **Authorization on every endpoint** (IDOR protection): a user may only read their own matches/messages/media; check matches and blocks on every chat/call action.
6. **Media pipeline**: pre-signed uploads with size/type conditions, post-upload verification with `ffprobe`/image libraries, metadata stripping, transcoding, antivirus scan, content moderation (nudity/violence) before `approved`, private buckets served through a CDN with signed URLs. Delete files when the user deletes them or their account.
7. **Verify "single parent" and "Nigerian"**: the checkboxes are self-declarations. Add stronger controls as you grow: phone-number country (+234), selfie/liveness check, optional NIN/BVN verification through a licensed provider (e.g. Smile ID, Dojah, Youverify), manual review of reports. Store identity numbers encrypted, only if you truly need them.
8. **Scam & abuse controls**: rate limit likes/messages for new accounts, detect repeated links/bank details, report queue with human moderators, shadow-ban tools, device/IP reputation. Staff accounts must be provisioned out-of-band, use a separate MFA-protected sign-in, and receive least-privilege server-issued scopes. Never allow member registration or client-side profile fields to grant staff access. Record every moderation decision in an immutable server-side audit log; require a reason and recent MFA for suspensions/bans, with dual approval for especially high-impact actions.
9. **Transport & headers**: HTTPS everywhere, HSTS preload, the same CSP on the API domain's HTML (if any), CORS restricted to your frontend origin only (never `*` with credentials).
10. **Calls**: short-lived TURN credentials, server-side 60 s timer, per-pair daily call limits, do not record calls.
11. **Logging & monitoring**: structured logs without PII, alerting, audit trail for admin actions, error tracking (e.g. Sentry).
12. **Backups & recovery**: encrypted backups, tested restores, incident-response plan.
13. **Dependency hygiene**: this frontend has **zero runtime dependencies**, which removes supply-chain risk. Keep your backend dependencies patched (Dependabot/Renovate).
14. **Test it**: before launch run an independent penetration test and load test. Fix findings. Re-test after major changes.

## Legal and compliance (Nigeria)

- **Nigeria Data Protection Act 2023**: you will be a *data controller* handling sensitive personal data (relationship status, children, faith, photos). You need a lawful basis (consent), a privacy notice, data-subject rights (access, correction, deletion), a Data Protection Officer if thresholds apply, a Data Protection Impact Assessment, breach notification to the NDPC within 72 hours, and registration/audits as required by the Commission. Ask a Nigerian data-protection lawyer.
- The Terms and Privacy pages in `src/js/pages/legal.js` are **starter templates only**. Have a lawyer replace and approve them.
- Minors: you must keep under-18s out. Combine the age gate with moderation and report tools.
- Photos of children: your Terms should forbid uploading children's photos/videos in profile media (recommended), and moderation should enforce it.

## Continuous security checks

GitHub Actions runs CodeQL security-extended analysis for JavaScript/TypeScript on pull requests, pushes to main, and a weekly schedule. Findings appear in the repository Security tab when code scanning is enabled. This is a static-analysis layer, not a penetration test or runtime intrusion detector. Review findings, assign owners and remediation deadlines, and validate fixes. The hosted operations-console security/vulnerability workflow is specified in `docs/OPERATIONS-CONSOLE.md`.

## Reporting a vulnerability

Add a `security.txt` at `/.well-known/security.txt` with your security contact once you have a domain.
