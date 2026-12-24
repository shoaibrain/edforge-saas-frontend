import { describe, expect, it } from 'vitest'
import { understand } from '../understand'

describe('understand', () => {
  it.each([
    ['pay ethan', 'pay', 'ethan'],
    ['take a payment from  Ethan Carter', 'pay', 'Ethan Carter'],
    ['inv 0412', 'invoice', '0412'],
    ['INV-2026-0412', 'invoice', '2026-0412'],
    ['8b', 'class', '8 B'],
    ['Grade 11 b', 'class', '11 B'],
    ['  eth ', 'plain', 'eth'],
    ['8', 'plain', '8'],
    ['pay', 'plain', 'pay'],
    ['13b', 'plain', '13b'],
    ['(970) 555-0112', 'plain', '(970) 555-0112'],
  ])('reads "%s" as %s', (query, kind, term) => {
    expect(understand(query)).toEqual({ kind, term })
  })
})
