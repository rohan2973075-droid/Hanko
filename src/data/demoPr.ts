import type {
  PullRequestMeta,
  RawPrFile,
  ReviewComment,
  ReviewResult,
} from '../types/review';
import { DEFAULT_MODEL_ID } from '../constants/models';
import { preprocessPrFiles } from '../utils/diffPipeline';

export const DEMO_PR_META: PullRequestMeta = {
  owner: 'acme',
  repo: 'ledger-api',
  pullNumber: 412,
  title: 'Add invoice export endpoint and search filter',
  body: 'Introduces filtered invoice search, pagination helper updates, webhook signing configuration, and customer display name mapping for CSV exports.',
  author: 'k-tanaka',
  baseBranch: 'main',
  headBranch: 'feat/invoice-export',
  htmlUrl: 'https://github.com/acme/ledger-api/pull/412',
  additions: 67,
  deletions: 12,
  changedFiles: 7,
  isDemo: true,
};

export const DEMO_RAW_FILES: RawPrFile[] = [
  {
    filename: 'src/routes/invoices.ts',
    status: 'modified',
    additions: 22,
    deletions: 3,
    changes: 25,
    patch: `@@ -14,10 +14,29 @@ export async function listInvoices(req: Request, res: Response) {
   const tenantId = req.user.tenantId;
   const status = String(req.query.status ?? 'all');
   const query = String(req.query.q ?? '').trim();
+  const page = Number(req.query.page ?? 1);
+  const pageSize = Number(req.query.pageSize ?? 25);
 
-  const rows = await db.query(
-    'SELECT id, number, total_cents, status FROM invoices WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 50',
-    [tenantId],
-  );
-  return res.json({ items: rows.rows });
+  const searchClause = query
+    ? \` AND (invoice_number ILIKE '%\${query}%' OR customer_name ILIKE '%\${query}%')\`
+    : '';
+
+  const sql = \`
+    SELECT id, invoice_number, customer_name, total_cents, status, created_at
+    FROM invoices
+    WHERE tenant_id = '\${tenantId}'\${searchClause}
+    ORDER BY created_at DESC
+  \`;
+
+  const rows = await db.query(sql);
+  const items = paginateSlice(rows.rows, page, pageSize);
+  const mapped = items.map((row) => ({
+    ...row,
+    customerLabel: formatCustomerLabel(row.customer),
+    statusFilter: status,
+  }));
+
+  return res.json({ items: mapped, total: rows.rows.length });
 }`,
  },
  {
    filename: 'src/config/auth.ts',
    status: 'modified',
    additions: 11,
    deletions: 2,
    changes: 13,
    patch: `@@ -1,9 +1,18 @@
 export interface WebhookConfig {
   signingSecret: string;
   toleranceSeconds: number;
+  exportTokenHeader: string;
 }
 
-export const webhookConfig: WebhookConfig = {
-  signingSecret: process.env.WEBHOOK_SECRET ?? '',
-  toleranceSeconds: 300,
-};
+export const webhookConfig: WebhookConfig = {
+  signingSecret: process.env.WEBHOOK_SECRET || 'DEMO_PLACEHOLDER_NOT_A_REAL_SECRET_0000',
+  toleranceSeconds: 300,
+  exportTokenHeader: 'x-export-signature',
+};
+
+export function verifyExportHeader(provided: string | undefined): boolean {
+  if (!provided) return false;
+  return provided === webhookConfig.signingSecret;
+}`,
  },
  {
    filename: 'src/utils/paginate.ts',
    status: 'added',
    additions: 19,
    deletions: 0,
    changes: 19,
    patch: `@@ -0,0 +1,19 @@
+export function paginateSlice<T>(items: T[], page: number, pageSize: number): T[] {
+  const safePage = Math.max(1, page);
+  const safeSize = Math.max(1, Math.min(pageSize, 100));
+  const start = (safePage - 1) * safeSize;
+  const end = start + safeSize;
+  const out: T[] = [];
+
+  for (let i = start; i <= end && i < items.length; i++) {
+    out.push(items[i]);
+  }
+
+  return out;
+}
+
+export function getPageCount(total: number, pageSize: number): number {
+  const safeSize = Math.max(1, pageSize);
+  const count = Math.ceil(total / safeSize);
+  return count;
+}`,
  },
  {
    filename: 'src/services/customerMapper.ts',
    status: 'modified',
    additions: 15,
    deletions: 7,
    changes: 22,
    patch: `@@ -4,14 +4,22 @@ export interface CustomerRecord {
   billingAddress?: {
     city?: string;
     country?: string;
   } | null;
 }
 
-export function formatCustomerLabel(customer: CustomerRecord | null): string {
-  if (!customer) {
-    return 'Unknown Customer';
-  }
-  return customer.displayName;
-}
+export function formatCustomerLabel(customer: CustomerRecord | null | undefined): string {
+  const city = customer.billingAddress.city.trim();
+  const name = customer.displayName.trim();
+  return city ? \`\${name} (\${city})\` : name;
+}
+
+export function buildExportRow(invoiceNumber: string, customer: CustomerRecord | null) {
+  return {
+    invoiceNumber,
+    customerLabel: formatCustomerLabel(customer),
+    country: customer?.billingAddress?.country ?? 'US',
+  };
+}`,
  },
  {
    filename: 'package-lock.json',
    status: 'modified',
    additions: 184,
    deletions: 92,
    changes: 276,
    patch: '@@ -1,4 +1,4 @@\n {\n   "name": "ledger-api"\n }',
  },
  {
    filename: 'dist/invoices.min.js',
    status: 'added',
    additions: 1,
    deletions: 0,
    changes: 1,
    patch: '@@ -0,0 +1,1 @@\n+export const a=1;',
  },
  {
    filename: 'assets/invoice-stamp.png',
    status: 'added',
    additions: 0,
    deletions: 0,
    changes: 0,
  },
];

