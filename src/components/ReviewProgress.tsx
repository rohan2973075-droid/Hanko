import { AlertCircle, Check, Clock, Loader2, X } from 'lucide-react';
import type { FileProgress } from '../types/review';

interface ReviewProgressProps {
  stageLabel: string;
  fileProgress: FileProgress[];
  completedChunks: number;
  totalChunks: number;
  onCancel: () => void;
}

export function ReviewProgress({
  stageLabel,
  fileProgress,
  completedChunks,
  totalChunks,
  onCancel,
}: ReviewProgressProps) {
  const percent =
    totalChunks > 0 ? Math.min(100, Math.round((completedChunks / totalChunks) * 100)) : 8;

  return (
    <section
      aria-label="Review progress"
      className="mx-auto max-w-3xl px-4 py-10 sm:px-6"
    >
      <div className="rounded-lg border border-white/[0.1] bg-[#121216] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#f4f4f6]">
              {stageLabel}
            </h2>
            <p className="mt-1 font-mono text-xs tabular-nums text-[#8e8e98]">
              {totalChunks > 0
                ? `${completedChunks} / ${totalChunks} diff chunks processed · ${percent}%`
                : 'Contacting GitHub REST API...'}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-white/[0.14] bg-[#19191f] px-3.5 py-2 text-xs font-medium text-[#e4e4e8] transition-colors hover:border-[#d93829]/60 hover:text-white focus-visible:outline-2 focus-visible:outline-[#d93829]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Cancel</span>
          </button>
        </div>

        {/* Progress track */}
        <div
          className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[#222229]"
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full bg-[#d93829] transition-transform duration-200 ease-out"
            style={{
              width: '100%',
              transformOrigin: 'left center',
              transform: `scaleX(${Math.max(0.04, percent / 100)})`,
            }}
          />
        </div>

        {fileProgress.length > 0 && (
          <ul className="mt-5 divide-y divide-white/[0.06] border-t border-white/[0.06]">
            {fileProgress.map((fp) => (
              <li
                key={fp.filename}
                className="flex items-center justify-between gap-3 py-2.5 text-sm"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {fp.status === 'reviewing' && (
                    <Loader2
                      className="h-3.5 w-3.5 shrink-0 animate-spin text-[#d93829]"
                      aria-hidden="true"
                    />
                  )}
                  {fp.status === 'done' && (
                    <Check
                      className="h-3.5 w-3.5 shrink-0 text-[#4ade80]"
                      aria-hidden="true"
                    />
                  )}
                  {fp.status === 'queued' && (
                    <Clock
                      className="h-3.5 w-3.5 shrink-0 text-[#5e5e68]"
                      aria-hidden="true"
                    />
                  )}
                  {fp.status === 'error' && (
                    <AlertCircle
                      className="h-3.5 w-3.5 shrink-0 text-[#ff7b72]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="truncate font-mono text-xs text-[#e0e0e6]">
                    {fp.filename}
                  </span>
                </div>
                <span className="shrink-0 font-mono text-xs tabular-nums text-[#8e8e98]">
                  {fp.status === 'error'
                    ? 'Error'
                    : fp.status === 'done'
                      ? `${fp.commentsFound} found`
                      : fp.status === 'reviewing'
                        ? `Chunk ${Math.min(fp.chunksDone + 1, fp.chunksTotal)}/${fp.chunksTotal}`
                        : 'Queued'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
