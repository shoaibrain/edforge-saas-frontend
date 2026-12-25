import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { ClassProgress } from '../ClassProgress'

const { navigate, data } = vi.hoisted(() => ({ navigate: vi.fn(), data: { current: {} as Record<string, unknown> } }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('../useClassProgress', () => ({ useClassProgress: () => data.current }))
vi.mock('@edforge/i18n', async (orig) => {
  const en = (await import('../../../../../../../../packages/i18n/src/locales/en/portal.json')).default as Record<string, unknown>
  const t = (key: string, opts: Record<string, unknown> = {}) => {
    const at = (k: string) => k.split('.').reduce<unknown>((o, p) => (o as Record<string, unknown> | undefined)?.[p], en)
    const found = (at(`${key}_${opts.count === 1 ? 'one' : 'other'}`) ?? at(key) ?? key) as string
    return found.replace(/\{\{(\w+)\}\}/g, (_, name) => String(opts[name]))
  }
  return { ...(await orig<object>()), useTranslation: () => ({ t, i18n: { language: 'en' } }) }
})

const section = { sectionId: 's1' } as SectionResponseDto
const marks = (date: string, a: string) => ({ date, items: [{ studentId: 'a', status: a }, { studentId: 'b', status: 'present' }] })
const base = {
  calendarSystem: 'gregorian',
  today: '2027-02-10',
  from: '2027-02-01',
  to: '2027-02-10',
  lateSince: '2027-01-11',
  readAt: Date.parse('2027-02-10T16:48:00Z'),
  calendar: [],
  students: [{ studentId: 'a', studentName: 'Ana' }, { studentId: 'b', studentName: 'Ben' }],
  subjects: [],
  name: '8 B',
  countingPolicy: {},
  linePct: 90,
  loading: false,
  failed: false,
  retry: vi.fn(),
}

describe('ClassProgress', () => {
  it('says the term rate and the weekday that runs low, and opens the student and the register', () => {
    data.current = {
      ...base,
      days: [marks('2027-02-01', 'present'), marks('2027-02-03', 'absent'), marks('2027-02-05', 'absent'), marks('2027-02-10', 'absent')],
    }
    render(<ClassProgress section={section} schoolId="sch" />)
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('8 B is at 63% this term. Wednesdays are where it slips.')
    expect(screen.getByText('Away 3 days this term.')).toBeInTheDocument()
    expect(screen.getByText('1 of 2. The other one is steady.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'See attendance for Ana' }))
    expect(navigate).toHaveBeenLastCalledWith({ search: { tab: 'people', student: 'a' } })
    fireEvent.click(screen.getByRole('button', { name: 'Open the register' }))
    expect(navigate).toHaveBeenLastCalledWith({ search: { tab: 'progress', lens: 'register' } })
  })

  it('says what will show before anything is recorded', () => {
    data.current = { ...base, days: [] }
    render(<ClassProgress section={section} schoolId="sch" />)
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent("8 B's progress starts with today's attendance.")
    expect(screen.getByText(/^Nobody yet\./)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open the scores' })).toBeInTheDocument()
  })
})
