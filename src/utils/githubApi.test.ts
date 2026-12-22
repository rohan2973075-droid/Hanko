import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPrUrl,
  isSafeGitHubWebUrl,
  isSamplePrUrl,
  parseGitHubUrl,
  parsePullRequestNumber,
} from './githubUrl';
import {
  buildTrustedGitHubApiUrl,
  fetchGitHubPrDetails,
  validatePrRequestBody,
} from './githubApi';

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
  });
}

test('parseGitHubUrl recognizes repository, .git clone, PR URLs, query params, trailing slashes, and rejects invalid inputs', () => {
  // Valid repository URL
  const repo = parseGitHubUrl('https://github.com/reyhanamd/CodePulse');
  assert.deepEqual(repo, {
    owner: 'reyhanamd',
    repository: 'CodePulse',
    pullRequestNumber: null,
    urlType: 'repository',
    normalizedUrl: 'https://github.com/reyhanamd/CodePulse',
    error: null,
  });

  // Valid repository URL with trailing slash
  const repoSlash = parseGitHubUrl('https://github.com/reyhanamd/CodePulse/');
  assert.equal(repoSlash.urlType, 'repository');
  assert.equal(repoSlash.normalizedUrl, 'https://github.com/reyhanamd/CodePulse');

  // Valid .git repository clone URL
  const clone = parseGitHubUrl('https://github.com/reyhanamd/CodePulse.git');
  assert.deepEqual(clone, {
    owner: 'reyhanamd',
    repository: 'CodePulse',
    pullRequestNumber: null,
    urlType: 'repository_clone',
    normalizedUrl: 'https://github.com/reyhanamd/CodePulse',
    error: null,
  });

  // Valid PR URL
  const pr = parseGitHubUrl('https://github.com/octocat/Hello-World/pull/1');
  assert.deepEqual(pr, {
    owner: 'octocat',
    repository: 'Hello-World',
    pullRequestNumber: 1,
    urlType: 'pull_request',
    normalizedUrl: 'https://github.com/octocat/Hello-World/pull/1',
    error: null,
  });

  // PR URL with query parameters
  const prQuery = parseGitHubUrl(
    'https://github.com/owner/repo/pull/123?utm_source=example',
  );
  assert.equal(prQuery.urlType, 'pull_request');
  assert.equal(prQuery.pullRequestNumber, 123);
  assert.equal(prQuery.normalizedUrl, 'https://github.com/owner/repo/pull/123');

  // PR URL with trailing slash
  const prSlash = parseGitHubUrl('https://github.com/owner/repo/pull/123/');
  assert.equal(prSlash.urlType, 'pull_request');
  assert.equal(prSlash.pullRequestNumber, 123);
  assert.equal(prSlash.normalizedUrl, 'https://github.com/owner/repo/pull/123');

  // Invalid GitHub URLs
  for (const bad of [
    'https://github.com/only-owner',
    'https://github.com/owner/repo/issues/12',
    'https://github.com/owner/repo/tree/main',
    'https://github.com/owner/repo/pull/0',
    'https://github.com/owner/repo/pull/-5',
    'https://github.com/owner/repo/pull/abc',
    'https://github.com/owner/repo.git/pull/12',
    'https://user:pass@github.com/owner/repo/pull/12',
    'git@github.com:owner/repo.git',
    'not a url',
  ]) {
    const parsed = parseGitHubUrl(bad);
    assert.equal(parsed.urlType, 'invalid', `Expected invalid for: ${bad}`);
    assert.ok(parsed.error, `Expected error message for: ${bad}`);
  }

  // Non-GitHub URLs
  for (const external of [
    'https://gitlab.com/owner/repo/merge_requests/1',
    'https://example.com/owner/repo/pull/1',
    'https://github.com.evil.com/owner/repo/pull/1',
    'javascript:alert(1)',
  ]) {
    const parsed = parseGitHubUrl(external);
    assert.equal(parsed.urlType, 'invalid', `Expected invalid for: ${external}`);
    assert.ok(parsed.error);
  }

  // PR number & builder helpers
  assert.equal(parsePullRequestNumber('42').pullRequestNumber, 42);
  assert.equal(parsePullRequestNumber('#42').pullRequestNumber, 42);
  assert.equal(parsePullRequestNumber('0').pullRequestNumber, null);
  assert.equal(parsePullRequestNumber('abc').pullRequestNumber, null);
  assert.equal(
    buildPrUrl('reyhanamd', 'CodePulse.git', 7),
    'https://github.com/reyhanamd/CodePulse/pull/7',
  );
  assert.equal(isSafeGitHubWebUrl('https://github.com/octocat/Hello-World/pull/1'), true);
  assert.equal(isSafeGitHubWebUrl('javascript:alert(1)'), false);
  assert.equal(isSafeGitHubWebUrl('http://github.com/octocat/Hello-World/pull/1'), false);
  assert.equal(isSamplePrUrl({ owner: 'acme', repo: 'ledger-api', pullNumber: 412 }), true);
});

