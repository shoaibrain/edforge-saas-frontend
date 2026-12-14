import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { initI18n, i18n } from '@edforge/i18n'
import { RequestIdRef, readRequestId, showErrorToast } from '../RequestIdRef'

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(async () => {
  cleanup()
  vi.clearAllMocks()
  await i18n.changeLanguage('en')
})

describe('RequestIdRef', () => {
  it('renders nothing when requestId is absent', () => {
    const { container } = render(<RequestIdRef />)
    expect(container).toBeEmptyDOMElement()
  })

  it('renders Ref: <id> and copies it to clipboard in English', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })

    render(<RequestIdRef requestId="req-abc-123" />)
    expect(screen.getByText('Ref: req-abc-123')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Copy reference' }))
    expect(writeText).toHaveBeenCalledWith('req-abc-123')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument())
  })

  it('does not show Copied when clipboard is missing or rejects', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined })
    const { rerender } = render(<RequestIdRef requestId="req-missing" />)
    fireEvent.click(screen.getByRole('button', { name: 'Copy reference' }))
    expect(screen.queryByRole('button', { name: 'Copied' })).toBeNull()

    const writeText = vi.fn().mockRejectedValue(new Error('denied'))
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    rerender(<RequestIdRef requestId="req-reject" />)
    fireEvent.click(screen.getByRole('button', { name: 'Copy reference' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('req-reject'))
    expect(screen.queryByRole('button', { name: 'Copied' })).toBeNull()
  })

  it('renders Nepali strings when language is ne', async () => {
    await i18n.changeLanguage('ne')
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })

    render(<RequestIdRef requestId="req-ne-456" />)
    expect(screen.getByText('सन्दर्भ: req-ne-456')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'सन्दर्भ प्रतिलिपि गर्नुहोस्' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'प्रतिलिपि गरियो' })).toBeInTheDocument())
  })

  it('readRequestId extracts from API error envelope or error.requestId', () => {
    expect(readRequestId({ response: { data: { requestId: 'req-1' } } })).toBe('req-1')
    expect(readRequestId({ requestId: 'req-2' })).toBe('req-2')
    expect(readRequestId({ response: { data: { requestId: '  ' } } })).toBeUndefined()
    expect(readRequestId(new Error('plain'))).toBeUndefined()
  })

  it('showErrorToast passes description only when requestId exists', () => {
    showErrorToast('Failed to save', new Error('plain'))
    expect(toast.error).toHaveBeenCalledWith('Failed to save')

    vi.mocked(toast.error).mockClear()
    showErrorToast('Failed to save', { response: { data: { requestId: 'req-999' } } })
    expect(toast.error).toHaveBeenCalledWith('Failed to save', expect.objectContaining({ description: expect.anything() }))
  })
})
