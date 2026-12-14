/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { AttendanceRecord } from '../../../../services/academics.service'
import { DayConflictNotices } from '../DayConflictNotice'

const m = vi.hoisted(() => ({ flag: true, canEdit: true, mutate: vi.fn() }))
vi.mock('@edforge/i18n', async () => ({
  ...(await vi.importActual<object>('@edforge/i18n')),
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
}))
vi.mock('@edforge/abac', () => ({ useAcadFlag: () => m.flag, usePermission: () => m.canEdit }))
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))
vi.mock('../../../../hooks/useAttendance', () => ({ useResolveSchoolDay: () => ({ mutate: m.mutate, isPending: false }) }))

const rec = (over: Partial<AttendanceRecord> = {}): AttendanceRecord => ({
  studentId: 's1', date: '2026-12-01', status: 'present', legacyConflict: 'DIRECT_WITH_SECTIONS', version: 3, ...over,
})

describe('DayConflictNotices', () => {
  beforeEach(() => { m.flag = true; m.canEdit = true; m.mutate.mockReset() })

  it('sends the chosen resolution with the loaded version', () => {
    render(<DayConflictNotices records={[rec()]} studentId="s1" schoolId="sc1" />)
    fireEvent.click(screen.getByText('attendance.conflict.use'))
    expect(m.mutate.mock.calls[0][0]).toEqual({ schoolId: 'sc1', resolution: 'use_sections', expectedVersion: 3 })
    fireEvent.click(screen.getByText('attendance.conflict.keep'))
    expect(m.mutate.mock.calls[1][0].resolution).toBe('keep_direct')
  })

  it('shows nothing with the flag off, without edit, or without a conflict', () => {
    m.flag = false
    const { container, rerender } = render(<DayConflictNotices records={[rec()]} studentId="s1" schoolId="sc1" />)
    expect(container).toBeEmptyDOMElement()
    m.flag = true
    m.canEdit = false
    rerender(<DayConflictNotices records={[rec()]} studentId="s1" schoolId="sc1" />)
    expect(container).toBeEmptyDOMElement()
    m.canEdit = true
    rerender(<DayConflictNotices records={[rec({ legacyConflict: undefined })]} studentId="s1" schoolId="sc1" />)
    expect(container).toBeEmptyDOMElement()
  })
})
