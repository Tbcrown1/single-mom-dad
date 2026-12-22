# Hosted moderation and security operations console

## Product boundary

The operations console is a separate hosted web product. It is not a route, hidden menu, or privileged mode inside the member website or Android app.

Production origins (placeholders until the owner selects a domain):
- Member web and Android app: app.example.ng
- Staff console: ops.example.ng
- Member API: api.example.ng
- Staff API gateway: ops-api.example.ng

Deploy the staff console separately, with its own release pipeline, identity client, session policy, CSP, monitoring, and approval gates. It must not share member refresh-token cookies or accept member access tokens.

## Security and trust boundaries

1. Staff identities are provisioned out-of-band. Member registration, profile fields, local storage, query parameters, and client-supplied role claims can never create staff access.
2. Use a dedicated identity provider/staff authentication service with mandatory MFA. Require step-up MFA and recent reauthentication for high-impact actions.
3. Staff tokens are short-lived, audience-restricted, server-issued, and least-privilege scoped. The server validates issuer, audience, expiry, MFA freshness, account status, scope, and resource authorization on every request.
4. Separate roles: read-only support, moderator, senior moderator, security analyst, incident responder, and operations administrator. Require dual approval for permanent bans, bulk actions, privileged access changes, and destructive operations.
5. The console is an untrusted client. It never connects directly to databases, object-storage admin credentials, cloud control-plane credentials, or raw log stores.
6. Use Secure, HttpOnly, SameSite=Strict cookies where feasible, CSRF protection, short idle/absolute timeouts, session revocation, restrictive CORS, CSP, HSTS, and rate limits. Never store staff tokens in localStorage.
7. Audit every staff read of sensitive records and every decision. Audit records are append-only, tamper-evident, time-synchronized, access-controlled, and retained under an approved schedule. Record actor, action, target, reason, timestamp, request ID, approvals, and outcome. Never log passwords, OTPs, access tokens, or unnecessary message contents.

## Console modules

### 1. Moderation workspace
- Paginated report queue with status, priority, age, reason, report ID, and minimal profile context.
- Filters for pending, investigating, actioned, dismissed, escalated, and reopened reports.
- Case timeline, linked reports, block history, policy version, reviewer notes, and evidence access with explicit authorization.
- Actions: dismiss, warn, request information, temporary restriction, suspend, ban, or remove/review media. Each action requires a reason and idempotency key.
- Preserve evidence references and chain of custody. Never expose reporter identity to the reported member.
- Include expiry, appeal, and review paths. Member-visible report status must not expose internal notes or staff identity.

### 2. Suspicious activity and attack monitoring
Collect server-generated security events from authentication, OTP, API gateway, sessions, messaging metadata, media pipeline, staff console, and cloud infrastructure. Detect:
- OTP resend bursts, SMS-pumping indicators, credential stuffing, repeated failed logins, password-reset abuse, and account enumeration.
- Token refresh/reuse anomalies, suspicious sessions/devices, privilege failures, staff MFA failures, and unusual staff access.
- Request floods, scraping, rate-limit evasion, profile enumeration, IDOR probes, malformed payload spikes, and repeated authorization failures.
- Spam bursts, unsolicited contact patterns, payment solicitation indicators, coordinated account creation, and repeated reports/blocks.
- Malware detections, prohibited media review results, unusual storage access/download volume, and API/database/queue/WebSocket/hosting anomalies.

Detection must be risk-scored and explainable. Prefer metadata and aggregate signals. Do not continuously inspect private chat text, voice notes, or calls by default. Access to user-submitted evidence or message content is limited to a documented, authorized investigation and is audited. Do not automatically impose permanent bans based only on an anomaly score; prefer protective throttling, step-up verification, temporary holds, or human review.

### 3. Vulnerability and secure-development centre
- Ingest dependency/SCA, secret scanning, SAST, container/infrastructure scans when applicable, DAST against approved staging targets, and independent penetration-test findings.
- Track severity, affected component/version, exploitability, exposure, owner, remediation SLA, fix version, verification, and exception expiry.
- Define release gates for critical/high findings. Exceptions require named approval, business reason, compensating controls, and expiry.
- Keep scanner findings distinct from runtime alerts and confirmed incidents.

### 4. Incident response workspace
Lifecycle: detected -> triaged -> contained -> eradicated -> recovered -> lessons learned/closed.
- Each incident has an owner, severity, timeline, affected services/data, evidence references, containment steps, communications, approvals, and post-incident actions.
- Playbooks cover account takeover, OTP/SMS abuse, data exposure, unauthorized staff access, malicious media, API abuse/DDoS, storage leakage, cloud compromise, and third-party incidents.
- Preserve evidence when safe; revoke compromised sessions/keys, isolate affected services, rotate secrets, patch root causes, restore from verified backups, and monitor for recurrence.
- Assess personal-data impact and applicable NDPA/NDPC obligations with qualified counsel; do not automate legal conclusions.
- Require post-incident review with root cause, customer impact, control gaps, owners, and due dates.

