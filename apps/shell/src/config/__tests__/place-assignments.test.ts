/** A residence's warden or a bus's crew gets the design role's places, from what the server says they hold. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { rolePlaces, v2Role } from '../nav-v2'
import { assignedAt, setAssigned } from '../place-assignments'

// The capture build draws every approved place, so the places of pages not on uat yet can be read.
vi.mock('@edforge/abac', async (actual) => ({ ...(await actual<object>()), isSampleCapture: () => true }))

const SCHOOL = 's-1'
const staff = { globalRole: 'StandardUser', assignments: { [SCHOOL]: 'Staff' } } as never
const teacher = { globalRole: 'StandardUser', assignments: { [SCHOOL]: 'Teacher' } } as never
const ids = (role: Parameters<typeof rolePlaces>[0]) => {
  const { dock, more, last } = rolePlaces(role)
  return [...dock, ...more, ...last].map((p) => p.id)
}

afterEach(() => setAssigned(null, []))

describe('roles by assignment', () => {
  it('is plain staff without one', () => {
    expect(v2Role(staff, SCHOOL)).toBe('staff')
    expect(ids('staff')).not.toContain('night-attendance')
  })

  it('shows a warden the warden places, at that school only', () => {
    setAssigned(SCHOOL, ['warden'])
    expect(v2Role(staff, SCHOOL)).toBe('warden')
    expect(ids('warden')).toEqual(expect.arrayContaining(['today', 'care', 'night-attendance', 'rooms']))
    expect(assignedAt('s-2')).toEqual([])
    expect(v2Role({ globalRole: 'StandardUser', assignments: { 's-2': 'Staff' } } as never, 's-2')).toBe('staff')
  })

  it('keeps both sets for a teacher who is also a warden', () => {
    const before = ids('teacher')
    setAssigned(SCHOOL, ['warden'])
    expect(v2Role(teacher, SCHOOL)).toBe('teacher')
    const after = ids('teacher')
    expect(after).toEqual(expect.arrayContaining([...before, 'care', 'night-attendance', 'rooms']))
    expect(new Set(after).size).toBe(after.length)
  })

  it('leaves the organization admin as the admin', () => {
    setAssigned(SCHOOL, ['warden'])
    expect(v2Role({ globalRole: 'TenantAdmin', assignments: {} } as never, SCHOOL)).toBe('admin')
  })
})
