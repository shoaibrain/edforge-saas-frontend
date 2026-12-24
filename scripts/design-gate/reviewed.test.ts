// @vitest-environment node
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { readReviewed, reviewedPages } from './reviewed.mjs'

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
