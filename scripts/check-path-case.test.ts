// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { caseClashes } from './check-path-case.mjs'

describe('paths that differ only by letter case', () => {
  it('a file beside a folder of its name', () => {
    expect(caseClashes(['ui/Overview.tsx', 'ui/overview/index.ts'])).toEqual([['ui/Overview.tsx', 'ui/overview']])
  })

  it('two files, or two folders', () => {
    expect(caseClashes(['a/Read.md', 'a/read.md'])).toHaveLength(1)
    expect(caseClashes(['Kit/a.ts', 'kit/b.ts'])).toEqual([['Kit', 'kit']])
  })

  it('allows one spelling used twice, and different names', () => {
    expect(caseClashes(['ui/overview.ts', 'ui/overview/index.ts', 'ui/OverviewPanel.tsx', 'ui/a.test.ts', 'ui/A.ts.snap'])).toEqual([])
  })
})
