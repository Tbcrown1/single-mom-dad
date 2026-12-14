# single mom&dad - Frontend

A matchmaking community **only for Nigerian single moms and single dads**. This repository is the complete, production-structured **frontend**. It is ready to connect to your backend (contract in [`docs/API.md`](docs/API.md)) and, until then, runs entirely in the browser with a built-in demo backend.

- No build step, no runtime dependencies, no npm install needed. Plain HTML, CSS and ES modules.
- Mobile-first, light/dark theme, accessible (keyboard, screen-reader labels, reduced-motion).
- Every route is lazy-loaded (small first load, good for slow networks and for millions of visitors on a CDN).

## Run it now (demo mode)

```bash
node scripts/serve.mjs        # or: npm start
# open http://localhost:8080
```

Needs Node 18+. (Any static server works, but `serve.mjs` also sends the production security headers.)

In demo mode OTP codes appear in a pop-up instead of an SMS, and data lives in your browser's localStorage. **Never deploy demo mode.**

## What is included

| Area | Features |
|---|---|
| Landing | Hero, how it works, feature grid, FAQ, scroll animations |
| Registration | 4-step wizard: role (single mom / single dad), details, password and state, confirmations (Nigerian, single parent, 18+, terms). Nigerian phone validation (+234), password strength meter, honeypot, captcha hook |
| Login | Email **or** phone, trusted-device option, lockout messaging |
| OTP | 6-box input, paste support, auto-submit, resend timer, attempts and expiry handling |
| Forgot password | Code by SMS/email then new password (no account enumeration) |
| Forgot email / phone | Recovery by name + date of birth; reminders go to the contacts on file |
| Onboarding | About you, interests, photos and videos |
| Media | Up to **3 photos + 2 videos (max 1 minute each)**: add, delete, add another. Progress, validation, EXIF stripping |
| Discover | Swipe deck (drag, buttons, arrow keys), filters (state, age, children), profile sheet, "It's a match!" animation |
| Chat | Text and **voice notes**. **No photo or video sharing** (no attachment control at all) |
| Calls | **Fixed 1-minute voice call and 1-minute video call** (WebRTC), countdown, auto-end, mute/camera toggles |
| Safety | Report, block, unmatch, safety tips, scam banner |
| Settings | Discovery preferences, pause profile, notifications, change password, log out everywhere, blocked list, delete account, theme |

## Project structure

```
index.html                 app shell + Content-Security-Policy
src/css/styles.css         design system
src/js/
  config.js                <- the one file you edit to go live
  app.js                   routes + boot
  router.js  store.js  session.js  realtime.js
  api.js                   API client (live fetch OR mock)
  mock-backend.js          demo backend (dev only)
  ui.js  utils.js  data.js  errors.js
  components/              shell, media-manager, voice, call, profile-form, profile-sheet
  pages/                   welcome, auth, onboarding, discover, chats, profile, settings, legal
docs/                      NOTES.md, API.md, SECURITY.md, DEPLOYMENT.md
scripts/                   serve.mjs (dev server), check.mjs (security lint)
_headers, vercel.json      production security headers
```

## Going live (short version)

1. Build your backend following [`docs/API.md`](docs/API.md).
2. In `src/js/config.js` set `MODE: 'live'`, `API_BASE_URL`, `WS_URL`, `SUPPORT_EMAIL`.
3. Add your API/WebSocket/upload origins to the CSP in `index.html` and `_headers` / `vercel.json`.
4. `CHECK_PRODUCTION=1 node scripts/check.mjs` must pass.
5. Deploy the folder to any static host / CDN (Cloudflare Pages, Netlify, Vercel, S3 + CloudFront).

Full guide: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md). Please read [`docs/SECURITY.md`](docs/SECURITY.md): a frontend alone cannot make a site secure; it lists what the backend **must** enforce.

## Push to GitHub (separate repository)

1. On GitHub create a new **empty** repository (no README), e.g. `single-mom-and-dad-frontend`.
2. In this folder run:

```bash
bash push-to-github.sh https://github.com/YOUR-USERNAME/single-mom-and-dad-frontend.git
```

The script runs the security check, commits everything and pushes to `main`. A GitHub Actions workflow (`.github/workflows/ci.yml`) then re-runs the check on every push.

Manual alternative:

```bash
git init -b main && git add -A && git commit -m "Initial commit"
git remote add origin <your-repo-url> && git push -u origin main
```

## Quality gate

```bash
npm run check     # syntax + bans innerHTML/eval/document.write + secret-in-localStorage + inline scripts
```
