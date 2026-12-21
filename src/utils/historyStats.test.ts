import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDashboardMetrics,
  createHistoryEntry,
  formatDurationMs,
} from './historyStats';
import { buildDemoReviewResult, DEMO_RAW_COMMENTS } from '../data/demoPr';

test('computeDashboardMetrics returns clean zeros with no fabricated stats on empty history', () => {
  const metrics = computeDashboardMetrics([]);
  assert.equal(metrics.totalReviews, 0);
  assert.equal(metrics.totalFilesReviewed, 0);
  assert.equal(metrics.issuesDetected, 0);
  assert.equal(metrics.criticalIssues, 0);
  assert.equal(metrics.securityFindings, 0);
  assert.equal(metrics.averageDurationMs, null);
  assert.equal(metrics.latestReview, null);
  assert.equal(metrics.latestVerdict, null);
  assert.equal(metrics.activitySeries.length, 0);
});

test('computeDashboardMetrics aggregates real counts, duration, and activity buckets without storing tokens', () => {
  const demo = buildDemoReviewResult();
  demo.reviewedAt = '2026-12-21T10:00:00.000Z';
  const entry = createHistoryEntry(demo, DEMO_RAW_COMMENTS.slice(0, 4), 2400, 'blocking');

  const serialized = JSON.stringify(entry).toLowerCase();
  assert.equal(serialized.includes('ghp_'), false);
  assert.equal(serialized.includes('whsec_live_'), false);

  const metrics = computeDashboardMetrics([entry], {
    days: 7,
    referenceDate: new Date('2026-12-21T12:00:00.000Z'),
  });

  assert.equal(metrics.totalReviews, 1);
  assert.equal(metrics.demoReviews, 1);
  assert.equal(metrics.liveReviews, 0);
  assert.equal(metrics.totalFilesReviewed, demo.reviewedFiles.length);
  assert.equal(metrics.issuesDetected, 4);
  assert.equal(metrics.criticalIssues, 2);
  assert.equal(metrics.securityFindings, 2);
  assert.equal(metrics.averageDurationMs, 2400);
  assert.equal(metrics.latestVerdict, 'blocking');
  assert.equal(metrics.activitySeries.length, 7);
  assert.equal(metrics.activitySeries[6].dateKey, '2026-12-21');
  assert.equal(metrics.activitySeries[6].count, 1);
  assert.equal(metrics.activitySeries[6].issues, 4);
});

test('formatDurationMs formats sub-second, multi-second, and null durations', () => {
  assert.equal(formatDurationMs(null), '—');
  assert.equal(formatDurationMs(0), '—');
  assert.equal(formatDurationMs(420), '420 ms');
  assert.equal(formatDurationMs(3450), '3.5 s');
});
