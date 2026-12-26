/** On uat a role's pages may not have landed: an assignment must never take a place away. */
import { afterEach, describe, expect, it } from 'vitest'
import { rolePlaces, v2Role } from '../nav-v2'
import { setAssigned } from '../place-assignments'

const SCHOOL = 's-1'
const staff = { globalRole: 'StandardUser', assignments: { [SCHOOL]: 'Staff' } } as never
const ids = () => {
  const { dock, more, last } = rolePlaces(v2Role(staff, SCHOOL)!)
  return [...dock, ...more, ...last].map((p) => p.id)
}

afterEach(() => setAssigned(null, []))

describe('an assignment before its pages land', () => {
  it.each(['warden', 'driver', 'helper'] as const)('keeps every staff place for a %s', (held) => {
    const before = ids()
    setAssigned(SCHOOL, [held])
    expect(v2Role(staff, SCHOOL)).toBe('staff')
    expect(ids()).toEqual(expect.arrayContaining(before))
    expect(before).toEqual(expect.arrayContaining(['leave', 'people']))
  })
})
