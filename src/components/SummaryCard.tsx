import { AlertTriangle, Check, Copy, Download, ExternalLink, Send } from 'lucide-react';
import { useState } from 'react';
import type {
  PullRequestMeta,
  ReviewComment,
  Severity,
  SkippedFile,
  TokenUsage,
  Verdict,
} from '../types/review';
import { SEVERITY_META, SEVERITY_ORDER, VERDICT_META } from '../types/review';
import { getModelOption } from '../constants/models';
import { isSafeGitHubWebUrl } from '../utils/githubUrl';
import { countBySeverity } from '../utils/postProcess';
import { HankoSeal } from './HankoSeal';

interface SummaryCardProps {
  pr: PullRequestMeta;
  summary: string;
  verdict: Verdict;
  comments: ReviewComment[];
  reviewedCount: number;
  skippedFiles: SkippedFile[];
  largePrWarning: string | null;
  droppedSummary: {
    outOfHunk: number;
    duplicates: number;
    lowConfidence: number;
    capped: number;
  };
  onCopyMarkdown: () => Promise<void>;
  onExportJson: () => void;
  onRequestPost: () => void;
  sealKey: string;
  modelUsed?: string;
  thinkingLevelUsed?: string;
  durationMs?: number;
  tokenUsage?: TokenUsage;
}

