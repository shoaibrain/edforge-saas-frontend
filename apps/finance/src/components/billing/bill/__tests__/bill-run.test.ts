import { describe, it, expect, vi } from 'vitest'
import { PartialRunError, runBills, waitForJob } from '../bill-run'

const made = (ids: string[]) => ({ created: ids.length, skipped: 0, failed: 0, invoiceIds: ids })

describe('runBills', () => {
  it('makes one run per label, then issues everything made', async () => {
    const make = vi.fn().mockResolvedValueOnce(made(['a'])).mockResolvedValueOnce(made(['b', 'c']))
    const issue = vi.fn().mockResolvedValue({ issued: 3, failedIds: [] })
    const out = await runBills(['Mangsir 2083', 'Poush 2083'], true, { make, issue, describe: String })
    expect(make).toHaveBeenNthCalledWith(1, 'Mangsir 2083')
    expect(issue).toHaveBeenCalledWith(['a', 'b', 'c'])
    expect(out.issued).toBe(3)
  })

  it('stops at a failed label, names it, and still issues what was made', async () => {
    const make = vi.fn().mockResolvedValueOnce(made(['a'])).mockRejectedValueOnce(new Error('boom'))
    const issue = vi.fn().mockResolvedValue({ issued: 1, failedIds: [] })
    const out = await runBills(['Mangsir 2083', 'Poush 2083', 'Magh 2083'], true, { make, issue, describe: (e) => (e as Error).message })
    expect(make).toHaveBeenCalledTimes(2)
    expect(out.error).toEqual({ label: 'Poush 2083', message: 'boom' })
    expect(out.labels.map((l) => l.label)).toEqual(['Mangsir 2083'])
    expect(issue).toHaveBeenCalledWith(['a'])
  })

  it('a label that stops part-way keeps and issues what its earlier groups made', async () => {
    const make = vi.fn().mockRejectedValueOnce(new PartialRunError(made(['a', 'b']), new Error('group 2 refused')))
    const issue = vi.fn().mockResolvedValue({ issued: 2, failedIds: [] })
    const out = await runBills(['Mangsir 2083'], true, { make, issue, describe: (e) => (e as Error).message })
    expect(out.labels).toEqual([{ label: 'Mangsir 2083', created: 2, skipped: 0, failed: 0, invoiceIds: ['a', 'b'] }])
    expect(out.error).toEqual({ label: 'Mangsir 2083', message: 'group 2 refused' })
    expect(issue).toHaveBeenCalledWith(['a', 'b'])
  })

  it('an issue call that rejects ends the run with the reason, never a count', async () => {
    const issue = vi.fn().mockRejectedValue(new Error('offline'))
    const out = await runBills(['Year 2083'], true, { make: async () => made(['a']), issue, describe: (e) => (e as Error).message })
    expect(out.issueError).toBe('offline')
    expect(out.issued).toBe(0)
    expect(out.issueFailed).toEqual([])
  })

  it('drafts are not issued', async () => {
    const issue = vi.fn()
    await runBills(['Year 2083'], false, { make: async () => made(['a']), issue, describe: String })
    expect(issue).not.toHaveBeenCalled()
  })
})

describe('waitForJob', () => {
  it('reads until the job ends', async () => {
    const read = vi.fn().mockResolvedValueOnce({ status: 'running' }).mockResolvedValueOnce({ status: 'succeeded' })
    expect(await waitForJob(read, async () => {})).toEqual({ status: 'succeeded' })
    expect(read).toHaveBeenCalledTimes(2)
  })
})
