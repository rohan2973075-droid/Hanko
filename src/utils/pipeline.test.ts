import test from 'node:test';
import assert from 'node:assert/strict';
import { isSamplePrUrl, parseGitHubPrUrl } from './githubUrl';
import {
  chunkParsedFile,
  parseUnifiedPatch,
  preprocessPrFiles,
  shouldSkipFile,
} from './diffPipeline';
import { postProcessComments } from './postProcess';
import { computeEvalStats, formatEvalAsCsv } from './exportFormatters';
import { DEFAULT_SETTINGS } from '../types/review';
import { DEMO_RAW_COMMENTS, DEMO_RAW_FILES } from '../data/demoPr';
import { REVIEW_PROFILES, findMatchingProfileId } from '../constants/models';

test('parseGitHubPrUrl parses valid PR URLs, normalizes subpaths/queries/fragments, detects sample PR, and rejects invalid ones', () => {
  const empty = parseGitHubPrUrl('   ');
  assert.equal(empty.parsed, null);
  assert.equal(empty.error, null);

  const valid = parseGitHubPrUrl('https://github.com/acme/ledger-api/pull/412');
  assert.equal(valid.error, null);
  assert.deepEqual(valid.parsed, {
    owner: 'acme',
    repo: 'ledger-api',
    pullNumber: 412,
    normalizedUrl: 'https://github.com/acme/ledger-api/pull/412',
  });
  assert.equal(isSamplePrUrl(valid.parsed!), true);

  const withQueryAndFrag = parseGitHubPrUrl(
    'github.com/octocat/hello-world/pull/99/files?diff=unified#diff-abc',
  );
  assert.equal(withQueryAndFrag.error, null);
  assert.deepEqual(withQueryAndFrag.parsed, {
    owner: 'octocat',
    repo: 'hello-world',
    pullNumber: 99,
    normalizedUrl: 'https://github.com/octocat/hello-world/pull/99',
  });
  assert.equal(isSamplePrUrl(withQueryAndFrag.parsed!), false);

  const withCommits = parseGitHubPrUrl('https://github.com/octocat/hello-world/pull/42/commits');
  assert.equal(withCommits.error, null);
  assert.equal(withCommits.parsed?.pullNumber, 42);
  assert.equal(withCommits.parsed?.normalizedUrl, 'https://github.com/octocat/hello-world/pull/42');

  const badHost = parseGitHubPrUrl('https://evil.example.com/acme/repo/pull/1');
  assert.equal(badHost.parsed, null);
  assert.ok(badHost.error);

  const missingNumber = parseGitHubPrUrl('https://github.com/acme/repo/pull/abc');
  assert.equal(missingNumber.parsed, null);
  assert.ok(missingNumber.error);

  const issueUrl = parseGitHubPrUrl('https://github.com/acme/repo/issues/12');
  assert.equal(issueUrl.parsed, null);
  assert.ok(issueUrl.error);
});

test('shouldSkipFile filters lockfiles, build outputs, images, minified, and empty patches', () => {
  assert.equal(shouldSkipFile({ filename: 'package-lock.json', status: 'modified', patch: '@@ -1 +1 @@\n+a' }).skip, true);
  assert.equal(shouldSkipFile({ filename: 'dist/app.js', status: 'added', patch: '@@ -0,0 +1 @@\n+a' }).skip, true);
  assert.equal(shouldSkipFile({ filename: 'assets/logo.png', status: 'added' }).skip, true);
  assert.equal(shouldSkipFile({ filename: 'src/vendor.min.js', status: 'modified', patch: '@@ -1 +1 @@\n+a' }).skip, true);
  assert.equal(shouldSkipFile({ filename: 'src/routes/invoices.ts', status: 'modified', patch: '@@ -1,2 +1,2 @@\n-a\n+b' }).skip, false);
});

test('parseUnifiedPatch tracks accurate new and old line numbers across hunks', () => {
  const patch = `@@ -10,4 +10,5 @@ function demo() {
   const a = 1;
-  const b = 2;
+  const b = 3;
+  const c = 4;
   return a + b;
 }`;
  const hunks = parseUnifiedPatch(patch);
  assert.equal(hunks.length, 1);
  assert.deepEqual(hunks[0].changedNewLines, [11, 12]);
  assert.deepEqual(hunks[0].validNewLines, [10, 11, 12, 13, 14]);
});

