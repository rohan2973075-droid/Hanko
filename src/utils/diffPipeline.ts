import type {
  DiffLine,
  ParsedFile,
  ParsedHunk,
  RawPrFile,
  ReviewChunk,
  SkippedFile,
} from '../types/review';

export const MAX_CHUNK_CHARS = 12_000;
export const LARGE_PR_FILE_LIMIT = 40;
export const LARGE_PR_LINE_LIMIT = 1_500;
export const LARGE_PR_TOKEN_LIMIT = 45_000;

const LOCKFILE_NAMES = new Set([
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'bun.lock',
  'bun.lockb',
  'cargo.lock',
  'poetry.lock',
  'pipfile.lock',
  'composer.lock',
  'gemfile.lock',
  'go.sum',
  'flake.lock',
  'pubspec.lock',
  'podfile.lock',
  'shrinkwrap.json',
  'npm-shrinkwrap.json',
  'uv.lock',
]);

const SKIP_DIR_REGEX = /(^|\/)(dist|build|out|vendor|vendors|node_modules|\.next|\.nuxt|coverage|__snapshots__|third_party|generated|gen)(\/|$)/i;
const MINIFIED_REGEX = /\.(min|bundle|chunk)\.(js|mjs|cjs|css)$/i;
const GENERATED_FILE_REGEX = /(\.g\.dart|\.pb\.go|\.pb\.ts|\.pb\.js|_pb2\.py|\.generated\.(ts|js|tsx|jsx)|\.designer\.cs|\.snap|swagger\.json|openapi\.json)$/i;
const IMAGE_EXT_REGEX = /\.(png|jpe?g|gif|webp|avif|svg|ico|bmp|tiff?|psd|heic|icns)$/i;
const BINARY_EXT_REGEX = /\.(pdf|zip|tar|gz|tgz|bz2|xz|7z|rar|woff2?|ttf|otf|eot|mp3|mp4|mov|avi|webm|wav|ogg|flac|sqlite3?|db|exe|dll|so|dylib|bin|wasm|class|jar|pyc|o|a|pdf)$/i;
const SOURCE_MAP_REGEX = /\.map$/i;

export interface SkipDecision {
  skip: boolean;
  reason?: string;
}

export function shouldSkipFile(file: Pick<RawPrFile, 'filename' | 'patch' | 'status'>): SkipDecision {
  const filename = file.filename;
  const lower = filename.toLowerCase();
  const base = lower.split('/').pop() ?? lower;

  if (LOCKFILE_NAMES.has(base)) {
    return { skip: true, reason: 'Lockfile' };
  }

  if (IMAGE_EXT_REGEX.test(lower)) {
    return { skip: true, reason: 'Image asset' };
  }

  if (BINARY_EXT_REGEX.test(lower)) {
    return { skip: true, reason: 'Binary or media file' };
  }

  if (SOURCE_MAP_REGEX.test(lower)) {
    return { skip: true, reason: 'Source map' };
  }

  if (MINIFIED_REGEX.test(lower)) {
    return { skip: true, reason: 'Minified or bundled asset' };
  }

  if (GENERATED_FILE_REGEX.test(lower)) {
    return { skip: true, reason: 'Generated file' };
  }

  if (SKIP_DIR_REGEX.test(lower)) {
    const match = lower.match(SKIP_DIR_REGEX);
    const dir = match?.[2] ?? 'generated';
    if (dir === 'dist' || dir === 'build' || dir === 'out' || dir === '.next' || dir === '.nuxt') {
      return { skip: true, reason: `Build output (${dir}/)` };
    }
    if (dir === 'vendor' || dir === 'vendors' || dir === 'third_party' || dir === 'node_modules') {
      return { skip: true, reason: `Vendor dependency (${dir}/)` };
    }
    return { skip: true, reason: `Generated or snapshot output (${dir}/)` };
  }

  if (file.status === 'removed' && !file.patch) {
    return { skip: true, reason: 'Deleted file without patch' };
  }

  if (!file.patch || file.patch.trim().length === 0) {
    return { skip: true, reason: 'No patch data (binary, too large, or mode change)' };
  }

  // Detect very long minified single-line content even without .min extension
  const lines = file.patch.split('\n');
  const hasExtremeLine = lines.some((line) => line.startsWith('+') && line.length > 800);
  if (hasExtremeLine) {
    return { skip: true, reason: 'Appears minified (line > 800 chars)' };
  }

  return { skip: false };
}

const HUNK_HEADER_REGEX = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/;

/**
 * Parse a unified diff patch into structured hunks with accurate old/new line numbers.
 */
