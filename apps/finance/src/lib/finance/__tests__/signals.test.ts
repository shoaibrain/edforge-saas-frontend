import { describe, it, expect } from 'vitest'
import { looksLikeTest } from '../signals'

describe('looks like a test record', () => {
  it('flags trial names and leaves real ones', () => {
    for (const name of ['CP4 probe fee #fdcb7k', 'Smoke Student', 'Zz Costredesign', 'Import_49159', 'Test fee']) expect(looksLikeTest(name)).toBe(true)
    for (const name of ['Aarohi Jaiswal', 'Computer Lab Fee', 'Testament Shrestha', null]) expect(looksLikeTest(name)).toBe(false)
  })
})
