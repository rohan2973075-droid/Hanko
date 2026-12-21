import type { ModelId, ThinkingLevel } from '../constants/models';

export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'nit';

export type Category =
  | 'bug'
  | 'security'
  | 'performance'
  | 'test'
  | 'readability'
  | 'docs';

export type FocusArea = 'bugs' | 'security' | 'performance' | 'tests' | 'readability';

export type Verdict = 'looks_good' | 'needs_attention' | 'blocking';

export type EvalRating = 'useful' | 'not_useful' | 'wrong';

export interface ReviewComment {
  id: string;
  file: string;
  line: number;
  severity: Severity;
  category: Category;
  title: string;
  body: string;
  suggestion?: string;
  confidence: number;
}

export interface PullRequestMeta {
  owner: string;
  repo: string;
  pullNumber: number;
  title: string;
  body: string;
  author: string;
  baseBranch: string;
  headBranch: string;
  htmlUrl: string;
  additions: number;
  deletions: number;
  changedFiles: number;
  state?: 'open' | 'closed' | 'merged';
  commitsCount?: number;
  isDemo?: boolean;
}

export interface PrCommitInfo {
  sha: string;
  message: string;
  author: string;
  date: string;
  url: string;
}

export interface RawPrFile {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  changes: number;
  patch?: string;
}

export interface DiffLine {
  type: 'context' | 'add' | 'delete' | 'header';
  content: string;
  oldLine: number | null;
  newLine: number | null;
}

export interface ParsedHunk {
  header: string;
  oldStart: number;
  oldCount: number;
  newStart: number;
  newCount: number;
  lines: DiffLine[];
  changedNewLines: number[];
  validNewLines: number[];
}

export interface ParsedFile {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  hunks: ParsedHunk[];
  validNewLines: number[];
  changedNewLines: number[];
}

export interface SkippedFile {
  filename: string;
  status: string;
  reason: string;
}

export interface ReviewChunk {
  file: string;
  chunkIndex: number;
  totalChunks: number;
  patchText: string;
  validNewLines: number[];
  changedNewLines: number[];
}

export interface FileProgress {
  filename: string;
  status: 'queued' | 'reviewing' | 'done' | 'error';
  chunksTotal: number;
  chunksDone: number;
  commentsFound: number;
  error?: string;
}

export interface ReviewSettings {
  confidenceThreshold: number;
  maxComments: number;
  severityFilter: Record<Severity, boolean>;
  includeNitpicks: boolean;
  changedLinesOnly: boolean;
  focusAreas: Record<FocusArea, boolean>;
  customRules: string;
  model: ModelId;
  thinkingLevel: ThinkingLevel;
}

export interface ChunkReviewResponse {
  summary: string;
  verdict: Verdict;
  comments: Array<{
    file: string;
    line: number;
    severity: Severity;
    category: Category;
    title: string;
    body: string;
    suggestion?: string;
    confidence: number;
  }>;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface ReviewResult {
  pr: PullRequestMeta;
  summary: string;
  verdict: Verdict;
  rawComments: ReviewComment[];
  reviewedFiles: ParsedFile[];
  skippedFiles: SkippedFile[];
  largePrWarning: string | null;
  modelUsed: ModelId;
  thinkingLevelUsed?: ThinkingLevel;
  reviewedAt: string;
  durationMs?: number;
  tokenUsage?: TokenUsage;
}

/**
 * Token-free record saved in local Review History.
 * Never store GitHub tokens or raw credentials in this structure.
 */
export interface ReviewHistoryEntry {
  id: string;
  pr: PullRequestMeta;
  summary: string;
  verdict: Verdict;
  modelUsed: ModelId;
  reviewedAt: string;
  durationMs: number;
  filesReviewed: number;
  filesSkipped: number;
  totalComments: number;
  severityCounts: Record<Severity, number>;
  securityFindings: number;
  isDemo: boolean;
  result: ReviewResult;
}

export type PrFetchErrorCode =
  | 'not_found'
  | 'repo_not_found'
  | 'auth_required'
  | 'unauthorized'
  | 'rate_limited'
  | 'forbidden'
  | 'empty_diff'
  | 'too_many_files'
  | 'server_error'
  | 'network'
  | 'validation'
  | 'unknown';

export interface PrFetchError {
  code: PrFetchErrorCode;
  message: string;
  status?: number;
  resetAt?: string;
  target?: {
    owner: string;
    repo: string;
    pullNumber: number;
    htmlUrl: string;
  };
}

export interface SessionRecentPr {
  owner: string;
  repo: string;
  pullNumber: number;
  url: string;
  isDemo?: boolean;
}

export const SEVERITY_ORDER: readonly Severity[] = [
  'critical',
  'high',
  'medium',
  'low',
  'nit',
];

export const CATEGORY_ORDER: readonly Category[] = [
  'bug',
  'security',
  'performance',
  'test',
  'readability',
  'docs',
];

export const FOCUS_AREA_LABELS: Record<FocusArea, string> = {
  bugs: 'Bugs & Logic',
  security: 'Security',
  performance: 'Performance',
  tests: 'Missing Tests',
  readability: 'Readability',
};

export const SEVERITY_META: Record<
  Severity,
  { label: string; colorClass: string; borderClass: string; bgClass: string }
> = {
  critical: {
    label: 'Critical',
    colorClass: 'text-[#ff7b72]',
    borderClass: 'border-[#d93829]/55',
    bgClass: 'bg-[#d93829]/12',
  },
  high: {
    label: 'High',
    colorClass: 'text-[#f59f67]',
    borderClass: 'border-[#d97706]/45',
    bgClass: 'bg-[#d97706]/10',
  },
  medium: {
    label: 'Medium',
    colorClass: 'text-[#e3c266]',
    borderClass: 'border-[#ca8a04]/40',
    bgClass: 'bg-[#ca8a04]/10',
  },
  low: {
    label: 'Low',
    colorClass: 'text-[#9ab4d6]',
    borderClass: 'border-[#64748b]/40',
    bgClass: 'bg-[#64748b]/10',
  },
  nit: {
    label: 'Nit',
    colorClass: 'text-[#9a9aa6]',
    borderClass: 'border-[#3a3a44]',
    bgClass: 'bg-[#1c1c21]',
  },
};

export const VERDICT_META: Record<
  Verdict,
  { label: string; kanji: string; subtext: string; description: string }
> = {
  looks_good: {
    label: 'Looks good',
    kanji: '承認',
    subtext: 'APPROVED',
    description: 'No blocking defects found in the reviewed hunks.',
  },
  needs_attention: {
    label: 'Needs attention',
    kanji: '確認',
    subtext: 'REVIEW',
    description: 'Moderate issues worth fixing before merging.',
  },
  blocking: {
    label: 'Blocking',
    kanji: '差戻',
    subtext: 'RETURN',
    description: 'High-severity or critical defects require fixes.',
  },
};

export const DEFAULT_SETTINGS: ReviewSettings = {
  confidenceThreshold: 0.6,
  maxComments: 15,
  severityFilter: {
    critical: true,
    high: true,
    medium: true,
    low: true,
    nit: false,
  },
  includeNitpicks: false,
  changedLinesOnly: true,
  focusAreas: {
    bugs: true,
    security: true,
    performance: true,
    tests: true,
    readability: true,
  },
  customRules: '',
  model: 'gemini-helium',
  thinkingLevel: 'high',
};
