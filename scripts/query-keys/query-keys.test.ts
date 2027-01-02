/**
 * Two reads cached under one name must return the same thing: whichever answers
 * first is what the other gets. On 27 Dec a teacher's own staff id and their
 * whole account shared a name, and their classes read as none.
 *
 * reviewed.json lists the names read in more than one way that were checked to
 * hold the same data, with the files that do it. A new name, or a new file on a
 * listed one, fails here: check what it returns, then either give it a name of
 * its own or add it to the list.
 */
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error a plain script
import { sharedNames } from './collect.mjs'
import reviewed from './reviewed.json'

describe('cached read names', () => {
  const { shared, total } = sharedNames(resolve(__dirname, '../..')) as { shared: Record<string, string[]>; total: number }

  it('looks at the reads', () => {
    expect(total).toBeGreaterThan(500)
  })

  it('has no name read a second way that nobody has checked', () => {
    const known = reviewed as Record<string, string[]>
    const unchecked = Object.entries(shared).flatMap(([name, files]) => files.filter((f) => !known[name]?.includes(f)).map((f) => `${name} in ${f}`))
    expect(unchecked).toEqual([])
  })
})
