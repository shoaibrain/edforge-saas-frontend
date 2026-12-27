import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { discardNight, unsentNight, useNightDraft } from '../residence/useNightDraft'

const keep = (key: string, marks: Record<string, string>) => window.localStorage.setItem(`ef-night:${key}`, JSON.stringify({ marks, queued: true }))

describe('a night count kept on the device', () => {
  beforeEach(() => window.localStorage.clear())

  it('is still there after the date changes', () => {
    keep('s:r1:2027-02-10', { a: 'missing' })
    renderHook(() => useNightDraft('s:r1:2027-02-11'))
    expect(unsentNight('s:r1', '2027-02-11')).toBe('2027-02-10')
  })

  it('goes only when it is let go, and never stands in for tonight or another residence', () => {
    keep('s:r1:2027-02-11', { a: 'in' })
    keep('s:r2:2027-02-09', { a: 'in' })
    keep('s:r1:2027-02-10', { a: 'in' })
    discardNight('s:r1:2027-02-10')
    expect(unsentNight('s:r1', '2027-02-11')).toBeUndefined()
  })
})
