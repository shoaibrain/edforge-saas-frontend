/**
 * Making the bills: one run per invoice label (several months make one
 * invoice per month), each drafts first; Issue then issues what was made.
 * A label's failure stops the run and says which labels were made. Each
 * label keeps its own idempotency key, so a retry never bills twice.
 */
export interface LabelResult {
  label: string
  created: number
  skipped: number
  failed: number
  invoiceIds: string[]
}

export interface RunOutcome {
  labels: LabelResult[]
  issued: number
  /** Drafts that stayed drafts when issuing. */
  issueFailed: string[]
  /** The label that failed, and why; the labels before it were made. */
  error?: { label: string; message: string }
  /** Issuing stopped without an answer: how many were issued is not known. */
  issueError?: string
}

/** A stop already put in words for the person (the app's own copy, never the server's text). */
export class BillNotice extends Error {}

/** A label that stopped part-way: what its earlier groups made is kept and reported. */
export class PartialRunError extends Error {
  constructor(
    readonly made: Omit<LabelResult, 'label'>,
    readonly cause: unknown,
  ) {
    super(cause instanceof Error ? cause.message : 'stopped')
  }
}

export interface RunDeps {
  /** Makes the label's drafts; resolves when they exist (a background job is waited on). */
  make: (label: string) => Promise<Omit<LabelResult, 'label'>>
  issue: (invoiceIds: string[]) => Promise<{ issued: number; failedIds: string[] }>
  describe: (err: unknown) => string
  /** Why issuing stopped, in words; `describe` when absent. */
  describeIssue?: (err: unknown) => string
}

export async function runBills(labels: readonly string[], issue: boolean, deps: RunDeps, onLabel?: (label: string, index: number) => void): Promise<RunOutcome> {
  const out: RunOutcome = { labels: [], issued: 0, issueFailed: [] }
  for (const [i, label] of labels.entries()) {
    onLabel?.(label, i)
    try {
      out.labels.push({ label, ...(await deps.make(label)) })
    } catch (err) {
      const partial = err instanceof PartialRunError ? err : null
      if (partial && partial.made.created + partial.made.skipped + partial.made.failed > 0) out.labels.push({ label, ...partial.made })
      out.error = { label, message: deps.describe(partial ? partial.cause : err) }
      break
    }
  }
  const ids = out.labels.flatMap((l) => l.invoiceIds)
  if (issue && ids.length > 0) {
    try {
      const result = await deps.issue(ids)
      out.issued = result.issued
      out.issueFailed = result.failedIds
    } catch (err) {
      out.issueError = (deps.describeIssue ?? deps.describe)(err)
    }
  }
  return out
}

/** Waits on a background generate job until it ends. */
export async function waitForJob<J extends { status: string }>(read: () => Promise<J>, pause: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)), every = 2000, limit = 900): Promise<J> {
  for (let i = 0; i < limit; i++) {
    const job = await read()
    if (job.status === 'succeeded' || job.status === 'failed') return job
    await pause(every)
  }
  throw new Error('job timed out')
}
