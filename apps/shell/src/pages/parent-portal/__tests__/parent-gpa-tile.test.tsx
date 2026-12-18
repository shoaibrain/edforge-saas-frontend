/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { StudentGradesResponseDto } from '@aibrains/shared-types'
import { deriveGpaInsight } from '../../portal-shared/insights'
import { GpaHeroSection } from '../../portal-shared/GpaHeroSection'
import ParentOverviewPage from '../ParentOverviewPage'

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
}))
vi.mock('@edforge/types/use-currency', () => ({
  useCurrency: () => ({ format: (n: number) => `NPR ${n}` }),
}))
vi.mock('../../../lib/shell-context', () => ({
  useSettings: () => ({ timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' }),
  useShell: () => ({ activeSchoolYear: { id: 'y1' } }),
}))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (select: (s: { activeSchoolId: string }) => unknown) => select({ activeSchoolId: 'school-1' }),
}))
vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (select: (s: { user: { name: string } }) => unknown) => select({ user: { name: 'Parent User' } }),
}))
vi.mock('../forms/FormsTodayRow', () => ({ FormsTodayRow: () => null }))
vi.mock('../leave/LeaveTodayRow', () => ({ LeaveTodayRow: () => null }))
vi.mock('../ParentPortalLayout', () => ({
  useParentPortal: () => ({
    activeChild: { studentId: 'stu-1', schoolId: 'school-1', firstName: 'Aarav', gradeLevel: '5' },
  }),
}))
vi.mock('../../../hooks/usePortalStudentGrades', () => ({
  usePortalStudentGrades: () => ({
    data: {
      gpa: { cumulativeGpa: 3.85, termGpa: 3.2, weightedGpa: 3.85, totalCredits: 5 },
      grades: [{ gradeId: 'g1', letterGrade: 'A', courseName: 'Math' }],
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}))
vi.mock('../../../hooks/usePortalStudentAttendance', () => ({
  usePortalAttendanceSummary: () => ({ data: { attendanceRate: 96, absentDays: 0, totalDays: 20 }, isLoading: false, isError: false, refetch: vi.fn() }),
}))
vi.mock('../../../hooks/useStudentSections', () => ({
  useStudentSections: () => ({ data: [{ sectionId: 'sec-1' }], isLoading: false }),
}))
vi.mock('../../../hooks/usePortalShiftDay', () => ({
  usePortalShiftDay: () => ({ date: '2026-12-14', now: 600, profile: null, isLoading: false, isError: false, refetch: vi.fn() }),
}))
vi.mock('../../../hooks/usePortalCurrentAcademicYear', () => ({
  usePortalGradingPeriods: () => ({ data: [] }),
}))
vi.mock('../../../hooks/useStudentClasswork', () => ({
  useStudentClasswork: () => ({ data: [], isLoading: false }),
}))
vi.mock('../../../hooks/usePayments', () => ({
  useInvoices: () => ({ data: { items: [], hasMore: false }, isLoading: false }),
}))
vi.mock('../sections/FamilyCard', () => ({ FamilyCard: () => null }))

describe('Parent GPA tile (FE#1097)', () => {
  it('removes fixed-threshold verdict strings from deriveGpaInsight', () => {
    const verdicts = ['Strong term so far', 'Solid progress', 'Room to grow', 'Worth a closer look']
    for (const gpa of [3.9, 3.2, 2.4, 1.5]) {
      const insight = deriveGpaInsight(gpa, 2, 4)
      expect(insight.display).toBe(gpa.toFixed(2))
      expect(insight.subtitle).toBe('Cumulative · 4.00 scale')
      for (const v of verdicts) {
        expect(insight.subtitle).not.toBe(v)
      }
    }
  })

  it('labels GpaHeroSection ring as Overall GPA and keeps the 4.0 ring', () => {
    const data = {
      gpa: { cumulativeGpa: 3.6, totalCredits: 4 },
      grades: [{ letterGrade: 'A-' }],
    } as unknown as StudentGradesResponseDto
    render(<GpaHeroSection data={data} childName="Aarav" />)
    expect(screen.getByText('Overall GPA')).toBeInTheDocument()
    expect(screen.queryByText(/Term GPA/i)).not.toBeInTheDocument()
  })

  it('labels the ParentOverviewPage GPA tile as Overall GPA with no Term 1 literal or fixed verdict', () => {
    render(<ParentOverviewPage />)
    expect(screen.getByText('Overall GPA')).toBeInTheDocument()
    expect(screen.getByLabelText('Overall GPA: 3.85')).toBeInTheDocument()
    expect(screen.getByText('Cumulative · 4.00 scale')).toBeInTheDocument()
    expect(screen.queryByText(/Term 1/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Strong term so far/i)).not.toBeInTheDocument()
  })
})
