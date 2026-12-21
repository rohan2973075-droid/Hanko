import { useEffect, useMemo, useRef, useState } from 'react';
import { ActionTab } from './components/ActionTab';
import { DiffViewer } from './components/DiffViewer';
import { EvalTab } from './components/EvalTab';
import { FileList } from './components/FileList';
import { Header, type ActiveTab } from './components/Header';
import { HistoryTab } from './components/HistoryTab';
import { OverviewDashboard } from './components/OverviewDashboard';
import { PostReviewModal } from './components/PostReviewModal';
import { PrInputBar } from './components/PrInputBar';
import { ReviewProgress } from './components/ReviewProgress';
import { SettingsDrawer } from './components/SettingsDrawer';
import { SummaryCard } from './components/SummaryCard';
import { buildDemoReviewResult } from './data/demoPr';
import { getModelOption } from './constants/models';
import type {
  ChunkReviewResponse,
  EvalRating,
  FileProgress,
  PrCommitInfo,
  PrFetchError,
  PrFetchErrorCode,
  PullRequestMeta,
  RawPrFile,
  ReviewComment,
  ReviewHistoryEntry,
  ReviewResult,
  ReviewSettings,
  SessionRecentPr,
  TokenUsage,
} from './types/review';
import { DEFAULT_SETTINGS, VERDICT_META } from './types/review';
import { preprocessPrFiles } from './utils/diffPipeline';
import {
  formatEvalAsCsv,
  formatReviewAsJson,
  formatReviewAsMarkdown,
} from './utils/exportFormatters';
import {
  buildPrUrl,
  isSamplePrUrl,
  parseGitHubUrl,
  parsePullRequestNumber,
} from './utils/githubUrl';
import { createHistoryEntry } from './utils/historyStats';
import { postProcessComments } from './utils/postProcess';

const RATINGS_STORAGE_KEY = 'hanko_eval_ratings_v1';
const SETTINGS_STORAGE_KEY = 'hanko_settings_v1';
const HISTORY_STORAGE_KEY = 'hanko_review_history_v1';

