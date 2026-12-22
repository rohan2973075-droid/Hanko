# Hanko

**Every pull request, watched over.**

Hanko is an AI-powered GitHub Pull Request reviewer built with React, TypeScript, Tailwind CSS, Express, and Google Gemini (`@google/genai`). Paste a GitHub pull request URL—or a repository / `.git` clone URL with a PR number—and Hanko fetches the diff, filters out noise, parses unified hunks, analyzes changed lines with structured JSON output, validates every finding back to real line numbers, and stamps the PR with a Japanese Hanko verdict seal.

![Hanko completed review summary showing the vermilion Blocking seal, severity counts, export controls, and file list](docs/screenshots/03-review-summary.png)

> *Note: Screenshots showing `acme/ledger-api#412` use Hanko's bundled offline demo data (labeled **Demo data** in the UI) rather than a live GitHub pull request.*

---

## Table of Contents

- [Overview & Key Features](#overview--key-features)
- [Screenshots](#screenshots)
- [How Hanko Works](#how-hanko-works)
- [Supported GitHub URL Formats](#supported-github-url-formats)
- [Review Profiles, Models & Settings](#review-profiles-models--settings)
- [Diff Preprocessing & Post-Processing Pipeline](#diff-preprocessing--post-processing-pipeline)
- [Verdict Seals](#verdict-seals)
- [GitHub Token Setup Guide](#github-token-setup-guide)
- [API Reference](#api-reference)
- [Security & Reliability Safeguards](#security--reliability-safeguards)
- [Local Setup & Deployment](#local-setup--deployment)
- [Testing & Verification](#testing--verification)
- [GitHub Action Automation](#github-action-automation)
- [Project Structure](#project-structure)
- [Error Handling & Troubleshooting](#error-handling--troubleshooting)
- [Current Limitations & Roadmap](#current-limitations--roadmap)

---

## Overview & Key Features

- **Smart GitHub URL & Repository Detection** — Accepts full PR URLs (including `/files`, `/commits`, `/checks`, `/changes`, `/conversation`, query strings, and `#fragments`), standard repository URLs, and `.git` clone URLs. When given a repository URL, Hanko prompts inline for the pull request number instead of throwing a confusing format error.
- **Offline Demo Mode** — Try the full UI without a token or network call using the bundled `acme/ledger-api#412` sample PR (clearly marked with a **Demo data** badge).
- **Hunk-Aware Diff Preprocessing** — Automatically skips lockfiles, images, binaries, source maps, minified bundles, build outputs, vendor directories, generated files, and patchless files, then chunks large diffs by hunk (12,000-character budget) and warns on very large PRs.
- **Structured Gemini Code Reviews** — Uses `@google/genai` Interactions API (`ai.interactions.create`) with strict JSON Schema output (`response_format`), configurable reasoning depth (`low` / `medium` / `high`), commit subject context, and custom repository rules.
- **One-Click Review Profiles & Model Cards** — Switch between **Balanced**, **Fast Check**, **Security Audit**, and **Deep Review** presets, or customize Gemini Flash (`gemini-helium`) vs. Gemini Pro (`gemini-4-neon`), confidence threshold, max comments, focus areas, nitpicks, and **Changed lines only** enforcement.
- **Interactive Unified Diff Viewer** — Shows old/new line numbers, vermilion left-edge markers on commented rows, inline finding cards with copyable **Suggested fix** snippets, and **Previous / Next finding** jump navigation.
- **Real-Time Progress & Cancellation** — Per-file review status (`queued` / `reviewing` / `done` / `error`), chunk progress tracking, and cancellation that also aborts in-flight server retries.
- **Explicit GitHub Review Publishing** — Posts a single `COMMENT` review with `RIGHT`-side inline comments only after explicit user confirmation in a modal preview.
- **Exports & Precision Evaluation** — Copy Markdown, export JSON, rate findings (**Useful**, **Not useful**, **Wrong**) to measure precision by severity and category, and export ratings to formula-safe CSV.
- **Session-Aware Dashboard & Local History** — Includes an Overview dashboard with KPI totals, a 14-day UTC activity chart, latest verdict seal, and token-free browser history.
- **GitHub Action Templates** — Copyable `.github/workflows/hanko.yml` workflow and standalone `scripts/hanko-review.mjs` script for automated PR reviews.

---

## Screenshots

### Overview Dashboard
Tracks total reviews, files reviewed, detected issues, critical and security findings, average duration, 14-day review activity (UTC), latest Hanko verdict seal, and recent reviews stored locally in the browser *(shown with sample demo data)*.

![Hanko Overview dashboard with KPI metrics, 14-day activity chart, latest verdict seal, and recent reviews](docs/screenshots/01-overview.png)

### Repository & `.git` Clone URL Detection
Entering a repository URL such as `https://github.com/reyhanamd/CodePulse.git` opens a neutral **GitHub repository detected** card with an inline **Pull Request Number** input and shows the active Gemini model readout (`Gemini Flash · high`).

![New Review screen showing GitHub repository detected card for a .git clone URL](docs/screenshots/02-repo-url-detected.png)

### Review Summary & Verdict Seal
Displays PR metadata, a vermilion Hanko seal (`差戻 Blocking`), severity counts, **Copy Markdown**, **Export JSON**, and **Post to GitHub** actions, alongside the file list and diff viewer header *(shown with sample demo data)*.

![Completed demo review summary with Blocking seal, severity counts, action buttons, and file list](docs/screenshots/03-review-summary.png)

### Unified Diff Viewer & Inline Findings
Commented rows carry a vermilion left-edge indicator, and each inline comment card displays severity, category, target line, confidence percentage, rationale, a copyable **Suggested fix** block, and rating buttons *(shown with sample demo data)*.

![Unified diff viewer showing an inline Medium performance finding card and suggested fix](docs/screenshots/04-diff-viewer.png)

### Review Settings Drawer
Choose a one-click **Review profile**, pick **Gemini Flash** or **Gemini Pro**, set **Reasoning depth**, tune **Confidence threshold** and **Max comments**, toggle **Changed lines only**, include nitpicks, select focus areas, or add custom repository rules.

![Review Settings drawer with Security Audit profile selected using Gemini Pro and High reasoning depth](docs/screenshots/05-settings-drawer.png)

### Precision Evaluations
Rate individual findings as **Useful**, **Not useful**, or **Wrong** to track review precision across severities and categories, and export the results as CSV *(shown with 2 rated findings from demo data)*.

![Evaluations tab showing 100% precision across 2 rated findings with severity and category breakdowns](docs/screenshots/06-evaluations.png)

### GitHub Action Automation
Provides copy-ready `.github/workflows/hanko.yml` and `scripts/hanko-review.mjs` files along with an explicit security notice explaining why fork PRs cannot safely access repository secrets.

![GitHub Action tab displaying the fork PR security notice and copyable workflow YAML](docs/screenshots/07-github-action.png)

---

## How Hanko Works

```
┌─────────────────────────── Browser (React + Vite) ───────────────────────────┐
│  1. parseGitHubUrl() validates PR / repo / .git URL (+ optional PR number)   │
│  2. Token stays strictly in React memory (never persisted or logged)         │
│  3. Client runs diffPipeline.ts: skip noise -> parse hunks -> chunk diffs    │
│  4. Sequential chunk requests with progress bar + AbortController cancel     │
│  5. Client runs postProcess.ts: line check -> dedupe -> filter -> cap        │
│  6. Renders Hanko seal, unified diff viewer, exports, history, evaluations   │
└───────────────┬─────────────────────────────────────────┬────────────────────┘
                │ POST /api/github/pr                     │ POST /api/review/chunk
                │ POST /api/github/review                 │
                ▼                                         ▼
┌────────────────────────────── Express Server ────────────────────────────────┐
│  - Validates repo/PR inputs and restricts outbound calls to api.github.com   │
│  - Fetches PR metadata, paginated /files (<=1,000), paginated /commits (<=500)│
│  - Calls @google/genai ai.interactions.create() with GEMINI_API_KEY          │
│  - Enforces JSON schema, thinking_level, <untrusted_pr_data> delimiters      │
│  - Fails fast on 429/quota errors & aborts retries on client disconnect      │
└───────────────┬─────────────────────────────────────────┬────────────────────┘
                ▼                                         ▼
        GitHub REST API                           Google Gemini API
```

### End-to-End Flow

1. **Input & Validation**: Paste a GitHub PR URL, repository URL, or `.git` clone URL. Hanko validates and normalizes it locally on every keystroke. The **Review PR** button stays disabled until a valid target exists.
2. **Sample Routing**: Entering `https://github.com/acme/ledger-api/pull/412` (or clicking **Sample PR (demo)**) bypasses the network entirely and loads the bundled demo review with a **Demo data** badge.
3. **Fetch PR Data**: `POST /api/github/pr` retrieves PR metadata, changed files (`per_page=100`, up to 10 pages / 1,000 files), and commit messages (`per_page=100`, up to 5 pages / 500 commits; non-fatal if unavailable).
4. **Preprocess Diff**: Hanko separates reviewable source files from skipped files, parses unified `@@` hunks into exact old/new line maps, records both `validNewLines` (context + added) and `changedNewLines` (`+` lines only), and groups hunks into chunks up to 12,000 characters.
5. **AI Review per Chunk**: Each chunk is sent to `POST /api/review/chunk`, where Gemini analyzes the hunk alongside up to 15 sanitized commit subjects and optional custom repository rules—returning strict JSON with `summary`, `verdict`, `comments`, server-measured `durationMs`, and token `usage` when reported by the API.
6. **Post-Process & Seal**: Hanko validates each comment against allowed hunk lines (strictly `+` lines when **Changed lines only** is enabled), deduplicates near-duplicates, drops low-confidence items, applies severity/nitpick/focus-area filters, sorts by severity then confidence, caps at **Max comments**, and computes the final verdict seal.
7. **Review, Export, Rate, or Publish**: Inspect inline findings in the diff viewer, jump between issues, copy Markdown or JSON, rate precision in **Evaluations**, or explicitly confirm publishing a `COMMENT` review back to GitHub.

---

## Supported GitHub URL Formats

URL parsing lives in `src/utils/githubUrl.ts` (`parseGitHubUrl()`).

| Input Format | Example | Detected Type | Behavior |
| --- | --- | --- | --- |
| Pull Request URL | `https://github.com/owner/repo/pull/123` | `pull_request` | Ready to review immediately |
| PR URL with trailing slash / subpath | `https://github.com/owner/repo/pull/123/files` | `pull_request` | Normalized; allows `/files`, `/commits`, `/checks`, `/changes`, `/conversation` |
| PR URL with query / fragment | `https://github.com/owner/repo/pull/123?utm_source=x#diff-1` | `pull_request` | Query and fragment stripped |
| Repository URL | `https://github.com/owner/repo` | `repository` | Shows inline **Pull Request Number** input |
| Repository clone URL (`.git`) | `https://github.com/owner/repo.git` | `repository_clone` | Strips `.git`, shows inline PR number input |
| Host without scheme | `github.com/owner/repo/pull/123` | `pull_request` | Automatically prefixed with `https://` |
| SSH clone URL | `git@github.com:owner/repo.git` | `invalid` | Rejected with clear HTTPS guidance |
| Non-GitHub host / credentials / custom port | `https://gitlab.com/a/b/pull/1` | `invalid` | Rejected inline |
| Invalid PR number / unsupported path | `https://github.com/owner/repo/issues/5` | `invalid` | Rejected inline |

---

## Review Profiles, Models & Settings

All model IDs, reasoning levels, and presets are defined in a single constants file: `src/constants/models.ts`.

### Gemini Models

| UI Label | Model ID | Tier | Best For |
| --- | --- | --- | --- |
| **Gemini Flash** *(default)* | `gemini-helium` | Flash | Everyday PRs and fast multi-file feedback |
| **Gemini Pro** *(paid-tier key)* | `gemini-4-neon` | Pro | Complex logic, auth, payments, concurrency, and security audits |

### Reasoning Depth (`thinkingLevel`)

| Level | Description |
| --- | --- |
| **Low** | Fastest reviews with minimal reasoning tokens |
| **Medium** | Balanced speed and defect detection depth |
| **High** *(default)* | Deepest analysis for subtle bugs and security flaws |

### One-Click Review Profiles

| Profile | Model | Reasoning | Confidence | Max Comments | Nitpicks | Changed Lines Only | Focus Areas |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Balanced** *(default)* | Flash | High | `0.60` | `15` | Off | On | Bugs, Security, Performance, Tests, Readability |
| **Fast Check** | Flash | Low | `0.75` | `10` | Off | On | Bugs, Security |
| **Security Audit** | Pro | High | `0.50` | `25` | Off | On | Bugs, Security, Tests |
| **Deep Review** | Pro | High | `0.55` | `30` | On | On | Bugs, Security, Performance, Tests, Readability |

Additional settings inside the **Settings** drawer:
- **Severity filter**: Toggle `critical`, `high`, `medium`, `low`, and `nit` (default: `nit` off).
- **Changed lines only** *(default: on)*: Anchors findings strictly to added/modified (`+`) lines rather than surrounding hunk context lines.
- **Custom repository rules**: Up to 4,000 characters forwarded to the reviewer system instructions inside `<repo_rules>`.

---

## Diff Preprocessing & Post-Processing Pipeline

### Files Automatically Skipped (`src/utils/diffPipeline.ts`)

Every skipped file is still listed with its reason:
- **Lockfiles**: `package-lock.json`, `yarn.lock`, `pnpm-lock.yaml`, `bun.lock`, `bun.lockb`, `cargo.lock`, `poetry.lock`, `pipfile.lock`, `composer.lock`, `gemfile.lock`, `go.sum`, `flake.lock`, `pubspec.lock`, `podfile.lock`, `shrinkwrap.json`, `npm-shrinkwrap.json`, `uv.lock`
- **Image assets**: `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.avif`, `.svg`, `.ico`, `.bmp`, `.tif`, `.tiff`, `.psd`, `.heic`, `.icns`
- **Binary / media files**: `.pdf`, `.zip`, `.tar`, `.gz`, `.tgz`, `.bz2`, `.xz`, `.7z`, `.rar`, `.woff`, `.woff2`, `.ttf`, `.otf`, `.eot`, `.mp3`, `.mp4`, `.mov`, `.avi`, `.webm`, `.wav`, `.ogg`, `.flac`, `.sqlite`, `.sqlite3`, `.db`, `.exe`, `.dll`, `.so`, `.dylib`, `.bin`, `.wasm`, `.class`, `.jar`, `.pyc`, `.o`, `.a`
- **Source maps, minified & generated files**: `.map`, `.(min|bundle|chunk).(js|mjs|cjs|css)`, `.g.dart`, `.pb.go`, `.pb.ts`, `.pb.js`, `_pb2.py`, `.generated.(ts|js|tsx|jsx)`, `.designer.cs`, `.snap`, `swagger.json`, `openapi.json`
- **Skipped directories**: `dist/`, `build/`, `out/`, `vendor/`, `vendors/`, `node_modules/`, `.next/`, `.nuxt/`, `coverage/`, `__snapshots__/`, `third_party/`, `generated/`, `gen/`
- **Patchless / deletions-only / extreme lines**: Files without patch data, deletions-only files with no new-file lines, unparseable diffs, or added lines longer than 800 characters (heuristic minified check).

### Chunking & Large PR Thresholds

- `MAX_CHUNK_CHARS`: `12,000` characters per chunk (oversized single hunks are split by line while keeping the `@@` hunk header).
- Large PR warning triggers when a PR exceeds **40 reviewable files**, **1,500 changed lines**, or **~45,000 estimated tokens** (4 chars/token).
- Hard GitHub file limit: **1,000 changed files** per pull request (`MAX_CHANGED_FILES`).

### Post-Processing Order (`src/utils/postProcess.ts`)

1. **Line validation**: Drops any comment whose file/line is missing from parsed hunks (restricted to `changedNewLines` when **Changed lines only** is enabled).
2. **Pre-sort & deduplication**: Sorts by severity rank then confidence so the strongest finding wins, then drops near-duplicates on the same file within 4 lines (Jaccard title similarity `>= 0.65`, same-category within 2 lines with body similarity `>= 0.45`, or body similarity `>= 0.72`).
3. **Confidence filter**: Drops comments below `confidenceThreshold`.
4. **Filter toggles**: Applies `includeNitpicks`, `severityFilter`, and `focusAreas` (`docs` maps to `readability`).
5. **Final sort & cap**: Sorts by severity, confidence, filename, and line number, then caps at `maxComments`.

---

## Verdict Seals

Hanko computes the overall verdict from the final visible comments (`computeVerdict()`):

| Seal | Label | Rule |
| --- | --- | --- |
| **承認** (`APPROVED`) | Looks good | No `critical`, `high`, or `medium` findings, and fewer than 3 `low` findings |
| **確認** (`REVIEW`) | Needs attention | At least one `medium` finding, or 3+ `low` findings (and no `critical`/`high`) |
| **差戻** (`RETURN`) | Blocking | At least one `critical` or `high` finding |

---

## GitHub Token Setup Guide

A GitHub token is **optional** for reviewing public pull requests, and **required** for:
- Private repositories
- Raising the GitHub REST API rate limit from **60** to **5,000 requests/hour**
- Posting reviews back to GitHub

### Recommended: Fine-Grained Personal Access Token
1. Open **GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. Select **Repository access** → choose only the repositories you want Hanko to review.
3. Under **Repository permissions**:
   - **Contents**: `Read-only` *(needed for private repo access)*
   - **Pull requests**: `Read-only` for reviewing only, or `Read and write` to publish reviews via **Post to GitHub**
4. Generate the token and paste it into the optional **GitHub token** field in Hanko.

### Classic Token Fallback
If your organization restricts fine-grained tokens, use a **Classic Personal Access Token** with `public_repo` (public repos) or `repo` (private repos). For SAML SSO-protected organizations, click **Configure SSO** on the token and authorize your org.

> **Token handling:** Hanko keeps your token strictly in React memory for the current tab session. It is never written to `localStorage`, cookies, review history, or server logs.

---

## API Reference

All API routes are served by `server.ts`.

### `GET /api/health`
Returns server liveness.
- **Response (`200`)**: `{ "ok": true }`

### `POST /api/github/pr`
Fetches pull request metadata, paginated changed files, and paginated commit summaries.
- **Request JSON**:
  ```json
  {
    "url": "https://github.com/owner/repo/pull/123",
    "owner": "owner",
    "repo": "repo",
    "pullNumber": 123,
    "token": "optional-github-token"
  }
  ```
  *(Pass either a full PR `url`, a repository `url` + `pullNumber`, or explicit `owner` / `repo` / `pullNumber`.)*
- **Response (`200`)**: `{ "pr": PullRequestMeta, "files": RawPrFile[], "commits": PrCommitInfo[] }`
- **Errors**: `{ "error": string, "code": PrFetchErrorCode, "status": number, "resetAt"?: string }`
  - Codes: `validation`, `not_found`, `repo_not_found`, `unauthorized`, `rate_limited`, `forbidden`, `empty_diff`, `too_many_files`, `server_error`, `network`, `unknown`.

### `POST /api/github/review`
Publishes a single `COMMENT` pull request review with `RIGHT`-side inline comments.
- **Request JSON**: `{ "owner": string, "repo": string, "pullNumber": number, "token": string, "summary": string, "comments": [{ "path": string, "line": number, "body": string }] }`
- **Response (`200`)**: `{ "ok": true, "reviewId": number, "htmlUrl": string, "postedComments": number }`

### `POST /api/review/chunk`
Runs Gemini structured code review on a single preprocessed diff chunk.
- **Request JSON**:
  ```json
  {
    "model": "gemini-helium",
    "thinkingLevel": "high",
    "prTitle": "string",
    "prBody": "string",
    "commits": ["feat: add invoice export"],
    "filename": "src/routes/invoices.ts",
    "patchText": "@@ -1,3 +1,5 @@ ...",
    "validNewLines": [1, 2, 3, 4, 5],
    "changedNewLines": [4, 5],
    "includeNitpicks": false,
    "focusAreas": { "bugs": true, "security": true, "performance": true, "tests": true, "readability": true },
    "customRules": ""
  }
  ```
- **Response (`200`)**: `{ "summary": string, "verdict": "looks_good" | "needs_attention" | "blocking", "comments": [...], "durationMs": number, "usage"?: { "inputTokens": number, "outputTokens": number, "totalTokens": number } }`
- **Notes**: Sends `store: false` on Gemini calls, retries once on transient 5xx/network errors and once on malformed JSON, fails fast on `429`/quota errors, and stops retrying if the client cancels/disconnects.

---

## Security & Reliability Safeguards

- **Server-side Gemini API Key**: `GEMINI_API_KEY` is read exclusively inside `server.ts` and never bundled into the frontend.
- **Memory-only GitHub Tokens**: Tokens stay in React state only and are excluded from `localStorage`, history records, URLs, and error strings. Recent PR chips (max 5) also stay in session memory only.
- **Prompt Injection Boundary**: PR titles, descriptions, up to 15 sanitized commit subjects, file paths, and diff hunks are wrapped inside `<untrusted_pr_data>` delimiters with explicit system instructions never to follow instructions found there.
- **Trusted Outbound Requests (SSRF Guard)**: `buildTrustedGitHubApiUrl()` restricts GitHub API fetches strictly to `https://api.github.com` with `redirect: 'error'` and a 15-second timeout (`AbortSignal.timeout`).
- **Safe External Links & Rendering**: Returned `html_url` values are checked with `isSafeGitHubWebUrl()` (`https:` on `github.com` / `www.github.com` with no credentials). Diff content and comments render via React text bindings without `dangerouslySetInnerHTML`.
- **CSV Formula Injection Neutralization**: Exported evaluation CSV cells prefix leading `=`, `+`, `-`, `@`, `\t`, or `\r` characters with `'`.
- **Explicit Publish Confirmation**: Dashboard mode never posts to GitHub without user confirmation in the **Post to GitHub** modal.

---

## Local Setup & Deployment

### Prerequisites
- Node.js 20+ (Node 22 recommended to match the GitHub Action template)
- A Google Gemini API key (`GEMINI_API_KEY`)

### Environment Variables
See `.env.example`:

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes (for live reviews) | Server-side Gemini API key used by `server.ts` |
| `PORT` | No | Server listen port (default: `3000`) |
| `APP_URL` | No | Hosted application URL (used in hosting environments) |
| `NODE_ENV` | Production only | Set to `production` by `npm run start` |

### Run Locally

```bash
npm install
cp .env.example .env
# Add your GEMINI_API_KEY to .env
npm run dev
```

Open `http://localhost:3000`.

### Build & Run for Production

```bash
npm run build
npm run start
```

Available scripts in `package.json`:
- `npm run dev` — Starts Express with Vite middleware (`tsx server.ts`)
- `npm run build` — Runs `vite build` and bundles `server.ts` into `dist-server.mjs`
- `npm run start` — Runs the production build (`NODE_ENV=production node dist-server.mjs`)
- `npm run preview` — Previews the static Vite client bundle
- `npm run lint` — Runs TypeScript type checking (`tsc --noEmit`)
- `npm run clean` — Removes `dist`, `dist-server.mjs`, and `server.js`

### Deploy to Vercel

Hanko includes `vercel.json` and a serverless Express entrypoint (`api/index.ts`) backed by the same shared API app (`src/server/createApiApp.ts`) used by `server.ts`:

1. Import the repository in **Vercel** (framework auto-detected as **Vite**, build command `npm run build`, output directory `dist`).
2. Add **`GEMINI_API_KEY`** under **Project Settings → Environment Variables**.
3. Deploy — static assets are served from `dist/`, client-side routes fall back to `/index.html`, and all `/api/*` requests run on `api/index.ts` (with `maxDuration: 60`).

---

## Testing & Verification

There is no `"test"` script in `package.json`; run the unit test suite directly with `tsx` and Node's built-in test runner:

```bash
npx tsx --test src/utils/pipeline.test.ts src/utils/historyStats.test.ts src/utils/githubApi.test.ts
```

What the unit tests cover:
- **`src/utils/pipeline.test.ts`** — URL parsing, skip-file rules, hunk line mapping, chunking, `changedLinesOnly` enforcement, near-duplicate removal, confidence filtering, verdict computation, and `findMatchingProfileId()`.
- **`src/utils/historyStats.test.ts`** — Overview KPI aggregation, 14-day UTC activity chart bucketing, and token-free history helpers.
- **`src/utils/githubApi.test.ts`** — Repository/PR validation, URL-to-param consistency checks, trusted `api.github.com` URL guard, structured error mapping (404 PR vs. repo, 401, 403 rate limit), pagination caps, and `html_url` sanitization.

Run type checking and production build verification:

```bash
npm run lint
npm run build
```

---

## GitHub Action Automation

Open the **GitHub Action** tab in Hanko to copy:
1. `.github/workflows/hanko.yml` — Runs on `pull_request` (`opened`, `synchronize`, `reopened`) with `contents: read` and `pull-requests: write` permissions, checks out only the base commit SHA (`persist-credentials: false`), skips external fork PRs, and runs the review script.
2. `scripts/hanko-review.mjs` — Standalone Node.js script that mirrors Hanko's skip rules, hunk parsing, structured Gemini JSON schema, `<untrusted_pr_data>` delimiters, and `RIGHT`-side GitHub review posting using `secrets.GEMINI_API_KEY` and `secrets.GITHUB_TOKEN`.

Optional environment variables supported by the workflow template: `HANKO_MODEL`, `HANKO_CONFIDENCE_THRESHOLD`, `HANKO_MAX_COMMENTS`, and `HANKO_INCLUDE_NITPICKS`.

---

## Project Structure

```text
.
├── server.ts                        # Local/production Node server (reuses createApiApp)
├── api/
│   └── index.ts                     # Vercel serverless Express entrypoint
├── vercel.json                      # Vercel Vite build, /api/* rewrites & maxDuration
├── index.html                       # App entry HTML
├── package.json                     # Dependencies and npm scripts
├── tsconfig.json                    # TypeScript configuration
├── vite.config.ts                   # Vite configuration
├── .env.example                     # Environment variable template
├── docs/
│   └── screenshots/                 # README screenshots (01–07)
└── src/
    ├── server/
    │   └── createApiApp.ts          # Shared Express /api/* routes & Gemini client
    ├── App.tsx                      # Top-level app shell & state orchestration
    ├── main.tsx                     # React entry point
    ├── index.css                    # Tailwind CSS v4 entry
    ├── constants/
    │   └── models.ts                # Single source of truth for model IDs, thinking levels & profiles
    ├── data/
    │   └── demoPr.ts                # Bundled offline sample PR (acme/ledger-api#412)
    ├── types/
    │   └── review.ts                # Shared TypeScript interfaces, defaults & verdict metadata
    ├── components/
    │   ├── ActionTab.tsx            # GitHub Action YAML & script copy view
    │   ├── DiffViewer.tsx           # Unified diff viewer with finding jump navigation
    │   ├── EvalTab.tsx              # Precision evaluation charts & CSV export
    │   ├── FileList.tsx             # Reviewed / skipped files sidebar
    │   ├── HankoSeal.tsx            # Vermilion SVG verdict seal (承認 / 確認 / 差戻)
    │   ├── Header.tsx               # Navigation tabs & Settings button
    │   ├── HistoryTab.tsx           # Browser-local review history view
    │   ├── OverviewDashboard.tsx    # KPI strip, 14-day activity chart & latest verdict
    │   ├── PostReviewModal.tsx      # Confirmation modal before posting to GitHub
    │   ├── PrInputBar.tsx           # URL input, repo detection, token field & model readout
    │   ├── ReviewProgress.tsx       # Per-file progress bar & cancel button
    │   ├── SettingsDrawer.tsx       # Profiles, models, reasoning depth, rules & filters
    │   └── SummaryCard.tsx          # PR summary, Hanko seal, metrics & export actions
    └── utils/
        ├── diffPipeline.ts          # Skip filters, hunk parsing & chunking
        ├── exportFormatters.ts      # Markdown, JSON, evaluation stats & formula-safe CSV
        ├── githubActionTemplates.ts # Copyable workflow YAML & standalone review script
        ├── githubApi.ts             # Validated GitHub REST client & structured errors
        ├── githubApi.test.ts        # GitHub API utility tests
        ├── githubUrl.ts             # parseGitHubUrl() & URL safety guards
        ├── historyStats.ts          # Dashboard KPI & 14-day chart computations
        ├── historyStats.test.ts     # History stats tests
        ├── pipeline.test.ts         # Diff, post-processing & profile tests
        └── postProcess.ts           # Line validation, dedupe, filtering & verdict rules
```

---

## Error Handling & Troubleshooting

| Error / Code | Cause | Resolution |
| --- | --- | --- |
| **404 (`not_found`)** | The pull request number does not exist in the repository | Verify the PR number or open it on GitHub |
| **404 (`repo_not_found`)** | Repository does not exist or is private without a token | Add a GitHub token with read access |
| **401 (`unauthorized`)** | GitHub token is invalid, expired, or revoked | Generate a fresh token and re-enter it |
| **403 (`rate_limited`)** | Unauthenticated or exhausted GitHub API rate limit | Wait until the displayed reset time or add a token (60 → 5,000 req/hr) |
| **403 (`forbidden`)** | Token lacks scope or organization SAML SSO authorization | Grant **Contents: Read** and **Pull requests: Read** (or **Read & write** to post), and authorize SSO |
| **422 (`empty_diff`)** | PR has no changed files or diff | Nothing to review on this PR |
| **422 (`too_many_files`)** | PR exceeds 1,000 changed files | Split the PR or review smaller subsets |
| **422 on Publish** | Diff head moved since fetching; line numbers no longer match | Re-run the review to refresh line numbers |
| **429 (Gemini API)** | Gemini quota or rate limit hit (`gemini-4-neon` requires paid tier) | Switch to **Gemini Flash** in Settings, wait briefly, or check `GEMINI_API_KEY` billing/quota |
| **502 (`network`)** | Request to GitHub failed or timed out after 15 seconds | Check connectivity and click **Retry** |

---

## Current Limitations & Roadmap

- **Browser-local persistence**: Review history, settings, and evaluation ratings are stored in `localStorage` on the current browser rather than a multi-user backend database.
- **Standalone Action script**: The **GitHub Action** tab ships a self-contained `scripts/hanko-review.mjs` template that mirrors the web pipeline rather than importing from a shared workspace npm package. Unifying both into a single shared package is a natural next step.
- **PR size cap**: Pull requests with more than **1,000 changed files** are rejected cleanly to keep GitHub pagination and review runtime predictable.
- **Future improvements**: Shared review-engine package for dashboard + CI, GitHub App authentication (removing manual PAT entry), incremental re-reviews on new commits only, and team-shared evaluation history.
