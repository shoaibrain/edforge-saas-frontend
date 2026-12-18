import { describe, it, expect, vi } from 'vitest'

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: { defaultValue?: string }) => o?.defaultValue ?? k }),
}))
vi.mock('@tanstack/react-router', () => ({
  Link: () => null,
}))

import { getQuickActionsForRole } from '../QuickActionsWidget'

describe('getQuickActionsForRole', () => {
  it('fails closed for an unresolved role', () => {
    expect(getQuickActionsForRole(null)).toEqual([])
  })

  it('returns the parent set; students and staff have Today instead (S9-07)', () => {
    const parent = getQuickActionsForRole('parent')

    expect(getQuickActionsForRole('student')).toEqual([])
    expect(parent.length).toBeGreaterThan(0)
    expect(getQuickActionsForRole('administrator')).toEqual([])
    expect(getQuickActionsForRole('educator')).toEqual([])
  })
})
