/// <reference types="@testing-library/jest-dom" />
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const getHealthAlert = vi.fn()
vi.mock('../../../../services/health-alert.service', () => ({ getHealthAlert: (...a: unknown[]) => getHealthAlert(...a) }))
vi.mock('@edforge/i18n', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
}))

import { StaffMustKnow } from '../StaffMustKnow'

const draw = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <StaffMustKnow schoolId="sch-1" studentId="s-1" />
    </QueryClientProvider>,
  )

describe('StaffMustKnow', () => {
  afterEach(() => {
    cleanup()
    getHealthAlert.mockReset()
  })

  it('shows the line and where it came from', async () => {
    getHealthAlert.mockResolvedValue({ studentId: 's-1', alert: 'Allergy: peanut', source: 'record' })
    draw()
    expect(await screen.findByText('Allergy: peanut')).toBeInTheDocument()
    expect(screen.getByText('studentProfile.staffMustKnow.fromRecord')).toBeInTheDocument()
    expect(getHealthAlert).toHaveBeenCalledWith('sch-1', 's-1')
  })

  it('draws nothing when there is no line', async () => {
    getHealthAlert.mockResolvedValue(null)
    const { container } = draw()
    await waitFor(() => expect(getHealthAlert).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })

  it('says so when it cannot load', async () => {
    getHealthAlert.mockRejectedValue(new Error('down'))
    draw()
    expect(await screen.findByRole('alert')).toHaveTextContent('studentProfile.staffMustKnow.loadFailed')
  })
})