test('chunkParsedFile splits large multi-hunk files within character budget', () => {
  const patch = [
    '@@ -1,2 +1,3 @@',
    ' line1',
    '+' + 'a'.repeat(180),
    ' line2',
    '@@ -20,2 +21,3 @@',
    ' line20',
    '+' + 'b'.repeat(180),
    ' line21',
  ].join('\n');
  const hunks = parseUnifiedPatch(patch);
  const chunks = chunkParsedFile(
    {
      filename: 'src/big.ts',
      status: 'modified',
      additions: 2,
      deletions: 0,
      hunks,
      validNewLines: [1, 2, 3, 21, 22, 23],
      changedNewLines: [2, 22],
    },
    260,
  );
  assert.equal(chunks.length, 2);
  assert.equal(chunks[0].totalChunks, 2);
  assert.equal(chunks[1].chunkIndex, 1);
});

test('postProcessComments validates hunks, dedupes, filters confidence/nits, sorts, and caps', () => {
  const preprocessed = preprocessPrFiles(DEMO_RAW_FILES);
  const duplicateAndInvalid = [
    ...DEMO_RAW_COMMENTS,
    {
      ...DEMO_RAW_COMMENTS[0],
      id: 'dup-sql',
      confidence: 0.72,
    },
    {
      id: 'bad-line',
      file: 'src/routes/invoices.ts',
      line: 9999,
      severity: 'critical' as const,
      category: 'bug' as const,
      title: 'Out of hunk line',
      body: 'Should be dropped',
      confidence: 0.99,
    },
    {
      id: 'low-conf',
      file: 'src/utils/paginate.ts',
      line: 2,
      severity: 'low' as const,
      category: 'readability' as const,
      title: 'Low confidence suggestion',
      body: 'Should drop at 0.6',
      confidence: 0.3,
    },
  ];

  const result = postProcessComments(
    duplicateAndInvalid,
    preprocessed.reviewedFiles,
    {
      ...DEFAULT_SETTINGS,
      includeNitpicks: false,
      severityFilter: { ...DEFAULT_SETTINGS.severityFilter, nit: true },
      confidenceThreshold: 0.6,
      maxComments: 5,
    },
  );

  assert.equal(result.droppedOutOfHunk, 1);
  assert.equal(result.droppedDuplicates, 1);
  assert.equal(result.droppedConfidence, 1);
  assert.equal(result.comments.length, 5);
  assert.equal(result.comments[0].severity, 'critical');
  assert.equal(result.verdict, 'blocking');
});

test('computeEvalStats and formatEvalAsCsv calculate precision and escape formulas', () => {
  const sample = [
    DEMO_RAW_COMMENTS[0],
    DEMO_RAW_COMMENTS[1],
    {
      ...DEMO_RAW_COMMENTS[2],
      title: '=SUM(A1:A2)',
    },
  ];
  const ratings = {
    [sample[0].id]: 'useful' as const,
    [sample[1].id]: 'wrong' as const,
  };
  const stats = computeEvalStats(sample, ratings);
  assert.equal(stats.total, 3);
  assert.equal(stats.rated, 2);
  assert.equal(stats.useful, 1);
  assert.equal(stats.wrong, 1);
  assert.equal(stats.precision, 0.5);

  const csv = formatEvalAsCsv(sample, ratings);
  assert.ok(csv.includes('"\'=SUM(A1:A2)"'));
});

test('postProcessComments enforces changedLinesOnly and findMatchingProfileId matches presets', () => {
  const preprocessed = preprocessPrFiles(DEMO_RAW_FILES);
  const invoices = preprocessed.reviewedFiles.find(
    (f) => f.filename === 'src/routes/invoices.ts',
  )!;
  const contextLine = invoices.validNewLines.find(
    (ln) => !invoices.changedNewLines.includes(ln),
  );
  assert.ok(contextLine, 'Expected at least one unchanged context line in demo diff');

  const contextComment = {
    id: 'ctx-line',
    file: 'src/routes/invoices.ts',
    line: contextLine!,
    severity: 'medium' as const,
    category: 'bug' as const,
    title: 'Comment on untouched context line',
    body: 'Should be dropped when changedLinesOnly is enabled.',
    confidence: 0.9,
  };

  const strict = postProcessComments([contextComment], preprocessed.reviewedFiles, {
    ...DEFAULT_SETTINGS,
    changedLinesOnly: true,
  });
  assert.equal(strict.comments.length, 0);
  assert.equal(strict.droppedOutOfHunk, 1);

  const permissive = postProcessComments([contextComment], preprocessed.reviewedFiles, {
    ...DEFAULT_SETTINGS,
    changedLinesOnly: false,
  });
  assert.equal(permissive.comments.length, 1);

  for (const profile of REVIEW_PROFILES) {
    assert.equal(findMatchingProfileId(profile), profile.id);
  }
  assert.equal(
    findMatchingProfileId({
      ...REVIEW_PROFILES[0],
      maxComments: 17,
    }),
    null,
  );
});
