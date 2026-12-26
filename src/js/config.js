// ---------------------------------------------------------------------------
// Central configuration. This is the ONLY file you normally edit to go live.
//
//   MODE 'mock' -> runs fully in the browser with a demo backend (localStorage).
//                  NEVER deploy mock mode to real users.
//   MODE 'live' -> talks to your real API (see docs/API.md).
// ---------------------------------------------------------------------------
export const CONFIG = Object.freeze({
  APP_NAME: 'single mom&dad',
  MODE: 'mock', // 'mock' | 'live'

  API_BASE_URL: 'https://api.your-domain.ng/v1',
  WS_URL: 'wss://api.your-domain.ng/v1/realtime',
  SUPPORT_EMAIL: 'support@your-domain.ng',
  // Where the public install website lives. Used by "Invite a friend".
  PUBLIC_URL: 'https://your-domain.ng',

  // Push notifications need Firebase set up first. See docs/GO-LIVE.md.
  PUSH_ENABLED: false,

  // Optional bot protection (Cloudflare Turnstile / hCaptcha). Leave '' to disable.
  CAPTCHA_SITE_KEY: '',

  MIN_AGE: 18,
  OTP: { LENGTH: 6, RESEND_SECONDS: 60 },

  LIMITS: {
    MAX_IMAGES: 3,
    MAX_VIDEOS: 2,
    VIDEO_MAX_SECONDS: 60,
    IMAGE_INPUT_MAX_MB: 15,
    VIDEO_MAX_MB: 100,
    IMAGE_MAX_EDGE: 1600,
    BIO_MAX: 300,
    MESSAGE_MAX: 1000,
    VOICE_NOTE_MAX_SECONDS: 120,
    VOICE_NOTE_MIN_SECONDS: 1,
    VOICE_NOTE_MAX_MB: 3,
    CALL_SECONDS: 60,
    MAX_INTERESTS: 6,
  },
});
