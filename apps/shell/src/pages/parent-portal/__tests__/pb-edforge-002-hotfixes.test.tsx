import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { can } from '@edforge/abac'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { deriveBalanceInsight } from '../../portal-shared/insights'
import { BillingCallout } from '../sections/BillingCallout'
import { InvoiceLedger } from '../sections/InvoiceLedger'
import { PortalPickupInfo } from '../../portal-shared/PortalPickupInfo'
import { PortalScheduleCourseCard } from '../../portal-shared/PortalScheduleCourseCard'

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'en' },
  }),
}))

function mockRoleUser(schoolRole: 'Parent' | 'Student' | 'Teacher' | 'Principal') {
  return {
    id: `user-${schoolRole.toLowerCase()}`,
    email: `${schoolRole.toLowerCase()}@example.com`,
    displayName: `${schoolRole} User`,
    globalRole: 'StandardUser' as const,
    tenantId: 'tenant-1',
    assignments: { 'school-1': schoolRole },
    schoolRoles: { 'school-1': [schoolRole] },
  }
}

describe('PB-edforge-002 Track A — Web Production Hotfixes', () => {
  const originalTz = process.env.TZ

  beforeEach(() => {
    resetSchoolContext()
  })

  afterEach(() => {
    process.env.TZ = originalTz
    resetSchoolContext()
  })

  describe('AC-1: Parent Schedule contains zero hardcoded prototype demo content', () => {
    it('PortalPickupInfo derives only real bell schedule cards without fabricated gate/cafeteria copy or fake lunch', () => {
      render(
        <PortalPickupInfo
          bellSchedules={[
            {
              bellScheduleId: 'bs-1',
              bellScheduleName: 'Regular Bell',
              isDefault: true,
              isActive: true,
              startTime: '09:00:00',
              endTime: '15:15:00',
              classPeriods: [
                {
                  periodNumber: 1,
                  classPeriodName: 'Period 1',
                  startTime: '09:00:00',
                  endTime: '09:45:00',
                  durationMinutes: 45,
                  isAcademic: true,
                  periodType: 'instructional',
                },
              ],
            },
          ]}
        />
      )

      expect(screen.getByText('9:00 am')).toBeInTheDocument()
      expect(screen.getByText('3:15 pm')).toBeInTheDocument()
      expect(screen.queryByText(/Gate B/i)).not.toBeInTheDocument()
      expect(screen.queryByText(/Veg menu/i)).not.toBeInTheDocument()
      expect(screen.queryByText(/12:00 pm/i)).not.toBeInTheDocument()
    })

    it('PortalScheduleCourseCard omits fabricated Grade 1 / Elementary text and fake action buttons', () => {
      render(
        <PortalScheduleCourseCard
          courseName="Nepali Literature"
          courseCode="NEP-101"
          teacherName="Asha Sharma"
          timeStr="Sun, Mon · 10:00 am–10:45 am"
          roomStr="Room 4"
        />
      )

      expect(screen.getByText('Nepali Literature')).toBeInTheDocument()
      expect(screen.getByText('Asha Sharma')).toBeInTheDocument()
      expect(screen.queryByText(/Grade 1/i)).not.toBeInTheDocument()
      expect(screen.queryByText(/Elementary/i)).not.toBeInTheDocument()
      expect(screen.queryByRole('button')).not.toBeInTheDocument()
    })
  })

  describe('AC-2: Parent Overview & BillingCallout strictly format tenant currency (NPR)', () => {
    const formatNpr = (n: number) => `NPR ${n.toLocaleString('en-IN')}`

    it('formats zero-invoice state using provided currency formatter instead of $0', () => {
      const insight = deriveBalanceInsight([], formatNpr)
      expect(insight.display).toBe('NPR 0')
      expect(insight.display).not.toContain('$')
    })

    it('formats outstanding balance in NPR in both deriveBalanceInsight and BillingCallout', () => {
      const invoices = [
        { status: 'issued', amountDue: 12500, grandTotal: 12500, dueDate: '2099-06-15' },
      ]
      const insight = deriveBalanceInsight(invoices, formatNpr)
      expect(insight.display).toBe('NPR 12,500')

      render(<BillingCallout invoices={invoices} formatCurrency={formatNpr} />)
      expect(screen.getByText(/NPR 12,500/)).toBeInTheDocument()
      expect(screen.queryByText(/\$/)).not.toBeInTheDocument()
    })
  })

  describe('AC-3: Invoice due dates render exact calendar day without -1 day UTC shift', () => {
    it('keeps 2026-06-15 as Jun 15 even in America/Los_Angeles (UTC-7/UTC-8)', () => {
      process.env.TZ = 'America/Los_Angeles'
      broadcastSchoolChange('school-1', 'active', {
        ...SYSTEM_DEFAULTS,
        timezone: 'America/Los_Angeles',
        calendarSystem: 'gregorian',
      })

      const insight = deriveBalanceInsight(
        [{ status: 'issued', amountDue: 5000, dueDate: '2099-06-15' }],
        (n) => `NPR ${n}`
      )
      expect(insight.subtitle).toBe('Due by Jun 15')

      render(
        <InvoiceLedger
          invoices={[
            {
              id: 'inv-1',
              invoiceNumber: 'INV-001',
              status: 'issued',
              grandTotal: 5000,
              dueDate: '2026-06-15',
            } as any,
          ]}
          formatCurrency={(n) => `NPR ${n}`}
          onSelectInvoice={vi.fn()}
        />
      )
      expect(screen.getByText('Jun 15, 2026')).toBeInTheDocument()
      expect(screen.queryByText('Jun 14, 2026')).not.toBeInTheDocument()
    })
  })

  describe('AC-4: Staff route permission gate blocks Parent and Student while allowing Staff', () => {
    it('denies staff:view for Parent and Student and grants it for Teacher and Principal', () => {
      expect(can(mockRoleUser('Parent'), { action: 'view', resource: 'staff', schoolId: 'school-1' })).toBe(false)
      expect(can(mockRoleUser('Student'), { action: 'view', resource: 'staff', schoolId: 'school-1' })).toBe(false)
      expect(can(mockRoleUser('Teacher'), { action: 'view', resource: 'staff', schoolId: 'school-1' })).toBe(true)
      expect(can(mockRoleUser('Principal'), { action: 'view', resource: 'staff', schoolId: 'school-1' })).toBe(true)
    })
  })
})
