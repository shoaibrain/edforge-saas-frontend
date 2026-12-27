import { describe, expect, it } from 'vitest'
import { goldenNames, goldenPage } from '../GoldenPage'

const Paper = () => null
const loaders = { paper: () => Promise.resolve({ default: Paper }), list: () => Promise.resolve({ default: Paper }) }

describe('golden pages (/dev/golden/<name>)', () => {
  it('lists the pages the folder holds, by name', () => {
    expect(goldenNames(loaders)).toEqual(['list', 'paper'])
  })

  it('gives the same page for the same name and none for a name it does not hold', () => {
    expect(goldenPage('paper', loaders)).toBe(goldenPage('paper', loaders))
    expect(goldenPage('missing', loaders)).toBeNull()
  })
})
