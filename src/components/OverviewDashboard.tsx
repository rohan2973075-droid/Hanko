import { ArrowRight, Play, Plus } from 'lucide-react';
import type { ReviewHistoryEntry } from '../types/review';
import { VERDICT_META } from '../types/review';
import {
  computeDashboardMetrics,
  formatDurationMs,
} from '../utils/historyStats';
import { HankoSeal } from './HankoSeal';

interface OverviewDashboardProps {
  history: ReviewHistoryEntry[];
  onStartReview: () => void;
  onTryDemo: () => void;
  onOpenHistoryEntry: (entry: ReviewHistoryEntry) => void;
  onViewAllHistory: () => void;
}

export function OverviewDashboard({
  history,
  onStartReview,
  onTryDemo,
  onOpenHistoryEntry,
  onViewAllHistory,
}: OverviewDashboardProps) {
  const metrics = computeDashboardMetrics(history, { days: 14 });

  if (metrics.totalReviews === 0) {
    return (
      <section
        aria-label="Overview dashboard"
        className="mx-auto max-w-4xl px-4 py-14 sm:px-6 sm:py-20"
      >
        <div className="rounded-lg border border-white/[0.09] bg-[#111114] p-8 text-center sm:p-12">
          <div className="mx-auto mb-5 inline-flex items-center justify-center">
            <HankoSeal verdict="looks_good" size={88} animateKey="overview-empty" />
          </div>
          <h1 className="mx-auto max-w-lg text-balance text-2xl font-bold tracking-tight text-[#f4f4f6] sm:text-3xl">
            Every pull request, watched over.
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#9494a0]">
            No pull request reviews recorded yet. Review metrics, activity over
            time, and latest verdicts appear here automatically once you run a
            review or try the sample pull request.
          </p>

          <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={onStartReview}
              className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md bg-[#d93829] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#e54839] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d93829] sm:w-auto"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Start new review</span>
            </button>
            <button
              type="button"
              onClick={onTryDemo}
              className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md border border-white/[0.14] bg-[#17171c] px-5 text-sm font-medium text-[#e4e4e8] transition-colors hover:border-white/[0.24] hover:bg-[#202027] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d93829] sm:w-auto"
            >
              <Play className="h-3.5 w-3.5 text-[#d93829]" aria-hidden="true" />
              <span>Try demo</span>
            </button>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 border-t border-white/[0.07] pt-8 text-left md:grid-cols-3">
            <div>
              <div className="font-mono text-xs text-[#d93829]">01</div>
              <h2 className="mt-1 text-sm font-semibold text-[#ececf0]">
                Hunk-aware diff parsing
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#868692]">
                Skips lockfiles, binaries, generated bundles, and vendor code,
                tracking exact new-file line numbers.
              </p>
            </div>
            <div>
              <div className="font-mono text-xs text-[#d93829]">02</div>
              <h2 className="mt-1 text-sm font-semibold text-[#ececf0]">
                Structured Gemini findings
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#868692]">
                Reports concrete bugs, security flaws, performance risks, and
                missing tests with suggested fixes.
              </p>
            </div>
            <div>
              <div className="font-mono text-xs text-[#d93829]">03</div>
              <h2 className="mt-1 text-sm font-semibold text-[#ececf0]">
                Dashboard & GitHub Action
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#868692]">
                Confirm before publishing inline comments, track precision in
                Evaluations, or automate via Actions.
              </p>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const maxBucket = Math.max(
    1,
    ...metrics.activitySeries.map((bucket) => bucket.count),
  );
  const latest = metrics.latestReview;
  const latestMeta = latest ? VERDICT_META[latest.verdict] : null;

  return (
    <section
      aria-label="Overview dashboard"
      className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#f4f4f6]">
            Overview
          </h1>
          <p className="mt-1 text-sm text-[#8e8e98]">
            {metrics.liveReviews} live · {metrics.demoReviews} sample review
            {metrics.demoReviews === 1 ? '' : 's'} stored locally in this
            browser.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onTryDemo}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-white/[0.14] bg-[#16161b] px-4 py-2 text-xs font-medium text-[#e4e4e8] transition-colors hover:border-white/[0.24] hover:bg-[#1f1f26]"
          >
            <Play className="h-3.5 w-3.5 text-[#d93829]" aria-hidden="true" />
            <span>Try demo</span>
          </button>
          <button
            type="button"
            onClick={onStartReview}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md bg-[#d93829] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#e54839]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New review</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 rounded-lg border border-white/[0.09] bg-[#121216] p-5 sm:grid-cols-3 lg:grid-cols-6">
        <div>
          <div className="text-xs text-[#8a8a95]">Total reviews</div>
          <div
            data-testid="metric-total-reviews"
            className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#f4f4f6]"
          >
            {metrics.totalReviews}
          </div>
        </div>
        <div>
          <div className="text-xs text-[#8a8a95]">Files reviewed</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#e8e8ee]">
            {metrics.totalFilesReviewed}
          </div>
        </div>
        <div>
          <div className="text-xs text-[#8a8a95]">Issues detected</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#e8e8ee]">
            {metrics.issuesDetected}
          </div>
        </div>
        <div>
          <div className="text-xs text-[#8a8a95]">Critical issues</div>
          <div
            className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
              metrics.criticalIssues > 0 ? 'text-[#ff7b72]' : 'text-[#70707c]'
            }`}
          >
            {metrics.criticalIssues}
          </div>
        </div>
        <div>
          <div className="text-xs text-[#8a8a95]">Security findings</div>
          <div
            className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
              metrics.securityFindings > 0 ? 'text-[#f59f67]' : 'text-[#70707c]'
            }`}
          >
            {metrics.securityFindings}
          </div>
        </div>
        <div>
          <div className="text-xs text-[#8a8a95]">Avg duration</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#e8e8ee]">
            {formatDurationMs(metrics.averageDurationMs)}
          </div>
        </div>
      </div>

      {/* Activity Graph + Latest Review Verdict */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="rounded-lg border border-white/[0.09] bg-[#111114] p-5">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#ececf0]">
                Review activity
              </h2>
              <p className="mt-0.5 text-xs text-[#7e7e8a]">
                Reviews completed over the last 14 days (UTC)
              </p>
            </div>
            <span className="font-mono text-xs tabular-nums text-[#8e8e98]">
              {metrics.totalReviews} total
            </span>
          </div>

          <div className="mt-5 overflow-x-auto">
            <svg
              viewBox="0 0 640 160"
              className="h-44 w-full min-w-[420px]"
              role="img"
              aria-label="Bar chart showing pull request reviews over the past 14 days"
            >
              {/* Hairline horizontal guides */}
              <line x1="28" y1="20" x2="628" y2="20" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
              <line x1="28" y1="74" x2="628" y2="74" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
              <line x1="28" y1="128" x2="628" y2="128" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />

              <text x="18" y="24" textAnchor="end" fill="#686874" fontSize="10" fontFamily="var(--font-mono)">
                {maxBucket}
              </text>
              <text x="18" y="131" textAnchor="end" fill="#686874" fontSize="10" fontFamily="var(--font-mono)">
                0
              </text>

              {metrics.activitySeries.map((bucket, idx) => {
                const slotWidth = 600 / metrics.activitySeries.length;
                const barWidth = Math.max(12, slotWidth - 14);
                const x = 28 + idx * slotWidth + (slotWidth - barWidth) / 2;
                const barHeight =
                  bucket.count > 0 ? Math.max(8, (bucket.count / maxBucket) * 108) : 2;
                const y = 128 - barHeight;
                const showLabel = idx === 0 || idx === 6 || idx === metrics.activitySeries.length - 1;

                return (
                  <g key={bucket.dateKey}>
                    <title>
                      {bucket.label}: {bucket.count} review{bucket.count === 1 ? '' : 's'},{' '}
                      {bucket.issues} issue{bucket.issues === 1 ? '' : 's'}
                    </title>
                    <rect
                      x={x}
                      y={y}
                      width={barWidth}
                      height={barHeight}
                      rx="2"
                      fill={bucket.count > 0 ? '#d93829' : 'rgba(255,255,255,0.07)'}
                    />
                    {showLabel && (
                      <text
                        x={x + barWidth / 2}
                        y="148"
                        textAnchor="middle"
                        fill="#787886"
                        fontSize="10"
                        fontFamily="var(--font-mono)"
                      >
                        {bucket.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {latest && latestMeta && (
          <div className="flex flex-col justify-between rounded-lg border border-white/[0.09] bg-[#111114] p-5">
            <div>
              <h2 className="text-sm font-semibold text-[#ececf0]">
                Latest verdict
              </h2>
              <div className="mt-4 flex items-center gap-4">
                <HankoSeal
                  verdict={latest.verdict}
                  size={84}
                  animateKey={`overview-${latest.id}`}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-[#f4f4f6]">
                    {latestMeta.label}
                  </div>
                  <div className="mt-1 truncate font-mono text-xs text-[#c4c4ce]">
                    {latest.pr.owner}/{latest.pr.repo}#{latest.pr.pullNumber}
                  </div>
                  <div className="mt-1 line-clamp-2 text-xs text-[#8a8a95]">
                    {latest.pr.title}
                  </div>
                </div>
              </div>
              <p className="mt-4 text-xs text-[#868692]">
                {latest.totalComments} finding{latest.totalComments === 1 ? '' : 's'} ·{' '}
                {latest.filesReviewed} files reviewed
                {latest.isDemo ? ' · Sample (pre-generated)' : ' · Live review'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenHistoryEntry(latest)}
              className="mt-5 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border border-white/[0.12] bg-[#18181e] px-3 py-2 text-xs font-medium text-[#e4e4e8] transition-colors hover:border-white/[0.22] hover:bg-[#222229]"
            >
              <span>Inspect review</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Recent Reviews */}
      <div className="overflow-hidden rounded-lg border border-white/[0.09] bg-[#111114]">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3">
          <h2 className="text-sm font-semibold text-[#ececf0]">
            Recent reviews
          </h2>
          <button
            type="button"
            onClick={onViewAllHistory}
            className="cursor-pointer text-xs font-medium text-[#ea4b3c] transition-colors hover:text-[#ff6a5c]"
          >
            View all history
          </button>
        </div>

        <ul className="divide-y divide-white/[0.06]">
          {metrics.recentReviews.map((entry) => {
            const meta = VERDICT_META[entry.verdict];
            return (
              <li key={entry.id}>
                <button
                  type="button"
                  onClick={() => onOpenHistoryEntry(entry)}
                  className="flex w-full cursor-pointer flex-col gap-2 px-5 py-3.5 text-left transition-colors hover:bg-[#17171d] sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#8a8a95]">
                      <span className="font-mono text-[#d4d4de]">
                        {entry.pr.owner}/{entry.pr.repo}#{entry.pr.pullNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{meta.kanji} {meta.label}</span>
                      {entry.isDemo && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#ea4b3c]">Sample</span>
                        </>
                      )}
                    </div>
                    <div className="mt-0.5 truncate text-sm font-medium text-[#f0f0f4]">
                      {entry.pr.title}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3 font-mono text-xs tabular-nums text-[#8e8e98]">
                    <span>{entry.totalComments} findings</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDurationMs(entry.durationMs)}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#666672]" aria-hidden="true" />
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
