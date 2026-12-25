/// <reference types="@testing-library/jest-dom" />
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const today = vi.hoisted(() => ({ served: false }))
vi.mock('../../../config/nav-v2', () => ({ v2FrameOn: () => true }))
vi.mock('../../../config/nav-v2-pages', () => ({ hasV2Page: () => today.served }))
vi.mock('../StudentPortalLayout', () => ({ useStudentPortal: () => ({ studentId: 's', studentProfile: { firstName: 'Ethan', schoolId: 'x' } }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: () => 'x' }))
vi.mock('../../../lib/shell-context', () => ({ useShell: () => ({}) }))
vi.mock('@edforge/date-utils', () => ({ schoolDayOf: () => null, useSchoolToday: () => '2027-02-10' }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))
vi.mock('@edforge/ui', () => ({ OverviewSection: () => <p>record</p>, WidgetErrorBoundaryV2: ({ children }: { children: React.ReactNode }) => <>{children}</> }))
const none = () => ({ data: undefined, isLoading: false, refetch: () => {} })
vi.mock('../../../hooks/usePortalStudentGrades', () => ({ usePortalStudentGrades: () => none() }))
vi.mock('../../../hooks/usePortalStudentAttendance', () => ({ usePortalAttendanceSummary: () => none() }))
vi.mock('../../../hooks/useStudentSections', () => ({ useStudentSections: () => none() }))
vi.mock('../../../hooks/usePortalShiftDay', () => ({ usePortalShiftDay: () => ({ ...none(), date: '2027-02-10' }) }))
vi.mock('../../../hooks/usePortalCurrentAcademicYear', () => ({ usePortalGradingPeriods: () => none() }))
vi.mock('../../../hooks/useStudentClasswork', () => ({ useStudentClasswork: () => none() }))
vi.mock('../../portal-shared/HeroGreeting', () => ({ HeroGreeting: () => null }))
vi.mock('../../portal-shared/AssignmentList', () => ({ AssignmentList: () => null }))
vi.mock('../../portal-shared/TodayTimeline', () => ({ TodayTimeline: () => <p>the day</p> }))

import StudentHomePage from '../StudentHomePage'

beforeEach(() => { today.served = false })

describe('StudentHomePage', () => {
  it('draws the day while it is the student’s Today', () => {
    render(<StudentHomePage />)
    expect(screen.getByText('the day')).toBeInTheDocument()
  })

  it('is only the record once the new Today holds the day', () => {
    today.served = true
    render(<StudentHomePage />)
    expect(screen.getByText('record')).toBeInTheDocument()
    expect(screen.queryByText('the day')).not.toBeInTheDocument()
  })
})
