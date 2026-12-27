/** The nurse's line: saved against the one they saw, and a newer one is shown before it is written over. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const api = vi.hoisted(() => ({ set: vi.fn() }))
vi.mock('../../../../services/health-alert.service', () => ({ HEALTH_ALERT_MAX: 60, setHealthAlert: api.set }))
vi.mock('../../../../lib/i18n', () => ({
  useAcademicsI18n: () => ({ t: (key: string) => key, i18n: { t: (key: string) => key, language: 'en' }, formatDate: (d: string) => d }),
}))

import { HealthAlert } from '../HealthAlert'

const student = { studentId: 's-1', schoolId: 'school-1', firstName: 'Maya' } as never
const written = { studentId: 's-1', alert: 'Asthma, inhaler with the nurse', source: 'nurse' as const, updatedAt: '2027-01-13T00:00:00Z' }

const show = (alert: typeof written | null) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <HealthAlert student={student} alert={alert} />
    </QueryClientProvider>,
  )

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

describe('health alert', () => {
  beforeEach(() => {
    api.set.mockReset().mockResolvedValue(undefined)
  })

  it('writes a first line, saying none was seen', async () => {
    show(null)
    press('studentRecord.writeAlert')
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '  Peanut allergy  ' } })
    press('studentRecord.saveReason')
    await waitFor(() => expect(api.set).toHaveBeenCalledWith('s-1', { schoolId: 'school-1', alert: 'Peanut allergy', expectedUpdatedAt: null }))
  })

  it('will not save a line longer than staff can read at a glance', () => {
    show(null)
    press('studentRecord.writeAlert')
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'x'.repeat(61) } })
    expect(screen.getByRole('button', { name: 'studentRecord.saveReason' })).toBeDisabled()
  })

  it('asks before removing, then clears the line it saw', async () => {
    show(written)
    press('studentRecord.editAlert')
    press('studentRecord.remove')
    expect(api.set).not.toHaveBeenCalled()
    press('studentRecord.remove')
    await waitFor(() => expect(api.set).toHaveBeenCalledWith('s-1', { schoolId: 'school-1', alert: '', expectedUpdatedAt: written.updatedAt }))
  })

  it('says so when someone else wrote a newer line', async () => {
    api.set.mockImplementation(async () => {
      throw Object.assign(new Error('changed'), { response: { status: 409 } })
    })
    show(written)
    press('studentRecord.editAlert')
    press('studentRecord.saveReason')
    expect(await screen.findByRole('button', { name: 'studentRecord.saveMine' })).toBeInTheDocument()
  })
})
