/**
 * useFormDirtyGuard (#470): a dirty settings form asks in the app's own
 * ConfirmSheet before it closes, in the person's language, and never opens
 * the browser's window.confirm. A clean form closes at once.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { useFormDirtyGuard } from '../useFormDirtyGuard'

initI18n()

function Form({ isDirty, onClose }: { isDirty: boolean; onClose: () => void }) {
  const { guardedClose, discardSheet } = useFormDirtyGuard({ isDirty, onClose })
  return (
    <div>
      <button type="button" onClick={guardedClose}>
        Close form
      </button>
      {discardSheet}
    </div>
  )
}

afterEach(async () => {
  cleanup()
  vi.restoreAllMocks()
  await initI18n().changeLanguage('en')
})

describe('useFormDirtyGuard', () => {
  it('closes a clean form at once, with no question', () => {
    const onClose = vi.fn()
    render(<Form isDirty={false} onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: 'Close form' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('asks before a dirty form closes: Keep editing stays, Discard closes, and window.confirm never opens', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm')
    const onClose = vi.fn()
    render(<Form isDirty onClose={onClose} />)

    fireEvent.click(screen.getByRole('button', { name: 'Close form' }))
    const ask = await screen.findByRole('alertdialog', { name: 'Discard your changes?' })
    expect(ask).toHaveTextContent("What you entered here isn't saved yet.")
    fireEvent.click(within(ask).getByRole('button', { name: 'Keep editing' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Close form' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Discard' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(confirmSpy).not.toHaveBeenCalled()
  })

  it('asks in Nepali under ne', async () => {
    await initI18n().changeLanguage('ne')
    render(<Form isDirty onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Close form' }))
    const ask = await screen.findByRole('alertdialog', { name: 'परिवर्तनहरू हटाउने?' })
    expect(within(ask).getByRole('button', { name: 'सम्पादन जारी राख्नुहोस्' })).toBeInTheDocument()
    expect(within(ask).getByRole('button', { name: 'हटाउनुहोस्' })).toBeInTheDocument()
  })

  it('still warns the browser before a refresh while dirty', () => {
    const add = vi.spyOn(window, 'addEventListener')
    render(<Form isDirty onClose={vi.fn()} />)
    expect(add).toHaveBeenCalledWith('beforeunload', expect.any(Function))
  })
})
