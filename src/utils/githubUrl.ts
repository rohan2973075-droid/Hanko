export type GitHubUrlType =
  | 'repository'
  | 'repository_clone'
  | 'pull_request'
  | 'invalid';

export interface ParsedGitHubUrl {
  owner: string | null;
  repository: string | null;
  pullRequestNumber: number | null;
  urlType: GitHubUrlType;
  normalizedUrl: string | null;
  error: string | null;
}

export interface ParsedPrUrl {
  owner: string;
  repo: string;
  pullNumber: number;
  normalizedUrl: string;
}

const SEGMENT_PATTERN = /^[A-Za-z0-9_.-]+$/;
const ALLOWED_PR_SUBPATHS = new Set([
  '',
  'files',
  'commits',
  'checks',
  'changes',
  'conversation',
]);

export const SAMPLE_PR_OWNER = 'acme';
export const SAMPLE_PR_REPO = 'ledger-api';
export const SAMPLE_PR_NUMBER = 412;

export function isSamplePrUrl(
  parsed: Pick<ParsedPrUrl, 'owner' | 'repo' | 'pullNumber'>,
): boolean {
  return (
    parsed.owner.toLowerCase() === SAMPLE_PR_OWNER &&
    parsed.repo.toLowerCase() === SAMPLE_PR_REPO &&
    parsed.pullNumber === SAMPLE_PR_NUMBER
  );
}

function isValidRepoSegment(value: string): boolean {
  if (!value || value === '.' || value === '..') return false;
  if (value.length > 100) return false;
  return SEGMENT_PATTERN.test(value);
}

/**
 * Validate a positive integer pull request number from user input.
 */
export function parsePullRequestNumber(input: string): {
  pullRequestNumber: number | null;
  error: string | null;
} {
  const trimmed = input.trim().replace(/^#/, '');
  if (!trimmed) {
    return {
      pullRequestNumber: null,
      error: null,
    };
  }
  if (!/^\d+$/.test(trimmed)) {
    return {
      pullRequestNumber: null,
      error: 'Pull Request number must be a positive integer.',
    };
  }
  const num = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(num) || num <= 0) {
    return {
      pullRequestNumber: null,
      error: 'Pull Request number must be a positive integer.',
    };
  }
  return { pullRequestNumber: num, error: null };
}

/**
 * Build a canonical GitHub Pull Request URL from validated segments.
 */
export function buildPrUrl(
  owner: string,
  repository: string,
  pullRequestNumber: number,
): string | null {
  const cleanOwner = owner.trim();
  const cleanRepo = repository.trim().replace(/\.git$/i, '');
  if (
    !isValidRepoSegment(cleanOwner) ||
    !isValidRepoSegment(cleanRepo) ||
    !Number.isSafeInteger(pullRequestNumber) ||
    pullRequestNumber <= 0
  ) {
    return null;
  }
  return `https://github.com/${cleanOwner}/${cleanRepo}/pull/${pullRequestNumber}`;
}

/**
 * Verify that an external URL returned from GitHub is strictly an https://github.com URL.
 */
export function isSafeGitHubWebUrl(candidate: string): boolean {
  if (typeof candidate !== 'string' || !candidate.trim()) return false;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'github.com' || host === 'www.github.com';
  } catch {
    return false;
  }
}

/**
 * Intelligently parse and normalize a GitHub URL.
 * Recognizes:
 * - Repository URL:       https://github.com/owner/repo
 * - Repository clone URL: https://github.com/owner/repo.git
 * - Pull Request URL:     https://github.com/owner/repo/pull/123 (with optional trailing slash,
 *                         /files|/commits|/checks|/changes|/conversation, query params, #fragment)
 * Rejects non-GitHub hosts, credentials, malformed URLs, unsupported paths, and invalid PR numbers.
 */
