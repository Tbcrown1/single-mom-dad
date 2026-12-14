# Deployment and scaling

## 1. Switch to live mode

Edit `src/js/config.js`:

```js
MODE: 'live',
API_BASE_URL: 'https://api.yourdomain.ng/v1',
WS_URL: 'wss://api.yourdomain.ng/v1/realtime',
SUPPORT_EMAIL: 'support@yourdomain.ng',
CAPTCHA_SITE_KEY: '...'   // optional
```

Then run `CHECK_PRODUCTION=1 node scripts/check.mjs`. It fails if demo mode or placeholder domains remain.

## 2. Update the Content-Security-Policy

Add your origins in **three** places: the `<meta>` tag in `index.html`, `_headers` (Netlify / Cloudflare Pages) and `vercel.json`.

```
connect-src 'self' https://api.yourdomain.ng wss://api.yourdomain.ng https://uploads.yourdomain.ng;
img-src     'self' data: blob: https://cdn.yourdomain.ng;
media-src   'self' blob: https://cdn.yourdomain.ng;
```

If you use a captcha, also allow its script/frame origin (e.g. Cloudflare Turnstile `https://challenges.cloudflare.com`) in `script-src` and `frame-src`, and implement `getCaptchaToken()` in `src/js/utils.js`.

The `frame-ancestors` directive is ignored in a `<meta>` tag, so make sure the real HTTP header is set (the host files above do this).

## 3. Host the static files

The site is plain static files. Use a CDN-backed host:

- **Cloudflare Pages / Netlify / Vercel**: connect the GitHub repo, no build command, publish directory `/`. Headers come from `_headers` / `vercel.json`.
- **S3 + CloudFront**: upload the folder, add a response-headers policy with the same headers.
- **Nginx**:

```nginx
add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob: https:; media-src 'self' blob: https:; connect-src 'self' https://api.yourdomain.ng wss://api.yourdomain.ng; object-src 'none'; base-uri 'self'; frame-ancestors 'none'" always;
add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always;
add_header X-Content-Type-Options nosniff always;
add_header Referrer-Policy strict-origin-when-cross-origin always;
add_header Permissions-Policy "camera=(self), microphone=(self), geolocation=()" always;
```

Routing is hash-based (`#/discover`), so no server rewrite rules are needed.

## 4. Cache busting

Assets under `/src` are marked immutable in `_headers`. When you ship a change, either rename the files, add a `?v=2` query to the imports and `index.html` links, or change the host's cache policy to `no-cache` for `/src/*` and rely on ETags.

## 5. Why this frontend can serve millions of users

- Static files on a CDN: effectively unlimited read scale, tiny cost.
- Route-level code splitting: first load is only the shell + current page.
- Cursor-paginated lists, lazy images (`loading="lazy"`), no heavy libraries.
- Media is uploaded **directly to object storage** with pre-signed URLs, never through your API.

The frontend is only one part. To hold millions of users the backend needs (see the checklist):

- Stateless API servers behind a load balancer, horizontally scaled; PostgreSQL with read replicas (or a sharded/managed distributed SQL) and Redis for sessions, rate limits and presence.
- WebSocket gateway scaled with a pub/sub backbone (Redis Pub/Sub, NATS or Kafka).
- Object storage + CDN for images/video/voice notes, with a transcoding queue (FFmpeg workers).
- TURN servers (coturn or a managed TURN service) in/near Nigeria and Europe for reliable calls; 1-to-1 calls do not need an SFU.
- Discovery via precomputed candidate sets or a search index (OpenSearch / Elasticsearch / pgvector) rather than table scans.
- Queues for SMS, email, moderation and push notifications.
- Observability: metrics, tracing, log aggregation, uptime alerts.
- Load tests before launch (k6 / Locust) and gradual rollouts.

## 6. Pre-launch checklist

- [ ] `MODE: 'live'`, production API, `CHECK_PRODUCTION=1 node scripts/check.mjs` passes
- [ ] HTTPS + HSTS, CSP headers verified (securityheaders.com)
- [ ] SMS provider tested on MTN, Airtel, Glo, 9mobile numbers
- [ ] Real Terms/Privacy approved by a lawyer; NDPC obligations handled
- [ ] Moderation queue and support inbox staffed
- [ ] Penetration test and load test completed
- [ ] Backups and restore drill done
- [ ] Mobile testing on low-end Android devices and slow 3G/4G