test('validatePrRequestBody and buildTrustedGitHubApiUrl enforce backend validation and SSRF guards', () => {
  // Repository URL without PR number fails cleanly
  const missingPr = validatePrRequestBody({
    url: 'https://github.com/reyhanamd/CodePulse.git',
  });
  assert.equal(missingPr.target, null);
  assert.ok(missingPr.error);

  // Repository .git URL + valid PR number succeeds
  const repoWithPr = validatePrRequestBody({
    url: 'https://github.com/reyhanamd/CodePulse.git',
    pullNumber: 15,
  });
  assert.deepEqual(repoWithPr.target, {
    owner: 'reyhanamd',
    repo: 'CodePulse',
    pullNumber: 15,
  });

  // Mismatched URL vs explicit params rejected
  const mismatch = validatePrRequestBody({
    url: 'https://github.com/owner/repo/pull/10',
    owner: 'other',
    repo: 'repo',
    pullNumber: 10,
  });
  assert.equal(mismatch.target, null);

  // Non-GitHub host rejected
  const evil = validatePrRequestBody({
    url: 'http://169.254.169.254/latest/meta-data/',
  });
  assert.equal(evil.target, null);

  // SSRF URL builder guard
  assert.equal(
    buildTrustedGitHubApiUrl('/repos/octocat/Hello-World/pulls/1'),
    'https://api.github.com/repos/octocat/Hello-World/pulls/1',
  );
  assert.throws(() => buildTrustedGitHubApiUrl('//evil.example.com/steal'));
  assert.throws(() => buildTrustedGitHubApiUrl('http://127.0.0.1:8080/internal'));
});

test('fetchGitHubPrDetails fetches public repo without token with paginated files and commits and sanitizes html_url', async () => {
  const seenUrls: string[] = [];
  const seenAuthHeaders: Array<string | undefined> = [];

  const makeCommit = (i: number) => {
    const sha = `abc123def456${String(i).padStart(4, '0')}`;
    return {
      sha,
      html_url: `https://github.com/octocat/Hello-World/commit/${sha}`,
      author: { login: 'octocat' },
      commit: {
        message: 'feat: add metrics\n\ndetails',
        author: { name: 'Octo', date: '2026-01-01T00:00:00Z' },
      },
    };
  };

  const mockFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    seenUrls.push(url);
    const headers = init?.headers as Record<string, string> | undefined;
    seenAuthHeaders.push(headers?.Authorization);

    if (url.endsWith('/pulls/1')) {
      return jsonResponse({
        title: 'Add metrics endpoint',
        body: 'Implements /metrics',
        user: { login: 'octocat' },
        base: { ref: 'main' },
        head: { ref: 'feat/metrics' },
        html_url: 'javascript:alert(1)', // must be sanitized!
        additions: 120,
        deletions: 5,
        changed_files: 101,
        state: 'closed',
        merged: true,
        commits: 101,
      });
    }
    if (url.includes('/files?per_page=100&page=1')) {
      return jsonResponse(
        Array.from({ length: 100 }, (_, i) => ({
          filename: `src/f${i}.ts`,
          status: 'modified',
          additions: 1,
          deletions: 0,
          changes: 1,
          patch: '@@ -1 +1 @@\n+export const x = 1;',
        })),
      );
    }
    if (url.includes('/files?per_page=100&page=2')) {
      return jsonResponse([
        {
          filename: 'src/f100.ts',
          status: 'added',
          additions: 20,
          deletions: 0,
          changes: 20,
          patch: '@@ -0,0 +1 @@\n+export const y = 2;',
        },
      ]);
    }
    if (url.includes('/commits?per_page=100&page=1')) {
      return jsonResponse(Array.from({ length: 100 }, (_, i) => makeCommit(i)));
    }
    if (url.includes('/commits?per_page=100&page=2')) {
      return jsonResponse([makeCommit(100)]);
    }
    return jsonResponse({}, 404);
  };

  const result = await fetchGitHubPrDetails(
    { owner: 'octocat', repo: 'Hello-World', pullNumber: 1 },
    undefined,
    { fetchImpl: mockFetch },
  );

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.files.length, 101);
  assert.equal(result.commits.length, 101);
  assert.equal(result.commits[0].message, 'feat: add metrics');
  assert.equal(result.pr.state, 'merged');
  assert.equal(result.pr.commitsCount, 101);
  assert.equal(result.pr.htmlUrl, 'https://github.com/octocat/Hello-World/pull/1');
  assert.ok(seenAuthHeaders.every((h) => h === undefined));
  assert.ok(seenUrls.some((u) => u.includes('/files?per_page=100&page=2')));
  assert.ok(seenUrls.some((u) => u.includes('/commits?per_page=100&page=2')));
});

