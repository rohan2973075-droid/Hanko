import { useMemo, useState } from 'react';
import { ArrowRight, Play, Plus, Search, Trash2 } from 'lucide-react';
import type { ReviewHistoryEntry } from '../types/review';
import { VERDICT_META } from '../types/review';
import { formatDurationMs } from '../utils/historyStats';

interface HistoryTabProps {
  history: ReviewHistoryEntry[];
  onOpenEntry: (entry: ReviewHistoryEntry) => void;
  onDeleteEntry: (id: string) => void;
  onClearHistory: () => void;
  onStartReview: () => void;
  onTryDemo: () => void;
}

type HistoryFilter = 'all' | 'live' | 'demo';

export function HistoryTab({
  history,
  onOpenEntry,
  onDeleteEntry,
  onClearHistory,
  onStartReview,
  onTryDemo,
}: HistoryTabProps) {
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return history.filter((entry) => {
      if (filter === 'live' && entry.isDemo) return false;
      if (filter === 'demo' && !entry.isDemo) return false;
      if (!q) return true;
      return (
        `${entry.pr.owner}/${entry.pr.repo}#${entry.pr.pullNumber}`.toLowerCase().includes(q) ||
        entry.pr.title.toLowerCase().includes(q) ||
        entry.verdict.toLowerCase().includes(q)
      );
    });
  }, [history, filter, query]);

  if (history.length === 0) {
    return (
      <section className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6">
        <h1 className="text-xl font-semibold text-[#f4f4f6]">
          No review history yet
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#8e8e98]">
          Completed pull request reviews are saved locally in your browser without
          storing any GitHub tokens.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onStartReview}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#d93829] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#e54839]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New review</span>
          </button>
          <button
            type="button"
            onClick={onTryDemo}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-white/[0.14] bg-[#16161b] px-5 py-2.5 text-sm font-medium text-[#e4e4e8] transition-colors hover:bg-[#202028]"
          >
            <Play className="h-3.5 w-3.5 text-[#d93829]" aria-hidden="true" />
            <span>Try demo</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Review history"
      className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#f4f4f6]">
            Review History
          </h1>
          <p className="mt-1 text-sm text-[#8e8e98]">
            Stored locally in this browser. GitHub tokens are never persisted.
          </p>
        </div>
        <button
          type="button"
          onClick={onClearHistory}
          className="inline-flex cursor-pointer items-center gap-1.5 self-start whitespace-nowrap rounded-md border border-white/[0.12] bg-[#16161b] px-3.5 py-2 text-xs font-medium text-[#b8b8c4] transition-colors hover:border-[#d93829]/55 hover:text-[#ffb4ae] sm:self-auto"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Clear history</span>
        </button>
      </div>

      {/* Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#111114] p-1">
          {(
            [
              { id: 'all', label: `All (${history.length})` },
              {
                id: 'live',
                label: `Live (${history.filter((h) => !h.isDemo).length})`,
              },
              {
                id: 'demo',
                label: `Sample (${history.filter((h) => h.isDemo).length})`,
              },
            ] as const
          ).map((item) => {
            const active = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`cursor-pointer whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#222229] text-white'
                    : 'text-[#8e8e98] hover:text-[#d8d8de]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-80">
          <label htmlFor="history-search" className="sr-only">
            Filter review history
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6e6e78]"
            aria-hidden="true"
          />
          <input
            id="history-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search repo, PR #, or title"
            className="h-9 w-full rounded-md border border-white/[0.12] bg-[#141418] pl-9 pr-3 text-xs text-[#f0f0f4] placeholder-[#5e5e68] focus:border-[#d93829] focus:outline-none"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border border-white/[0.09] bg-[#111114]">
        <table className="w-full min-w-[740px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-white/[0.08] text-[#7e7e8a]">
              <th className="px-4 py-3 font-medium">Pull request</th>
              <th className="px-4 py-3 font-medium">Verdict</th>
              <th className="px-4 py-3 font-medium">Findings</th>
              <th className="px-4 py-3 font-medium">Files</th>
              <th className="px-4 py-3 font-medium">Duration</th>
              <th className="px-4 py-3 font-medium">Source</th>
              <th className="px-4 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-[#8a8a95]">
                  No reviews match your current filter.
                </td>
              </tr>
            ) : (
              filtered.map((entry) => {
                const meta = VERDICT_META[entry.verdict];
                const dateText = new Date(entry.reviewedAt).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                });
                return (
                  <tr key={entry.id} className="hover:bg-[#17171d]">
                    <td className="px-4 py-3">
                      <div className="font-mono text-[#d8d8de]">
                        {entry.pr.owner}/{entry.pr.repo}#{entry.pr.pullNumber}
                      </div>
                      <div className="mt-0.5 max-w-xs truncate text-[#9696a4]">
                        {entry.pr.title}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#6a6a76]">
                        {dateText}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-[#e8e8ee]">
                      {meta.kanji} {meta.label}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono tabular-nums text-[#c4c4ce]">
                      {entry.totalComments} total
                      {entry.severityCounts.critical > 0 && (
                        <span className="ml-1.5 text-[#ff7b72]">
                          ({entry.severityCounts.critical} crit)
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono tabular-nums text-[#9898a6]">
                      {entry.filesReviewed} rev / {entry.filesSkipped} skip
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono tabular-nums text-[#9898a6]">
                      {formatDurationMs(entry.durationMs)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={
                          entry.isDemo ? 'text-[#ea4b3c]' : 'text-[#56b877]'
                        }
                      >
                        {entry.isDemo ? 'Sample' : 'Live'}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenEntry(entry)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded border border-white/[0.12] bg-[#1a1a22] px-2.5 py-1 text-[11px] font-medium text-[#ececf0] hover:border-white/[0.25]"
                        >
                          <span>Open</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEntry(entry.id)}
                          aria-label={`Delete review ${entry.pr.owner}/${entry.pr.repo}#${entry.pr.pullNumber}`}
                          className="cursor-pointer rounded border border-white/[0.08] bg-[#16161b] p-1.5 text-[#7e7e8a] hover:border-[#d93829]/50 hover:text-[#ffb4ae]"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
