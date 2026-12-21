# Hanko

**Every pull request gets its seal.**

Hanko is an AI pull request reviewer built with React, TypeScript, Tailwind CSS, Express, and the `@google/genai` SDK.

## Architecture

1. **GitHub Fetch Proxy (`/api/github/pr` & `/api/github/review`)**
   - Validates `github.com/owner/repo/pull/N` URLs strictly and fetches metadata plus paginated changed files (`per_page=100`) from the GitHub REST API.
   - Optional personal access tokens remain strictly in browser memory and are forwarded per request without logging or persistence.
   - Posting a review is always gated behind an explicit confirmation modal and submits one `COMMENT` review with inline `RIGHT`-side line comments.

2. **Preprocessing Pipeline (`src/utils/diffPipeline.ts`)**
   - Skips lockfiles, minified/bundled assets, generated files, build/vendor directories, images, binaries, source maps, and files without patch data, reporting every skip reason.
   - Parses unified diffs into hunks with accurate old/new line numbers and records valid new-file lines.
   - Chunks large files by hunk within a character/token budget and warns on very large pull requests.

3. **Structured Review Engine (`/api/review/chunk`)**
   - Model IDs live in one constants file (`src/constants/models.ts`): Flash-class (`gemini-helium`) by default, with a Pro-class option (`gemini-4-neon`) in Settings.
   - Wraps all PR titles, descriptions, filenames, and patches inside `<untrusted_pr_data>` delimiters so untrusted instructions are ignored.
   - Uses `@google/genai` Interactions API (`ai.interactions.create`) with strict JSON Schema output (`response_format`), exponential backoff retries for transient failures, and one automatic retry on malformed JSON.

4. **Post-Processing & UI (`src/utils/postProcess.ts`, `src/components/`)**
   - Drops comments whose file/line falls outside parsed hunks, deduplicates near-duplicates, gates by confidence threshold, filters by nitpicks/severity/focus areas, sorts by severity, and caps total comments.
   - Renders all diff content strictly as escaped React text nodes (no `dangerouslySetInnerHTML`).
   - Includes an animated vermilion hanko seal stamp per verdict (`承認` looks good, `確認` needs attention, `差戻` blocking), an Eval tab with live precision and CSV export, and a GitHub Action tab with `.github/workflows/hanko.yml` and a standalone Node script.
