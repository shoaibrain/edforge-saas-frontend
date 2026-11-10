/**
 * The BS DateInput portals its calendar popup out of the DOM tree. Inside a
 * Headless UI dialog (Modal / Drawer / Sheet) that popup must still count as
 * PART of the dialog:
 * - picking a day must not be treated as an outside click (dialog stays open)
 * - Esc with the picker open closes only the picker, not the dialog
 * Load-bearing for every form dialog with a BS date (academic years, blocks).
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Modal } from '../Modal'
import { DateInput } from '../BsDatePicker'

function installDesktopMatchMedia() {
  window.matchMedia = vi.fn((query: string) => ({
    matches: /min-width/.test(query),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia
}

function Harness({ onClose }: { onClose: () => void }) {
  const [value, setValue] = useState('')
  return (
    <Modal open onClose={onClose} title="Create Academic Year">
      <DateInput calendarSystem="bikram_sambat" value={value} onChange={setValue} />
      <output data-testid="value">{value}</output>
    </Modal>
  )
}

describe('BS DateInput inside a dialog', () => {
  beforeEach(installDesktopMatchMedia)

  it('picking a day sets the value and keeps the dialog open', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)

    await user.click(screen.getByRole('button', { name: /Select date \(BS\)/ }))
    const calendar = await screen.findByRole('dialog', { name: /Bikram Sambat calendar/ })
    const day = within(calendar).getAllByRole('button', { name: /^15 / })[0]
    await user.click(day)

    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByTestId('value').textContent).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('Esc with the picker open closes only the picker', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)

    await user.click(screen.getByRole('button', { name: /Select date \(BS\)/ }))
    await screen.findByRole('dialog', { name: /Bikram Sambat calendar/ })
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog', { name: /Bikram Sambat calendar/ })).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
  })
})
