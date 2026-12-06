/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { markProgress, type StreamItem } from '../../../../lib/classwork'
import { OverviewTab } from '../OverviewTab'

let search: unknown = null
const navigate = vi.fn((opts: { search?: unknown; to?: string }) => { search = opts.search ?? opts.to })
let taken = false
let blanks = 3
let outside = 2

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => ({ view: true, create: true, edit: true, delete: true }), usePermission: () => true }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'sch' }))
vi.mock('../../../../hooks/useClassroomStaffWrite', () => ({ useClassroomStaffWrite: () => () => false }))

vi.mock('../../progress/useProgressData', () => ({
  useProgressData: () => ({
    today: '2026-11-18',
    calendarSystem: 'gregorian',
    registerDays: [{ date: '2026-11-18', taken, rate: taken ? 90 : null, under: false, isToday: true }],
    daysLoading: false,
    gradesLoading: false,
    marks: { assessments: 2, graded: 15, classAverage: 61.6, entered: 20, cells: 34, blanks, blankStudents: 2, belowPass: 2, pass: 13, allFinal: false },
    people: { summary: { total: 17, todayTaken: taken, present: 15, missingToday: 2, lowAttendance: 1, belowPass: 2, outsideGrades: outside }, thresholds: { atRiskPct: 90, passMark: 35, minDays: 5 } },
    rate30: 94.1,
    roster: Array.from({ length: 17 }, (_, i) => ({ studentId: `s${i}` })),
    term: { termId: 't3', name: 'Term 3', gradesDueDate: '2027-01-14' },
    termId: 't3',
  }),
}))

const items: StreamItem[] = [
  { itemId: 'q1', type: 'quiz', title: 'Unit 3 Quiz', sortOrder: 0, possiblePoints: 20, dueDate: '2026-11-25', status: 'published', createdAt: '2026-11-01', updatedAt: '2026-11-10' },
  { itemId: 'm1', type: 'material', title: 'Class notes', sortOrder: 1, status: 'draft', createdAt: '2026-11-02', updatedAt: '2026-11-12' },
]
vi.mock('../../classwork/useClassworkData', () => ({
  useClassworkData: () => ({
    items,
    progress: new Map(items.map((i) => [i.itemId, markProgress(i.itemId, [{ studentId: 's1', assignments: [{ assignmentId: 'q1', earnedPoints: 4 }] }], new Set(['s1', 's2']))])),
    isLoading: false,
  }),
}))

const section = { sectionId: 'sec-1', schoolId: 'sch', courseName: 'ECD program', periodName: 'Period 2', primaryTeacherId: 'x' } as SectionResponseDto

describe('OverviewTab', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    taken = false
    blanks = 3
    outside = 2
  })

  it('lists today’s to-dos with one action each, and the period line', async () => {
    const user = userEvent.setup()
    render(<OverviewTab section={section} />)
    expect(screen.getByText(/Period 2 · Room not set/)).toBeInTheDocument()
    expect(screen.getByText('Attendance not marked today')).toBeInTheDocument()
    expect(screen.getByText('3 blank marks to fill in')).toBeInTheDocument()
    expect(screen.getByText("Students not in ECD program's grades: 2.")).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Take attendance' }))
    expect(search).toEqual({ tab: 'progress', mode: 'attendance' })
    await user.click(screen.getByRole('button', { name: 'Show them' }))
    expect(search).toEqual({ tab: 'progress', focus: 'blank', term: 't3' })
  })

  it('says so when nothing needs doing', () => {
    taken = true
    blanks = 0
    outside = 0
    render(<OverviewTab section={section} />)
    expect(screen.getByText('Nothing needs doing here today.')).toBeInTheDocument()
  })

  it('shows what is coming up, the glance line and recent classwork with drafts', async () => {
    const user = userEvent.setup()
    render(<OverviewTab section={section} />)
    expect(screen.getByText('Term 3 grades due')).toBeInTheDocument()
    expect(screen.getAllByText('Unit 3 Quiz').length).toBeGreaterThan(0)
    const glance = screen.getByRole('list', { name: 'This classroom at a glance' })
    expect(within(glance).getByText('94.1%')).toBeInTheDocument()
    expect(within(glance).getByText('class average · 2 below the 35% pass mark')).toBeInTheDocument()
    expect(within(glance).getByText('items · 1 graded · drafts: 1')).toBeInTheDocument()
    const recent = screen.getByRole('region', { name: 'Recent classwork' })
    expect(within(recent).getByText('Draft')).toBeInTheDocument()
    expect(within(recent).getByText('1 of 2 marked')).toBeInTheDocument()
    await user.click(within(recent).getByRole('button', { name: /Class notes/ }))
    expect(search).toEqual({ tab: 'classwork', item: 'm1' })
  })
})
