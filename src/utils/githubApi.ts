import type {
  PrCommitInfo,
  PrFetchErrorCode,
  PullRequestMeta,
  RawPrFile,
} from '../types/review.ts';
import { isSafeGitHubWebUrl, parseGitHubUrl } from './githubUrl.ts';

export const GITHUB_API_BASE = 'https://api.github.com';
export const DEFAULT_GITHUB_TIMEOUT_MS = 15_000;
export const MAX_FILE_PAGES = 10; // up to 1,000 changed files per PR
export const MAX_COMMIT_PAGES = 5; // up to 500 commits per PR
export const MAX_CHANGED_FILES = 1_000;

const SAFE_SEGMENT = /^[A-Za-z0-9_.-]+$/;

export interface ValidatedPrTarget {
  owner: string;
  repo: string;
  pullNumber: number;
}

export interface GitHubApiErrorResult {
  ok: false;
  httpStatus: number;
  code: PrFetchErrorCode;
  message: string;
  resetAt?: string;
}

export interface GitHubApiSuccessResult {
  ok: true;
  pr: PullRequestMeta;
  files: RawPrFile[];
  commits: PrCommitInfo[];
}

export type GitHubApiResult = GitHubApiSuccessResult | GitHubApiErrorResult;

export function validateRepoParams(
  owner: unknown,
  repo: unknown,
  pullNumber: unknown,
): ValidatedPrTarget | null {
  if (typeof owner !== 'string' || typeof repo !== 'string') return null;
  const cleanOwner = owner.trim();
  const cleanRepo = repo.trim().replace(/\.git$/i, '');
  const num =
    typeof pullNumber === 'number'
      ? pullNumber
      : typeof pullNumber === 'string' && /^\d+$/.test(pullNumber.trim())
        ? Number.parseInt(pullNumber.trim(), 10)
        : Number.NaN;

  if (
    cleanOwner.length === 0 ||
    cleanRepo.length === 0 ||
    cleanOwner.length > 100 ||
    cleanRepo.length > 100 ||
    !SAFE_SEGMENT.test(cleanOwner) ||
    !SAFE_SEGMENT.test(cleanRepo) ||
    cleanOwner === '.' ||
    cleanOwner === '..' ||
    cleanRepo === '.' ||
    cleanRepo === '..' ||
    !Number.isSafeInteger(num) ||
    num <= 0
  ) {
    return null;
  }

  return { owner: cleanOwner, repo: cleanRepo, pullNumber: num };
}

/**
 * Validate optional client-provided URL alongside structured owner/repo/pullNumber.
 */
export function validatePrRequestBody(body: Record<string, unknown>): {
  target: ValidatedPrTarget | null;
  error: string | null;
} {
  if (typeof body.url === 'string' && body.url.trim().length > 0) {
    const parsedUrl = parseGitHubUrl(body.url);
    if (parsedUrl.urlType === 'invalid' || !parsedUrl.owner || !parsedUrl.repository) {
      return {
        target: null,
        error: parsedUrl.error ?? 'Invalid GitHub URL.',
      };
    }
    if (parsedUrl.urlType === 'pull_request' && parsedUrl.pullRequestNumber !== null) {
      const target = validateRepoParams(
        parsedUrl.owner,
        parsedUrl.repository,
        parsedUrl.pullRequestNumber,
      );
      if (!target) {
        return {
          target: null,
          error: 'Invalid repository owner, name, or pull request number.',
        };
      }
      // If caller also passed explicit params, ensure they match the parsed URL.
      if (
        body.owner !== undefined &&
        String(body.owner).trim().toLowerCase() !== target.owner.toLowerCase()
      ) {
        return { target: null, error: 'Repository owner does not match the provided URL.' };
      }
      if (
        body.repo !== undefined &&
        String(body.repo).trim().replace(/\.git$/i, '').toLowerCase() !==
          target.repo.toLowerCase()
      ) {
        return { target: null, error: 'Repository name does not match the provided URL.' };
      }
      if (
        body.pullNumber !== undefined &&
        Number(body.pullNumber) !== target.pullNumber
      ) {
        return { target: null, error: 'Pull request number does not match the provided URL.' };
      }
      return { target, error: null };
    }
    // Repository or .git clone URL requires a valid pullNumber
    const target = validateRepoParams(
      parsedUrl.owner,
      parsedUrl.repository,
      body.pullNumber,
    );
    if (!target) {
      return {
        target: null,
        error: 'A valid positive Pull Request number is required for repository URLs.',
      };
    }
    return { target, error: null };
  }

  const target = validateRepoParams(body.owner, body.repo, body.pullNumber);
  if (!target) {
    return {
      target: null,
      error: 'Invalid repository owner, name, or pull request number.',
    };
  }
  return { target, error: null };
}

