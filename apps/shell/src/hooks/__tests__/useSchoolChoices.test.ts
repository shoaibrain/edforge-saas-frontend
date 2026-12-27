/** Which schools a person can switch between: a family with children at two schools gets both, work keeps to work. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'

const state = vi.hoisted(() => ({ assignments: {} as Record<string, string>, active: 'a' }))

vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: [{ id: 'a' }, { id: 'b' }, { id: 'c' }], isLoading: false }) }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: state.active, isSchoolTransitioning: false }) }))
vi.mock('../../stores/auth.store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: { tenantId: 't', globalRole: 'StandardUser', assignments: state.assignments } }),
}))
vi.mock('../../services/tenant.service', () => ({ tenantService: { getSchools: vi.fn() } }))
vi.mock('../../lib/shell-context', () => ({ useShell: () => ({ setActiveSchool: vi.fn() }) }))

import { useSchoolChoices } from '../useSchoolChoices'

const ids = () => renderHook(() => useSchoolChoices()).result.current.schools.map((s) => s.id)

describe('useSchoolChoices', () => {
  beforeEach(() => Object.assign(state, { assignments: {}, active: 'a' }))

  it('gives a parent each school a child is at', () => {
    state.assignments = { a: 'Parent', b: 'Parent' }
    expect(ids()).toEqual(['a', 'b'])
  })

  it('keeps a teacher who is also a parent elsewhere to their work schools', () => {
    state.assignments = { a: 'Teacher', b: 'Parent' }
    expect(ids()).toEqual(['a'])
  })
})
