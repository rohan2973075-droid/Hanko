import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Eye,
  EyeOff,
  GitBranch,
  KeyRound,
  Loader2,
  Play,
  RefreshCw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import type { PrFetchError, SessionRecentPr } from '../types/review';
import {
  buildPrUrl,
  isSafeGitHubWebUrl,
  isSamplePrUrl,
  parseGitHubUrl,
  parsePullRequestNumber,
} from '../utils/githubUrl';

interface PrInputBarProps {
  prUrl: string;
  onPrUrlChange: (value: string) => void;
  repoPrNumber: string;
  onRepoPrNumberChange: (value: string) => void;
  token: string;
  onTokenChange: (value: string) => void;
  isReviewing: boolean;
  error: PrFetchError | null;
  onSubmit: () => void;
  onRetry: () => void;
  onTryDemo: () => void;
  sessionRecentPrs: SessionRecentPr[];
  onSelectRecentPr: (pr: SessionRecentPr) => void;
  activeModelLabel?: string;
  activeThinkingLevel?: string;
  onOpenSettings?: () => void;
  compact?: boolean;
}

function formatResetDisplay(resetAt?: string): string | null {
  if (!resetAt) return null;
  const date = new Date(resetAt);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });
}

export function PrInputBar({
  prUrl,
  onPrUrlChange,
  repoPrNumber,
  onRepoPrNumberChange,
  token,
  onTokenChange,
  isReviewing,
  error,
  onSubmit,
  onRetry,
  onTryDemo,
  sessionRecentPrs,
  onSelectRecentPr,
  activeModelLabel,
  activeThinkingLevel,
  onOpenSettings,
  compact = false,
}: PrInputBarProps) {
  const [showToken, setShowToken] = useState(false);
  const tokenInputRef = useRef<HTMLInputElement>(null);

  const urlValidation = useMemo(() => parseGitHubUrl(prUrl), [prUrl]);
  const isRepoDetected =
    (urlValidation.urlType === 'repository' ||
      urlValidation.urlType === 'repository_clone') &&
    Boolean(urlValidation.owner && urlValidation.repository);

  const prNumberValidation = useMemo(
    () => (isRepoDetected ? parsePullRequestNumber(repoPrNumber) : { pullRequestNumber: null, error: null }),
    [isRepoDetected, repoPrNumber],
  );

  const effectiveTarget = useMemo(() => {
    if (
      urlValidation.urlType === 'pull_request' &&
      urlValidation.owner &&
      urlValidation.repository &&
      urlValidation.pullRequestNumber !== null &&
      urlValidation.normalizedUrl
    ) {
      return {
        owner: urlValidation.owner,
        repo: urlValidation.repository,
        pullNumber: urlValidation.pullRequestNumber,
        normalizedUrl: urlValidation.normalizedUrl,
      };
    }
    if (
      isRepoDetected &&
      urlValidation.owner &&
      urlValidation.repository &&
      prNumberValidation.pullRequestNumber !== null
    ) {
      const constructed = buildPrUrl(
        urlValidation.owner,
        urlValidation.repository,
        prNumberValidation.pullRequestNumber,
      );
      if (constructed) {
        return {
          owner: urlValidation.owner,
          repo: urlValidation.repository,
          pullNumber: prNumberValidation.pullRequestNumber,
          normalizedUrl: constructed,
        };
      }
    }
    return null;
  }, [isRepoDetected, prNumberValidation.pullRequestNumber, urlValidation]);

  const isReadyToSubmit = Boolean(effectiveTarget);
  const isSampleMatch = Boolean(effectiveTarget && isSamplePrUrl(effectiveTarget));
  const showInvalidHint =
    prUrl.trim().length > 0 &&
    urlValidation.urlType === 'invalid' &&
    Boolean(urlValidation.error);
  const showPrNumberError =
    isRepoDetected &&
    repoPrNumber.trim().length > 0 &&
    Boolean(prNumberValidation.error);

  const focusTokenField = () => {
    tokenInputRef.current?.focus();
    tokenInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isReadyToSubmit || isReviewing) return;
    onSubmit();
  };

  const resetFormatted = error?.resetAt ? formatResetDisplay(error.resetAt) : null;
  const safeTargetUrl =
    error?.target?.htmlUrl && isSafeGitHubWebUrl(error.target.htmlUrl)
      ? error.target.htmlUrl
      : null;

  return (
    <section
      aria-label="Pull request input"
      className={
        compact
          ? 'border-b border-white/[0.08] bg-[#0f0f12] px-4 py-4 sm:px-6'
          : 'mx-auto w-full max-w-3xl px-4 pt-12 pb-10 sm:px-6 sm:pt-20'
      }
    >
      <div className={compact ? 'mx-auto max-w-[1440px]' : ''}>
        {!compact && (
          <div className="mb-8 text-center">
            <h1 className="mx-auto max-w-xl text-balance text-3xl font-bold tracking-tight text-[#f4f4f6] sm:text-5xl">
              Every pull request, watched over.
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-[#9898a3]">
              Paste a GitHub pull request URL — or a repository URL with a PR
              number — to inspect changed hunks for bugs, security risks,
              performance issues, and missing tests.
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3" noValidate>
          <div
            className={
              compact
                ? 'grid grid-cols-1 gap-3 lg:grid-cols-[1fr_260px_auto_auto]'
                : 'grid grid-cols-1 gap-3'
            }
          >
            <div className="relative">
              <label htmlFor="pr-url-input" className="sr-only">
                GitHub repository or pull request URL
              </label>
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6e6e78]"
                aria-hidden="true"
              />
              <input
                id="pr-url-input"
                type="text"
                inputMode="url"
                value={prUrl}
                onChange={(e) => onPrUrlChange(e.target.value)}
                placeholder="https://github.com/owner/repo/pull/123"
                autoComplete="off"
                spellCheck={false}
                disabled={isReviewing}
                aria-invalid={showInvalidHint}
                aria-describedby={
                  showInvalidHint
                    ? 'pr-url-hint'
                    : isRepoDetected
                      ? 'repo-detected-hint'
                      : isSampleMatch
                        ? 'pr-sample-hint'
                        : undefined
                }
                className={`h-11 w-full rounded-md border bg-[#141418] pl-10 pr-3 font-mono text-xs text-[#f0f0f4] placeholder-[#5e5e68] transition-colors focus:outline-none focus-visible:ring-1 disabled:opacity-60 sm:pr-4 sm:text-sm ${
                  showInvalidHint
                    ? 'border-[#e54839]/70 focus:border-[#e54839] focus-visible:ring-[#e54839]'
                    : 'border-white/[0.12] focus:border-[#e54839] focus-visible:ring-[#e54839]'
                }`}
              />
            </div>

            <div className="relative">
              <label htmlFor="github-token-input" className="sr-only">
                Optional GitHub token
              </label>
              <KeyRound
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6e6e78]"
                aria-hidden="true"
              />
              <input
                ref={tokenInputRef}
                id="github-token-input"
                type={showToken ? 'text' : 'password'}
                value={token}
                onChange={(e) => onTokenChange(e.target.value)}
                placeholder="GitHub token (optional)"
                autoComplete="off"
                spellCheck={false}
                disabled={isReviewing}
                className="h-11 w-full rounded-md border border-white/[0.12] bg-[#141418] pl-10 pr-10 font-mono text-xs text-[#f0f0f4] placeholder-[#5e5e68] transition-colors focus:border-[#e54839] focus:outline-none focus-visible:ring-1 focus-visible:ring-[#e54839] disabled:opacity-60 sm:text-sm"
              />
              <button
                type="button"
                onClick={() => setShowToken((prev) => !prev)}
                aria-label={showToken ? 'Hide GitHub token' : 'Show GitHub token'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded p-1.5 text-[#7a7a85] transition-colors hover:text-[#e4e4e8] focus-visible:outline-2 focus-visible:outline-[#e54839]"
              >
                {showToken ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>

            <div
              className={
                compact
                  ? 'contents'
                  : 'flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-center'
              }
            >
              <button
                type="submit"
                disabled={!isReadyToSubmit || isReviewing}
                className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-md bg-[#e54839] px-5 text-sm font-semibold text-[#0b0b0c] transition-colors hover:bg-[#f05a4b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f05a4b] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-[#e54839]"
              >
                {isReviewing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Reviewing...</span>
                  </>
                ) : (
                  <span>Review PR</span>
                )}
              </button>

              <button
                type="button"
                onClick={onTryDemo}
                disabled={isReviewing}
                className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-md border border-white/[0.14] bg-[#16161b] px-5 text-sm font-medium text-[#e4e4e8] transition-colors hover:border-white/[0.24] hover:bg-[#1e1e24] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e54839] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Play className="h-3.5 w-3.5 text-[#e54839]" aria-hidden="true" />
                <span>Try demo</span>
              </button>
            </div>
          </div>

          {/* Repository detected — inline PR number prompt */}
          {isRepoDetected && (
            <div
              id="repo-detected-hint"
              data-testid="repo-detected-card"
              className="rounded-lg border border-white/[0.12] bg-[#121216] p-4 text-left"
            >
              <div className="flex items-start gap-2.5">
                <GitBranch
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#c8c8d4]"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1 space-y-3">
                  <p className="text-xs leading-relaxed text-[#c8c8d4] sm:text-sm">
                    GitHub repository detected. Enter a Pull Request number or
                    provide a complete Pull Request URL to start the review.
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_220px] sm:items-end">
                    <div>
                      <div className="text-[11px] font-medium uppercase tracking-wider text-[#7e7e88]">
                        Repository
                      </div>
                      <div className="mt-1 truncate font-mono text-xs text-[#f0f0f4] sm:text-sm">
                        {urlValidation.owner}/{urlValidation.repository}
                      </div>
                    </div>
                    <div>
                      <label
                        htmlFor="pr-number-input"
                        className="block text-[11px] font-medium uppercase tracking-wider text-[#7e7e88]"
                      >
                        Pull Request Number
                      </label>
                      <input
                        id="pr-number-input"
                        type="text"
                        inputMode="numeric"
                        value={repoPrNumber}
                        onChange={(e) => onRepoPrNumberChange(e.target.value)}
                        placeholder="Enter PR number"
                        autoComplete="off"
                        spellCheck={false}
                        disabled={isReviewing}
                        aria-invalid={showPrNumberError}
                        className={`mt-1 h-9 w-full rounded-md border bg-[#0f0f12] px-3 font-mono text-xs text-[#f0f0f4] placeholder-[#5e5e68] transition-colors focus:outline-none focus-visible:ring-1 disabled:opacity-60 sm:text-sm ${
                          showPrNumberError
                            ? 'border-[#e54839]/70 focus:border-[#e54839] focus-visible:ring-[#e54839]'
                            : 'border-white/[0.14] focus:border-[#e54839] focus-visible:ring-[#e54839]'
                        }`}
                      />
                    </div>
                  </div>
                  {showPrNumberError && (
                    <p role="status" className="text-xs text-[#ff8f85]">
                      {prNumberValidation.error}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Live validation hint */}
          {showInvalidHint && (
            <p id="pr-url-hint" role="status" className="text-xs text-[#ff8f85]">
              {urlValidation.error}
            </p>
          )}

          {isSampleMatch && !isReviewing && (
            <p id="pr-sample-hint" className="text-xs text-[#c8c8d4]">
              Sample PR detected — clicking <strong className="text-white">Review PR</strong> loads
              the bundled demo review offline with no GitHub request.
            </p>
          )}

          {/* Quick-start row */}
          <div
            aria-label="Quick start pull requests"
            className={`flex flex-wrap items-center gap-2 pt-0.5 ${
              compact ? '' : 'justify-center'
            }`}
          >
            <button
              type="button"
              onClick={onTryDemo}
              disabled={isReviewing}
              className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-white/[0.1] bg-[#141418] px-2.5 py-1 text-xs font-medium text-[#d4d4de] transition-colors hover:border-[#e54839]/50 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Play className="h-3 w-3 text-[#e54839]" aria-hidden="true" />
              <span>Sample PR (demo)</span>
            </button>

            {onOpenSettings && activeModelLabel && (
              <button
                type="button"
                onClick={onOpenSettings}
                disabled={isReviewing}
                data-testid="active-model-btn"
                className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-white/[0.09] bg-[#121216] px-2.5 py-1 text-xs text-[#9c9ca8] transition-colors hover:border-white/[0.22] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                <SlidersHorizontal className="h-3 w-3 text-[#7c7c88]" aria-hidden="true" />
                <span>
                  {activeModelLabel}
                  {activeThinkingLevel ? ` · ${activeThinkingLevel}` : ''}
                </span>
              </button>
            )}

            {sessionRecentPrs.map((recent) => (
              <button
                key={recent.url}
                type="button"
                onClick={() => onSelectRecentPr(recent)}
                disabled={isReviewing}
                className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-white/[0.09] bg-[#121216] px-2.5 py-1 font-mono text-[11px] text-[#b4b4c0] transition-colors hover:border-white/[0.22] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span>
                  {recent.owner}/{recent.repo}#{recent.pullNumber}
                </span>
                {recent.isDemo && (
                  <span className="font-sans text-[10px] text-[#ea4b3c]">
                    demo
                  </span>
                )}
              </button>
            ))}
          </div>

          {!compact && (
            <p className="pt-1 text-center text-xs text-[#7c7c88]">
              Tokens are kept in memory for private repos, higher rate limits,
              and posting reviews — never logged or stored.
            </p>
          )}

          {/* Structured Error States */}
          {error && (error.code === 'not_found' || error.code === 'repo_not_found') && (
            <div
              role="alert"
              data-testid="error-card-404"
              className="rounded-lg border border-[#e54839]/45 bg-[#e54839]/10 p-4 text-left"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#ff8f85]"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1 space-y-3">
                  <div>
                    {error.target && (
                      <div className="font-mono text-xs font-semibold text-white">
                        {error.target.owner}/{error.target.repo}/#{error.target.pullNumber}
                      </div>
                    )}
                    <p className="mt-1 text-sm text-[#ffd0cb]">
                      {error.message ||
                        "GitHub returned 404. The PR doesn't exist, the repo is private, or your token has no access to it."}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {safeTargetUrl && (
                      <a
                        href={safeTargetUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-white/[0.16] bg-[#16161b] px-3 py-1.5 text-xs font-medium text-[#ececf0] transition-colors hover:border-white/[0.28] hover:bg-[#202028]"
                      >
                        <span>Open on GitHub</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={focusTokenField}
                      className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-white/[0.16] bg-[#16161b] px-3 py-1.5 text-xs font-medium text-[#ececf0] transition-colors hover:border-white/[0.28] hover:bg-[#202028]"
                    >
                      <KeyRound className="h-3 w-3" aria-hidden="true" />
                      <span>Add a token</span>
                    </button>
                    <button
                      type="button"
                      onClick={onTryDemo}
                      className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md bg-[#e54839] px-3 py-1.5 text-xs font-semibold text-[#0b0b0c] transition-colors hover:bg-[#f05a4b]"
                    >
                      <Play className="h-3 w-3" aria-hidden="true" />
                      <span>Try demo</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {error && error.code === 'unauthorized' && (
            <div
              role="alert"
              data-testid="error-card-401"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e54839]/45 bg-[#e54839]/10 px-4 py-3 text-left text-sm text-[#ffd0cb]"
            >
              <div className="flex items-center gap-2.5">
                <AlertCircle className="h-4 w-4 shrink-0 text-[#ff8f85]" aria-hidden="true" />
                <span>Token rejected. Check it and try again.</span>
              </div>
              <button
                type="button"
                onClick={focusTokenField}
                className="cursor-pointer whitespace-nowrap rounded-md border border-white/[0.16] bg-[#16161b] px-3 py-1.5 text-xs font-medium text-[#ececf0] hover:bg-[#202028]"
              >
                Edit token
              </button>
            </div>
          )}

          {error && (error.code === 'forbidden' || error.code === 'auth_required') && (
            <div
              role="alert"
              data-testid="error-card-forbidden"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e54839]/45 bg-[#e54839]/10 px-4 py-3 text-left text-sm text-[#ffd0cb]"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#ff8f85]" aria-hidden="true" />
                <span>{error.message}</span>
              </div>
              <button
                type="button"
                onClick={focusTokenField}
                className="cursor-pointer whitespace-nowrap rounded-md border border-white/[0.16] bg-[#16161b] px-3 py-1.5 text-xs font-medium text-[#ececf0] hover:bg-[#202028]"
              >
                {token.trim() ? 'Update token' : 'Add a token'}
              </button>
            </div>
          )}

          {error && error.code === 'rate_limited' && (
            <div
              role="alert"
              data-testid="error-card-rate-limit"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#d97706]/45 bg-[#d97706]/10 px-4 py-3 text-left text-sm text-[#fde68a]"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#fbbf24]" aria-hidden="true" />
                <span>
                  {error.message}
                  {resetFormatted && !error.message.includes(resetFormatted)
                    ? ` Resets at ${resetFormatted}.`
                    : ''}
                </span>
              </div>
              <button
                type="button"
                onClick={focusTokenField}
                className="cursor-pointer whitespace-nowrap rounded-md border border-white/[0.16] bg-[#16161b] px-3 py-1.5 text-xs font-medium text-[#ececf0] hover:bg-[#202028]"
              >
                Add a token
              </button>
            </div>
          )}

          {error && (error.code === 'network' || error.code === 'server_error') && (
            <div
              role="alert"
              data-testid="error-card-network"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e54839]/45 bg-[#e54839]/10 px-4 py-3 text-left text-sm text-[#ffd0cb]"
            >
              <div className="flex items-center gap-2.5">
                <AlertCircle className="h-4 w-4 shrink-0 text-[#ff8f85]" aria-hidden="true" />
                <span>
                  {error.code === 'network' ? (error.message || "Couldn't reach GitHub") : error.message}
                </span>
              </div>
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-white/[0.16] bg-[#16161b] px-3 py-1.5 text-xs font-medium text-[#ececf0] hover:bg-[#202028]"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {error &&
            error.code !== 'not_found' &&
            error.code !== 'repo_not_found' &&
            error.code !== 'unauthorized' &&
            error.code !== 'forbidden' &&
            error.code !== 'auth_required' &&
            error.code !== 'rate_limited' &&
            error.code !== 'network' &&
            error.code !== 'server_error' && (
              <div
                role="alert"
                className="rounded-md border border-[#e54839]/45 bg-[#e54839]/10 px-4 py-3 text-left text-sm text-[#ffb4ae]"
              >
                {error.message}
              </div>
            )}
        </form>
      </div>
    </section>
  );
}