/**
 * Strictly construct and verify a trusted GitHub REST API URL to prevent SSRF.
 */
export function buildTrustedGitHubApiUrl(pathnameAndSearch: string): string {
  const url = new URL(pathnameAndSearch, GITHUB_API_BASE);
  if (url.origin !== GITHUB_API_BASE || url.protocol !== 'https:') {
    throw new Error('Untrusted outbound API destination blocked.');
  }
  return url.toString();
}

export function buildGitHubHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'hanko-pr-reviewer',
  };
  if (token && token.trim().length > 0) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }
  return headers;
}

export function buildStructuredGitHubError(
  status: number,
  headers: Headers,
  hasToken: boolean,
  context: 'fetch' | 'post',
): { code: PrFetchErrorCode; message: string; resetAt?: string } {
  const remaining = headers.get('x-ratelimit-remaining');
  const resetHeader = headers.get('x-ratelimit-reset');
  let resetAt: string | undefined;
  let resetNote = '';

  if (resetHeader) {
    const resetSec = Number.parseInt(resetHeader, 10);
    if (Number.isFinite(resetSec) && resetSec > 0) {
      const resetDate = new Date(resetSec * 1000);
      resetAt = resetDate.toISOString();
      const mins = Math.max(1, Math.ceil((resetDate.getTime() - Date.now()) / 60_000));
      const hhmm = resetDate.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'short',
      });
      resetNote = ` Resets at ${hhmm} (~${mins} min).`;
    }
  }

  if (status === 404) {
    return {
      code: 'not_found',
      message:
        "GitHub returned 404. The PR doesn't exist, the repo is private, or your token has no access to it.",
    };
  }
  if (status === 401) {
    return {
      code: 'unauthorized',
      message: 'Token rejected. Check it and try again.',
    };
  }
  if (status === 403 && remaining === '0') {
    return {
      code: 'rate_limited',
      resetAt,
      message: `GitHub API rate limit reached (403).${resetNote}${
        hasToken
          ? ''
          : ' Add a GitHub token to raise your limit from 60 to 5,000 requests/hour.'
      }`,
    };
  }
  if (status === 429) {
    return {
      code: 'rate_limited',
      resetAt,
      message: `GitHub API rate limit exceeded (429).${resetNote}${
        hasToken ? '' : ' Add a GitHub token to increase your quota.'
      }`,
    };
  }
  if (status === 403) {
    return {
      code: 'forbidden',
      message:
        context === 'post'
          ? 'Permission denied (403) when posting review. Ensure your token includes Pull requests: Read & write (or classic repo) scope.'
          : hasToken
            ? 'Access forbidden (403). Ensure your token grants Contents: Read and Pull requests: Read access (and SSO authorization if required by the organization).'
            : 'Access forbidden (403). This may be a private repository, SSO-protected org, or secondary rate limit. Add a GitHub token with repository read access.',
    };
  }
  if (status === 422 && context === 'post') {
    return {
      code: 'validation',
      message:
        'GitHub rejected the review payload (422). One or more inline line numbers may no longer match the current PR diff head.',
    };
  }
  if (status >= 500) {
    return {
      code: 'server_error',
      message: `GitHub API server error (${status}). Please try again in a moment.`,
    };
  }
  return {
    code: 'unknown',
    message: `GitHub API returned status ${status}.`,
  };
}

function createTimeoutSignal(timeoutMs: number): AbortSignal {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(timeoutMs);
  }
  const controller = new AbortController();
  setTimeout(() => controller.abort(), timeoutMs);
  return controller.signal;
}

function safeHtmlUrl(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && isSafeGitHubWebUrl(raw)) {
    return raw;
  }
  return fallback;
}

function derivePrState(prData: Record<string, unknown>): 'open' | 'closed' | 'merged' {
  if (prData.merged === true || (typeof prData.merged_at === 'string' && prData.merged_at.length > 0)) {
    return 'merged';
  }
  return prData.state === 'closed' ? 'closed' : 'open';
}

