import { useState } from 'react';
import { ExternalLink, Loader2, Send, X } from 'lucide-react';
import type { PullRequestMeta, ReviewComment, Verdict } from '../types/review';
import { SEVERITY_META, VERDICT_META } from '../types/review';

interface PostReviewModalProps {
  open: boolean;
  onClose: () => void;
  pr: PullRequestMeta;
  summary: string;
  verdict: Verdict;
  comments: ReviewComment[];
  token: string;
  onTokenChange: (val: string) => void;
  onConfirmPost: () => Promise<{ ok: boolean; htmlUrl?: string; error?: string }>;
}

export function PostReviewModal({
  open,
  onClose,
  pr,
  summary,
  verdict,
  comments,
  token,
  onTokenChange,
  onConfirmPost,
}: PostReviewModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [postedUrl, setPostedUrl] = useState<string | null>(null);

  if (!open) return null;

  const verdictMeta = VERDICT_META[verdict];

  const handleConfirm = async () => {
    setError(null);
    if (!token.trim()) {
      setError('Enter a GitHub token with pull_requests: write (or repo) scope before posting.');
      return;
    }
    setSubmitting(true);
    const result = await onConfirmPost();
    setSubmitting(false);
    if (result.ok) {
      setPostedUrl(result.htmlUrl ?? pr.htmlUrl);
    } else {
      setError(result.error ?? 'Failed to post review to GitHub.');
    }
  };

  const handleClose = () => {
    setError(null);
    setPostedUrl(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="post-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) handleClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-lg border border-white/[0.12] bg-[#121216]">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div>
            <h2
              id="post-modal-title"
              className="text-base font-semibold text-[#f4f4f6]"
            >
              Confirm GitHub Review Post
            </h2>
            <p className="mt-0.5 font-mono text-xs text-[#8e8e98]">
              {pr.owner}/{pr.repo}#{pr.pullNumber} · event: COMMENT · side: RIGHT
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            aria-label="Close post review modal"
            className="cursor-pointer rounded p-1.5 text-[#8e8e98] transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {postedUrl ? (
            <div className="space-y-3 rounded-md border border-[#4ade80]/35 bg-[#4ade80]/10 p-4 text-sm text-[#c6f6d5]">
              <p className="font-semibold">
                Posted 1 COMMENT review with {comments.length} inline comment
                {comments.length === 1 ? '' : 's'}.
              </p>
              <a
                href={postedUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-white underline underline-offset-2"
              >
                <span>Open review on GitHub</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          ) : (
            <>
              {pr.isDemo && (
                <div className="rounded-md border border-[#ca8a04]/40 bg-[#ca8a04]/10 px-3.5 py-2.5 text-xs text-[#f0d98d]">
                  This is the bundled sample PR (acme/ledger-api#412). Load a real
                  GitHub pull request before posting.
                </div>
              )}

              <div>
                <div className="text-xs font-semibold text-[#d8d8de]">
                  Review summary ({verdictMeta.kanji} {verdictMeta.label})
                </div>
                <p className="mt-1.5 rounded-md border border-white/[0.08] bg-[#0d0d10] p-3 text-xs leading-relaxed text-[#b8b8c2]">
                  {summary}
                </p>
              </div>

              <div>
                <div className="mb-2 text-xs font-semibold text-[#d8d8de]">
                  Inline comments to post ({comments.length})
                </div>
                {comments.length === 0 ? (
                  <p className="rounded-md border border-white/[0.08] bg-[#0d0d10] p-3 text-xs text-[#8a8a95]">
                    No inline comments match current filters. Only the summary
                    comment will be submitted.
                  </p>
                ) : (
                  <ul className="divide-y divide-white/[0.06] rounded-md border border-white/[0.08] bg-[#0d0d10]">
                    {comments.map((c) => {
                      const sev = SEVERITY_META[c.severity];
                      return (
                        <li key={c.id} className="px-3.5 py-2.5 text-xs">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#8e8e98]">
                            <span className={`font-semibold ${sev.colorClass}`}>
                              {sev.label}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[#c4c4ce]">
                              {c.file}:{c.line}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">RIGHT</span>
                          </div>
                          <div className="mt-1 font-medium text-[#ececf0]">
                            {c.title}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div>
                <label
                  htmlFor="modal-github-token"
                  className="block text-xs font-semibold text-[#d8d8de]"
                >
                  GitHub token (kept in memory only)
                </label>
                <input
                  id="modal-github-token"
                  type="password"
                  value={token}
                  onChange={(e) => onTokenChange(e.target.value)}
                  placeholder="ghp_... or fine-grained token with pull_requests: write"
                  autoComplete="off"
                  spellCheck={false}
                  className="mt-1.5 h-10 w-full rounded-md border border-white/[0.12] bg-[#18181e] px-3 font-mono text-xs text-[#f0f0f4] placeholder-[#5e5e68] focus:border-[#d93829] focus:outline-none"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-md border border-[#d93829]/45 bg-[#d93829]/10 px-3.5 py-2.5 text-xs text-[#ffb4ae]"
                >
                  {error}
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-white/[0.08] px-5 py-3.5">
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            className="cursor-pointer rounded-md border border-white/[0.12] bg-[#18181e] px-4 py-2 text-xs font-medium text-[#e4e4e8] transition-colors hover:bg-[#222229]"
          >
            {postedUrl ? 'Close' : 'Cancel'}
          </button>

          {!postedUrl && (
            <button
              type="button"
              onClick={handleConfirm}
              disabled={submitting || pr.isDemo}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#d93829] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#e54839] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Posting...</span>
                </>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Post review now</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
