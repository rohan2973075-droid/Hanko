/**
 * Single source of truth for Gemini model IDs and reasoning depth options used by Hanko.
 * Flash-class model is selected by default; Pro-class is selectable in Settings.
 */

export const MODEL_IDS = {
  FLASH: 'gemini-helium',
  PRO: 'gemini-4-neon',
} as const;

export type ModelId = (typeof MODEL_IDS)[keyof typeof MODEL_IDS];

export type ThinkingLevel = 'low' | 'medium' | 'high';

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