### 5. Visual monitoring and statistics
Role-appropriate dashboards with time windows, filters, authorized drill-down, metric definitions, timezone, and data freshness:
- Product: registrations, verified accounts, active members, matches, message delivery success, call connection success, media processing success, account deletion completion.
- Trust and safety: reports by reason/status, time-to-first-review, time-to-resolution, repeat offenders, blocks, appeals, upheld/reversed decisions, backlog.
- Security: login failures, OTP send/verify ratios, rate-limit events, suspicious sessions, authorization denials, abuse alerts, high-risk staff actions, open incidents, vulnerability backlog by severity/age.
- Reliability: API latency/error rate, WebSocket reconnects, queue lag, storage failures, push delivery, uptime, SLOs.
- Abuse/cost: SMS spend anomalies, storage/egress spikes, rate-limit cost, suspected automated traffic.

Use aggregate counts by default and minimum cohort thresholds to reduce re-identification. Never show phone numbers, email addresses, precise location, passwords, OTPs, access tokens, or raw private messages on overview dashboards.

## Event and data model

Use a versioned server-generated envelope:
`eventId, schemaVersion, occurredAt, receivedAt, environment, service, eventType, severity, actorType, actorIdHash, subjectIdHash, requestId, sessionIdHash, resourceType, resourceId, outcome, reasonCode, allowlistedAttributes`.

Do not put secrets, OTPs, message bodies, media bytes, or unnecessary personal data in events. Pseudonymize identifiers with managed keys. Separate operational metrics, security events, moderation case data, and immutable staff audit records into appropriately controlled stores.

Suggested events: auth.login.failed/succeeded, auth.otp.requested/verified/limited, session.created/revoked/reuse_detected, api.authorization.denied, api.rate_limited, abuse.report.created, moderation.decision_recorded/appealed, media.scan.completed, security.alert.created, vulnerability.finding.created/closed, incident.lifecycle.changed, staff.mfa.failed, staff.access.denied, staff.audit.read.

## Staff API contract (server-side only)

These endpoints must not be implemented by the browser mock:
- GET /ops/moderation/reports?status=&priority=&cursor=
- GET /ops/moderation/reports/:id
- POST /ops/moderation/reports/:id/decision
- POST /ops/moderation/reports/:id/assign
- GET /ops/security/alerts?severity=&status=&cursor=
- GET /ops/security/events/summary?from=&to=&groupBy=
- GET /ops/vulnerabilities?severity=&status=&cursor=
- POST /ops/vulnerabilities/:id/exception
- GET /ops/incidents?status=&severity=&cursor=
- POST /ops/incidents/:id/lifecycle
- GET /ops/metrics/trust-safety
- GET /ops/metrics/security
- GET /ops/metrics/reliability
- GET /ops/audit?actor=&action=&from=&to=&cursor=

Every endpoint requires scope checks, resource authorization, schema validation, pagination, rate limiting, audit policy, and field allowlists. Mutations require CSRF protection, reason codes, idempotency keys, and step-up MFA where appropriate.

## Hosting and deployment

Host the staff console separately, preferably on a dedicated subdomain and separate deployment project/account boundary. Use a separate staff API gateway. The static console contains no secrets and no privileged business logic. Enforce allowlisted origins, strict CSP, HSTS, secure cookies, WAF/rate limits, private staging, and approval-protected production deployment. IP allowlisting may supplement but never replace authentication.

Use development, staging, and production environments. Use synthetic data in development/staging. Production access is just-in-time, reviewed periodically, and revoked promptly when staff leave or change roles.

## Implementation order and release gates

1. Choose backend/cloud, staff identity provider, domains, metrics/logging store, and alert destinations. Never invent or commit credentials.
2. Implement production staff identity, authorization, report queue, decision service, and immutable audit log before exposing console UI.
3. Add security-event ingestion, schemas, retention, alert rules, and on-call routing.
4. Build the separate hosted console: moderation first, then security/vulnerability centre, incident response, and dashboards.
5. Add secure-development scans and staging DAST; validate alerts with controlled simulations.
6. Complete independent penetration testing, access-control tests, incident tabletop, backup restore drill, and privacy review before launch.

The browser mock remains a member-flow simulator only. It is not a source of staff authority or real security telemetry.