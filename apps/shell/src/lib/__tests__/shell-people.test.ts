import { describe, expect, it } from 'vitest'
import { isTransportCrew, roleLineOf } from '../shell-people'

const at = (role: string) => ({ globalRole: 'StandardUser', assignments: { 'school-1': role } }) as unknown as Parameters<typeof roleLineOf>[0]
const key = (k: string) => k

describe('the line under a person’s name', () => {
  it('titles a school nurse as the design does', () => {
    expect(roleLineOf(at('Nurse'), 'school-1', undefined, key)).toBe('userMenu.schoolNurse')
  })

  it('names every other role as access does', () => {
    expect(roleLineOf(at('Teacher'), 'school-1', undefined, key)).toBe('settings:usersAccess.schoolRole.Teacher')
  })
})

describe('bus crew', () => {
  it('is the server’s crew role at this school, alone or beside another', () => {
    expect(isTransportCrew(at('TransportCrew'), 'school-1')).toBe(true)
    expect(isTransportCrew({ ...at('Parent'), schoolRoles: { 'school-1': ['Parent', 'TransportCrew'] } } as never, 'school-1')).toBe(true)
    expect(isTransportCrew(at('TransportCrew'), 'school-2')).toBe(false)
    expect(isTransportCrew(at('Parent'), 'school-1')).toBe(false)
  })
})
