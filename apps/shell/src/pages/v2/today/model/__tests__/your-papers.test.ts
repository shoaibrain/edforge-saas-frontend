import { describe, expect, it } from 'vitest'
import { yourPapers } from '../your-papers'

describe('yourPapers', () => {
  it('says the teaching license in the approved words', () => {
    expect(yourPapers([{ documentId: 'd1', documentTitle: 'Teaching license', expiresOn: '2027-03-23' }], '2027-02-10')).toEqual([
      { key: 'd1', title: 'Your teaching license runs out Mar 23', sub: 'In 41 days · the school needs the renewed one on file' },
    ])
  })

  it('leaves off papers with no end, beyond 60 days, or already run out; soonest first', () => {
    const rows = yourPapers([
      { documentId: 'a', documentTitle: 'Qualification' },
      { documentId: 'b', documentTitle: 'First aid card', expiresOn: '2027-06-01' },
      { documentId: 'c', documentTitle: 'Background check', expiresOn: '2027-02-09' },
      { documentId: 'd', documentTitle: 'CPR card', expiresOn: '2027-02-11' },
      { documentId: 'e', documentTitle: 'Teaching license', expiresOn: '2027-03-23' },
    ], '2027-02-10')
    expect(rows.map((r) => [r.key, r.sub.split(' ·')[0]])).toEqual([['d', 'In 1 day'], ['e', 'In 41 days']])
  })
})