function normalizeHttpStatus(status: number): number {
  if (status === 404 || status === 401 || status === 429 || status === 403 || status === 422) {
    return status;
  }
  if (status >= 500) return 502;
  return 400;
}

/**
 * Fetch pull request metadata, paginated changed files, and paginated commits
 * from the GitHub REST API with strict validation, SSRF protection, and timeouts.
 */
export async function fetchGitHubPrDetails(
  target: ValidatedPrTarget,
  token?: string,
  options?: {
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
  },
): Promise<GitHubApiResult> {
  const fetchFn = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_GITHUB_TIMEOUT_MS;
  const hasToken = Boolean(token && token.trim().length > 0);
  const headers = buildGitHubHeaders(token);
  const encodedOwner = encodeURIComponent(target.owner);
  const encodedRepo = encodeURIComponent(target.repo);
  const canonicalPrUrl = `https://github.com/${target.owner}/${target.repo}/pull/${target.pullNumber}`;

  const safeFetch = (pathnameAndSearch: string) => {
    const apiUrl = buildTrustedGitHubApiUrl(pathnameAndSearch);
    return fetchFn(apiUrl, {
      headers,
      redirect: 'error',
      signal: createTimeoutSignal(timeoutMs),
    });
  };

  try {
    const prRes = await safeFetch(
      `/repos/${encodedOwner}/${encodedRepo}/pulls/${target.pullNumber}`,
    );

    if (!prRes.ok) {
      if (prRes.status === 404) {
        // Distinguish repository-not-found / private repo from missing PR number.
        try {
          const repoRes = await safeFetch(`/repos/${encodedOwner}/${encodedRepo}`);
          if (repoRes.ok) {
            return {
              ok: false,
              httpStatus: 404,
              code: 'not_found',
              message: `Pull request #${target.pullNumber} was not found in ${target.owner}/${target.repo}.`,
            };
          }
          if (repoRes.status === 401) {
            return {
              ok: false,
              httpStatus: 401,
              code: 'unauthorized',
              message: 'Token rejected. Check it and try again.',
            };
          }
          if (repoRes.status === 403) {
            const structured = buildStructuredGitHubError(
              repoRes.status,
              repoRes.headers,
              hasToken,
              'fetch',
            );
            return {
              ok: false,
              httpStatus: structured.code === 'rate_limited' ? 429 : 403,
              code: structured.code,
              message: structured.message,
              ...(structured.resetAt ? { resetAt: structured.resetAt } : {}),
            };
          }
          if (repoRes.status === 404 && !hasToken) {
            return {
              ok: false,
              httpStatus: 404,
              code: 'repo_not_found',
              message: `Repository ${target.owner}/${target.repo} was not found or is private. Add a GitHub token if this is a private repository.`,
            };
          }
        } catch {
          // Fall through to standard 404 response if repo check fails
        }
      }

      const structured = buildStructuredGitHubError(
        prRes.status,
        prRes.headers,
        hasToken,
        'fetch',
      );
      return {
        ok: false,
        httpStatus: normalizeHttpStatus(prRes.status),
        code: structured.code,
        message: structured.message,
        ...(structured.resetAt ? { resetAt: structured.resetAt } : {}),
      };
    }

    const prData = (await prRes.json()) as Record<string, unknown>;
    if (!prData || typeof prData !== 'object') {
      return {
        ok: false,
        httpStatus: 502,
        code: 'server_error',
        message: 'GitHub API returned an unexpected pull request payload.',
      };
    }

    const reportedChangedFiles = Number(prData.changed_files ?? 0);
    if (Number.isFinite(reportedChangedFiles) && reportedChangedFiles > MAX_CHANGED_FILES) {
      return {
        ok: false,
        httpStatus: 422,
        code: 'too_many_files',
        message: `Pull request has ${reportedChangedFiles} changed files, which exceeds Hanko's limit of ${MAX_CHANGED_FILES} files per review.`,
      };
    }

    // Fetch changed files (paginated)
    const files: RawPrFile[] = [];
    for (let page = 1; page <= MAX_FILE_PAGES; page++) {
      const filesRes = await safeFetch(
        `/repos/${encodedOwner}/${encodedRepo}/pulls/${target.pullNumber}/files?per_page=100&page=${page}`,
      );

      if (!filesRes.ok) {
        const structured = buildStructuredGitHubError(
          filesRes.status,
          filesRes.headers,
          hasToken,
          'fetch',
        );
        return {
          ok: false,
          httpStatus: normalizeHttpStatus(filesRes.status),
          code: structured.code,
          message: structured.message,
          ...(structured.resetAt ? { resetAt: structured.resetAt } : {}),
        };
      }

      const batch = (await filesRes.json()) as unknown;
      if (!Array.isArray(batch)) {
        return {
          ok: false,
          httpStatus: 502,
          code: 'server_error',
          message: 'GitHub API returned an unexpected files payload.',
        };
      }

      for (const rawFile of batch) {
        if (!rawFile || typeof rawFile !== 'object') continue;
        const f = rawFile as Record<string, unknown>;
        files.push({
          filename: String(f.filename ?? ''),
          status: String(f.status ?? 'modified'),
          additions: Number(f.additions ?? 0),
          deletions: Number(f.deletions ?? 0),
          changes: Number(f.changes ?? 0),
          ...(typeof f.patch === 'string' ? { patch: f.patch } : {}),
        });
      }

      if (batch.length < 100) {
        break;
      }

      if (page === MAX_FILE_PAGES && batch.length === 100) {
        return {
          ok: false,
          httpStatus: 422,
          code: 'too_many_files',
          message: `Pull request exceeds Hanko's limit of ${MAX_CHANGED_FILES} changed files per review.`,
        };
      }
    }

    if (files.length === 0) {
      return {
        ok: false,
        httpStatus: 422,
        code: 'empty_diff',
        message: 'This pull request has no changed files or diff to review.',
      };
    }

    // Fetch commits (paginated, non-fatal if rate-limited or empty)
    const commits: PrCommitInfo[] = [];
    for (let page = 1; page <= MAX_COMMIT_PAGES; page++) {
      try {
        const commitsRes = await safeFetch(
          `/repos/${encodedOwner}/${encodedRepo}/pulls/${target.pullNumber}/commits?per_page=100&page=${page}`,
        );
        if (!commitsRes.ok) {
          break;
        }
        const batch = (await commitsRes.json()) as unknown;
        if (!Array.isArray(batch)) {
          break;
        }
        for (const rawCommit of batch) {
          if (!rawCommit || typeof rawCommit !== 'object') continue;
          const c = rawCommit as Record<string, unknown>;
          const commitObj = (c.commit ?? {}) as Record<string, unknown>;
          const commitAuthorObj = (commitObj.author ?? {}) as Record<string, unknown>;
          const ghAuthorObj = (c.author ?? {}) as Record<string, unknown>;
          commits.push({
            sha: String(c.sha ?? '').slice(0, 12),
            message: String(commitObj.message ?? '').split('\n')[0].slice(0, 200),
            author: String(ghAuthorObj.login ?? commitAuthorObj.name ?? 'unknown'),
            date: String(commitAuthorObj.date ?? ''),
            url: safeHtmlUrl(c.html_url, canonicalPrUrl),
          });
        }
        if (batch.length < 100) {
          break;
        }
      } catch {
        break;
      }
    }

    const userObj = (prData.user ?? {}) as Record<string, unknown>;
    const baseObj = (prData.base ?? {}) as Record<string, unknown>;
    const headObj = (prData.head ?? {}) as Record<string, unknown>;
    const commitsCount =
      commits.length > 0 ? commits.length : Number(prData.commits ?? 0) || 0;

    return {
      ok: true,
      pr: {
        owner: target.owner,
        repo: target.repo,
        pullNumber: target.pullNumber,
        title: String(prData.title ?? ''),
        body: String(prData.body ?? ''),
        author: String(userObj.login ?? 'unknown'),
        baseBranch: String(baseObj.ref ?? 'main'),
        headBranch: String(headObj.ref ?? 'feature'),
        htmlUrl: safeHtmlUrl(prData.html_url, canonicalPrUrl),
        additions: Number(prData.additions ?? 0),
        deletions: Number(prData.deletions ?? 0),
        changedFiles: Number(prData.changed_files ?? files.length),
        state: derivePrState(prData),
        commitsCount,
      },
      files,
      commits,
    };
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    return {
      ok: false,
      httpStatus: 502,
      code: 'network',
      message: isTimeout
        ? 'Request to GitHub timed out. Please try again.'
        : "Couldn't reach GitHub",
    };
  }
}
