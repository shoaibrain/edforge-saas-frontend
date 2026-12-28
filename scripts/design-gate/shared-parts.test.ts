import { describe, expect, it } from 'vitest'

import { sharedAndPage } from './shared-parts.mjs'

const page = 'apps/finance/src/pages/v2/billing/invoices.tsx'
const list = 'packages/ui/src/components/list.tsx'
const frame = 'apps/shell/src/components/layout/TopBar.tsx'

describe('shared part and page in one change', () => {
  it('warns once for each owner', () => {
    const lines = sharedAndPage([page, list, frame], 'claude/x')
    expect(lines).toHaveLength(2)
    expect(lines[0]).toContain('Build the dock and app frame')
    expect(lines[1]).toContain('Build the list and record layouts')
  })

  it('says nothing for a part alone, a page alone or the map', () => {
    expect(sharedAndPage([list, frame])).toEqual([])
    expect(sharedAndPage([page, 'scripts/design-parity/map.json'])).toEqual([])
  })

  it('leaves merge batches alone', () => {
    expect(sharedAndPage([page, list], 'claude/uat-batch-26g')).toEqual([])
  })
})
