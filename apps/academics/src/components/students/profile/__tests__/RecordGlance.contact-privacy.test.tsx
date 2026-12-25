/// <reference types="@testing-library/jest-dom" />
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import type { RecordGlance as Glance } from '../useRecordGlance'

vi.mock('@edforge/abac', () => ({ usePermission: () => false }))
vi.mock('@edforge/date-utils', () => ({ useSchoolSettings: () => null, useSchoolDate: () => ({ today: '2026-12-01', format: (d: string) => d }) }))
vi.mock('../../../../lib/i18n', () => ({ useAcademicsI18n: () => ({ t: (key: string) => key, formatNumber: String, attendanceStatusLabel: String }) }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'sch-1' }))
vi.mock('../../../../hooks/useDayStatus', () => ({ useDayStatus: () => undefined }))

import { RecordGlance } from '../RecordGlance'

afterEach(() => cleanup())

describe('At a glance guardians', () => {
  it('dials only a guardian who is not contact-restricted', () => {
    const student = {
      studentId: 's-1',
      guardians: [
        { guardianId: 'g-1', firstName: 'Bina', lastName: 'Thapa', relationship: 'mother', phone: '+9779800000001', contactRestricted: true },
        { guardianId: 'g-2', firstName: 'Ram', lastName: 'Thapa', relationship: 'father', phone: '+9779800000002' },
      ],
    } as unknown as StudentProfileResponseDto
    const { container } = render(<RecordGlance student={student} glance={{ canViewAttendance: false, trendLoading: false } as Glance} />)
    expect([...container.querySelectorAll('a[href^="tel:"]')].map((a) => a.getAttribute('href'))).toEqual(['tel:+9779800000002'])
    expect(screen.queryByText('+9779800000001')).toBeNull()
  })
})
