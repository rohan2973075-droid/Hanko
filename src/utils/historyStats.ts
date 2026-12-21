import type {
  ReviewComment,
  ReviewHistoryEntry,
  ReviewResult,
  Verdict,
} from '../types/review';
import { countBySeverity } from './postProcess';

export interface ActivityBucket {
  dateKey: string; // YYYY-MM-DD
  label: string; // e.g. Dec 21
  count: number;
  issues: number;
}

export interface DashboardMetrics {
  totalReviews: number;
  liveReviews: number;
  demoReviews: number;
  totalFilesReviewed: number;
  issuesDetected: number;
  criticalIssues: number;
  securityFindings: number;
  averageDurationMs: number | null;
  latestReview: ReviewHistoryEntry | null;
  latestVerdict: Verdict | null;
  recentReviews: ReviewHistoryEntry[];
  activitySeries: ActivityBucket[];
}

export function createHistoryEntry(
  result: ReviewResult,
  visibleComments: ReviewComment[],
  durationMs: number,
  verdict: Verdict,
): ReviewHistoryEntry {
  const severityCounts = countBySeverity(visibleComments);
  const securityFindings = visibleComments.filter((c) => c.category === 'security').length;
  const safeDuration = Number.isFinite(durationMs) && durationMs >= 0 ? Math.round(durationMs) : 0;

  return {
    id: `${result.pr.owner}/${result.pr.repo}#${result.pr.pullNumber}@${Date.now()}`,
    pr: { ...result.pr },
    summary: result.summary,
    verdict,
    modelUsed: result.modelUsed,
    reviewedAt: result.reviewedAt,
    durationMs: safeDuration,
    filesReviewed: result.reviewedFiles.length,
    filesSkipped: result.skippedFiles.length,
    totalComments: visibleComments.length,
    severityCounts,
    securityFindings,
    isDemo: Boolean(result.pr.isDemo),
    result: {
      ...result,
      durationMs: safeDuration,
    },
  };
}

function formatDayLabel(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map((n) => Number.parseInt(n, 10));
  if (!year || !month || !day) return isoDate;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function toUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Aggregate genuine dashboard statistics solely from recorded history entries.
 * Never fabricates statistics when no reviews exist.
 */
export function computeDashboardMetrics(
  history: ReviewHistoryEntry[],
  options?: { days?: number; referenceDate?: Date },
): DashboardMetrics {
  const days = options?.days ?? 14;
  const ref = options?.referenceDate ?? new Date();

  if (history.length === 0) {
    return {
      totalReviews: 0,
      liveReviews: 0,
      demoReviews: 0,
      totalFilesReviewed: 0,
      issuesDetected: 0,
      criticalIssues: 0,
      securityFindings: 0,
      averageDurationMs: null,
      latestReview: null,
      latestVerdict: null,
      recentReviews: [],
      activitySeries: [],
    };
  }

  const sorted = [...history].sort(
    (a, b) => new Date(b.reviewedAt).getTime() - new Date(a.reviewedAt).getTime(),
  );

  let liveReviews = 0;
  let demoReviews = 0;
  let totalFilesReviewed = 0;
  let issuesDetected = 0;
  let criticalIssues = 0;
  let securityFindings = 0;
  let durationSum = 0;
  let durationCount = 0;

  const bucketMap = new Map<string, ActivityBucket>();
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const dayDate = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), ref.getUTCDate() - offset));
    const key = toUtcDateKey(dayDate);
    bucketMap.set(key, {
      dateKey: key,
      label: formatDayLabel(key),
      count: 0,
      issues: 0,
    });
  }

  for (const entry of sorted) {
    if (entry.isDemo) demoReviews += 1;
    else liveReviews += 1;

    totalFilesReviewed += entry.filesReviewed;
    issuesDetected += entry.totalComments;
    criticalIssues += entry.severityCounts.critical ?? 0;
    securityFindings += entry.securityFindings;

    if (entry.durationMs > 0) {
      durationSum += entry.durationMs;
      durationCount += 1;
    }

    const parsedDate = new Date(entry.reviewedAt);
    if (!Number.isNaN(parsedDate.getTime())) {
      const key = toUtcDateKey(parsedDate);
      const bucket = bucketMap.get(key);
      if (bucket) {
        bucket.count += 1;
        bucket.issues += entry.totalComments;
      }
    }
  }

  const latestReview = sorted[0] ?? null;

  return {
    totalReviews: sorted.length,
    liveReviews,
    demoReviews,
    totalFilesReviewed,
    issuesDetected,
    criticalIssues,
    securityFindings,
    averageDurationMs: durationCount > 0 ? Math.round(durationSum / durationCount) : null,
    latestReview,
    latestVerdict: latestReview?.verdict ?? null,
    recentReviews: sorted.slice(0, 6),
    activitySeries: Array.from(bucketMap.values()),
  };
}

export function formatDurationMs(durationMs: number | null): string {
  if (durationMs === null || durationMs <= 0) return '—';
  if (durationMs < 1000) return `${durationMs} ms`;
  return `${(durationMs / 1000).toFixed(1)} s`;
}
