import { X } from 'lucide-react';
import {
  MODEL_OPTIONS,
  REVIEW_PROFILES,
  THINKING_LEVEL_OPTIONS,
  findMatchingProfileId,
} from '../constants/models';
import type {
  FocusArea,
  ReviewSettings,
  Severity,
} from '../types/review';
import {
  DEFAULT_SETTINGS,
  FOCUS_AREA_LABELS,
  SEVERITY_META,
  SEVERITY_ORDER,
} from '../types/review';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  settings: ReviewSettings;
  onChange: (next: ReviewSettings) => void;
}

const FOCUS_AREA_ORDER: FocusArea[] = [
  'bugs',
  'security',
  'performance',
  'tests',
  'readability',
];

export function SettingsDrawer({
  open,
  onClose,
  settings,
  onChange,
}: SettingsDrawerProps) {
  if (!open) return null;

  const update = <K extends keyof ReviewSettings>(
    key: K,
    value: ReviewSettings[K],
  ) => {
    onChange({ ...settings, [key]: value });
  };

  const activeProfileId = findMatchingProfileId(settings);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-white/[0.1] bg-[#111115]">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <h2
            id="settings-drawer-title"
            className="text-base font-semibold text-[#f4f4f6]"
          >
            Review Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings drawer"
            className="cursor-pointer rounded p-1.5 text-[#8e8e98] transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-2 focus-visible:outline-[#d93829]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* Quick review profiles */}
          <fieldset>
            <legend className="text-xs font-semibold text-[#d8d8de]">
              Review profile
            </legend>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {REVIEW_PROFILES.map((profile) => {
                const selected = activeProfileId === profile.id;
                return (
                  <button
                    key={profile.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      onChange({
                        ...settings,
                        model: profile.model,
                        thinkingLevel: profile.thinkingLevel,
                        confidenceThreshold: profile.confidenceThreshold,
                        maxComments: profile.maxComments,
                        includeNitpicks: profile.includeNitpicks,
                        changedLinesOnly: profile.changedLinesOnly,
                        severityFilter: {
                          ...settings.severityFilter,
                          nit: profile.includeNitpicks,
                        },
                        focusAreas: { ...profile.focusAreas },
                      })
                    }
                    className={`cursor-pointer rounded-md border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#e54839] ${
                      selected
                        ? 'border-[#e54839]/70 bg-[#e54839]/[0.1]'
                        : 'border-white/[0.09] bg-[#16161b] hover:border-white/[0.18]'
                    }`}
                  >
                    <div className="text-xs font-semibold text-[#f0f0f4]">
                      {profile.label}
                    </div>
                    <div className="mt-0.5 text-[10px] text-[#8a8a95]">
                      {profile.summary}
                    </div>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Model selector cards */}
          <fieldset className="border-t border-white/[0.07] pt-5">
            <legend className="text-xs font-semibold text-[#d8d8de]">
              Gemini model
            </legend>
            <div className="mt-2.5 space-y-2.5">
              {MODEL_OPTIONS.map((option) => {
                const selected = settings.model === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => update('model', option.id)}
                    className={`w-full cursor-pointer rounded-md border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#e54839] ${
                      selected
                        ? 'border-[#e54839]/70 bg-[#e54839]/[0.08]'
                        : 'border-white/[0.09] bg-[#16161b] hover:border-white/[0.18]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#f0f0f4]">
                        {option.shortLabel}
                      </span>
                      <span className="flex items-center gap-2 text-[11px]">
                        <span className="font-mono text-[#9898a3]">
                          {option.speed}
                        </span>
                        {option.requiresPaidTier ? (
                          <span className="rounded border border-[#ca8a04]/40 bg-[#ca8a04]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#f0d98d]">
                            Paid key
                          </span>
                        ) : (
                          <span className="rounded border border-white/[0.12] bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium text-[#c8c8d4]">
                            Default
                          </span>
                        )}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#9898a3]">
                      {option.summary}
                    </p>
                    <p className="mt-1.5 text-[11px] text-[#787884]">
                      Best for: {option.bestFor}
                    </p>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Reasoning depth */}
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#d8d8de]">
                Reasoning depth
              </span>
              <span className="font-mono text-xs capitalize text-[#ea4b3c]">
                {settings.thinkingLevel}
              </span>
            </div>
            <div
              role="radiogroup"
              aria-label="Reasoning depth"
              className="mt-2 grid grid-cols-3 gap-2"
            >
              {THINKING_LEVEL_OPTIONS.map((option) => {
                const selected = settings.thinkingLevel === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => update('thinkingLevel', option.value)}
                    className={`cursor-pointer rounded-md border px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#e54839] ${
                      selected
                        ? 'border-[#e54839]/70 bg-[#e54839]/[0.12] text-white'
                        : 'border-white/[0.1] bg-[#16161b] text-[#9898a3] hover:border-white/[0.2] hover:text-[#e4e4e8]'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-xs text-[#80808c]">
              {THINKING_LEVEL_OPTIONS.find((t) => t.value === settings.thinkingLevel)?.description}
            </p>
          </div>

          {/* Confidence threshold */}
          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="confidence-range"
                className="text-xs font-semibold text-[#d8d8de]"
              >
                Confidence threshold
              </label>
              <span className="font-mono text-xs tabular-nums text-[#ea4b3c]">
                {settings.confidenceThreshold.toFixed(2)}
              </span>
            </div>
            <input
              id="confidence-range"
              type="range"
              min={0}
              max={0.95}
              step={0.05}
              value={settings.confidenceThreshold}
              onChange={(e) =>
                update('confidenceThreshold', Number.parseFloat(e.target.value))
              }
              className="mt-2 w-full cursor-pointer accent-[#d93829]"
            />
            <p className="mt-1 text-xs text-[#7c7c88]">
              Comments below this score are dropped during post-processing.
            </p>
          </div>

          {/* Max comments */}
          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="max-comments-input"
                className="text-xs font-semibold text-[#d8d8de]"
              >
                Max comments
              </label>
              <span className="font-mono text-xs tabular-nums text-[#d4d4da]">
                {settings.maxComments}
              </span>
            </div>
            <input
              id="max-comments-input"
              type="number"
              min={1}
              max={50}
              value={settings.maxComments}
              onChange={(e) => {
                const n = Number.parseInt(e.target.value, 10);
                if (Number.isFinite(n)) {
                  update('maxComments', Math.max(1, Math.min(50, n)));
                }
              }}
              className="mt-2 h-10 w-full rounded-md border border-white/[0.12] bg-[#18181e] px-3 font-mono text-sm tabular-nums text-[#f0f0f4] focus:border-[#d93829] focus:outline-none"
            />
          </div>

          {/* Changed lines only toggle */}
          <div className="flex items-start justify-between gap-4 border-t border-white/[0.07] pt-5">
            <div>
              <label
                htmlFor="changed-lines-only"
                className="block text-xs font-semibold text-[#d8d8de]"
              >
                Changed lines only
              </label>
              <p className="mt-0.5 text-xs text-[#7c7c88]">
                Drop findings anchored to untouched context lines.
              </p>
            </div>
            <input
              id="changed-lines-only"
              type="checkbox"
              checked={settings.changedLinesOnly}
              onChange={(e) => update('changedLinesOnly', e.target.checked)}
              className="mt-1 h-4 w-4 cursor-pointer accent-[#d93829]"
            />
          </div>

          {/* Include nitpicks toggle */}
          <div className="flex items-start justify-between gap-4 border-t border-white/[0.07] pt-5">
            <div>
              <label
                htmlFor="include-nitpicks"
                className="block text-xs font-semibold text-[#d8d8de]"
              >
                Include nitpicks
              </label>
              <p className="mt-0.5 text-xs text-[#7c7c88]">
                Allow minor style or readability polish comments.
              </p>
            </div>
            <input
              id="include-nitpicks"
              type="checkbox"
              checked={settings.includeNitpicks}
              onChange={(e) => {
                const checked = e.target.checked;
                onChange({
                  ...settings,
                  includeNitpicks: checked,
                  severityFilter: {
                    ...settings.severityFilter,
                    nit: checked,
                  },
                });
              }}
              className="mt-1 h-4 w-4 cursor-pointer accent-[#d93829]"
            />
          </div>

          {/* Severity filter */}
          <fieldset className="border-t border-white/[0.07] pt-5">
            <legend className="text-xs font-semibold text-[#d8d8de]">
              Severity filter
            </legend>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {SEVERITY_ORDER.map((sev: Severity) => {
                const meta = SEVERITY_META[sev];
                return (
                  <label
                    key={sev}
                    className="flex cursor-pointer items-center gap-2 rounded-md border border-white/[0.08] bg-[#16161b] px-3 py-2 text-xs text-[#dcdce4] hover:border-white/[0.16]"
                  >
                    <input
                      type="checkbox"
                      checked={settings.severityFilter[sev]}
                      onChange={(e) =>
                        update('severityFilter', {
                          ...settings.severityFilter,
                          [sev]: e.target.checked,
                        })
                      }
                      className="h-3.5 w-3.5 cursor-pointer accent-[#d93829]"
                    />
                    <span className={meta.colorClass}>{meta.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* Focus areas */}
          <fieldset className="border-t border-white/[0.07] pt-5">
            <legend className="text-xs font-semibold text-[#d8d8de]">
              Focus areas
            </legend>
            <div className="mt-3 space-y-2">
              {FOCUS_AREA_ORDER.map((area) => (
                <label
                  key={area}
                  className="flex cursor-pointer items-center gap-2.5 rounded-md border border-white/[0.08] bg-[#16161b] px-3 py-2 text-xs text-[#dcdce4] hover:border-white/[0.16]"
                >
                  <input
                    type="checkbox"
                    checked={settings.focusAreas[area]}
                    onChange={(e) =>
                      update('focusAreas', {
                        ...settings.focusAreas,
                        [area]: e.target.checked,
                      })
                    }
                    className="h-3.5 w-3.5 cursor-pointer accent-[#d93829]"
                  />
                  <span>{FOCUS_AREA_LABELS[area]}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {/* Custom repo rules */}
          <div className="border-t border-white/[0.07] pt-5">
            <label
              htmlFor="custom-rules"
              className="block text-xs font-semibold text-[#d8d8de]"
            >
              Custom repository rules
            </label>
            <p className="mt-1 text-xs text-[#7c7c88]">
              Optional conventions sent with the reviewer prompt on live runs.
            </p>
            <textarea
              id="custom-rules"
              rows={5}
              value={settings.customRules}
              onChange={(e) => update('customRules', e.target.value)}
              placeholder="Example: All SQL queries must use parameterized placeholders. Public endpoints require rate limiting."
              className="mt-2 w-full rounded-md border border-white/[0.12] bg-[#18181e] p-3 font-mono text-xs leading-relaxed text-[#ececf0] placeholder-[#595964] focus:border-[#d93829] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-white/[0.08] px-5 py-3.5">
          <button
            type="button"
            onClick={() => onChange(DEFAULT_SETTINGS)}
            className="cursor-pointer text-xs font-medium text-[#8e8e98] transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-[#d93829]"
          >
            Reset defaults
          </button>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md bg-[#d93829] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#e54839] focus-visible:outline-2 focus-visible:outline-[#d93829]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
