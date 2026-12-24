# SEO Rank Tracker

A full-stack MERN monorepo that audits web pages for on-page SEO issues and tracks keyword rankings with a background BullMQ worker, Redis, MongoDB, and Docker Compose.

[![CI/CD](https://github.com/atharvamore-coder/SEO-Optimser/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/atharvamore-coder/SEO-Optimser/actions/workflows/ci-cd.yml)
[![Security](https://github.com/atharvamore-coder/SEO-Optimser/actions/workflows/security.yml/badge.svg)](https://github.com/atharvamore-coder/SEO-Optimser/actions/workflows/security.yml)

## What it does

- Provides email-only account registration, login, and JWT-protected sessions (no password field).
- Audits submitted public HTTP/HTTPS web pages asynchronously using a Redis/BullMQ queue and a separate background worker.
- Extracts metadata, Open Graph/Twitter tags, headings (`h1`/`h2`/`h3`), internal/external links, image alt-text counts, word count, and top keywords using Cheerio.
- Generates rule-based SEO issues (`critical`, `warning`, `info`) and computes 0-100 scores across Technical, On-Page, Content, and Performance categories.
- Tracks keyword and domain pairs (up to 25 per user) using SerpApi live Google results when configured, with deterministic SHA-256 simulated fallback data.
- Presents a React dashboard, analysis progress tracker, full report view, paginated history with delete, and rank tracker views in light and dark mode.

## Architecture

```mermaid
flowchart LR
  Browser[Browser]
  Client[Client Nginx 3000]
  Server[Server API 5000]
  Redis[Redis BullMQ Queue]
  Worker[Worker Service]
  Mongo[MongoDB 7]

  Browser -->|HTTP| Client
  Browser -->|REST API| Server
  Server -->|Enqueue jobs| Redis
  Redis -->|Dequeue jobs| Worker
  Worker -->|Read and save reports| Mongo
  Server -->|Auth reports and ranks| Mongo
```

The browser loads the built React SPA from the Nginx `client` container on port `3000` and calls the Express `server` API on port `5000`.
When a user requests a page audit, the server validates the URL against SSRF rules, creates a `pending` record in MongoDB, and enqueues a job onto the Redis-backed BullMQ `analysis` queue.
The `worker` container consumes queued jobs with concurrency `2`, fetches HTML safely, runs the deterministic Cheerio analyzer, and stores the finished report back in MongoDB.
Meanwhile, the browser polls `/api/analysis/:id` every 2 seconds until the job reaches `completed` or `failed`.

## Services

Values are taken from `docker-compose.yml` and the service Dockerfiles.

| Service | Role | Host Port | Image Base |
| --- | --- | --- | --- |
| `client` | Serves the Vite production SPA via Nginx with gzip and SPA fallback | `3000:80` | `node:22-alpine` (build), `nginx:alpine` (runtime) |
| `server` | Express REST API for auth, page analysis enqueue/read, and rank tracking | `5000:5000` | `node:22-alpine` |
| `worker` | BullMQ background consumer that fetches HTML and runs rule-based SEO analysis | internal only | `node:24-alpine` |
| `mongo` | MongoDB persistent database (`mongo_data` volume at `/data/db`) | internal only | `mongo:7` |
| `redis` | Redis queue store with `noeviction` and AOF (`redis_data` volume at `/data`) | internal only | `redis:7.4-alpine` |

## Tech stack

Versions below match the dependency ranges in `server/package.json`, `worker/package.json`, and `client/package.json`.

- **Client:** React `^19.0.0`, TypeScript `^5.7.2`, Vite `^6.0.0`, Tailwind CSS `^4.0.0` (`@tailwindcss/vite`), React Router `^6.28.0`, Axios `^1.7.9`, `react-hot-toast` `^2.4.1`.
- **Server:** Node.js `22` (Docker/CI), Express `^4.21.2`, Mongoose `^8.9.5`, BullMQ `^6.9.0`, `ioredis` `^6.2.0`, `jsonwebtoken` `^9.0.2`, `ipaddr.js` `^2.5.0`, `helmet` `^9.0.0`, `express-rate-limit` `^8.7.6`, `cors` `^2.8.5`, `dotenv` `^16.4.7`, `cheerio` `^1.2.0`, `supertest` `^7.3.2` (dev).
- **Worker:** Node.js `24` (Docker), BullMQ `^6.9.0`, `ioredis` `^6.2.0`, Mongoose `^9.13.6`, `cheerio` `^1.2.0`, `ipaddr.js` `^2.5.0`.
- **Data & Infra:** MongoDB `7`, Redis `7.4-alpine`, Nginx (`nginx:alpine`), Docker Compose, GitHub Actions, Dependabot, Trivy.

## Quick start (Docker)

1. Clone the repository and enter the directory:
   ```bash
   git clone https://github.com/atharvamore-coder/SEO-Optimser.git
   cd SEO-Optimser
   ```
2. Copy the root environment template to `.env`:
   - Bash: `cp .env.example .env`
   - PowerShell: `Copy-Item .env.example .env`
3. Generate a strong `JWT_SECRET` (32+ characters required when `NODE_ENV=production`) and place it in `.env`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
4. Build and start all five containers:
   ```bash
   docker compose up --build
   ```
5. Open the application:
   - Frontend: `http://localhost:3000`
   - API root: `http://localhost:5000/`
   - API health check: `http://localhost:5000/health`

Optional: add `SERPAPI_KEY` to `.env` to enable live Google results in the rank tracker. Leaving it blank keeps deterministic simulated mode.

**Stop the stack:**
```bash
docker compose down
```

**Reset database and queue volumes:**
```bash
docker compose down -v
```
Warning: `docker compose down -v` permanently deletes the `mongo_data` and `redis_data` volumes, including all users, analyses, tracked keywords, and queued jobs.

## Local development (without Docker)

Running without Docker requires a reachable MongoDB instance and Redis instance.

1. Copy the service environment files and fill in `MONGODB_URI`, `JWT_SECRET`, and `REDIS_URL`:
   - `server/.env.example` -> `server/.env`
   - `worker/.env.example` -> `worker/.env`
   - `client/.env.example` -> `client/.env`
2. Start the API server (terminal 1):
   ```bash
   cd server
   npm ci
   npm run dev
   ```
3. Start the background worker (terminal 2):
   ```bash
   cd worker
   npm ci
   npm start
   ```
4. Start the Vite dev server (terminal 3):
   ```bash
   cd client
   npm ci
   npm run dev
   ```

The `server` dev script runs `node --watch server.js`; `client` runs `vite` (default port `5173`, allowed by the server's default CORS list).

## Environment variables

Built from `.env.example`, `server/.env.example`, `worker/.env.example`, and `client/.env.example`.

| Variable | Purpose | Required | Used In | Default / Example |
| --- | --- | --- | --- | --- |
| `PORT` | HTTP port the Express server listens on | No | `server` | `5000` |
| `MONGODB_URI` | MongoDB connection string | Yes | `server`, `worker` | blank in `.env.example`; Compose sets `mongodb://mongo:27017/seo-rank-tracker` |
| `JWT_SECRET` | Secret for signing and verifying JWTs (min 32 chars in `production`) | Yes | `server` (and root `.env` for Compose) | blank in `.env.example` |
| `REDIS_URL` | Redis connection URL for BullMQ | Yes (for analysis enqueue/processing) | `server`, `worker` | `redis://localhost:6379`; Compose sets `redis://redis:6379` |
| `VITE_BACKEND_URL` | API base URL baked into the client bundle at Vite build time | Yes | `client` (and root `.env` for Compose build arg) | `http://localhost:5000` |
| `CORS_ORIGIN` | Comma-separated list of allowed browser origins | No | `server` | `http://localhost:3000` (code default: `http://localhost:3000,http://localhost:5173`) |
| `AUTH_RATE_LIMIT_MAX` | Max requests per 15 minutes per IP on login/register | No | `server` | `20` |
| `SERPAPI_KEY` | Optional SerpApi API key for live Google rank checks | No | `server` (and root `.env` for Compose) | blank (falls back to simulated mode) |
| `RANK_COUNTRY` | Two-letter `gl` country code sent to SerpApi | No | `server` (and root `.env`) | `in` |
| `RANK_LANGUAGE` | Two-letter `hl` language code sent to SerpApi | No | `server` (and root `.env`) | `en` |
| `RANK_PAGES` | Number of SerpApi result pages per check (`1` or `2`) | No | `server` (and root `.env`) | `2` |
| `RANK_LIVE_DAILY_CAP` | In-memory UTC daily cap on live SerpApi HTTP calls | No | `server` (and root `.env`) | `8` |
| `RANK_CACHE_HOURS` | Hours to reuse a live rank record before calling SerpApi again | No | `server` (and root `.env`) | `24` |

## API overview

Routes come from `server/server.js`, `server/routes/authRoutes.js`, `server/routes/analysisRoutes.js`, and `server/routes/rankTrackerRoutes.js`.

| Method | Path | Auth Required | Purpose |
| --- | --- | --- | --- |
| `GET` | `/health` | No | Returns `{ "status": "ok" }` without database or rate limiting |
| `GET` | `/` | No | Returns plain text `SEO Rank Tracker API is running` |
| `POST` | `/api/auth/register` | No | Registers an email-only user (`name`, `email`) and returns a 7-day JWT |
| `POST` | `/api/auth/login` | No | Logs in an existing user by `email` and returns a 7-day JWT |
| `GET` | `/api/auth/user` | Yes (Bearer JWT) | Returns the authenticated user document |
| `POST` | `/api/analysis/analyze` | Yes (Bearer JWT) | Validates URL, enforces max 3 active analyses per 5 min, saves `pending` record, enqueues BullMQ job |
| `GET` | `/api/analysis/list` | Yes (Bearer JWT) | Lists caller's analyses paginated (`page`, `limit` default `12`, max `50`), newest first |
| `GET` | `/api/analysis/:id` | Yes (Bearer JWT) | Returns full analysis report if owned by the caller |
| `DELETE` | `/api/analysis/:id` | Yes (Bearer JWT) | Deletes an analysis report owned by the caller |
| `POST` | `/api/rank-tracker/track` | Yes (Bearer JWT) | Tracks/updates a keyword+domain pair (max 25 pairs; live cache + simulated fallback) |
| `GET` | `/api/rank-tracker/list` | Yes (Bearer JWT) | Lists caller's tracked keyword/domain pairs with `dataSource` and `fallbackReason` |
| `GET` | `/api/rank-tracker/:id` | Yes (Bearer JWT) | Returns a single tracked record including `competitors` and `targetResult` |
| `DELETE` | `/api/rank-tracker/:id` | Yes (Bearer JWT) | Deletes a tracked keyword record owned by the caller |

## Testing

Tests run with Node's built-in test runner (`node --test`) and require no running MongoDB, Redis, or external network access.

- `npm test` inside `server/` — covers health/base routes, email-only auth validation and JWT rejection, analysis and rank-tracker `401` guards, SSRF URL validation (`urlValidator`), deterministic rank simulation (`rankScraper`), SerpApi mapping/fallback/budget/encoding (`rankProvider`), and security headers/CORS/rate limiting (`security`).
- `npm test` inside `worker/` — covers Cheerio analysis rules/scoring/link counting (`seoAnalyzer`) and retryable vs non-retryable fetch error tagging (`retryable`).
- `npm run build` inside `client/` — runs `tsc --noEmit && vite build` to verify strict TypeScript compilation and Vite bundling.
- `bash scripts/check-sync.sh` — verifies `models/Analysis.js` and `services/urlValidator.js` are byte-identical between `server/` and `worker/`.
- `bash scripts/test.sh` — runs `check-sync.sh`, `server` tests, `worker` tests, and `client` build in sequence.

## CI/CD

GitHub Actions defines two workflows under `.github/workflows/`: `ci-cd.yml` runs on pushes and pull requests to `main`, and `security.yml` runs on pushes, pull requests to `main`, and a weekly cron schedule (`0 3 * * 1`). When `docker-smoke` succeeds on a push to `main`, the `publish` job in `ci-cd.yml` builds and pushes `server`, `worker`, and `client` images to GitHub Container Registry (`ghcr.io`) as `ghcr.io/<owner>/<repository>-<service>`, tagged `sha-<short>` and `latest` (for example, `ghcr.io/atharvamore-coder/seo-optimiser-server`).

| Workflow | Job | Trigger | What it proves |
| --- | --- | --- | --- |
| `ci-cd.yml` | `server-tests` | push/PR to `main` | Shared server/worker copies match (`check-sync.sh`), server installs on Node 22, and `server` tests pass |
| `ci-cd.yml` | `worker-tests` | push/PR to `main` | Worker installs on Node 22 and `worker` tests pass |
| `ci-cd.yml` | `client-build` | push/PR to `main` | Client installs on Node 22, passes `tsc --noEmit`, and compiles the Vite bundle |
| `ci-cd.yml` | `docker-smoke` | push/PR to `main` (needs above 3) | Compose stack builds, starts to healthy status with MongoDB/Redis, and serves `:5000/health` and `:3000/` |
| `ci-cd.yml` | `publish` | push to `main` only (needs `docker-smoke`) | Builds, labels, and pushes repository-named `server`, `worker`, and `client` images to `ghcr.io` using `GITHUB_TOKEN` |
| `security.yml` | `npm-audit` | push/PR to `main`, weekly cron | Runs `npm audit --omit=dev --audit-level=high` across `server`, `worker`, and `client` (currently report-only) |
| `security.yml` | `image-scan` | push/PR to `main`, weekly cron | Builds all three images and scans `HIGH,CRITICAL` fixable vulnerabilities with Trivy (currently `exit-code: "0"`) |

## Security

| Control | What it defends against | Where it lives |
| --- | --- | --- |
| SSRF URL validation | Blocks non-HTTP(S) schemes, credentials, non-80/443 ports, local/internal hostnames, and private/special IPv4/IPv6 ranges (including IPv4-mapped IPv6) | `server/services/urlValidator.js`, `worker/services/urlValidator.js` |
| Connect-time DNS rebinding check & fetch caps | Re-checks resolved IPs inside custom `http`/`https` `lookup`, validates up to 5 manual redirects, enforces 15s timeout, `identity` encoding, HTML content-type, and 2 MB limit | `worker/services/safeFetch.js` |
| Authentication & JWT verification | Guards analysis/rank-tracker/user endpoints with Bearer JWT verification; enforces 32+ char `JWT_SECRET` in `production` | `server/middleware/auth.js`, `server/controllers/authController.js`, `server/server.js` |
| Helmet & disabled `x-powered-by` | Adds standard HTTP security headers and hides the Express framework signature | `server/server.js` |
| Restricted CORS | Allows only configured origins from `CORS_ORIGIN` (plus non-browser requests without `Origin`) | `server/server.js` |
| Rate limiting | Limits `/api` to 300 req/15 min and `/api/auth/login`+`/register` to `AUTH_RATE_LIMIT_MAX` (default 20)/15 min per IP; excludes `/health` | `server/server.js` |
| Non-root & read-only containers | Runs Node services as user `node` with `cap_drop: ALL`, `no-new-privileges:true`, `read_only: true`, and `tmpfs: /tmp`; keeps `mongo`, `redis`, and `worker` ports unpublished | `server/Dockerfile`, `worker/Dockerfile`, `docker-compose.yml` |
| Secrets from environment variables | Reads credentials from `process.env`, ignores `.env` files in Git and Docker contexts, sanitizes SerpApi errors before logging | `.gitignore`, `*/.dockerignore`, `server/services/rankScraper.js` |
| Automated dependency updates | Opens weekly PRs (limit 5) for `npm`, `docker`, and `github-actions` | `.github/dependabot.yml` |
| `npm audit` & Trivy image scans | Reports high/critical dependency and container image vulnerabilities (currently report-only) | `.github/workflows/security.yml` |
| Pinned GitHub Actions | Uses official `actions/checkout@v4`, `actions/setup-node@v4`, and pinned Trivy action/binary versions | `.github/workflows/ci-cd.yml`, `.github/workflows/security.yml` |

Note on Trivy pinning: `.github/workflows/security.yml` pins `aquasecurity/trivy-action@v0.35.0` with `version: v0.69.3` as the known-safe versions following the March 2026 Trivy supply chain attack.

Note on authentication: account login currently uses email only with no password field or password hashing (see Known limitations).

## Known limitations

- **Email-only authentication:** Accounts have no passwords or email verification; knowing a registered email address is sufficient to obtain a JWT.
- **Raw HTML analysis only:** Pages are fetched over plain HTTP/HTTPS and parsed with Cheerio, so content rendered only by client-side JavaScript is not analyzed.
- **Rule-based scoring:** SEO scores and issues are deterministic heuristic checks rather than AI-generated insights or real browser performance metrics.
- **Rank tracker data source:** Live Google rankings via SerpApi are used only when `SERPAPI_KEY` is configured, within `RANK_LIVE_DAILY_CAP` (default `8` provider HTTP calls per UTC day, tracked in memory and reset on server restart), and when the provider responds without error. Otherwise, the server returns deterministic SHA-256 simulated data using reserved `.example` domains (`dataSource: "simulated"`).
- **Duplicated shared files:** `models/Analysis.js` and `services/urlValidator.js` exist as separate byte-identical copies in `server/` and `worker/`, guarded by `scripts/check-sync.sh` rather than a workspace package.
- **Build-time client API URL:** `client/Dockerfile` bakes `VITE_BACKEND_URL` into the static bundle at build time, so the published GHCR client image points at `http://localhost:5000`.
- **Report-only security gates:** `npm-audit` (`FAIL_ON_FINDINGS: "false"`) and Trivy (`exit-code: "0"`) currently report findings without failing CI.
- **No production deployment:** There is no hosted deployment, TLS termination, or managed database/Redis setup in this repository.
- **Local `docker-compose.yml` fallback secret:** `docker-compose.yml` currently defines a non-empty fallback value for `JWT_SECRET`; override it in `.env` and remove any hardcoded fallback before publishing or deploying.

## Screenshots
Dashboard:
<img width="1507" height="656" alt="image" src="https://github.com/user-attachments/assets/de39311b-7ab6-425d-af23-893f954d488a" />
<img width="1446" height="816" alt="image" src="https://github.com/user-attachments/assets/4bfe2d42-bfaa-440a-b61a-84ac4fbac879" />
History Analysis Page:
<img width="1511" height="1053" alt="image" src="https://github.com/user-attachments/assets/ee505eb4-c031-498b-833d-24f47af4989e" />
Rank Tracker:
<img width="1428" height="973" alt="image" src="https://github.com/user-attachments/assets/292bae8f-756b-4a96-a287-0b9eb6dee7dd" />
<img width="1453" height="1078" alt="image" src="https://github.com/user-attachments/assets/13ff1378-ec86-4613-ab24-b06243092c38" />


## Project structure

```text
.
├── .github/
│   ├── dependabot.yml
│   └── workflows/
│       ├── ci-cd.yml
│       └── security.yml
├── client/
│   ├── src/
│   │   ├── components/       # Loading, Navbar, ProtectedRoute
│   │   ├── context/          # AppContext (axios + auth + types), ThemeContext
│   │   └── pages/            # Home, Login, Dashboard, Analyze, Report, History, RankTrackerList, RankTrackerDetail
│   ├── .dockerignore
│   ├── .env.example
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── package.json
│   ├── tsconfig.json
│   ├── vercel.json
│   └── vite.config.ts
├── docs/
│   ├── ARCHITECTURE.md
│   └── EVALUATION.md
├── scripts/
│   ├── check-sync.sh
│   ├── setup.sh
│   └── test.sh
├── server/
│   ├── config/               # db.js, queue.js (lazy BullMQ producer)
│   ├── controllers/          # auth, analysis, rankTracker
│   ├── middleware/           # auth.js (JWT guard)
│   ├── models/               # User, Analysis, KeywordTracking
│   ├── routes/               # authRoutes, analysisRoutes, rankTrackerRoutes
│   ├── services/             # urlValidator.js, rankScraper.js
│   ├── tests/                # 8 node:test suites (no DB/Redis/network)
│   ├── .dockerignore
│   ├── .env.example
│   ├── Dockerfile
│   ├── package.json
│   └── server.js
├── worker/
│   ├── config/               # db.js, queue.js (BullMQ connection)
│   ├── models/               # Analysis.js (synced copy)
│   ├── services/             # urlValidator.js (synced copy), safeFetch.js, seoAnalyzer.js, analysisRunner.js
│   ├── tests/                # seoAnalyzer.test.js, retryable.test.js
│   ├── .dockerignore
│   ├── .env.example
│   ├── Dockerfile
│   ├── healthcheck.js
│   ├── index.js
│   └── package.json
├── .env.example
├── .gitattributes
├── .gitignore
├── docker-compose.yml
├── README.md
└── SECURITY.md
```

## Roadmap

- Add real authentication credentials (password hashing or verified email magic links/OTP) before exposing the app publicly.
- Resolve high/critical dependency and container scan findings, then flip `FAIL_ON_FINDINGS` to `"true"` and Trivy `exit-code` to `"1"`.
- Persist the SerpApi daily budget counter in Redis instead of in-memory state so it survives restarts and scales across API replicas.
- Extract shared models and URL validation into a workspace package or remove the duplicate copies between `server/` and `worker/`.
- Add a clean production deployment configuration with HTTPS and runtime-configurable frontend API URLs.
