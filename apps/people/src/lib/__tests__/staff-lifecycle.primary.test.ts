/** A missing primary assignment is put back at the staff member's own school, with the job they hold. */
import { describe, expect, it } from 'vitest'
import { primaryRepair } from '../staff-lifecycle'

const SCHOOL = '7d4a1f9e-2b3c-4d5e-8f60-112233445566'
const OTHER = '9c1b2a3d-4e5f-4a6b-8c7d-0e1f2a3b4c5d'
const staff = (over: Record<string, unknown> = {}) => ({ primarySchoolId: SCHOOL, role: 'teacher', hireDate: '2026-04-14T00:00:00.000Z', employmentStatus: 'active', ...over }) as never
const row = (over: Record<string, unknown> = {}) => ({ assignmentId: 'a-1', schoolId: SCHOOL, isPrimary: false, assignmentStatus: 'active', ...over }) as never

describe('primaryRepair', () => {
  it('needs nothing when an active primary assignment is there', () => {
    expect(primaryRepair(staff(), [row({ isPrimary: true })], '2026-11-29')).toBeNull()
  })

  it('adds one at the record\'s school with the job, from the start date', () => {
    expect(primaryRepair(staff({ departmentId: 'dept-1', title: 'English' }), [], '2026-11-29')).toEqual({
      kind: 'create',
      data: { schoolId: SCHOOL, role: 'teacher', isPrimary: true, beginDate: '2026-04-14', fullTimeEquivalency: 1, departmentId: 'dept-1', positionTitle: 'English' },
    })
    expect(primaryRepair(staff({ hireDate: undefined }), [row({ schoolId: OTHER })], '2026-11-29')).toMatchObject({ kind: 'create', data: { schoolId: SCHOOL, beginDate: '2026-11-29' } })
  })

  it('makes the assignment already at the school primary instead of adding a second', () => {
    expect(primaryRepair(staff(), [row()], '2026-11-29')).toEqual({ kind: 'promote', assignmentId: 'a-1' })
  })

  it('does not count an ended primary assignment', () => {
    expect(primaryRepair(staff(), [row({ isPrimary: true, assignmentStatus: 'ended' })], '2026-11-29')).toMatchObject({ kind: 'create' })
  })

  it('offers nothing where the server would refuse: employment ended or suspended, or archived', () => {
    for (const employmentStatus of ['terminated', 'resigned', 'retired', 'suspended']) expect(primaryRepair(staff({ employmentStatus }), [], '2026-11-29')).toBeNull()
    expect(primaryRepair(staff({ archivedAt: '2026-10-01T00:00:00.000Z' }), [], '2026-11-29')).toBeNull()
  })
})