export function SummaryCard({
  pr,
  summary,
  verdict,
  comments,
  reviewedCount,
  skippedFiles,
  largePrWarning,
  droppedSummary,
  onCopyMarkdown,
  onExportJson,
  onRequestPost,
  sealKey,
  modelUsed,
  thinkingLevelUsed,
  durationMs,
  tokenUsage,
}: SummaryCardProps) {
  const [copiedMd, setCopiedMd] = useState(false);
  const counts = countBySeverity(comments);
  const verdictMeta = VERDICT_META[verdict];
  const modelMeta = modelUsed ? getModelOption(modelUsed) : null;

  const handleCopy = async () => {
    await onCopyMarkdown();
    setCopiedMd(true);
    setTimeout(() => setCopiedMd(false), 1800);
  };

  return (
    <section
      aria-label="Review summary"
      className="rounded-lg border border-white/[0.09] bg-[#121216] p-5 sm:p-6"
    >
      <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#8e8e98]">
            <span className="font-mono text-[#d4d4da]">
              {pr.owner}/{pr.repo}#{pr.pullNumber}
            </span>
            <span aria-hidden="true">·</span>
            <span>{pr.author}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">
              {pr.baseBranch} ← {pr.headBranch}
            </span>
            {pr.isDemo && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  data-testid="demo-data-badge"
                  className="inline-flex items-center rounded border border-[#e54839]/45 bg-[#e54839]/15 px-1.5 py-0.5 text-[11px] font-semibold text-[#ff9f96]"
                >
                  Demo data
                </span>
              </>
            )}
            {!pr.isDemo && isSafeGitHubWebUrl(pr.htmlUrl) && (
              <>
                <span aria-hidden="true">·</span>
                <a
                  href={pr.htmlUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[#b4b4be] underline-offset-2 hover:text-white hover:underline"
                >
                  <span>GitHub</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </>
            )}
          </div>

          <h1 className="text-balance text-xl font-semibold tracking-tight text-[#f4f4f6] sm:text-2xl">
            {pr.title}
          </h1>

          <p className="max-w-3xl text-sm leading-relaxed text-[#b2b2bc]">
            {summary}
          </p>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-[#8e8e98]">
            <span className="font-semibold text-[#e6e6ec]">
              Verdict: {verdictMeta.label}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {reviewedCount} files reviewed
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {skippedFiles.length} skipped
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              +{pr.additions} / -{pr.deletions}
            </span>
            {pr.state && (
              <>
                <span aria-hidden="true">·</span>
                <span className="capitalize text-[#b4b4be]">{pr.state}</span>
              </>
            )}
            {typeof pr.commitsCount === 'number' && pr.commitsCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {pr.commitsCount} commit{pr.commitsCount === 1 ? '' : 's'}
                </span>
              </>
            )}
            {!pr.isDemo && modelMeta && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#9a9aa6]">
                  {modelMeta.shortLabel}
                  {thinkingLevelUsed ? ` (${thinkingLevelUsed})` : ''}
                </span>
              </>
            )}
            {!pr.isDemo && typeof durationMs === 'number' && durationMs > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[#8e8e98]">
                  {(durationMs / 1000).toFixed(1)}s
                </span>
              </>
            )}
            {!pr.isDemo && tokenUsage && tokenUsage.totalTokens > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  title={`Input: ${tokenUsage.inputTokens.toLocaleString()} · Output: ${tokenUsage.outputTokens.toLocaleString()}`}
                  className="font-mono tabular-nums text-[#8e8e98]"
                >
                  {tokenUsage.totalTokens >= 1000
                    ? `${(tokenUsage.totalTokens / 1000).toFixed(1)}k tokens`
                    : `${tokenUsage.totalTokens} tokens`}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Animated round vermilion Hanko verdict seal */}
        <div className="flex items-center gap-4 self-start md:flex-col md:items-center md:gap-2">
          <HankoSeal verdict={verdict} size={102} animateKey={sealKey} />
          <div className="text-left md:text-center">
            <div className="text-xs font-semibold text-[#e6e6ec]">
              {verdictMeta.label}
            </div>
            <div className="text-[11px] text-[#7e7e88]">
              {verdictMeta.description}
            </div>
          </div>
        </div>
      </div>

      {pr.isDemo && (
        <div
          role="note"
          className="mt-4 rounded-md border border-white/[0.12] bg-[#18181f] px-3.5 py-2.5 text-xs text-[#c8c8d4]"
        >
          <span className="font-semibold text-[#f0f0f4]">Pre-generated sample review:</span>{' '}
          This demo runs offline with bundled diff data and seeded findings — it
          is not a live Gemini AI review or a real GitHub pull request.
        </div>
      )}

      {largePrWarning && (
        <div className="mt-4 flex items-start gap-2.5 rounded-md border border-[#ca8a04]/40 bg-[#ca8a04]/10 px-3.5 py-2.5 text-xs text-[#f0d98d]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{largePrWarning}</span>
        </div>
      )}

      {/* Counts by severity + Action bar */}
      <div className="mt-5 flex flex-col gap-4 border-t border-white/[0.08] pt-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {SEVERITY_ORDER.map((sev: Severity) => {
            const meta = SEVERITY_META[sev];
            const count = counts[sev];
            return (
              <div key={sev} className="flex items-baseline gap-1.5">
                <span
                  className={`font-mono text-base font-semibold tabular-nums ${
                    count > 0 ? meta.colorClass : 'text-[#4e4e58]'
                  }`}
                >
                  {count}
                </span>
                <span className="text-xs text-[#8a8a95]">{meta.label}</span>
              </div>
            );
          })}
          {(droppedSummary.outOfHunk > 0 ||
            droppedSummary.duplicates > 0 ||
            droppedSummary.lowConfidence > 0 ||
            droppedSummary.capped > 0) && (
            <span className="text-xs text-[#6f6f7a]">
              Filtered:{' '}
              {[
                droppedSummary.outOfHunk > 0
                  ? `${droppedSummary.outOfHunk} off-hunk`
                  : null,
                droppedSummary.duplicates > 0
                  ? `${droppedSummary.duplicates} duplicate`
                  : null,
                droppedSummary.lowConfidence > 0
                  ? `${droppedSummary.lowConfidence} low-conf`
                  : null,
                droppedSummary.capped > 0
                  ? `${droppedSummary.capped} capped`
                  : null,
              ]
                .filter(Boolean)
                .join(', ')}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-white/[0.12] bg-[#18181d] px-3 py-2 text-xs font-medium text-[#e4e4e8] transition-colors hover:border-white/[0.22] hover:bg-[#202027] focus-visible:outline-2 focus-visible:outline-[#d93829]"
          >
            {copiedMd ? (
              <Check className="h-3.5 w-3.5 text-[#4ade80]" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{copiedMd ? 'Copied Markdown' : 'Copy Markdown'}</span>
          </button>

          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-white/[0.12] bg-[#18181d] px-3 py-2 text-xs font-medium text-[#e4e4e8] transition-colors hover:border-white/[0.22] hover:bg-[#202027] focus-visible:outline-2 focus-visible:outline-[#d93829]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            onClick={onRequestPost}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#d93829] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#e54839] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d93829]"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Post to GitHub</span>
          </button>
        </div>
      </div>
    </section>
  );
}