test('fetchGitHubPrDetails handles private repo auth, invalid token, forbidden, rate limit, 404 distinction, empty diff, too many files, 5xx, and network errors', async () => {
  // Private repo with valid token
  const privAuthHeaders: Array<string | undefined> = [];
  const privOk = await fetchGitHubPrDetails(
    { owner: 'corp', repo: 'private-app', pullNumber: 7 },
    'fake_test_token_value',
    {
      fetchImpl: async (input, init) => {
        privAuthHeaders.push((init?.headers as Record<string, string> | undefined)?.Authorization);
        const url = String(input);
        if (url.endsWith('/pulls/7')) {
          return jsonResponse({
            title: 'Private fix',
            body: '',
            user: { login: 'dev' },
            base: { ref: 'main' },
            head: { ref: 'fix' },
            additions: 1,
            deletions: 1,
            changed_files: 1,
            state: 'open',
          });
        }
        if (url.includes('/files')) {
          return jsonResponse([
            { filename: 'a.ts', status: 'modified', additions: 1, deletions: 1, changes: 2, patch: '@@ -1 +1 @@\n-a\n+b' },
          ]);
        }
        return jsonResponse([]);
      },
    },
  );
  assert.equal(privOk.ok, true);
  // Asserted outside the mock, so a failure isn't swallowed as a "network" error
  assert.ok(privAuthHeaders.length > 0);
  assert.ok(privAuthHeaders.every((h) => h === 'Bearer fake_test_token_value'));

  // Invalid token (401) — never leaks token anywhere in the result
  const secretToken = 'ghp_sensitive_value_never_leak';
  const unauth = await fetchGitHubPrDetails(
    { owner: 'corp', repo: 'private-app', pullNumber: 7 },
    secretToken,
    { fetchImpl: async () => jsonResponse({ message: 'Bad credentials' }, 401) },
  );
  assert.equal(unauth.ok, false);
  assert.equal(JSON.stringify(unauth).includes(secretToken), false);
  if (!unauth.ok) {
    assert.equal(unauth.code, 'unauthorized');
    assert.equal(unauth.message, 'Token rejected. Check it and try again.');
  }

  // Insufficient permissions (403 non-rate-limit)
  const forbidden = await fetchGitHubPrDetails(
    { owner: 'corp', repo: 'private-app', pullNumber: 7 },
    secretToken,
    {
      fetchImpl: async () =>
        jsonResponse({ message: 'Resource not accessible' }, 403, {
          'x-ratelimit-remaining': '4990',
        }),
    },
  );
  assert.equal(forbidden.ok, false);
  if (!forbidden.ok) {
    assert.equal(forbidden.code, 'forbidden');
    assert.ok(forbidden.message.includes('Contents: Read'));
  }

  // Rate limit (403 with remaining 0)
  const futureReset = String(Math.floor(Date.now() / 1000) + 900);
  const limited = await fetchGitHubPrDetails(
    { owner: 'octocat', repo: 'Hello-World', pullNumber: 1 },
    undefined,
    {
      fetchImpl: async () =>
        jsonResponse({ message: 'API rate limit exceeded' }, 403, {
          'x-ratelimit-remaining': '0',
          'x-ratelimit-reset': futureReset,
        }),
    },
  );
  assert.equal(limited.ok, false);
  if (!limited.ok) {
    assert.equal(limited.code, 'rate_limited');
    assert.ok(limited.resetAt);
    assert.ok(limited.message.includes('rate limit'));
  }

  // Non-existent PR in existing public repo
  const missingPr = await fetchGitHubPrDetails(
    { owner: 'octocat', repo: 'Hello-World', pullNumber: 999999 },
    undefined,
    {
      fetchImpl: async (input) =>
        String(input).includes('/pulls/')
          ? jsonResponse({}, 404)
          : jsonResponse({ full_name: 'octocat/Hello-World' }, 200),
    },
  );
  assert.equal(missingPr.ok, false);
  if (!missingPr.ok) {
    assert.equal(missingPr.code, 'not_found');
    assert.ok(missingPr.message.includes('#999999'));
  }

  // Non-existent or private repo without token
  const missingRepo = await fetchGitHubPrDetails(
    { owner: 'private-org', repo: 'secret-repo', pullNumber: 1 },
    undefined,
    { fetchImpl: async () => jsonResponse({}, 404) },
  );
  assert.equal(missingRepo.ok, false);
  if (!missingRepo.ok) {
    assert.equal(missingRepo.code, 'repo_not_found');
    assert.ok(missingRepo.message.toLowerCase().includes('private'));
  }

  // Empty diff
  const emptyDiff = await fetchGitHubPrDetails(
    { owner: 'octocat', repo: 'Hello-World', pullNumber: 1 },
    undefined,
    {
      fetchImpl: async (input) => {
        const url = String(input);
        return url.includes('/files') || url.includes('/commits')
          ? jsonResponse([])
          : jsonResponse({ title: 'Empty', changed_files: 0, state: 'open' });
      },
    },
  );
  assert.equal(emptyDiff.ok, false);
  if (!emptyDiff.ok) {
    assert.equal(emptyDiff.code, 'empty_diff');
  }

  // Too many changed files
  const tooMany = await fetchGitHubPrDetails(
    { owner: 'octocat', repo: 'Hello-World', pullNumber: 1 },
    undefined,
    {
      fetchImpl: async () => jsonResponse({ title: 'Huge', changed_files: 1500, state: 'open' }),
    },
  );
  assert.equal(tooMany.ok, false);
  if (!tooMany.ok) {
    assert.equal(tooMany.code, 'too_many_files');
  }

  // GitHub API 5xx server failure
  const serverErr = await fetchGitHubPrDetails(
    { owner: 'octocat', repo: 'Hello-World', pullNumber: 1 },
    undefined,
    { fetchImpl: async () => jsonResponse({}, 503) },
  );
  assert.equal(serverErr.ok, false);
  if (!serverErr.ok) {
    assert.equal(serverErr.code, 'server_error');
  }

  // Network connectivity failure
  const netErr = await fetchGitHubPrDetails(
    { owner: 'octocat', repo: 'Hello-World', pullNumber: 1 },
    undefined,
    {
      fetchImpl: async () => {
        throw new TypeError('fetch failed');
      },
    },
  );
  assert.equal(netErr.ok, false);
  if (!netErr.ok) {
    assert.equal(netErr.code, 'network');
    assert.equal(netErr.message, "Couldn't reach GitHub");
  }

  // Timeout failure
  const timeoutErr = await fetchGitHubPrDetails(
    { owner: 'octocat', repo: 'Hello-World', pullNumber: 1 },
    undefined,
    {
      fetchImpl: async () => {
        const err = new Error('The operation timed out');
        err.name = 'TimeoutError';
        throw err;
      },
    },
  );
  assert.equal(timeoutErr.ok, false);
  if (!timeoutErr.ok) {
    assert.equal(timeoutErr.code, 'network');
    assert.ok(timeoutErr.message.toLowerCase().includes('timed out'));
  }
});
