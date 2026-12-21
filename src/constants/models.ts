/**
 * Single source of truth for Gemini model IDs, reasoning depth options,
 * and one-click review profiles used by Hanko.
 * Flash-class model is selected by default; Pro-class is selectable in Settings.
 */

export const MODEL_IDS = {
  FLASH: 'gemini-helium',
  PRO: 'gemini-4-neon',
} as const;

export type ModelId = (typeof MODEL_IDS)[keyof typeof MODEL_IDS];

export type ThinkingLevel = 'low' | 'medium' | 'high';

export type ReviewProfileId = 'balanced' | 'security' | 'fast' | 'deep';

export interface ModelOption {
  id: ModelId;
  label: string;
  shortLabel: string;
  tier: 'Flash' | 'Pro';
  summary: string;
  speed: string;
  bestFor: string;
  requiresPaidTier?: boolean;
}

export interface ThinkingLevelOption {
  value: ThinkingLevel;
  label: string;
  description: string;
}

export interface ReviewProfile {
  id: ReviewProfileId;
  label: string;
  summary: string;
  model: ModelId;
  thinkingLevel: ThinkingLevel;
  confidenceThreshold: number;
  maxComments: number;
  includeNitpicks: boolean;
  changedLinesOnly: boolean;
  focusAreas: {
    bugs: boolean;
    security: boolean;
    performance: boolean;
    tests: boolean;
    readability: boolean;
  };
}

export const MODEL_OPTIONS: ModelOption[] = [
  {
    id: MODEL_IDS.FLASH,
    label: 'Gemini Flash (Default)',
    shortLabel: 'Gemini Flash',
    tier: 'Flash',
    summary: 'Fast, balanced code review across multi-file diffs.',
    speed: 'Fast',
    bestFor: 'Everyday PRs and quick feedback',
  },
  {
    id: MODEL_IDS.PRO,
    label: 'Gemini Pro',
    shortLabel: 'Gemini Pro',
    tier: 'Pro',
    summary: 'Deeper reasoning for complex logic and security-sensitive changes.',
    speed: 'Thorough',
    bestFor: 'Auth, payments, concurrency & tricky refactors',
    requiresPaidTier: true,
  },
];

export const THINKING_LEVEL_OPTIONS: ThinkingLevelOption[] = [
  {
    value: 'low',
    label: 'Low',
    description: 'Fastest reviews with minimal reasoning tokens.',
  },
  {
    value: 'medium',
    label: 'Medium',
    description: 'Balanced speed and defect detection depth.',
  },
  {
    value: 'high',
    label: 'High',
    description: 'Deepest analysis for subtle bugs and security flaws.',
  },
];

export const REVIEW_PROFILES: ReviewProfile[] = [
  {
    id: 'balanced',
    label: 'Balanced',
    summary: 'Everyday PRs · Flash · High',
    model: MODEL_IDS.FLASH,
    thinkingLevel: 'high',
    confidenceThreshold: 0.6,
    maxComments: 15,
    includeNitpicks: false,
    changedLinesOnly: true,
    focusAreas: {
      bugs: true,
      security: true,
      performance: true,
      tests: true,
      readability: true,
    },
  },
  {
    id: 'fast',
    label: 'Fast Check',
    summary: 'Quick bug pass · Flash · Low',
    model: MODEL_IDS.FLASH,
    thinkingLevel: 'low',
    confidenceThreshold: 0.75,
    maxComments: 10,
    includeNitpicks: false,
    changedLinesOnly: true,
    focusAreas: {
      bugs: true,
      security: true,
      performance: false,
      tests: false,
      readability: false,
    },
  },
  {
    id: 'security',
    label: 'Security Audit',
    summary: 'Risk-focused · Pro · High',
    model: MODEL_IDS.PRO,
    thinkingLevel: 'high',
    confidenceThreshold: 0.5,
    maxComments: 25,
    includeNitpicks: false,
    changedLinesOnly: true,
    focusAreas: {
      bugs: true,
      security: true,
      performance: false,
      tests: true,
      readability: false,
    },
  },
  {
    id: 'deep',
    label: 'Deep Review',
    summary: 'Full coverage · Pro · High',
    model: MODEL_IDS.PRO,
    thinkingLevel: 'high',
    confidenceThreshold: 0.55,
    maxComments: 30,
    includeNitpicks: true,
    changedLinesOnly: true,
    focusAreas: {
      bugs: true,
      security: true,
      performance: true,
      tests: true,
      readability: true,
    },
  },
];

export const DEFAULT_MODEL_ID: ModelId = MODEL_IDS.FLASH;
export const DEFAULT_THINKING_LEVEL: ThinkingLevel = 'high';

export const ALLOWED_MODEL_IDS: ReadonlySet<string> = new Set<string>(
  MODEL_OPTIONS.map((m) => m.id),
);

export const ALLOWED_THINKING_LEVELS: ReadonlySet<string> = new Set<string>(
  THINKING_LEVEL_OPTIONS.map((t) => t.value),
);

export function getModelOption(id: string): ModelOption {
  return MODEL_OPTIONS.find((m) => m.id === id) ?? MODEL_OPTIONS[0];
}

export function findMatchingProfileId(settings: {
  model: ModelId;
  thinkingLevel: ThinkingLevel;
  confidenceThreshold: number;
  maxComments: number;
  includeNitpicks: boolean;
  changedLinesOnly: boolean;
  focusAreas: ReviewProfile['focusAreas'];
}): ReviewProfileId | null {
  for (const profile of REVIEW_PROFILES) {
    if (
      profile.model === settings.model &&
      profile.thinkingLevel === settings.thinkingLevel &&
      Math.abs(profile.confidenceThreshold - settings.confidenceThreshold) < 0.001 &&
      profile.maxComments === settings.maxComments &&
      profile.includeNitpicks === settings.includeNitpicks &&
      profile.changedLinesOnly === settings.changedLinesOnly &&
      profile.focusAreas.bugs === settings.focusAreas.bugs &&
      profile.focusAreas.security === settings.focusAreas.security &&
      profile.focusAreas.performance === settings.focusAreas.performance &&
      profile.focusAreas.tests === settings.focusAreas.tests &&
      profile.focusAreas.readability === settings.focusAreas.readability
    ) {
      return profile.id;
    }
  }
  return null;
}
