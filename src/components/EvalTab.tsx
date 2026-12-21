import { Download, ThumbsDown, ThumbsUp, XCircle } from 'lucide-react';
import type { EvalRating, ReviewComment } from '../types/review';
import {
  CATEGORY_ORDER,
  SEVERITY_META,
  SEVERITY_ORDER,
} from '../types/review';
import { computeEvalStats } from '../utils/exportFormatters';

interface EvalTabProps {
  comments: ReviewComment[];
  ratings: Record<string, EvalRating>;
  onRateComment: (commentId: string, rating: EvalRating) => void;
  onExportCsv: () => void;
  onTryDemo: () => void;
}

export function EvalTab({
  comments,
  ratings,
  onRateComment,
  onExportCsv,
  onTryDemo,
}: EvalTabProps) {
  const stats = computeEvalStats(comments, ratings);

  if (comments.length === 0) {
    return (
      <section className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6">
        <h1 className="text-xl font-semibold text-[#f4f4f6]">
          No review comments to evaluate yet
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#8e8e98]">
          Run a pull request review or load the seeded demo PR to rate findings
          as useful, not useful, or wrong and measure reviewer precision.
        </p>
        <button
          type="button"
          onClick={onTryDemo}
          className="mt-6 cursor-pointer rounded-md bg-[#d93829] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#e54839]"
        >
          Try demo
        </button>
      </section>
    );
  }

  const precisionPct =
    stats.precision !== null ? `${Math.round(stats.precision * 100)}%` : '—';

  return (
    <section
      aria-label="Review evaluation"
      className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#f4f4f6]">
            Evaluation
          </h1>
          <p className="mt-1 text-sm text-[#8e8e98]">
            Rate each comment to track precision across severities and
            categories. Ratings stay in your browser.
          </p>
        </div>

        <button
          type="button"
          onClick={onExportCsv}
          className="inline-flex cursor-pointer items-center gap-1.5 self-start whitespace-nowrap shrink-0 rounded-md border border-white/[0.14] bg-[#16161b] px-4 py-2 text-xs font-medium text-[#e4e4e8] transition-colors hover:border-white/[0.24] hover:bg-[#1f1f26] sm:self-auto"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Top stats strip */}
      <div className="grid grid-cols-2 gap-4 rounded-lg border border-white/[0.09] bg-[#121216] p-5 sm:grid-cols-5">
        <div>
          <div className="text-xs text-[#8a8a95]">Precision</div>
          <div
            data-testid="eval-precision"
            className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#f4f4f6]"
          >
            {precisionPct}
          </div>
          <div className="text-[11px] text-[#6d6d78]">
            {stats.useful} / {stats.rated} rated
          </div>
        </div>
        <div>
          <div className="text-xs text-[#8a8a95]">Rated</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#e4e4e8]">
            {stats.rated}
            <span className="text-sm font-normal text-[#686874]">
              /{stats.total}
            </span>
          </div>
        </div>
        <div>
          <div className="text-xs text-[#8a8a95]">Useful</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#56b877]">
            {stats.useful}
          </div>
        </div>
        <div>
          <div className="text-xs text-[#8a8a95]">Not useful</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#e3c266]">
            {stats.notUseful}
          </div>
        </div>
        <div>
          <div className="text-xs text-[#8a8a95]">Wrong</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#ff7b72]">
            {stats.wrong}
          </div>
        </div>
      </div>

      {/* Breakdown by severity and category */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-white/[0.09] bg-[#111114] p-5">
          <h2 className="text-sm font-semibold text-[#ececf0]">
            Breakdown by severity
          </h2>
          <div className="mt-4 space-y-3">
            {SEVERITY_ORDER.map((sev) => {
              const bucket = stats.bySeverity[sev];
              const pct =
                bucket.precision !== null ? Math.round(bucket.precision * 100) : null;
              return (
                <div key={sev} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className={SEVERITY_META[sev].colorClass}>
                      {SEVERITY_META[sev].label}
                    </span>
                    <span className="font-mono tabular-nums text-[#8e8e98]">
                      {bucket.useful} useful · {bucket.rated}/{bucket.total} rated
                      {pct !== null ? ` · ${pct}%` : ''}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1f1f26]">
                    <div
                      className="h-full bg-[#d93829]"
                      style={{ width: `${pct ?? 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-lg border border-white/[0.09] bg-[#111114] p-5">
          <h2 className="text-sm font-semibold text-[#ececf0]">
            Breakdown by category
          </h2>
          <div className="mt-4 space-y-3">
            {CATEGORY_ORDER.map((cat) => {
              const bucket = stats.byCategory[cat];
              const pct =
                bucket.precision !== null ? Math.round(bucket.precision * 100) : null;
              return (
                <div key={cat} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="capitalize text-[#d4d4da]">{cat}</span>
                    <span className="font-mono tabular-nums text-[#8e8e98]">
                      {bucket.useful} useful · {bucket.rated}/{bucket.total} rated
                      {pct !== null ? ` · ${pct}%` : ''}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1f1f26]">
                    <div
                      className="h-full bg-[#d93829]"
                      style={{ width: `${pct ?? 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Individual comments rating list */}
      <div className="overflow-hidden rounded-lg border border-white/[0.09] bg-[#111114]">
        <div className="border-b border-white/[0.08] px-5 py-3">
          <h2 className="text-sm font-semibold text-[#ececf0]">
            Comments ({comments.length})
          </h2>
        </div>

        <ul className="divide-y divide-white/[0.06]">
          {comments.map((comment) => {
            const rating = ratings[comment.id];
            const sev = SEVERITY_META[comment.severity];
            return (
              <li
                key={comment.id}
                className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-start lg:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#8e8e98]">
                    <span className={`font-semibold ${sev.colorClass}`}>
                      {sev.label}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{comment.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[#c4c4ce]">
                      {comment.file}:{comment.line}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {Math.round(comment.confidence * 100)}%
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#f0f0f4]">
                    {comment.title}
                  </h3>
                  <p className="max-w-3xl text-xs leading-relaxed text-[#9e9eaa]">
                    {comment.body}
                  </p>
                </div>

                <div
                  className="flex shrink-0 flex-wrap items-center gap-2"
                  role="group"
                  aria-label={`Rate ${comment.title}`}
                >
                  {(
                    [
                      { id: 'useful', label: 'Useful', Icon: ThumbsUp },
                      { id: 'not_useful', label: 'Not useful', Icon: ThumbsDown },
                      { id: 'wrong', label: 'Wrong', Icon: XCircle },
                    ] as const
                  ).map(({ id, label, Icon }) => {
                    const active = rating === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onRateComment(comment.id, id)}
                        aria-pressed={active}
                        className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#d93829] ${
                          active
                            ? id === 'useful'
                              ? 'border-[#4ade80]/50 bg-[#4ade80]/15 text-[#9ae6b4]'
                              : id === 'not_useful'
                                ? 'border-[#ca8a04]/50 bg-[#ca8a04]/15 text-[#f6e05e]'
                                : 'border-[#d93829]/60 bg-[#d93829]/20 text-[#ffb4ae]'
                            : 'border-white/[0.1] bg-[#16161b] text-[#9898a6] hover:border-white/[0.2] hover:text-white'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