export function parseGitHubUrl(input: string): ParsedGitHubUrl {
  const invalid = (error: string | null): ParsedGitHubUrl => ({
    owner: null,
    repository: null,
    pullRequestNumber: null,
    urlType: 'invalid',
    normalizedUrl: null,
    error,
  });

  const trimmed = input.trim();
  if (!trimmed) {
    return invalid(null);
  }

  // Reject embedded control characters or whitespace inside URL
  if (/[\s\x00-\x1f\x7f]/.test(trimmed)) {
    return invalid('Invalid URL format. Remove spaces or unexpected characters.');
  }

  // Explicitly reject non-HTTP schemes like git@, ssh://, javascript:, data:, ftp://
  if (/^git@/i.test(trimmed)) {
    return invalid(
      'SSH clone URLs are not supported yet. Use https://github.com/owner/repo or a Pull Request URL.',
    );
  }

  let candidate = trimmed;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) {
    if (
      /^[a-z]+:/i.test(candidate) &&
      !candidate.startsWith('github.com:') &&
      !candidate.startsWith('www.github.com:')
    ) {
      return invalid('Only https://github.com URLs are supported.');
    }
    if (
      candidate.toLowerCase().startsWith('github.com/') ||
      candidate.toLowerCase().startsWith('www.github.com/')
    ) {
      candidate = `https://${candidate}`;
    } else {
      return invalid(
        'Enter a valid GitHub repository or Pull Request URL (e.g. https://github.com/owner/repo/pull/123).',
      );
    }
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return invalid(
      'Invalid URL format. Expected https://github.com/owner/repo or https://github.com/owner/repo/pull/123.',
    );
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return invalid('Only https://github.com URLs are supported.');
  }

  if (url.username || url.password) {
    return invalid('Do not include credentials inside the GitHub URL.');
  }

  if (url.port && url.port !== '443' && url.port !== '80') {
    return invalid('Custom ports are not allowed on GitHub URLs.');
  }

  const host = url.hostname.toLowerCase();
  if (host !== 'github.com' && host !== 'www.github.com') {
    return invalid(
      'Host must be github.com (e.g. https://github.com/owner/repo/pull/123).',
    );
  }

  const parts = url.pathname.split('/').filter(Boolean);
  if (parts.length < 2) {
    return invalid(
      'Incomplete GitHub URL. Provide a repository (github.com/owner/repo) or Pull Request URL.',
    );
  }

  const rawOwner = parts[0];
  const rawRepo = parts[1];
  const isCloneUrl = /\.git$/i.test(rawRepo);
  const repository = isCloneUrl ? rawRepo.slice(0, -4) : rawRepo;

  if (!isValidRepoSegment(rawOwner) || !isValidRepoSegment(repository)) {
    return invalid('Repository owner or name contains invalid characters.');
  }

  // Repository or clone URL: github.com/{owner}/{repo}[.git][/]
  if (parts.length === 2) {
    return {
      owner: rawOwner,
      repository,
      pullRequestNumber: null,
      urlType: isCloneUrl ? 'repository_clone' : 'repository',
      normalizedUrl: `https://github.com/${rawOwner}/${repository}`,
      error: null,
    };
  }

  // Reject .git suffix when followed by extra paths
  if (isCloneUrl) {
    return invalid(
      'Unexpected path after .git repository URL. Enter https://github.com/owner/repo.git or a Pull Request URL.',
    );
  }

  // Pull Request URL: github.com/{owner}/{repo}/pull/{number}[/subpath]
  if (parts[2].toLowerCase() === 'pull') {
    if (parts.length < 4) {
      return invalid('Missing Pull Request number (e.g. github.com/owner/repo/pull/123).');
    }

    const pullSegment = parts[3];
    const parsedNum = parsePullRequestNumber(pullSegment);
    if (!parsedNum.pullRequestNumber || !/^\d+$/.test(pullSegment)) {
      return invalid('Pull request number must be a positive integer.');
    }

    const subpath = (parts[4] ?? '').toLowerCase();
    if (parts.length > 5 || (parts.length === 5 && !ALLOWED_PR_SUBPATHS.has(subpath))) {
      return invalid(
        'Unsupported pull request path. Use github.com/owner/repo/pull/123 (optionally /files or /commits).',
      );
    }

    return {
      owner: rawOwner,
      repository,
      pullRequestNumber: parsedNum.pullRequestNumber,
      urlType: 'pull_request',
      normalizedUrl: `https://github.com/${rawOwner}/${repository}/pull/${parsedNum.pullRequestNumber}`,
      error: null,
    };
  }

  return invalid(
    'Unsupported GitHub path. Enter a repository URL (github.com/owner/repo) or a Pull Request URL (github.com/owner/repo/pull/123).',
  );
}

/**
 * Strictly parse and normalize a GitHub pull request URL.
 * Retained for backward compatibility; delegates to parseGitHubUrl().
 */
export function parseGitHubPrUrl(input: string): {
  parsed: ParsedPrUrl | null;
  error: string | null;
} {
  const result = parseGitHubUrl(input);
  if (
    result.urlType === 'pull_request' &&
    result.owner &&
    result.repository &&
    result.pullRequestNumber !== null &&
    result.normalizedUrl
  ) {
    return {
      parsed: {
        owner: result.owner,
        repo: result.repository,
        pullNumber: result.pullRequestNumber,
        normalizedUrl: result.normalizedUrl,
      },
      error: null,
    };
  }
  if (
    (result.urlType === 'repository' || result.urlType === 'repository_clone') &&
    result.owner &&
    result.repository
  ) {
    return {
      parsed: null,
      error:
        'GitHub repository detected. Enter a Pull Request number or provide a complete Pull Request URL to start the review.',
    };
  }
  return {
    parsed: null,
    error: result.error,
  };
}
