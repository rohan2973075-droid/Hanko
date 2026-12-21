import type {
  Category,
  EvalRating,
  PullRequestMeta,
  ReviewComment,
  Severity,
  SkippedFile,
  Verdict,
} from '../types/review';
import { CATEGORY_ORDER, SEVERITY_ORDER, VERDICT_META } from '../types/review';
import { countBySeverity } from './postProcess';

export function formatReviewAsMarkdown(params: {
  pr: PullRequestMeta;
  summary: string;
  verdict: Verdict;
  comments: ReviewComment[];
  reviewedCount: number;
  skippedFiles: SkippedFile[];
}): string {
  const { pr, summary, verdict, comments, reviewedCount, skippedFiles } = params;
  const meta = VERDICT_META[verdict];
  const counts = countBySeverity(comments);

  const lines: string[] = [
    `## Hanko Review — ${meta.kanji} ${meta.label}`,
    '',
    `**PR:** [${pr.owner}/${pr.repo}#${pr.pullNumber} — ${pr.title}](${pr.htmlUrl})`,
    `**Files:** ${reviewedCount} reviewed, ${skippedFiles.length} skipped`,
    `**Findings:** ${counts.critical} critical · ${counts.high} high · ${counts.medium} medium · ${counts.low} low · ${counts.nit} nit`,
    '',
    '### Summary',
    summary,
    '',
  ];

  if (comments.length === 0) {
    lines.push('No actionable issues met the current review filters.');
  } else {
    lines.push(`### Comments (${comments.length})`, '');
    for (const c of comments) {
      lines.push(
        `#### [${c.severity.toUpperCase()}] ${c.title} (\`${c.file}:${c.line}\`)`,
        `*Category:* ${c.category} · *Confidence:* ${Math.round(c.confidence * 100)}%`,
        '',
        c.body,
        '',
      );
      if (c.suggestion) {
        lines.push('```suggestion', c.suggestion, '```', '');
      }
    }
  }

  if (skippedFiles.length > 0) {
    lines.push('### Skipped Files', '');
    for (const f of skippedFiles) {
      lines.push(`- \`${f.filename}\` — ${f.reason}`);
    }
    lines.push('');
  }

  lines.push('---', '*Reviewed with Hanko — Every pull request gets its seal.*');
  return lines.join('\n');
}

export function formatReviewAsJson(params: {
  pr: PullRequestMeta;
  summary: string;
  verdict: Verdict;
  comments: ReviewComment[];
  reviewedCount: number;
  skippedFiles: SkippedFile[];
  modelUsed: string;
  reviewedAt: string;
}): string {
  return JSON.stringify(
    {
      tool: 'Hanko',
      pullRequest: {
        owner: params.pr.owner,
        repo: params.pr.repo,
        number: params.pr.pullNumber,
        title: params.pr.title,
        url: params.pr.htmlUrl,
      },
      verdict: params.verdict,
      summary: params.summary,
      model: params.modelUsed,
      reviewedAt: params.reviewedAt,
      counts: countBySeverity(params.comments),
      filesReviewed: params.reviewedCount,
      filesSkipped: params.skippedFiles,
      comments: params.comments.map((c) => ({
        file: c.file,
        line: c.line,
        severity: c.severity,
        category: c.category,
        title: c.title,
        body: c.body,
        suggestion: c.suggestion ?? null,
        confidence: c.confidence,
      })),
    },
    null,
    2,
  );
}

export interface EvalBucket {
  rated: number;
  useful: number;
  notUseful: number;
  wrong: number;
  total: number;
  precision: number | null;
}

export interface EvalStats {
  total: number;
  rated: number;
  useful: number;
  notUseful: number;
  wrong: number;
  precision: number | null;
  bySeverity: Record<Severity, EvalBucket>;
  byCategory: Record<Category, EvalBucket>;
}

function emptyBucket(): EvalBucket {
  return {
    rated: 0,
    useful: 0,
    notUseful: 0,
    wrong: 0,
    total: 0,
    precision: null,
  };
}

export function computeEvalStats(
  comments: ReviewComment[],
  ratings: Record<string, EvalRating>,
): EvalStats {
  const bySeverity = {} as Record<Severity, EvalBucket>;
  for (const s of SEVERITY_ORDER) bySeverity[s] = emptyBucket();

  const byCategory = {} as Record<Category, EvalBucket>;
  for (const c of CATEGORY_ORDER) byCategory[c] = emptyBucket();

  let rated = 0;
  let useful = 0;
  let notUseful = 0;
  let wrong = 0;

  for (const comment of comments) {
    const rating = ratings[comment.id];
    bySeverity[comment.severity].total += 1;
    byCategory[comment.category].total += 1;

    if (!rating) continue;
    rated += 1;
    bySeverity[comment.severity].rated += 1;
    byCategory[comment.category].rated += 1;

    if (rating === 'useful') {
      useful += 1;
      bySeverity[comment.severity].useful += 1;
      byCategory[comment.category].useful += 1;
    } else if (rating === 'not_useful') {
      notUseful += 1;
      bySeverity[comment.severity].notUseful += 1;
      byCategory[comment.category].notUseful += 1;
    } else if (rating === 'wrong') {
      wrong += 1;
      bySeverity[comment.severity].wrong += 1;
      byCategory[comment.category].wrong += 1;
    }
  }

  for (const s of SEVERITY_ORDER) {
    const b = bySeverity[s];
    b.precision = b.rated > 0 ? b.useful / b.rated : null;
  }
  for (const c of CATEGORY_ORDER) {
    const b = byCategory[c];
    b.precision = b.rated > 0 ? b.useful / b.rated : null;
  }

  return {
    total: comments.length,
    rated,
    useful,
    notUseful,
    wrong,
    precision: rated > 0 ? useful / rated : null,
    bySeverity,
    byCategory,
  };
}

/**
 * Escape CSV field safely, including neutralizing formula injection prefixes.
 */
function csvCell(value: string | number | undefined | null): string {
  const raw = value === undefined || value === null ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function formatEvalAsCsv(
  comments: ReviewComment[],
  ratings: Record<string, EvalRating>,
): string {
  const header = [
    'id',
    'file',
    'line',
    'severity',
    'category',
    'confidence',
    'rating',
    'title',
    'body',
  ].join(',');

  const rows = comments.map((c) =>
    [
      csvCell(c.id),
      csvCell(c.file),
      csvCell(c.line),
      csvCell(c.severity),
      csvCell(c.category),
      csvCell(c.confidence.toFixed(2)),
      csvCell(ratings[c.id] ?? 'unrated'),
      csvCell(c.title),
      csvCell(c.body),
    ].join(','),
  );

  return [header, ...rows].join('\n');
}