export function parseUnifiedPatch(patch: string): ParsedHunk[] {
  const rawLines = patch.replace(/\r\n/g, '\n').split('\n');
  const hunks: ParsedHunk[] = [];

  let current: ParsedHunk | null = null;
  let oldLine = 0;
  let newLine = 0;

  for (const rawLine of rawLines) {
    const headerMatch = rawLine.match(HUNK_HEADER_REGEX);
    if (headerMatch) {
      if (current) {
        hunks.push(current);
      }
      const oldStart = Number.parseInt(headerMatch[1], 10);
      const oldCount = headerMatch[2] !== undefined ? Number.parseInt(headerMatch[2], 10) : 1;
      const newStart = Number.parseInt(headerMatch[3], 10);
      const newCount = headerMatch[4] !== undefined ? Number.parseInt(headerMatch[4], 10) : 1;
      oldLine = oldStart;
      newLine = newStart;

      current = {
        header: rawLine,
        oldStart,
        oldCount,
        newStart,
        newCount,
        lines: [
          {
            type: 'header',
            content: rawLine,
            oldLine: null,
            newLine: null,
          },
        ],
        changedNewLines: [],
        validNewLines: [],
      };
      continue;
    }

    if (!current) {
      continue;
    }

    // Ignore git "\ No newline at end of file" marker
    if (rawLine.startsWith('\\ No newline at end of file')) {
      current.lines.push({
        type: 'context',
        content: rawLine,
        oldLine: null,
        newLine: null,
      });
      continue;
    }

    const prefix = rawLine[0];
    if (prefix === '+') {
      const content = rawLine.slice(1);
      const line: DiffLine = {
        type: 'add',
        content,
        oldLine: null,
        newLine,
      };
      current.lines.push(line);
      current.changedNewLines.push(newLine);
      current.validNewLines.push(newLine);
      newLine += 1;
    } else if (prefix === '-') {
      const content = rawLine.slice(1);
      current.lines.push({
        type: 'delete',
        content,
        oldLine,
        newLine: null,
      });
      oldLine += 1;
    } else if (prefix === ' ' || rawLine === '') {
      const content = prefix === ' ' ? rawLine.slice(1) : '';
      // Avoid adding trailing empty split artifact after final newline
      if (rawLine === '' && current.lines.length > 0 && newLine > current.newStart + current.newCount - 1) {
        continue;
      }
      current.lines.push({
        type: 'context',
        content,
        oldLine,
        newLine,
      });
      current.validNewLines.push(newLine);
      oldLine += 1;
      newLine += 1;
    }
  }

  if (current) {
    hunks.push(current);
  }

  return hunks;
}

export function formatHunkWithLineNumbers(hunk: ParsedHunk): string {
  const out: string[] = [hunk.header];
  for (const line of hunk.lines) {
    if (line.type === 'header') continue;
    if (line.oldLine === null && line.newLine === null) continue;
    if (line.type === 'add') {
      out.push(`+${String(line.newLine).padStart(4, ' ')} | ${line.content}`);
    } else if (line.type === 'delete') {
      out.push(`-${String(line.oldLine).padStart(4, ' ')} | ${line.content}`);
    } else {
      out.push(` ${String(line.newLine).padStart(4, ' ')} | ${line.content}`);
    }
  }
  return out.join('\n');
}