function loadSavedHistory(): ReviewHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadSavedRatings(): Record<string, EvalRating> {
  try {
    const raw = localStorage.getItem(RATINGS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function loadSavedSettings(): ReviewSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ReviewSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      thinkingLevel: parsed.thinkingLevel ?? DEFAULT_SETTINGS.thinkingLevel,
      changedLinesOnly:
        typeof parsed.changedLinesOnly === 'boolean'
          ? parsed.changedLinesOnly
          : DEFAULT_SETTINGS.changedLinesOnly,
      severityFilter: {
        ...DEFAULT_SETTINGS.severityFilter,
        ...(parsed.severityFilter ?? {}),
      },
      focusAreas: {
        ...DEFAULT_SETTINGS.focusAreas,
        ...(parsed.focusAreas ?? {}),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [postModalOpen, setPostModalOpen] = useState(false);

  const [prUrl, setPrUrl] = useState('');
  const [repoPrNumber, setRepoPrNumber] = useState('');
  // Security invariant: GitHub token lives strictly in React memory. Never persisted or logged.
  const [githubToken, setGithubToken] = useState('');

  const [settings, setSettings] = useState<ReviewSettings>(() => loadSavedSettings());
  const [ratings, setRatings] = useState<Record<string, EvalRating>>(() =>
    loadSavedRatings(),
  );
  const [history, setHistory] = useState<ReviewHistoryEntry[]>(() =>
    loadSavedHistory(),
  );

  const [reviewResult, setReviewResult] = useState<ReviewResult | null>(null);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [error, setError] = useState<PrFetchError | null>(null);
  // Session-only quick-start list (max 5 PRs, strictly in memory — never persisted).
  const [sessionRecentPrs, setSessionRecentPrs] = useState<SessionRecentPr[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [sealKey, setSealKey] = useState('initial');

  // Active review execution state
  const [isReviewing, setIsReviewing] = useState(false);
  const [stageLabel, setStageLabel] = useState('');
  const [fileProgress, setFileProgress] = useState<FileProgress[]>([]);
  const [completedChunks, setCompletedChunks] = useState(0);
  const [totalChunks, setTotalChunks] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(RATINGS_STORAGE_KEY, JSON.stringify(ratings));
    } catch {
      // Ignore storage quota errors
    }
  }, [ratings]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Ignore storage quota errors
    }
  }, [history]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2400);
  };

  const handleTabChange = (tab: ActiveTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const processed = useMemo(() => {
    if (!reviewResult) return null;
    return postProcessComments(
      reviewResult.rawComments,
      reviewResult.reviewedFiles,
      settings,
    );
  }, [reviewResult, settings]);

  const finalComments = processed?.comments ?? [];
  const verdict = processed?.verdict ?? reviewResult?.verdict ?? 'looks_good';

  const commentCountsByFile = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of finalComments) {
      counts[c.file] = (counts[c.file] ?? 0) + 1;
    }
    return counts;
  }, [finalComments]);

  const activeFileObj = useMemo(() => {
    if (!reviewResult) return null;
    if (selectedFile) {
      const match = reviewResult.reviewedFiles.find(
        (f) => f.filename === selectedFile,
      );
      if (match) return match;
    }
    return reviewResult.reviewedFiles[0] ?? null;
  }, [reviewResult, selectedFile]);

  const handleRateComment = (commentId: string, rating: EvalRating) => {
    setRatings((prev) => {
      const next = { ...prev };
      if (next[commentId] === rating) {
        delete next[commentId];
      } else {
        next[commentId] = rating;
      }
      return next;
    });
  };

  const recordHistoryEntry = (
    result: ReviewResult,
    visibleComments: ReviewComment[],
    durationMs: number,
    computedVerdict: ReviewHistoryEntry['verdict'],
  ) => {
    const entry = createHistoryEntry(result, visibleComments, durationMs, computedVerdict);
    setHistory((prev) => [entry, ...prev].slice(0, 50));
  };

  const handleOpenHistoryEntry = (entry: ReviewHistoryEntry) => {
    setError(null);
    setPrUrl(entry.pr.htmlUrl);
    setRepoPrNumber('');
    setReviewResult(entry.result);
    setSelectedFile(entry.result.reviewedFiles[0]?.filename ?? null);
    setSealKey(`history-${entry.id}`);
    handleTabChange('review');
  };

  const handleDeleteHistoryEntry = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
    showToast('Removed review from history');
  };

  const handleClearHistory = () => {
    setHistory([]);
    showToast('Cleared review history');
  };

  const recordSessionPr = (entry: SessionRecentPr) => {
    setSessionRecentPrs((prev) => {
      const deduped = prev.filter((item) => item.url !== entry.url);
      return [entry, ...deduped].slice(0, 5);
    });
  };

  const handleTryDemo = () => {
    abortRef.current?.abort();
    setIsReviewing(false);
    setError(null);
    const demo = buildDemoReviewResult();
    const postCheck = postProcessComments(
      demo.rawComments,
      demo.reviewedFiles,
      settings,
    );
    // Keep URL input empty unless user explicitly typed a URL.
    setReviewResult(demo);
    setSelectedFile(demo.reviewedFiles[0]?.filename ?? null);
    setSealKey(`demo-${Date.now()}`);
    recordHistoryEntry(demo, postCheck.comments, 0, postCheck.verdict);
    recordSessionPr({
      owner: demo.pr.owner,
      repo: demo.pr.repo,
      pullNumber: demo.pr.pullNumber,
      url: demo.pr.htmlUrl,
      isDemo: true,
    });
    handleTabChange('review');
  };

  const handleSelectRecentPr = (recent: SessionRecentPr) => {
    setError(null);
    if (recent.isDemo || isSamplePrUrl(recent)) {
      handleTryDemo();
      return;
    }
    setPrUrl(recent.url);
    void handleStartReview(recent.url);
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsReviewing(false);
    setStageLabel('');
    showToast('Review canceled');
  };

  const handleStartReview = async (overrideUrl?: string) => {
    setError(null);
    const candidateUrl = typeof overrideUrl === 'string' ? overrideUrl : prUrl;
    const urlInfo = parseGitHubUrl(candidateUrl);

    let owner: string | null = null;
    let repo: string | null = null;
    let pullNumber: number | null = null;
    let normalizedUrl: string | null = null;

    if (
      urlInfo.urlType === 'pull_request' &&
      urlInfo.owner &&
      urlInfo.repository &&
      urlInfo.pullRequestNumber !== null &&
      urlInfo.normalizedUrl
    ) {
      owner = urlInfo.owner;
      repo = urlInfo.repository;
      pullNumber = urlInfo.pullRequestNumber;
      normalizedUrl = urlInfo.normalizedUrl;
    } else if (
      (urlInfo.urlType === 'repository' || urlInfo.urlType === 'repository_clone') &&
      urlInfo.owner &&
      urlInfo.repository
    ) {
      const parsedNum = parsePullRequestNumber(repoPrNumber);
      if (!parsedNum.pullRequestNumber) {
        setError({
          code: 'validation',
          message:
            parsedNum.error ??
            'GitHub repository detected. Enter a Pull Request number or provide a complete Pull Request URL to start the review.',
        });
        return;
      }
      const built = buildPrUrl(urlInfo.owner, urlInfo.repository, parsedNum.pullRequestNumber);
      if (!built) {
        setError({
          code: 'validation',
          message: 'Enter a valid repository URL and Pull Request number.',
        });
        return;
      }
      owner = urlInfo.owner;
      repo = urlInfo.repository;
      pullNumber = parsedNum.pullRequestNumber;
      normalizedUrl = built;
    } else {
      setError({
        code: 'validation',
        message: urlInfo.error ?? 'Enter a valid GitHub repository or Pull Request URL.',
      });
      return;
    }

    const parsed = { owner, repo, pullNumber, normalizedUrl };

    // Never call GitHub for the fictional bundled sample PR.
    if (isSamplePrUrl(parsed)) {
      handleTryDemo();
      return;
    }

    // Normalize input display to canonical PR URL on submit.
    if (candidateUrl.trim() !== parsed.normalizedUrl) {
      setPrUrl(parsed.normalizedUrl);
      setRepoPrNumber('');
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const startedAt = Date.now();

    setIsReviewing(true);
    setReviewResult(null);
    setSelectedFile(null);
    setStageLabel(`Fetching ${parsed.owner}/${parsed.repo}#${parsed.pullNumber}...`);
    setFileProgress([]);
    setCompletedChunks(0);
    setTotalChunks(0);
    setActiveTab('review');

    try {
      let prRes: Response;
      try {
        prRes = await fetch('/api/github/pr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: parsed.normalizedUrl,
            owner: parsed.owner,
            repo: parsed.repo,
            pullNumber: parsed.pullNumber,
            token: githubToken || undefined,
          }),
          signal: controller.signal,
        });
      } catch (networkErr) {
        if (networkErr instanceof DOMException && networkErr.name === 'AbortError') {
          throw networkErr;
        }
        setError({
          code: 'network',
          message: "Couldn't reach GitHub",
          target: {
            owner: parsed.owner,
            repo: parsed.repo,
            pullNumber: parsed.pullNumber,
            htmlUrl: parsed.normalizedUrl,
          },
        });
        return;
      }

      const prPayload = (await prRes.json().catch(() => ({}))) as {
        pr?: PullRequestMeta;
        files?: RawPrFile[];
        commits?: PrCommitInfo[];
        error?: string;
        code?: PrFetchErrorCode;
        status?: number;
        resetAt?: string;
      };

      if (!prRes.ok || !prPayload.pr || !Array.isArray(prPayload.files)) {
        const inferredCode: PrFetchErrorCode =
          prPayload.code ??
          (prRes.status === 404
            ? 'not_found'
            : prRes.status === 401
              ? 'unauthorized'
              : prRes.status === 429
                ? 'rate_limited'
                : prRes.status === 502
                  ? 'network'
                  : 'unknown');

        setError({
          code: inferredCode,
          status: prPayload.status ?? prRes.status,
          resetAt: prPayload.resetAt,
          message:
            inferredCode === 'network'
              ? "Couldn't reach GitHub"
              : (prPayload.error ?? 'Failed to fetch pull request data.'),
          target: {
            owner: parsed.owner,
            repo: parsed.repo,
            pullNumber: parsed.pullNumber,
            htmlUrl: parsed.normalizedUrl,
          },
        });
        return;
      }

      const prMeta = prPayload.pr;
      recordSessionPr({
        owner: prMeta.owner,
        repo: prMeta.repo,
        pullNumber: prMeta.pullNumber,
        url: parsed.normalizedUrl,
        isDemo: false,
      });
      const preprocessed = preprocessPrFiles(prPayload.files);

      if (preprocessed.chunks.length === 0) {
        const emptyResult: ReviewResult = {
          pr: prMeta,
          summary:
            'No reviewable source hunks remained after skipping lockfiles, generated outputs, binaries, and empty diffs.',
          verdict: 'looks_good',
          rawComments: [],
          reviewedFiles: preprocessed.reviewedFiles,
          skippedFiles: preprocessed.skippedFiles,
          largePrWarning: preprocessed.largePrWarning,
          modelUsed: settings.model,
          reviewedAt: new Date().toISOString(),
        };
        setReviewResult(emptyResult);
        setSealKey(`${prMeta.pullNumber}-${Date.now()}`);
        setIsReviewing(false);
        return;
      }

      const chunksByFile = new Map<string, number>();
      for (const chunk of preprocessed.chunks) {
        chunksByFile.set(chunk.file, (chunksByFile.get(chunk.file) ?? 0) + 1);
      }

      const initialProgress: FileProgress[] = preprocessed.reviewedFiles.map((f) => ({
        filename: f.filename,
        status: 'queued',
        chunksTotal: chunksByFile.get(f.filename) ?? 0,
        chunksDone: 0,
        commentsFound: 0,
      }));
      setFileProgress(initialProgress);
      setTotalChunks(preprocessed.chunks.length);
      const commitSubjects = Array.isArray(prPayload.commits)
        ? prPayload.commits.map((c) => c.message).filter(Boolean).slice(0, 15)
        : [];
      const activeModelOption = getModelOption(settings.model);
      setStageLabel(
        `Reviewing ${preprocessed.reviewedFiles.length} file${preprocessed.reviewedFiles.length === 1 ? '' : 's'} with ${activeModelOption.shortLabel} (${settings.thinkingLevel})...`,
      );

      const collectedComments: ReviewComment[] = [];
      const chunkSummaries: string[] = [];
      let commentSeq = 0;
      let doneChunksCount = 0;
      let firstFatalError: string | null = null;
      let inputTokensSum = 0;
      let outputTokensSum = 0;
      let totalTokensSum = 0;
      let hasTokenUsage = false;

      for (const chunk of preprocessed.chunks) {
        if (controller.signal.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }

        setFileProgress((prev) =>
          prev.map((fp) =>
            fp.filename === chunk.file && fp.status === 'queued'
              ? { ...fp, status: 'reviewing' }
              : fp,
          ),
        );

        try {
          const chunkRes = await fetch('/api/review/chunk', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: settings.model,
              thinkingLevel: settings.thinkingLevel,
              prTitle: prMeta.title,
              prBody: prMeta.body,
              commits: commitSubjects,
              filename: chunk.file,
              patchText: chunk.patchText,
              validNewLines: chunk.validNewLines,
              changedNewLines: chunk.changedNewLines,
              includeNitpicks: settings.includeNitpicks,
              focusAreas: settings.focusAreas,
              customRules: settings.customRules,
            }),
            signal: controller.signal,
          });

          const chunkData = (await chunkRes.json()) as Partial<ChunkReviewResponse> & {
            error?: string;
            usage?: TokenUsage;
          };

          if (!chunkRes.ok) {
            throw new Error(chunkData.error ?? `Review failed for ${chunk.file}.`);
          }

          if (chunkData.usage && chunkData.usage.totalTokens > 0) {
            hasTokenUsage = true;
            inputTokensSum += chunkData.usage.inputTokens;
            outputTokensSum += chunkData.usage.outputTokens;
            totalTokensSum += chunkData.usage.totalTokens;
          }

          if (chunkData.summary) {
            chunkSummaries.push(chunkData.summary);
          }

          const newComments = (chunkData.comments ?? []).map((c) => {
            commentSeq += 1;
            return {
              ...c,
              id: `gh-${prMeta.pullNumber}-${commentSeq}`,
            };
          });
          collectedComments.push(...newComments);

          doneChunksCount += 1;
          setCompletedChunks(doneChunksCount);

          setFileProgress((prev) =>
            prev.map((fp) => {
              if (fp.filename !== chunk.file) return fp;
              const nextDone = fp.chunksDone + 1;
              return {
                ...fp,
                chunksDone: nextDone,
                commentsFound: fp.commentsFound + newComments.length,
                status: nextDone >= fp.chunksTotal ? 'done' : 'reviewing',
              };
            }),
          );
        } catch (chunkErr) {
          if (chunkErr instanceof DOMException && chunkErr.name === 'AbortError') {
            throw chunkErr;
          }
          const msg =
            chunkErr instanceof Error ? chunkErr.message : 'Chunk review failed.';
          if (!firstFatalError) firstFatalError = msg;
          doneChunksCount += 1;
          setCompletedChunks(doneChunksCount);

          setFileProgress((prev) =>
            prev.map((fp) =>
              fp.filename === chunk.file
                ? { ...fp, status: 'error', error: msg }
                : fp,
            ),
          );
          // Stop early on key/quota/model configuration errors
          if (
            msg.toLowerCase().includes('api key') ||
            msg.toLowerCase().includes('quota') ||
            msg.toLowerCase().includes('secrets')
          ) {
            throw new Error(msg);
          }
        }
      }

      if (collectedComments.length === 0 && chunkSummaries.length === 0 && firstFatalError) {
        throw new Error(firstFatalError);
      }

      const combinedSummary =
        chunkSummaries.length > 0
          ? chunkSummaries.slice(0, 3).join(' ')
          : `Reviewed ${preprocessed.reviewedFiles.length} file(s) and found ${collectedComments.length} candidate finding(s).`;

      const postCheck = postProcessComments(
        collectedComments,
        preprocessed.reviewedFiles,
        settings,
      );

      const durationMs = Math.max(1, Date.now() - startedAt);
      const nextResult: ReviewResult = {
        pr: prMeta,
        summary: combinedSummary,
        verdict: postCheck.verdict,
        rawComments: collectedComments,
        reviewedFiles: preprocessed.reviewedFiles,
        skippedFiles: preprocessed.skippedFiles,
        largePrWarning: preprocessed.largePrWarning,
        modelUsed: settings.model,
        thinkingLevelUsed: settings.thinkingLevel,
        reviewedAt: new Date().toISOString(),
        durationMs,
        ...(hasTokenUsage
          ? {
              tokenUsage: {
                inputTokens: inputTokensSum,
                outputTokens: outputTokensSum,
                totalTokens: totalTokensSum,
              },
            }
          : {}),
      };
      setReviewResult(nextResult);
      recordHistoryEntry(nextResult, postCheck.comments, durationMs, postCheck.verdict);
      setSelectedFile(preprocessed.reviewedFiles[0]?.filename ?? null);
      setSealKey(`${prMeta.pullNumber}-${Date.now()}`);
      if (firstFatalError) {
        setError({
          code: 'unknown',
          message: `Completed with partial file errors: ${firstFatalError}`,
        });
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setError({
        code: 'unknown',
        message: err instanceof Error ? err.message : 'Review failed.',
      });
    } finally {
      setIsReviewing(false);
      abortRef.current = null;
    }
  };

  const handleCopyMarkdown = async () => {
    if (!reviewResult) return;
    const md = formatReviewAsMarkdown({
      pr: reviewResult.pr,
      summary: reviewResult.summary,
      verdict,
      comments: finalComments,
      reviewedCount: reviewResult.reviewedFiles.length,
      skippedFiles: reviewResult.skippedFiles,
    });
    try {
      await navigator.clipboard.writeText(md);
      showToast('Copied Markdown review');
    } catch {
      showToast('Clipboard blocked — export JSON instead');
    }
  };

  const handleExportJson = () => {
    if (!reviewResult) return;
    const json = formatReviewAsJson({
      pr: reviewResult.pr,
      summary: reviewResult.summary,
      verdict,
      comments: finalComments,
      reviewedCount: reviewResult.reviewedFiles.length,
      skippedFiles: reviewResult.skippedFiles,
      modelUsed: reviewResult.modelUsed,
      reviewedAt: reviewResult.reviewedAt,
    });
    triggerDownload(
      `hanko-${reviewResult.pr.owner}-${reviewResult.pr.repo}-pr-${reviewResult.pr.pullNumber}.json`,
      json,
      'application/json',
    );
    showToast('Exported JSON review');
  };

  const handleExportCsv = () => {
    const csv = formatEvalAsCsv(finalComments, ratings);
    const name = reviewResult
      ? `hanko-eval-pr-${reviewResult.pr.pullNumber}.csv`
      : 'hanko-eval.csv';
    triggerDownload(name, csv, 'text/csv;charset=utf-8');
    showToast('Exported evaluation CSV');
  };

  const handlePostToGitHub = async (): Promise<{
    ok: boolean;
    htmlUrl?: string;
    error?: string;
  }> => {
    if (!reviewResult) {
      return { ok: false, error: 'No review loaded.' };
    }
    const meta = VERDICT_META[verdict];
    const summaryBody = `## Hanko Review — ${meta.kanji} ${meta.label}\n\n${reviewResult.summary}\n\n*${finalComments.length} inline comment(s) · Reviewed with Hanko*`;

    try {
      const res = await fetch('/api/github/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          owner: reviewResult.pr.owner,
          repo: reviewResult.pr.repo,
          pullNumber: reviewResult.pr.pullNumber,
          token: githubToken,
          summary: summaryBody,
          comments: finalComments.map((c) => ({
            path: c.file,
            line: c.line,
            body: `**[${c.severity.toUpperCase()}] ${c.title}** (${c.category})\n\n${c.body}${
              c.suggestion ? `\n\n\`\`\`suggestion\n${c.suggestion}\n\`\`\`` : ''
            }`,
          })),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        htmlUrl?: string;
        error?: string;
      };
      if (!res.ok) {
        return { ok: false, error: data.error ?? 'GitHub rejected the review.' };
      }
      return { ok: true, htmlUrl: data.htmlUrl };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Network error while posting.',
      };
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#0b0b0c] text-[#ececee]">
      <Header
        activeTab={activeTab}
        onTabChange={handleTabChange}
        onOpenSettings={() => setSettingsOpen(true)}
        commentCount={finalComments.length}
        historyCount={history.length}
      />

      <main className="flex-1">
        {activeTab === 'overview' && (
          <OverviewDashboard
            history={history}
            onStartReview={() => handleTabChange('review')}
            onTryDemo={handleTryDemo}
            onOpenHistoryEntry={handleOpenHistoryEntry}
            onViewAllHistory={() => handleTabChange('history')}
          />
        )}

        {activeTab === 'review' && (
          <>
            <PrInputBar
              prUrl={prUrl}
              onPrUrlChange={(val) => {
                setPrUrl(val);
                const info = parseGitHubUrl(val);
                if (info.urlType !== 'repository' && info.urlType !== 'repository_clone') {
                  setRepoPrNumber('');
                }
                if (error) setError(null);
              }}
              repoPrNumber={repoPrNumber}
              onRepoPrNumberChange={(val) => {
                setRepoPrNumber(val);
                if (error) setError(null);
              }}
              token={githubToken}
              onTokenChange={setGithubToken}
              isReviewing={isReviewing}
              error={error}
              onSubmit={() => {
                void handleStartReview();
              }}
              onRetry={() => {
                void handleStartReview();
              }}
              onTryDemo={handleTryDemo}
              sessionRecentPrs={sessionRecentPrs}
              onSelectRecentPr={handleSelectRecentPr}
              activeModelLabel={getModelOption(settings.model).shortLabel}
              activeThinkingLevel={settings.thinkingLevel}
              onOpenSettings={() => setSettingsOpen(true)}
              compact={Boolean(reviewResult || isReviewing)}
            />

            {isReviewing && (
              <ReviewProgress
                stageLabel={stageLabel}
                fileProgress={fileProgress}
                completedChunks={completedChunks}
                totalChunks={totalChunks}
                onCancel={handleCancel}
              />
            )}

            {!isReviewing && !reviewResult && (
              <section
                aria-label="How Hanko works"
                className="mx-auto max-w-4xl px-4 pb-16 sm:px-6"
              >
                <div className="grid grid-cols-1 gap-6 border-t border-white/[0.08] pt-10 md:grid-cols-3">
                  <div>
                    <div className="font-mono text-xs text-[#d93829]">01</div>
                    <h2 className="mt-1.5 text-sm font-semibold text-[#f0f0f4]">
                      Hunk-aware diff parsing
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#8d8d98]">
                      Skips lockfiles, binaries, generated bundles, and vendor
                      code. Tracks exact new-file line numbers and chunks large
                      diffs by hunk.
                    </p>
                  </div>
                  <div>
                    <div className="font-mono text-xs text-[#d93829]">02</div>
                    <h2 className="mt-1.5 text-sm font-semibold text-[#f0f0f4]">
                      Structured review & seal
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#8d8d98]">
                      Reports concrete bugs, security flaws, performance risks,
                      and missing tests with suggested code fixes and an
                      animated verdict seal.
                    </p>
                  </div>
                  <div>
                    <div className="font-mono text-xs text-[#d93829]">03</div>
                    <h2 className="mt-1.5 text-sm font-semibold text-[#f0f0f4]">
                      Post, evaluate, automate
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#8d8d98]">
                      Export Markdown or JSON, confirm before posting to GitHub,
                      score reviewer precision in Eval, or copy the GitHub
                      Action workflow.
                    </p>
                  </div>
                </div>
              </section>
            )}

            {!isReviewing && reviewResult && processed && (
              <div className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6">
                <SummaryCard
                  pr={reviewResult.pr}
                  summary={reviewResult.summary}
                  verdict={verdict}
                  comments={finalComments}
                  reviewedCount={reviewResult.reviewedFiles.length}
                  skippedFiles={reviewResult.skippedFiles}
                  largePrWarning={reviewResult.largePrWarning}
                  droppedSummary={{
                    outOfHunk: processed.droppedOutOfHunk,
                    duplicates: processed.droppedDuplicates,
                    lowConfidence: processed.droppedConfidence,
                    capped: processed.cappedCount,
                  }}
                  onCopyMarkdown={handleCopyMarkdown}
                  onExportJson={handleExportJson}
                  onRequestPost={() => setPostModalOpen(true)}
                  sealKey={sealKey}
                  modelUsed={reviewResult.modelUsed}
                  thinkingLevelUsed={reviewResult.thinkingLevelUsed}
                  durationMs={reviewResult.durationMs}
                  tokenUsage={reviewResult.tokenUsage}
                />

                <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[290px_minmax(0,1fr)]">
                  <FileList
                    reviewedFiles={reviewResult.reviewedFiles}
                    skippedFiles={reviewResult.skippedFiles}
                    commentCountsByFile={commentCountsByFile}
                    selectedFile={activeFileObj?.filename ?? null}
                    onSelectFile={setSelectedFile}
                  />

                  <DiffViewer
                    file={activeFileObj}
                    comments={finalComments}
                    ratings={ratings}
                    onRateComment={handleRateComment}
                  />
                </div>
              </div>
            )}
          </>
        )}

        {activeTab === 'history' && (
          <HistoryTab
            history={history}
            onOpenEntry={handleOpenHistoryEntry}
            onDeleteEntry={handleDeleteHistoryEntry}
            onClearHistory={handleClearHistory}
            onStartReview={() => handleTabChange('review')}
            onTryDemo={handleTryDemo}
          />
        )}

        {activeTab === 'eval' && (
          <EvalTab
            comments={finalComments}
            ratings={ratings}
            onRateComment={handleRateComment}
            onExportCsv={handleExportCsv}
            onTryDemo={handleTryDemo}
          />
        )}

        {activeTab === 'action' && <ActionTab />}
      </main>

      <footer className="border-t border-white/[0.06] px-4 py-5 text-center text-xs text-[#6a6a75] sm:px-6">
        Hanko · Every pull request, watched over.
      </footer>

      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onChange={setSettings}
      />

      {reviewResult && (
        <PostReviewModal
          open={postModalOpen}
          onClose={() => setPostModalOpen(false)}
          pr={reviewResult.pr}
          summary={reviewResult.summary}
          verdict={verdict}
          comments={finalComments}
          token={githubToken}
          onTokenChange={setGithubToken}
          onConfirmPost={handlePostToGitHub}
        />
      )}

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 rounded-md border border-white/[0.15] bg-[#1a1a21] px-4 py-2.5 text-xs font-medium text-[#f4f4f6] shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
