/** What the server refuses a reader is closed to them; a missing read is not one to retry. */
import { describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'

const answer = vi.hoisted(() => ({ marks: undefined as unknown, cards: undefined as unknown, alert: undefined as unknown }))
const read = (error: unknown) => ({ data: undefined, error: error ?? null, isError: !!error })
vi.mock('../useComingUp', () => ({ useHomeworkDue: () => ({ items: [], failed: false }), useGradePapers: () => () => undefined }))
vi.mock('@edforge/abac', () => ({ usePersonas: () => ['counselor'] }))
vi.mock('../../../../lib/school/record', async (actual) => ({ ...(await actual<object>()), recordPersona: () => 'teacher' }))
vi.mock('@edforge/date-utils', () => ({ useSchoolToday: () => '2027-02-10' }))
vi.mock('@edforge/finance-services', () => ({ useInvoices: () => ({ data: undefined }) }))
vi.mock('../../../../hooks', () => ({ useCurrentAcademicYear: () => ({ data: { startDate: '2026-08-24' } }), useGradingPeriods: () => ({ data: undefined }) }))
vi.mock('../../../../hooks/useAttendance', () => ({ useStudentAttendance: () => read(answer.marks) }))
vi.mock('../../../../hooks/useExams', () => ({ useYearExams: () => ({ data: undefined }) }))
vi.mock('../../../../hooks/useResultCards', () => ({ useResultCards: () => read(answer.cards) }))
vi.mock('@tanstack/react-query', () => ({ useQuery: () => read(answer.alert) }))

import { useStudentRecord } from '../useStudentRecord'

const status = (code: number) => ({ response: { status: code, data: {} } })
const record = () => renderHook(() => useStudentRecord({ studentId: 's-1' } as never, 'school-1')).result.current

describe('useStudentRecord', () => {
  it('closes attendance and grades the server refuses', () => {
    Object.assign(answer, { marks: status(403), cards: status(403), alert: undefined })
    expect(record().sees).toMatchObject({ attendance: false, grades: false })
  })

  it('says a failed grades read failed, not that none are published', () => {
    Object.assign(answer, { marks: undefined, cards: status(500), alert: undefined })
    expect(record()).toMatchObject({ cardsFailed: true, sees: { grades: true } })
  })

  it('does not ask a retry of a health line the server has no read for', () => {
    Object.assign(answer, { marks: undefined, cards: undefined, alert: status(404) })
    expect(record().alertFailed).toBe(false)
    answer.alert = status(500)
    expect(record().alertFailed).toBe(true)
  })
})
