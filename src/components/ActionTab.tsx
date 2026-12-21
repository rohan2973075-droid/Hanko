import { useState } from 'react';
import { Check, Copy, ShieldAlert } from 'lucide-react';
import {
  buildStandaloneNodeScript,
  buildWorkflowYaml,
} from '../utils/githubActionTemplates';

function CopyableCodeBlock({
  title,
  filename,
  code,
}: {
  title: string;
  filename: string;
  code: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be blocked in sandboxed frames
    }
  };

  return (
    <div className="overflow-hidden rounded-lg border border-white/[0.1] bg-[#0e0e11]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#141418] px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-[#ececf0]">{title}</h2>
          <p className="font-mono text-xs text-[#8a8a95]">{filename}</p>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-white/[0.14] bg-[#1b1b22] px-3 py-1.5 text-xs font-medium text-[#e4e4e8] transition-colors hover:border-white/[0.24] hover:bg-[#24242c]"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-[#4ade80]" aria-hidden="true" />
          ) : (
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{copied ? 'Copied' : 'Copy file'}</span>
        </button>
      </div>
      <pre className="max-h-[460px] overflow-auto p-4 font-mono text-xs leading-relaxed text-[#d4d4de]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function ActionTab() {
  const workflowYaml = buildWorkflowYaml();
  const nodeScript = buildStandaloneNodeScript();

  return (
    <section
      aria-label="GitHub Action setup"
      className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6"
    >
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#f4f4f6]">
          GitHub Action
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-[#8e8e98]">
          Run the exact same Hanko diff preprocessing, structured Gemini review,
          and hunk-validated commenting pipeline automatically on every pull
          request.
        </p>
      </div>

      {/* Security note for forks & untrusted code */}
      <div className="flex items-start gap-3 rounded-lg border border-[#d93829]/40 bg-[#d93829]/10 p-4">
        <ShieldAlert
          className="mt-0.5 h-5 w-5 shrink-0 text-[#ff7b72]"
          aria-hidden="true"
        />
        <div className="space-y-1 text-xs leading-relaxed text-[#f5d0cc]">
          <p className="font-semibold text-white">
            Security notice for pull requests from forks
          </p>
          <p>
            GitHub does not expose repository secrets (including{' '}
            <code className="font-mono text-white">GEMINI_API_KEY</code>) to{' '}
            <code className="font-mono text-white">pull_request</code> workflows
            triggered from external forks. Never execute untrusted PR code inside
            a privileged workflow: this template checks out only the base commit
            scripts and reads diffs purely as text through the GitHub REST API.
          </p>
        </div>
      </div>

      <CopyableCodeBlock
        title="Workflow definition"
        filename=".github/workflows/hanko.yml"
        code={workflowYaml}
      />

      <CopyableCodeBlock
        title="Standalone review script"
        filename="scripts/hanko-review.mjs"
        code={nodeScript}
      />

      <div className="rounded-lg border border-white/[0.08] bg-[#111114] p-5">
        <h2 className="text-sm font-semibold text-[#ececf0]">
          Architecture overview
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-4 text-xs leading-relaxed text-[#9a9aa6] md:grid-cols-3">
          <div>
            <div className="font-semibold text-[#e4e4e8]">
              1. Fetch & preprocess
            </div>
            <p className="mt-1">
              Fetches PR metadata and paginated changed files, skips lockfiles,
              generated/minified/vendor assets, images, and binaries, then parses
              unified diff hunks and records valid new-file lines.
            </p>
          </div>
          <div>
            <div className="font-semibold text-[#e4e4e8]">
              2. Structured Gemini pass
            </div>
            <p className="mt-1">
              Chunks large files by hunk to stay inside token budgets. Wraps PR
              titles, descriptions, and diffs in{' '}
              <code className="font-mono text-[#d4d4de]">
                &lt;untrusted_pr_data&gt;
              </code>{' '}
              delimiters and enforces JSON schema output with retry and backoff.
            </p>
          </div>
          <div>
            <div className="font-semibold text-[#e4e4e8]">
              3. Post-process & seal
            </div>
            <p className="mt-1">
              Drops off-hunk comments, deduplicates near-duplicates, filters by
              confidence and focus areas, sorts by severity, caps the total, and
              stamps the verdict seal.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
