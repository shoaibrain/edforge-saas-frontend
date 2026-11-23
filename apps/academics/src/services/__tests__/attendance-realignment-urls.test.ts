/**
 * Service-URL guard for the attendance-realignment endpoints. Pins the exact
 * apiGet/apiPost URLs against the live backend routes so a refactor can't silently
 * invent a wrong path (a past PR shipped 3 invented URLs that 403'd in prod).
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../lib/api', () => ({
  api: {},
  apiGet: vi.fn().mockResolvedValue({}),
  apiPost: vi.fn().mockResolvedValue({}),
  apiPatch: vi.fn().mockResolvedValue({}),
  apiDelete: vi.fn().mockResolvedValue({}),
}))

import { apiGet, apiPost } from '../../lib/api'
import { getAttendancePolicy, getPresenceLocks, getMonthlyAttendanceReport } from '../academics.service'

const get = apiGet as unknown as ReturnType<typeof vi.fn>
const post = apiPost as unknown as ReturnType<typeof vi.fn>

describe('attendance realignment service URLs', () => {
  beforeEach(() => vi.clearAllMocks())

  it('getAttendancePolicy → GET /academics/attendance/policy?schoolId', async () => {
    await getAttendancePolicy('sch-1')
    expect(get).toHaveBeenCalledWith('/academics/attendance/policy', { schoolId: 'sch-1' })
  })

  it('getPresenceLocks → GET /academics/attendance/presence-locks?schoolId&date', async () => {
    await getPresenceLocks('sch-1', '2026-06-15')
    expect(get).toHaveBeenCalledWith('/academics/attendance/presence-locks', {
      schoolId: 'sch-1',
      date: '2026-06-15',
    })
  })

  it('getMonthlyAttendanceReport → GET /academics/attendance/monthly-report with the school-calendar month', async () => {
    await getMonthlyAttendanceReport('sch-1', 'ay-1', '2083-08')
    expect(get).toHaveBeenCalledWith('/academics/attendance/monthly-report', { schoolId: 'sch-1', academicYearId: 'ay-1', calendarMonth: '2083-08', format: 'json' })
    await getMonthlyAttendanceReport('sch-1', 'ay-1', '2083-08', 'auto')
    expect(get).toHaveBeenLastCalledWith('/academics/attendance/monthly-report', { schoolId: 'sch-1', academicYearId: 'ay-1', calendarMonth: '2083-08', format: 'auto' })
    expect(post).not.toHaveBeenCalled()
  })
})
