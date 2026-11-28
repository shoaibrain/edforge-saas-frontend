import { describe, expect, it } from 'vitest'
import type { EmploymentStatus } from '@aibrains/shared-types'
import { canEditHireDate } from '../staff-lifecycle'

const change = (previousStatus: EmploymentStatus, newStatus: EmploymentStatus) => ({ previousStatus, newStatus })

describe('canEditHireDate', () => {
  const active = { employmentStatus: 'active' as const }

  it('allows it with no history, or with only leave and suspension changes', () => {
    expect(canEditHireDate(active, [])).toBe(true)
    expect(canEditHireDate(active, [change('active', 'on_leave'), change('on_leave', 'active'), change('active', 'suspended'), change('suspended', 'active')])).toBe(true)
  })

  it('refuses it until the history has loaded', () => {
    expect(canEditHireDate(active, undefined)).toBe(false)
  })

  it('refuses it once the person has left, or has been rehired', () => {
    expect(canEditHireDate({ employmentStatus: 'resigned', terminationDate: '2026-06-01' }, [change('active', 'resigned')])).toBe(false)
    expect(canEditHireDate(active, [change('active', 'terminated'), change('terminated', 'active')])).toBe(false)
    expect(canEditHireDate(active, [change('retired', 'active')])).toBe(false)
    expect(canEditHireDate({ ...active, terminationDate: '2025-03-31' }, [])).toBe(false)
  })
})
