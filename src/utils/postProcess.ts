import type {
  Category,
  FocusArea,
  ParsedFile,
  ReviewComment,
  ReviewSettings,
  Severity,
  Verdict,
} from '../types/review';
import { SEVERITY_ORDER } from '../types/review';

const SEVERITY_RANK: Record<Severity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  nit: 4,
};

function categoryToFocusArea(category: Category): FocusArea {
  switch (category) {
    case 'bug':
      return 'bugs';
    case 'security':
      return 'security';
    case 'performance':
      return 'performance';
    case 'test':
      return 'tests';
    case 'readability':
    case 'docs':
    default:
      return 'readability';
  }
}

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, ' ')
      .split(' ')
      .filter((t) => t.length >= 3),
  );
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function isNearDuplicate(a: ReviewComment, b: ReviewComment): boolean {
  if (a.file !== b.file) return false;
  const lineDiff = Math.abs(a.line - b.line);
  if (lineDiff > 4) return false;

  const titleSim = jaccardSimilarity(tokenize(a.title), tokenize(b.title));
  if (titleSim >= 0.65) return true;

  const bodySim = jaccardSimilarity(
    tokenize(`${a.title} ${a.body}`),
    tokenize(`${b.title} ${b.body}`),
  );
  if (lineDiff <= 2 && a.category === b.category && bodySim >= 0.45) {
    return true;
  }
  return bodySim >= 0.72;
}

export interface PostProcessResult {
  comments: ReviewComment[];
  droppedOutOfHunk: number;
  droppedDuplicates: number;
  droppedConfidence: number;
  droppedFiltered: number;
  cappedCount: number;
  verdict: Verdict;
}

/**
 * Derive overall PR verdict from the final visible comments.
 */
export function computeVerdict(comments: ReviewComment[]): Verdict {
  if (comments.some((c) => c.severity === 'critical' || c.severity === 'high')) {
    return 'blocking';
  }
  if (
    comments.some((c) => c.severity === 'medium') ||
    comments.filter((c) => c.severity === 'low').length >= 3
  ) {
    return 'needs_attention';
  }
  return 'looks_good';
}

/**
 * Post-process raw AI review comments:
 * 1. Drop comments whose file/line is not in parsed hunks.
 * 2. Dedupe near-duplicates (keeping highest severity, then confidence).
 * 3. Drop low-confidence comments.
 * 4. Apply nitpicks, severity filter, and focus area toggles.
 * 5. Sort by severity descending, confidence descending, file, line.
 * 6. Cap total comments to maxComments.
 */
export function postProcessComments(
  rawComments: ReviewComment[],
  reviewedFiles: ParsedFile[],
  settings: ReviewSettings,
): PostProcessResult {
  const changedLinesOnly = settings.changedLinesOnly !== false;
  const validLinesByFile = new Map<string, Set<number>>();
  for (const file of reviewedFiles) {
    const allowed =
      changedLinesOnly && file.changedNewLines.length > 0
        ? file.changedNewLines
        : file.validNewLines;
    validLinesByFile.set(file.filename, new Set(allowed));
  }

  let droppedOutOfHunk = 0;
  let droppedDuplicates = 0;
  let droppedConfidence = 0;
  let droppedFiltered = 0;

  // Step 1: Validate file and line against parsed hunks (and changed '+' lines when enabled)
  const inHunk: ReviewComment[] = [];
  for (const comment of rawComments) {
    const validLines = validLinesByFile.get(comment.file);
    if (!validLines || !validLines.has(comment.line)) {
      droppedOutOfHunk += 1;
      continue;
    }
    inHunk.push({
      ...comment,
      confidence: Math.max(0, Math.min(1, Number.isFinite(comment.confidence) ? comment.confidence : 0)),
    });
  }

  // Sort before deduping so the strongest comment wins when duplicates collide
  inHunk.sort((a, b) => {
    const sevDelta = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
    if (sevDelta !== 0) return sevDelta;
    if (b.confidence !== a.confidence) return b.confidence - a.confidence;
    if (a.file !== b.file) return a.file.localeCompare(b.file);
    return a.line - b.line;
  });

  // Step 2: Deduplicate near-duplicates
  const deduped: ReviewComment[] = [];
  for (const candidate of inHunk) {
    if (deduped.some((existing) => isNearDuplicate(existing, candidate))) {
      droppedDuplicates += 1;
      continue;
    }
    deduped.push(candidate);
  }

  // Step 3: Filter by confidence
  const confident: ReviewComment[] = [];
  for (const comment of deduped) {
    if (comment.confidence < settings.confidenceThreshold) {
      droppedConfidence += 1;
      continue;
    }
    confident.push(comment);
  }

  // Step 4: Filter by nitpick toggle, severity checkboxes, and focus areas
  const filtered: ReviewComment[] = [];
  for (const comment of confident) {
    if (comment.severity === 'nit' && !settings.includeNitpicks) {
      droppedFiltered += 1;
      continue;
    }
    if (!settings.severityFilter[comment.severity]) {
      droppedFiltered += 1;
      continue;
    }
    const focusKey = categoryToFocusArea(comment.category);
    if (!settings.focusAreas[focusKey]) {
      droppedFiltered += 1;
      continue;
    }
    filtered.push(comment);
  }

  // Step 5: Guarantee final sort order
  filtered.sort((a, b) => {
    const sevDelta = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
    if (sevDelta !== 0) return sevDelta;
    if (b.confidence !== a.confidence) return b.confidence - a.confidence;
    if (a.file !== b.file) return a.file.localeCompare(b.file);
    return a.line - b.line;
  });

  // Step 6: Cap total comments
  const max = Math.max(1, Math.floor(settings.maxComments));
  const capped = filtered.slice(0, max);
  const cappedCount = Math.max(0, filtered.length - capped.length);

  return {
    comments: capped,
    droppedOutOfHunk,
    droppedDuplicates,
    droppedConfidence,
    droppedFiltered,
    cappedCount,
    verdict: computeVerdict(capped),
  };
}

export function countBySeverity(comments: ReviewComment[]): Record<Severity, number> {
  const counts: Record<Severity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    nit: 0,
  };
  for (const c of comments) {
    counts[c.severity] += 1;
  }
  return counts;
}

export function buildSeveritySummaryLine(comments: ReviewComment[]): string {
  const counts = countBySeverity(comments);
  const parts = SEVERITY_ORDER.filter((s) => counts[s] > 0).map(
    (s) => `${counts[s]} ${s}`,
  );
  return parts.length > 0 ? parts.join(' · ') : 'No issues flagged';
}