export const DEMO_RAW_COMMENTS: ReviewComment[] = [
  {
    id: 'demo-c1',
    file: 'src/routes/invoices.ts',
    line: 27,
    severity: 'critical',
    category: 'security',
    title: 'SQL injection via interpolated search and tenant parameters',
    body: 'User-supplied `query` and `tenantId` are interpolated directly into the SQL string instead of using parameterized placeholders. An attacker can break out of the single-quoted literal to bypass tenant isolation or exfiltrate arbitrary database rows.',
    suggestion: `const params: unknown[] = [tenantId];
let sql = \`
  SELECT id, invoice_number, customer_name, total_cents, status, created_at
  FROM invoices
  WHERE tenant_id = $1
\`;
if (query) {
  params.push(\`%\${query}%\`);
  sql += \` AND (invoice_number ILIKE $2 OR customer_name ILIKE $2)\`;
}
sql += ' ORDER BY created_at DESC LIMIT $' + (params.length + 1) + ' OFFSET $' + (params.length + 2);
params.push(pageSize, (page - 1) * pageSize);`,
    confidence: 0.98,
  },
  {
    id: 'demo-c2',
    file: 'src/config/auth.ts',
    line: 8,
    severity: 'critical',
    category: 'security',
    title: 'Hardcoded fallback signing secret committed to source',
    body: 'Falling back to a hardcoded secret string (shown here with a fake demo placeholder) allows anyone with repository access to forge export signatures whenever `WEBHOOK_SECRET` is unset in an environment. Fail fast at startup instead of silently using a committed key.',
    suggestion: `const signingSecret = process.env.WEBHOOK_SECRET;
if (!signingSecret) {
  throw new Error('WEBHOOK_SECRET environment variable must be configured.');
}

export const webhookConfig: WebhookConfig = {
  signingSecret,
  toleranceSeconds: 300,
  exportTokenHeader: 'x-export-signature',
};`,
    confidence: 0.97,
  },
  {
    id: 'demo-c3',
    file: 'src/services/customerMapper.ts',
    line: 11,
    severity: 'high',
    category: 'bug',
    title: 'Missing null checks on customer and billingAddress',
    body: 'The previous null guard was removed, yet `customer` is typed `CustomerRecord | null | undefined` and `billingAddress` / `city` are optional. Calling `formatCustomerLabel(null)` or passing a customer without a city will throw a runtime `TypeError` during export.',
    suggestion: `export function formatCustomerLabel(customer: CustomerRecord | null | undefined): string {
  if (!customer) {
    return 'Unknown Customer';
  }
  const city = customer.billingAddress?.city?.trim();
  const name = customer.displayName.trim();
  return city ? \`\${name} (\${city})\` : name;
}`,
    confidence: 0.96,
  },
  {
    id: 'demo-c4',
    file: 'src/utils/paginate.ts',
    line: 8,
    severity: 'high',
    category: 'bug',
    title: 'Off-by-one loop returns pageSize + 1 items',
    body: 'Using `i <= end` makes the upper bound inclusive, so requesting `pageSize = 25` returns 26 rows and overlaps the first row of the next page. Switch to a strict `< end` bound or use `items.slice(start, end)`.',
    suggestion: `  for (let i = start; i < end && i < items.length; i++) {
    out.push(items[i]);
  }`,
    confidence: 0.95,
  },
  {
    id: 'demo-c5',
    file: 'src/routes/invoices.ts',
    line: 31,
    severity: 'medium',
    category: 'performance',
    title: 'Unbounded table scan before in-memory pagination',
    body: 'Fetching every invoice row for a tenant and slicing in Node memory will spike latency and RAM as account histories grow. Apply `LIMIT` and `OFFSET` directly in SQL and select a separate `COUNT(*)` only when totals are required.',
    suggestion: `const countRes = await db.query('SELECT COUNT(*)::int AS total FROM invoices WHERE tenant_id = $1', [tenantId]);
const total = countRes.rows[0]?.total ?? 0;`,
    confidence: 0.87,
  },
  {
    id: 'demo-c6',
    file: 'src/config/auth.ts',
    line: 15,
    severity: 'medium',
    category: 'security',
    title: 'Non-constant-time secret comparison',
    body: 'Direct string equality (`===`) leaks prefix timing differences when checking webhook or export signatures. Use `crypto.timingSafeEqual` over equal-length UTF-8 buffers.',
    suggestion: `import { timingSafeEqual } from 'node:crypto';

export function verifyExportHeader(provided: string | undefined): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(webhookConfig.signingSecret, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}`,
    confidence: 0.82,
  },
  {
    id: 'demo-c7',
    file: 'src/utils/paginate.ts',
    line: 1,
    severity: 'low',
    category: 'test',
    title: 'Missing unit tests for pagination boundary cases',
    body: 'This new helper handles page clamping, max size capping, and empty/partial final pages without accompanying unit tests. Add tests covering `page = 0`, `pageSize > 100`, and exact-multiple totals.',
    suggestion: `// src/utils/paginate.test.ts
assert.equal(paginateSlice([1, 2, 3, 4], 1, 2).length, 2);
assert.deepEqual(paginateSlice([1, 2, 3], 2, 2), [3]);`,
    confidence: 0.74,
  },
  {
    id: 'demo-c8',
    file: 'src/utils/paginate.ts',
    line: 17,
    severity: 'nit',
    category: 'readability',
    title: 'Return Math.ceil directly without temporary variable',
    body: 'Assigning `count` only to return it immediately on the next line adds minor visual noise.',
    suggestion: `  return Math.ceil(total / safeSize);`,
    confidence: 0.68,
  },
];

export function buildDemoReviewResult(): ReviewResult {
  const preprocessed = preprocessPrFiles(DEMO_RAW_FILES);
  return {
    pr: DEMO_PR_META,
    summary:
      'This pull request introduces critical security risks (SQL injection on invoice search and a hardcoded fallback signing secret) alongside two functional bugs: an off-by-one pagination loop and removed null guards in customer label formatting. Address the blocking findings and add SQL-level pagination before merging.',
    verdict: 'blocking',
    rawComments: DEMO_RAW_COMMENTS,
    reviewedFiles: preprocessed.reviewedFiles,
    skippedFiles: preprocessed.skippedFiles,
    largePrWarning: preprocessed.largePrWarning,
    modelUsed: DEFAULT_MODEL_ID,
    reviewedAt: new Date().toISOString(),
  };
}
