# Architecture

## Analyze a Page Sequence

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Server_API
  participant M as MongoDB
  participant R as Redis_Queue
  participant W as Worker

  B->>S: POST api analysis analyze
  S->>S: Validate URL and check active limit
  S->>M: Create pending Analysis record
  S->>R: Enqueue analyze job with jobId
  S-->>B: 201 analysisId
  R->>W: Deliver analyze job
  W->>M: Update status to scraping
  W->>W: Safe HTTP fetch with DNS check
  W->>M: Update status to analyzing
  W->>W: Parse HTML and score rules with Cheerio
  W->>M: Save results and status completed
  loop Every 2 seconds
    B->>S: GET api analysis id
    S->>M: Read Analysis record
    S-->>B: Return status and report
  end
```

## Key Design Decisions

### Queue and Separate Worker
Page fetching and HTML parsing can take up to 15 seconds per URL and can fail unpredictably.
Offloading that work from the Express API server (`server/config/queue.js`) to a Redis-backed BullMQ worker (`worker/index.js`, `concurrency: 2`) keeps HTTP requests fast and allows the worker container to run with no published ports.
The server creates its BullMQ `Queue` lazily on first enqueue with a 5-second timeout, so tests and startup do not require Redis; if Redis is unavailable, the record is marked `failed` and the API returns `503`.

### Retries and Non-Retryable Errors
`server/config/queue.js` enqueues jobs with `attempts: 2` and exponential backoff starting at `5000` ms.
`worker/services/safeFetch.js` sets `err.retryable = true` only for transient failures: timeouts (`ETIMEDOUT`, `ESOCKETTIMEDOUT`, request timer), `ECONNRESET`, `ECONNREFUSED`, `EAI_AGAIN`, and HTTP `5xx` responses.
`worker/services/analysisRunner.js` throws without marking the record `failed`.
In `worker/index.js`:
- Non-retryable errors (`4xx`, blocked/private IPs, invalid redirects, non-HTML, >2 MB, unsupported encoding) immediately mark the record `failed` with a generic user-safe message and throw BullMQ `UnrecoverableError`.
- Retryable errors leave the record in progress during intermediate attempts so the user does not see a temporary `failed` state; the record is marked `failed` only on the final attempt.

### SSRF Protection at Request Time and Connect Time
- **Request time (`validateUrl`):** Prepends `https://` when no scheme is provided, allows only `http:` and `https:`, rejects embedded credentials, allows only ports `80` and `443`, blocks `localhost`, `.localhost`, `.local`, and `.internal`, parses IP literals with `ipaddr.js` (unwrapping IPv4-mapped IPv6 addresses), and resolves domain names with `dns.promises.lookup(host, { all: true })` to reject any private, loopback, link-local, CGNAT, unspecified, or non-unicast IP.
- **Connect time (`safeFetch.js`):** Uses `node:http` and `node:https` directly with a custom `lookup` function that re-runs `dns.lookup(..., { all: true })` and re-checks every returned IP with `isPrivateIp` right before connecting, defending against DNS rebinding. Redirects are followed manually (up to 5 hops), and every `Location` target is re-validated before requesting.
- **Resource bounds:** Enforces a 15-second total budget across redirects, sends `Accept-Encoding: identity` (rejecting compressed responses), accepts only `2xx` responses with `text/html` or `application/xhtml+xml` content types, and aborts bodies larger than 2 MB.

### No Headless Browser
Analysis fetches raw HTML over HTTP/HTTPS and parses it with Cheerio rather than running Playwright, Puppeteer, or Browserbase.
This keeps container images small, reduces memory and CPU usage, avoids bundling Chromium security surface in the worker, and makes `seoAnalyzer.js` a pure, fast function.
The trade-off is that pages depending on client-side JavaScript rendering are evaluated solely on their initial HTML response.

### Sync-Checked Copies Between Server and Worker
`models/Analysis.js` and `services/urlValidator.js` are kept as separate byte-identical copies in `server/` and `worker/` so each Docker build context (`./server` and `./worker`) remains completely self-contained without monorepo workspace packaging.
`scripts/check-sync.sh` runs `diff -q` on both pairs and fails fast on drift; it is invoked by both `scripts/test.sh` and the `server-tests` job in `.github/workflows/ci-cd.yml`.

### Passwordless Email-Only Auth (No bcrypt / bcryptjs)
Neither `server/package.json` nor `worker/package.json` currently uses `bcrypt` or `bcryptjs`.
The repository implements email-only accounts (`server/models/User.js` stores `name`, `email`, `plan`, `analysisCount`, and `lastAnalysisDate` with no password field) and signs 7-day JWTs in `server/controllers/authController.js`.
This removes password storage complexity for a course prototype, but it means anyone who knows a registered email can obtain a token; real credentials or verified email login should be added before public production use.

## Threat Table

| Threat | How It Is Mitigated | Residual Risk |
| --- | --- | --- |
| SSRF (internal network / metadata access) | `validateUrl` + `safeFetch` custom `lookup` with `ipaddr.js`, IPv4-mapped IPv6 unwrapping, port 80/443 restriction, manual redirect validation (max 5), and 2 MB/15s caps | DNS edge cases outside Node's resolver, or outbound access to public third-party hosts |
| Brute-force login / account enumeration | Stricter IP rate limiter on `/api/auth/login` and `/api/auth/register` (`AUTH_RATE_LIMIT_MAX`, default 20/15 min) | Auth is currently email-only with no password, and login/register distinguish existing emails (`409` on register, `401` on unknown login) |
| Leaked secrets | `.gitignore` and `.dockerignore` exclude `.env*`; CI uses `GITHUB_TOKEN` only; SerpApi errors are sanitized to log only reason and HTTP status; `server` refuses short `JWT_SECRET` in `production` | `docker-compose.yml` still contains a hardcoded `JWT_SECRET` fallback default that should be removed; in-memory `SERPAPI_KEY` stays in server env |
| Unauthenticated access | `server/middleware/auth.js` guards `/api/auth/user`, all `/api/analysis/*`, and all `/api/rank-tracker/*` routes with JWT verification | Tokens live 7 days in `localStorage` with no server-side revocation list |
| Abusive request volume | `express-rate-limit` caps `/api` at 300 req/15 min per IP; `POST /api/analysis/analyze` limits users to 3 active jobs per 5 min; `rankTracker` caps users at 25 keyword/domain pairs and `RANK_LIVE_DAILY_CAP` (default 8) live calls/UTC day | In-memory rate limits and live call budget reset on container restart and are not shared across multiple server replicas |
| Vulnerable dependencies / base images | Weekly Dependabot PRs for `npm`, `docker`, and `github-actions`; `security.yml` runs `npm audit --omit=dev --audit-level=high` and Trivy container scans | Both `npm-audit` (`FAIL_ON_FINDINGS: "false"`) and Trivy (`exit-code: "0"`) are currently report-only; `server` and `worker` use different Mongoose majors (`^8.9.5` vs `^9.13.6`) |
| Poisoned third-party GitHub Actions | `ci-cd.yml` uses only official `actions/checkout@v4` and `actions/setup-node@v4`; `security.yml` pins `aquasecurity/trivy-action@v0.35.0` with `version: v0.69.3` (safe versions after the March 2026 Trivy supply chain incident) | Action tags (`@v4`, `@v0.35.0`) are mutable version tags rather than full commit SHAs |
| Cross-user data exposure | Every analysis and rank-tracker query filters by `req.userId` (`find`, `findOne`, `findOneAndDelete`, or explicit ownership check returning `404`) | No automated integration test with a live database verifies ownership isolation against real MongoDB documents |
