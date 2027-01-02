import { render, renderHook, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { useTodayRegister } from '../useTodayRegister'

const students = [{ studentId: 's1', studentName: 'Simon Myers' }, { studentId: 's2', studentName: 'Zoe Morris' }]
const mark = (studentId: string, status: string, date: string) => ({ studentId, studentName: students.find((s) => s.studentId === studentId)!.studentName, status, createdAt: `${date}T16:00:00Z`, parentNotified: true, notes: status === 'absent' ? 'Fever.' : undefined })
const day = { state: 'taken', students, records: [mark('s1', 'absent', '2027-02-10'), mark('s2', 'present', '2027-02-10')], away: new Set(['s1']), here: 1 }
vi.mock('../ClassStudents', () => ({ useClassDay: () => day }))
vi.mock('@edforge/api-client/features', () => ({ useFeature: () => true }))
vi.mock('@edforge/api-client/hooks', () => ({
  useSectionDays: () => ({ data: { dates: [{ date: '2027-02-08', items: [mark('s1', 'present', '2027-02-08'), mark('s2', 'present', '2027-02-08')] }, { date: '2027-02-09', items: [mark('s1', 'absent', '2027-02-09'), mark('s2', 'present', '2027-02-09')] }] } }),
}))

describe('the register in the stream', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  const entries = () => renderHook(() => useTodayRegister({ sectionId: 'x', keepsDailyRegister: true } as never, 'sch')).result.current

  it('draws each earlier day, then today with what was written', () => {
    const rows = entries()
    expect(rows.map((r) => r.key)).toEqual(['register:2027-02-08', 'register:2027-02-09', 'register:today'])
    render(<>{rows.map((r) => r.node)}</>)
    expect(screen.getByText('Everyone')).toBeInTheDocument()
    expect(screen.getByText('Simon Myers was away')).toBeInTheDocument()
    expect(screen.getByText('Fever.')).toBeInTheDocument()
  })

  it('never says a family was told, whatever the record claims', () => {
    render(<>{entries().map((r) => r.node)}</>)
    expect(document.body.textContent).not.toMatch(/told|notified|messaged/i)
  })
})