export function preprocessPrFiles(rawFiles: RawPrFile[]): {
  reviewedFiles: ParsedFile[];
  skippedFiles: SkippedFile[];
  chunks: ReviewChunk[];
  largePrWarning: string | null;
  estimatedTokens: number;
} {
  const reviewedFiles: ParsedFile[] = [];
  const skippedFiles: SkippedFile[] = [];
  const chunks: ReviewChunk[] = [];
  let totalChangedLines = 0;
  let totalChars = 0;

  for (const raw of rawFiles) {
    const decision = shouldSkipFile(raw);
    if (decision.skip) {
      skippedFiles.push({
        filename: raw.filename,
        status: raw.status,
        reason: decision.reason ?? 'Skipped',
      });
      continue;
    }

    const hunks = parseUnifiedPatch(raw.patch ?? '');
    if (hunks.length === 0) {
      skippedFiles.push({
        filename: raw.filename,
        status: raw.status,
        reason: 'No parseable diff hunks',
      });
      continue;
    }

    const validNewLines = Array.from(new Set(hunks.flatMap((h) => h.validNewLines))).sort(
      (a, b) => a - b,
    );
    const changedNewLines = Array.from(new Set(hunks.flatMap((h) => h.changedNewLines))).sort(
      (a, b) => a - b,
    );

    // If a file has only deletions (no valid new-file lines to anchor on), skip commenting
    if (validNewLines.length === 0) {
      skippedFiles.push({
        filename: raw.filename,
        status: raw.status,
        reason: 'Deletions only (no new-file lines to annotate)',
      });
      continue;
    }

    const parsedFile: ParsedFile = {
      filename: raw.filename,
      status: raw.status,
      additions: raw.additions,
      deletions: raw.deletions,
      hunks,
      validNewLines,
      changedNewLines,
    };

    reviewedFiles.push(parsedFile);
    totalChangedLines += raw.additions + raw.deletions;

    const fileChunks = chunkParsedFile(parsedFile, MAX_CHUNK_CHARS);
    for (const chunk of fileChunks) {
      totalChars += chunk.patchText.length;
      chunks.push(chunk);
    }
  }

  const estimatedTokens = estimateTokenCountFromChars(totalChars);
  let largePrWarning: string | null = null;
  const reasons: string[] = [];

  if (reviewedFiles.length > LARGE_PR_FILE_LIMIT) {
    reasons.push(`${reviewedFiles.length} reviewable files`);
  }
  if (totalChangedLines > LARGE_PR_LINE_LIMIT) {
    reasons.push(`${totalChangedLines.toLocaleString()} changed lines`);
  }
  if (estimatedTokens > LARGE_PR_TOKEN_LIMIT) {
    reasons.push(`~${Math.round(estimatedTokens / 1000)}k tokens`);
  }

  if (reasons.length > 0) {
    largePrWarning = `Large pull request (${reasons.join(', ')}). Files are chunked by hunk; review may take longer and focus on the highest-risk findings.`;
  }

  return {
    reviewedFiles,
    skippedFiles,
    chunks,
    largePrWarning,
    estimatedTokens,
  };
}

export function chunkParsedFile(
  file: ParsedFile,
  maxCharsPerChunk: number = MAX_CHUNK_CHARS,
): ReviewChunk[] {
  const formattedHunks = file.hunks.map((hunk) => ({
    text: formatHunkWithLineNumbers(hunk),
    validNewLines: hunk.validNewLines,
    changedNewLines: hunk.changedNewLines,
  }));

  const grouped: Array<{
    parts: string[];
    validNewLines: Set<number>;
    changedNewLines: Set<number>;
    length: number;
  }> = [];

  let current = {
    parts: [] as string[],
    validNewLines: new Set<number>(),
    changedNewLines: new Set<number>(),
    length: 0,
  };

  for (const hunk of formattedHunks) {
    if (hunk.text.length > maxCharsPerChunk) {
      // Flush current group first
      if (current.parts.length > 0) {
        grouped.push(current);
        current = {
          parts: [],
          validNewLines: new Set(),
          changedNewLines: new Set(),
          length: 0,
        };
      }
      // Split an oversized single hunk by line while preserving hunk context
      const lines = hunk.text.split('\n');
      const header = lines[0];
      let slice: string[] = [header];
      let sliceLen = header.length;

      for (let i = 1; i < lines.length; i++) {
        const l = lines[i];
        if (slice.length > 1 && sliceLen + l.length + 1 > maxCharsPerChunk) {
          grouped.push({
            parts: [slice.join('\n')],
            validNewLines: new Set(hunk.validNewLines),
            changedNewLines: new Set(hunk.changedNewLines),
            length: sliceLen,
          });
          slice = [header, l];
          sliceLen = header.length + l.length + 1;
        } else {
          slice.push(l);
          sliceLen += l.length + 1;
        }
      }
      if (slice.length > 1) {
        grouped.push({
          parts: [slice.join('\n')],
          validNewLines: new Set(hunk.validNewLines),
          changedNewLines: new Set(hunk.changedNewLines),
          length: sliceLen,
        });
      }
      continue;
    }

    if (
      current.parts.length > 0 &&
      current.length + hunk.text.length + 2 > maxCharsPerChunk
    ) {
      grouped.push(current);
      current = {
        parts: [],
        validNewLines: new Set(),
        changedNewLines: new Set(),
        length: 0,
      };
    }

    current.parts.push(hunk.text);
    current.length += hunk.text.length + 2;
    for (const ln of hunk.validNewLines) current.validNewLines.add(ln);
    for (const ln of hunk.changedNewLines) current.changedNewLines.add(ln);
  }

  if (current.parts.length > 0) {
    grouped.push(current);
  }

  const totalChunks = grouped.length;
  return grouped.map((g, index) => ({
    file: file.filename,
    chunkIndex: index,
    totalChunks,
    patchText: g.parts.join('\n\n'),
    validNewLines: Array.from(g.validNewLines).sort((a, b) => a - b),
    changedNewLines: Array.from(g.changedNewLines).sort((a, b) => a - b),
  }));
}

export function estimateTokenCountFromChars(chars: number): number {
  return Math.ceil(chars / 4);
}
