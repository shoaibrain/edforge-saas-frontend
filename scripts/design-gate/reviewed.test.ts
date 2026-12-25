// @vitest-environment node
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { intoUat, readReviewed, readSwitchedOn, reviewedPages, switchedOn } from './reviewed.mjs'

const HEAD = 'a'.repeat(40)
const list = [{ pr: 7, head: HEAD, verdict: 'PR-7-aaaaaaa.md', pages: ['people-leave-leave'] }]
const files = ['apps/people/src/a.tsx', 'apps/people/src/b.tsx']
/** The content at the reviewed head, and at HEAD with `changed` files. */
const repo = (changed: string[] = [], holds = true) => (rev: string, file: string) => {
  if (rev === HEAD && !holds) return ''
  return rev === 'HEAD' && changed.includes(file) ? 'new' : 'same'
}
const excused = (over: Partial<Parameters<typeof reviewedPages>[1]> = {}) => [...reviewedPages(list, { files, filesAt: () => files, blobAt: repo(), pr: 7, ...over }).keys()]

describe('a reviewed exception to check 2b', () => {
  it('excuses its pages while the branch’s files are as reviewed', () => {
    expect(excused()).toEqual(['people-leave-leave'])
    expect(excused({ pr: undefined })).toEqual(['people-leave-leave'])
  })

  it('stops counting once a file changes again', () => {
    expect(excused({ blobAt: repo(['apps/people/src/b.tsx']) })).toEqual([])
  })

  it('stops counting when a reviewed change is put back to uat’s', () => {
    // The file leaves the branch's diff, and HEAD no longer has what was reviewed.
    const blobAt = repo(['apps/people/src/b.tsx'])
    expect(excused({ files: ['apps/people/src/a.tsx'], blobAt })).toEqual([])
  })

  it('stops counting when a reviewed new file is deleted', () => {
    const blobAt = (rev: string, file: string) => (rev === 'HEAD' && file === 'apps/people/src/b.tsx' ? '' : 'same')
    expect(excused({ files: ['apps/people/src/a.tsx'], blobAt })).toEqual([])
  })

  it('counts for its own pull request only', () => {
    expect(excused({ pr: 8 })).toEqual([])
  })

  it('does not count when the reviewed head is not there', () => {
    expect(excused({ blobAt: repo([], false) })).toEqual([])
  })
})

it('the committed list is well formed', () => {
  expect(readReviewed(fileURLToPath(new URL('./reviewed.json', import.meta.url))).length).toBeGreaterThan(0)
})

describe('a page switched on for uat before it is fully mapped', () => {
  const entry = { page: 'people-leave-leave', checker: 'Check the new module pages', pr: 7, verdict: 'PR-7-aaaaaaa.md', from: '2026-12-25', until: '2026-12-29' }
  const write = (list: unknown) => {
    const file = join(mkdtempSync(join(tmpdir(), 'sw-')), 'switched-on.json')
    writeFileSync(file, JSON.stringify(list))
    return file
  }

  it('needs a page, a checker, a verdict and an expiry at most a week out', () => {
    expect(readSwitchedOn(write([entry]))).toHaveLength(1)
    for (const bad of [{ checker: ' ' }, { verdict: 'PR-8-aaaaaaa.md' }, { until: undefined }, { until: '2027-01-30' }, { page: 'people-leave-leave--empty' }]) {
      expect(() => readSwitchedOn(write([{ ...entry, ...bad }]))).toThrow(/entry 1/)
    }
  })

  it('holds through its last day and not after', () => {
    expect([...switchedOn([entry], '2026-12-29').keys()]).toEqual(['people-leave-leave'])
    expect(switchedOn([entry], '2026-12-30').size).toBe(0)
    expect(switchedOn([entry], '2026-12-24').size).toBe(0)
  })

  it('counts on the way into uat only', () => {
    const ci = { GITHUB_ACTIONS: 'true' }
    expect(intoUat({ ...ci, GITHUB_BASE_REF: 'uat' }, 'origin/uat')).toBe(true)
    expect(intoUat({ ...ci, GITHUB_REF_NAME: 'uat', BASE_BRANCH: 'main' }, 'origin/main')).toBe(true)
    expect(intoUat({ ...ci, GITHUB_BASE_REF: 'main', GITHUB_REF_NAME: 'uat' }, 'origin/uat')).toBe(false)
    expect(intoUat({ ...ci, GITHUB_REF_NAME: 'main' }, 'origin/uat')).toBe(false)
    expect(intoUat({ BASE_BRANCH: 'main' }, 'origin/uat')).toBe(false)
    expect(intoUat({}, 'origin/uat')).toBe(true)
  })
})
