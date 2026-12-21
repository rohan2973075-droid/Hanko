import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ThumbsDown,
  ThumbsUp,
  XCircle,
} from 'lucide-react';
import type { EvalRating, ParsedFile, ReviewComment } from '../types/review';
import { SEVERITY_META } from '../types/review';

interface DiffViewerProps {
  file: ParsedFile | null;
  comments: ReviewComment[];
  ratings: Record<string, EvalRating>;
  onRateComment: (commentId: string, rating: EvalRating) => void;
}

function InlineCommentCard({
  comment,
  rating,
  onRate,
}: {
  comment: ReviewComment;
  rating: EvalRating | undefined;
  onRate: (rating: EvalRating) => void;
}) {
  const [copied, setCopied] = useState(false);
  const sevMeta = SEVERITY_META[comment.severity];

  const handleCopySuggestion = async () => {
    if (!comment.suggestion) return;
    try {
      await navigator.clipboard.writeText(comment.suggestion);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard may be restricted in headless contexts
    }
  };

  return (
    <article
      data-comment-id={comment.id}
      aria-label={`Review comment on line ${comment.line}: ${comment.title}`}
      className={`my-2 mx-2 rounded-md border font-sans ${sevMeta.borderClass} ${sevMeta.bgClass} p-3.5 sm:mx-4`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#9898a6]">
            <span className={`font-semibold ${sevMeta.colorClass}`}>
              {sevMeta.label}
            </span>
            <span aria-hidden="true">·</span>
            <span>{comment.category}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Line {comment.line}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {Math.round(comment.confidence * 100)}% confidence
            </span>
          </div>
          <h4 className="mt-1 text-sm font-semibold text-[#f4f4f6]">
            {comment.title}
          </h4>
        </div>

        <div
          className="flex shrink-0 items-center gap-1"
          role="group"
          aria-label={`Rate comment: ${comment.title}`}
        >
          {(
            [
              { id: 'useful', label: 'Useful', Icon: ThumbsUp },
              { id: 'not_useful', label: 'Not useful', Icon: ThumbsDown },
              { id: 'wrong', label: 'Wrong', Icon: XCircle },
            ] as const
          ).map(({ id, label, Icon }) => {
            const selected = rating === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onRate(id)}
                title={label}
                aria-label={`${label} — ${comment.title}`}
                aria-pressed={selected}
                className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border transition-colors focus-visible:outline-2 focus-visible:outline-[#d93829] ${
                  selected
                    ? id === 'useful'
                      ? 'border-[#4ade80]/50 bg-[#4ade80]/15 text-[#86efac]'
                      : 'border-[#d93829]/60 bg-[#d93829]/20 text-[#ffb4ae]'
                    : 'border-white/[0.08] bg-[#141418] text-[#7a7a85] hover:border-white/[0.2] hover:text-[#e4e4e8]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>

      <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[#d2d2dc]">
        {comment.body}
      </p>

      {comment.suggestion && (
        <div className="mt-3 overflow-hidden rounded border border-white/[0.1] bg-[#0b0b0d]">
          <div className="flex items-center justify-between border-b border-white/[0.07] px-3 py-1.5">
            <span className="text-[11px] font-medium text-[#92929e]">
              Suggested fix
            </span>
            <button
              type="button"
              onClick={handleCopySuggestion}
              className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap text-[11px] text-[#b4b4be] transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-[#d93829]"
            >
              {copied ? (
                <Check className="h-3 w-3 text-[#4ade80]" aria-hidden="true" />
              ) : (
                <Copy className="h-3 w-3" aria-hidden="true" />
              )}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-[#dcefe1]">
            <code>{comment.suggestion}</code>
          </pre>
        </div>
      )}
    </article>
  );
}

/**
 * Unified diff viewer. Renders every diff line as a plain escaped React text node
 * (never uses dangerouslySetInnerHTML).
 */
export function DiffViewer({
  file,
  comments,
  ratings,
  onRateComment,
}: DiffViewerProps) {
  const [activeFindingIdx, setActiveFindingIdx] = useState(0);
  const viewerRef = useRef<HTMLElement>(null);

  const fileComments = useMemo(() => {
    if (!file) return [];
    return comments
      .filter((c) => c.file === file.filename)
      .sort((a, b) => a.line - b.line);
  }, [comments, file]);

  useEffect(() => {
    setActiveFindingIdx(0);
  }, [file?.filename]);

  if (!file) {
    return (
      <div className="flex min-h-[280px] items-center justify-center rounded-lg border border-white/[0.09] bg-[#111114] p-8 text-center">
        <p className="text-sm text-[#8a8a95]">
          Select a reviewed file to inspect its diff and inline comments.
        </p>
      </div>
    );
  }

  const commentsByLine = new Map<number, ReviewComment[]>();
  for (const c of fileComments) {
    const list = commentsByLine.get(c.line) ?? [];
    list.push(c);
    commentsByLine.set(c.line, list);
  }

  const fileCommentCount = fileComments.length;

  const jumpToFinding = (nextIndex: number) => {
    if (fileCommentCount === 0) return;
    const wrapped = (nextIndex + fileCommentCount) % fileCommentCount;
    setActiveFindingIdx(wrapped);
    const target = fileComments[wrapped];
    if (!target || !viewerRef.current) return;
    const el = viewerRef.current.querySelector(
      `[data-comment-id="${CSS.escape(target.id)}"]`,
    );
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <section
      ref={viewerRef}
      aria-label={`Diff viewer for ${file.filename}`}
      className="min-w-0 overflow-hidden rounded-lg border border-white/[0.09] bg-[#0e0e11]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#141418] px-4 py-3">
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-mono text-xs font-semibold text-[#ececf0] sm:text-sm">
            {file.filename}
          </h3>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2.5 font-mono text-xs tabular-nums text-[#8a8a95]">
          <span>{file.status}</span>
          <span aria-hidden="true">·</span>
          <span className="text-[#56b877]">+{file.additions}</span>
          <span className="text-[#e06c65]">-{file.deletions}</span>
          <span aria-hidden="true">·</span>
          <span className={fileCommentCount > 0 ? 'text-[#ea4b3c]' : 'text-[#6c6c77]'}>
            {fileCommentCount} {fileCommentCount === 1 ? 'comment' : 'comments'}
          </span>
          {fileCommentCount > 0 && (
            <div
              className="flex items-center gap-1 border-l border-white/[0.1] pl-2.5"
              aria-label="Navigate findings in this file"
            >
              <span className="text-[11px] text-[#9a9aa6]">
                {Math.min(activeFindingIdx + 1, fileCommentCount)}/{fileCommentCount}
              </span>
              <button
                type="button"
                onClick={() => jumpToFinding(activeFindingIdx - 1)}
                aria-label="Previous finding"
                className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-white/[0.1] bg-[#1a1a20] text-[#b4b4c0] transition-colors hover:border-white/[0.24] hover:text-white focus-visible:outline-2 focus-visible:outline-[#e54839]"
              >
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => jumpToFinding(activeFindingIdx + 1)}
                aria-label="Next finding"
                className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-white/[0.1] bg-[#1a1a20] text-[#b4b4c0] transition-colors hover:border-white/[0.24] hover:text-white focus-visible:outline-2 focus-visible:outline-[#e54839]"
              >
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[540px] border-collapse font-mono text-xs leading-5">
          <thead className="sr-only">
            <tr>
              <th>Old line</th>
              <th>New line</th>
              <th>Code</th>
            </tr>
          </thead>
          <tbody>
            {file.hunks.map((hunk, hunkIdx) => (
              <Fragment key={`${file.filename}-h-${hunkIdx}`}>
                {hunk.lines.map((line, lineIdx) => {
                  if (line.type === 'header') {
                    return (
                      <tr
                        key={`${hunkIdx}-${lineIdx}`}
                        className="border-y border-white/[0.05] bg-[#17171d] text-[#8d96aa]"
                      >
                        <td className="w-12 select-none px-2 py-1 text-right text-[11px]" />
                        <td className="w-12 select-none px-2 py-1 text-right text-[11px]" />
                        <td className="whitespace-pre px-3 py-1 text-[11px]">
                          {line.content}
                        </td>
                      </tr>
                    );
                  }

                  const rowBg =
                    line.type === 'add'
                      ? 'bg-[#12261b]/70'
                      : line.type === 'delete'
                        ? 'bg-[#2a1416]/70'
                        : 'bg-transparent';
                  const textColor =
                    line.type === 'add'
                      ? 'text-[#d3f2df]'
                      : line.type === 'delete'
                        ? 'text-[#f2c6c6]'
                        : 'text-[#b8b8c2]';
                  const sign =
                    line.type === 'add' ? '+' : line.type === 'delete' ? '-' : ' ';
                  const signColor =
                    line.type === 'add'
                      ? 'text-[#56b877]'
                      : line.type === 'delete'
                        ? 'text-[#e06c65]'
                        : 'text-[#4e4e58]';

                  const lineComments =
                    line.newLine !== null && line.type !== 'delete'
                      ? (commentsByLine.get(line.newLine) ?? [])
                      : [];

                  return (
                    <Fragment key={`${hunkIdx}-${lineIdx}`}>
                      <tr
                        className={`${rowBg} hover:bg-white/[0.025] ${
                          lineComments.length > 0 ? 'border-l-2 border-l-[#e54839]' : ''
                        }`}
                      >
                        <td className="w-12 select-none border-r border-white/[0.04] px-2 py-0.5 text-right tabular-nums text-[#585864]">
                          {line.oldLine ?? ''}
                        </td>
                        <td className="w-12 select-none border-r border-white/[0.06] px-2 py-0.5 text-right tabular-nums text-[#585864]">
                          {line.newLine ?? ''}
                        </td>
                        <td className={`whitespace-pre px-3 py-0.5 ${textColor}`}>
                          <span
                            className={`mr-2 inline-block w-3 select-none ${signColor}`}
                            aria-hidden="true"
                          >
                            {sign}
                          </span>
                          <span>{line.content}</span>
                        </td>
                      </tr>

                      {lineComments.length > 0 && (
                        <tr>
                          <td colSpan={3} className="bg-[#0b0b0d] p-0">
                            {lineComments.map((c) => (
                              <InlineCommentCard
                                key={c.id}
                                comment={c}
                                rating={ratings[c.id]}
                                onRate={(r) => onRateComment(c.id, r)}
                              />
                            ))}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
