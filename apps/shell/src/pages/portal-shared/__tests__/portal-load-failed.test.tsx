/// <reference types="@testing-library/jest-dom" />
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))
vi.mock('@edforge/ui', () => ({
  ErrorState: ({ title }: { title: string }) => <p>{title}</p>,
  WidgetErrorBoundaryV2: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))
vi.mock('@edforge/date-utils', async (actual) => ({ ...(await actual()), useSchoolToday: () => '2027-02-10' }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: () => 'x' }))
vi.mock('../../../lib/shell-context', () => ({ useShell: () => ({}), useSettings: () => undefined }))
vi.mock('../../parent-portal/ParentPortalLayout', () => ({ useParentPortal: () => ({ activeChild: { studentId: 's', schoolId: 'x', firstName: 'Ethan' } }) }))
const failed = () => ({ data: undefined, isLoading: false, isError: true, refetch: () => {} })
const none = () => ({ data: undefined, isLoading: false, isError: false, refetch: () => {} })
vi.mock('../../../hooks/usePortalStudentGrades', () => ({ usePortalStudentGrades: () => failed() }))
vi.mock('../../../hooks/usePortalStudentAttendance', () => ({ usePortalAttendanceSummary: () => failed(), usePortalStudentAttendance: () => failed() }))
vi.mock('../../../hooks/usePortalCalendarDates', () => ({ usePortalCalendarDates: () => none() }))
vi.mock('../../../hooks/usePortalCurrentAcademicYear', () => ({ usePortalCurrentAcademicYear: () => none(), usePortalGradingPeriods: () => none() }))
vi.mock('../../../hooks/usePortalGradingPolicy', () => ({ usePortalGradingPolicy: () => none() }))
vi.mock('../../../hooks/usePortalScores', () => ({ usePublishedCards: () => none() }))

import ParentAttendancePage from '../../parent-portal/ParentAttendancePage'
import ParentGradesPage from '../../parent-portal/ParentGradesPage'

describe('a portal page whose read failed', () => {
  it.each([['attendance', ParentAttendancePage, 'attendance.noRecords'], ['grades', ParentGradesPage, 'No grades yet.']])(
    'says %s could not load, not that there is none',
    (_name, Page, none) => {
      render(<Page />)
      expect(screen.getByText('empty.errorRetry')).toBeInTheDocument()
      expect(screen.queryByText(none)).not.toBeInTheDocument()
    },
  )
})
