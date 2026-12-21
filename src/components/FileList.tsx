import { useState } from 'react';
import { ChevronDown, ChevronRight, FileCode2, FileMinus } from 'lucide-react';
import type { ParsedFile, SkippedFile } from '../types/review';

interface FileListProps {
  reviewedFiles: ParsedFile[];
  skippedFiles: SkippedFile[];
  commentCountsByFile: Record<string, number>;
  selectedFile: string | null;
  onSelectFile: (filename: string) => void;
}

export function FileList({
  reviewedFiles,
  skippedFiles,
  commentCountsByFile,
  selectedFile,
  onSelectFile,
}: FileListProps) {
  const [showSkipped, setShowSkipped] = useState(true);

  return (
    <aside
      aria-label="Changed files"
      className="rounded-lg border border-white/[0.09] bg-[#111114]"
    >
      <div className="border-b border-white/[0.07] px-4 py-3">
        <h2 className="text-xs font-semibold text-[#d8d8de]">
          Reviewed Files ({reviewedFiles.length})
        </h2>
      </div>

      <ul className="divide-y divide-white/[0.05]">
        {reviewedFiles.length === 0 ? (
          <li className="px-4 py-5 text-xs text-[#7c7c88]">
            No reviewable files matched this pull request.
          </li>
        ) : (
          reviewedFiles.map((file) => {
            const active = selectedFile === file.filename;
            const count = commentCountsByFile[file.filename] ?? 0;
            const parts = file.filename.split('/');
            const basename = parts.pop() ?? file.filename;
            const dir = parts.join('/');

            return (
              <li key={file.filename}>
                <button
                  type="button"
                  onClick={() => onSelectFile(file.filename)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#d93829] ${
                    active
                      ? 'bg-[#1c1c23] text-white'
                      : 'text-[#b8b8c2] hover:bg-[#17171c] hover:text-[#ececf0]'
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-2">
                    <FileCode2
                      className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                        active ? 'text-[#d93829]' : 'text-[#6c6c77]'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="truncate font-mono text-xs font-medium">
                        {basename}
                      </div>
                      {dir && (
                        <div className="truncate font-mono text-[11px] text-[#6d6d78]">
                          {dir}
                        </div>
                      )}
                      <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#6d6d78]">
                        <span className="text-[#56b877]">+{file.additions}</span>{' '}
                        <span className="text-[#e06c65]">-{file.deletions}</span>
                      </div>
                    </div>
                  </div>
                  <span
                    aria-label={`${count} comment${count === 1 ? '' : 's'}`}
                    className={`shrink-0 font-mono text-xs font-semibold tabular-nums ${
                      count > 0 ? 'text-[#ea4b3c]' : 'text-[#4e4e58]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              </li>
            );
          })
        )}
      </ul>

      {skippedFiles.length > 0 && (
        <div className="border-t border-white/[0.08]">
          <button
            type="button"
            onClick={() => setShowSkipped((prev) => !prev)}
            aria-expanded={showSkipped}
            className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left text-xs font-medium text-[#8e8e98] transition-colors hover:text-[#d4d4da] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#d93829]"
          >
            <span>Skipped ({skippedFiles.length})</span>
            {showSkipped ? (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          {showSkipped && (
            <ul className="divide-y divide-white/[0.04] border-t border-white/[0.06] bg-[#0e0e11]">
              {skippedFiles.map((file) => (
                <li
                  key={file.filename}
                  className="flex items-start gap-2 px-4 py-2 text-[11px]"
                >
                  <FileMinus
                    className="mt-0.5 h-3 w-3 shrink-0 text-[#595964]"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="truncate font-mono text-[#9696a2]">
                      {file.filename}
                    </div>
                    <div className="text-[#666670]">{file.reason}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </aside>
  );
}
