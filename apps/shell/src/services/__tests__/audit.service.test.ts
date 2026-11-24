/**
 * Route-shape guard for the audit trails: exact paths and params, with unset
 * filters left out rather than sent empty.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/api', () => ({ apiGet: vi.fn() }))

import { apiGet } from '../../lib/api'
import { listAcademicAudit, listPeopleAudit } from '../audit.service'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>

beforeEach(() => {
  vi.clearAllMocks()
  mock(apiGet).mockResolvedValue({ items: [], hasMore: false })
})

describe('audit routes', () => {
  it('GETs /audit/people with only the filters given', async () => {
    await listPeopleAudit({ limit: 25 })
    expect(apiGet).toHaveBeenLastCalledWith('/audit/people', { limit: 25 })

    await listPeopleAudit({
      schoolId: 'school-hill',
      userId: 'user-a',
      from: '2026-10-31T18:15:00.000Z',
      to: '2026-11-24T18:14:59.999Z',
      limit: 25,
      cursor: 'cursor-2',
      staffId: undefined,
    })
    expect(apiGet).toHaveBeenLastCalledWith('/audit/people', {
      schoolId: 'school-hill',
      userId: 'user-a',
      from: '2026-10-31T18:15:00.000Z',
      to: '2026-11-24T18:14:59.999Z',
      limit: 25,
      cursor: 'cursor-2',
    })
  })

  it('filters the people audit by a staff record or a student too', async () => {
    await listPeopleAudit({ staffId: 'staff-a', limit: 25 })
    expect(apiGet).toHaveBeenLastCalledWith('/audit/people', { staffId: 'staff-a', limit: 25 })
    await listPeopleAudit({ studentId: 'student-a', limit: 25 })
    expect(apiGet).toHaveBeenLastCalledWith('/audit/people', { studentId: 'student-a', limit: 25 })
  })

  it('GETs /academics/audit with the school always named', async () => {
    await listAcademicAudit({ schoolId: 'school-hill', limit: 25 })
    expect(apiGet).toHaveBeenLastCalledWith('/academics/audit', { schoolId: 'school-hill', limit: 25 })

    await listAcademicAudit({ schoolId: 'school-hill', from: '2026-10-31T18:15:00.000Z', limit: 25, cursor: 'cursor-2' })
    expect(apiGet).toHaveBeenLastCalledWith('/academics/audit', { schoolId: 'school-hill', from: '2026-10-31T18:15:00.000Z', limit: 25, cursor: 'cursor-2' })
  })
})
