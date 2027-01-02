import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { classTeachers } from '../teacherRows'
import { ClassStudents } from '../ClassStudents'

const marks = { data: [] as { studentId: string; status: string }[], isSuccess: true }

vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (key: string, o?: object) => `${key} ${JSON.stringify(o ?? {})}`, i18n: { language: 'en' } }) }))
vi.mock('@edforge/api-client/features', () => ({ useFeature: () => true }))
const rights = { attendance: true }
vi.mock('@edforge/abac', () => ({ usePermission: () => rights.attendance }))
vi.mock('../../../../hooks/useSections', () => ({
  useSectionRoster: () => ({ data: { students: [{ studentId: 'a', studentName: 'Ana Diaz' }, { studentId: 'b', studentName: 'Ben Cole' }, { studentId: 'c', studentName: 'Cy Ford' }] } }),
}))
vi.mock('../../../../hooks/useSectionAttendance', () => ({ useSectionAttendanceRecords: () => marks }))

const homeroom = { sectionId: 'h', currentEnrollment: 3, keepsDailyRegister: true } as never
const side = (section = homeroom) => render(<ClassStudents section={section} schoolId="sch" onOpen={() => undefined} />)

describe("today's attendance beside the stream", () => {
  beforeEach(() => {
    marks.data = []
    marks.isSuccess = true
    rights.attendance = true
  })

  it('names who is away', () => {
    marks.data = [{ studentId: 'a', status: 'present' }, { studentId: 'b', status: 'absent' }, { studentId: 'c', status: 'late' }]
    side()
    expect(screen.getByText(/day\.away/)).toHaveTextContent('"here":2,"names":"Ben Cole"')
  })

  it('does not count an unmarked student as here', () => {
    marks.data = [{ studentId: 'a', status: 'present' }]
    side()
    expect(screen.getByText(/day\.here /)).toHaveTextContent('"here":1')
  })

  it('says the marks are not taken yet', () => {
    side()
    expect(screen.getByText(/day\.notTaken/)).toBeInTheDocument()
  })

  it('says nothing when the marks could not be read', () => {
    marks.isSuccess = false
    side()
    expect(screen.queryByText(/day\./)).not.toBeInTheDocument()
  })

  it('says nothing to a reader the server refuses the register', () => {
    rights.attendance = false
    marks.data = [{ studentId: 'b', status: 'absent' }]
    side()
    expect(screen.queryByText(/day\./)).not.toBeInTheDocument()
  })

  it('says nothing for a classroom that keeps no daily register', () => {
    side({ sectionId: 's', currentEnrollment: 3, keepsDailyRegister: false } as never)
    expect(screen.queryByText(/day\./)).not.toBeInTheDocument()
  })
})

describe('the teachers of a classroom', () => {
  const rows = [
    { id: 'h', subject: '', teacher: 'Claire Greene', teacherId: 'cg', meetings: [] },
    { id: 'm', subject: 'Math', teacher: 'Claire Greene', teacherId: 'cg', meetings: [1, 2, 3] },
    { id: 'e', subject: 'English', teacher: 'Angelina Turner', teacherId: 'at', meetings: [1, 2] },
    { id: 'x', subject: 'Math', teacher: 'Someone Else', teacherId: 'se', meetings: [1] },
  ]

  it('counts each subject’s periods, only for this class', () => {
    expect(classTeachers(rows, ['h', 'm', 'e'], 'cg')).toEqual([
      { key: 'Math|cg', subject: 'Math', teacher: 'Claire Greene', homeroom: true, periods: 3 },
      { key: 'English|at', subject: 'English', teacher: 'Angelina Turner', homeroom: false, periods: 2 },
    ])
  })
})
