/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * S7-04 (#898): an edit flow is a bottom sheet on a phone and a side panel
 * from 768 px (`presentation="panel"`). Confirmations keep `auto`: a sheet on
 * a phone, the centred dialog from 768 px.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { resetViewport, setDesktop, setPhone, setTablet } from '../../../../../test-utils/phone'
import { Modal, ModalFooter } from '../Modal'

afterEach(() => resetViewport())

function EditGuardian({ onClose = vi.fn(), onSave = vi.fn(), presentation = 'panel' as const, closeDisabled = false }: { onClose?: () => void; onSave?: () => void; presentation?: 'panel' | 'auto'; closeDisabled?: boolean }) {
  return (
    <Modal open onClose={onClose} title="Edit guardian" description="Changes show on every child of this family" size="lg" presentation={presentation} closeDisabled={closeDisabled}>
      <label>
        Phone
        <input defaultValue="98" />
      </label>
      <ModalFooter>
        <button type="button" onClick={onClose}>Cancel</button>
        <button type="button" onClick={onSave}>Save</button>
      </ModalFooter>
    </Modal>
  )
}

/** The dialog's panel (its surface carries the modal shadow): the side panel is anchored right and full height. */
const panelOf = () => screen.getByText('Edit guardian').closest('.shadow-modal') as HTMLElement

describe('Modal presentation="panel"', () => {
  it('opens as a right-side panel at 820 px, full height, with its pinned footer', () => {
    setTablet()
    render(<EditGuardian />)
    const dialog = panelOf()
    expect(dialog).toHaveClass('h-full', 'max-w-lg', 'border-l')
    expect(dialog.parentElement).toHaveClass('justify-end')
    expect(screen.getByText('Changes show on every child of this family')).toBeInTheDocument()
    const footer = screen.getByRole('button', { name: 'Save' }).closest('[data-modal-footer]')
    expect(footer).toHaveAttribute('data-modal-footer', 'panel')
    expect(footer).toHaveClass('sticky', '-bottom-5', 'max-lg:[&_button]:min-h-11')
  })

  it('is the same side panel on desktop, never narrower than 28 rem', () => {
    setDesktop({ width: 1280 })
    render(
      <Modal open onClose={vi.fn()} title="Edit guardian" size="sm" presentation="panel">
        <p>Body</p>
      </Modal>,
    )
    expect(panelOf()).toHaveClass('h-full', 'max-w-md')
  })

  it('stays the bottom sheet on a phone', () => {
    setPhone()
    render(<EditGuardian />)
    expect(screen.getByText('Edit guardian').closest('[data-sheet]')).not.toBeNull()
    expect(panelOf()).toBeNull()
    expect(screen.getByRole('button', { name: 'Save' }).closest('[data-modal-footer]')).toBeNull()
  })

  it('closes from the panel’s close button and runs the footer’s actions', () => {
    setTablet()
    const onClose = vi.fn()
    const onSave = vi.fn()
    render(<EditGuardian onClose={onClose} onSave={onSave} />)
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSave).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Close modal' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('keeps every close path shut while a save is in flight', () => {
    setTablet()
    const onClose = vi.fn()
    render(<EditGuardian onClose={onClose} closeDisabled />)
    expect(screen.getByRole('button', { name: 'Close modal' })).toBeDisabled()
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Edit guardian' }), { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()
  })

  it('leaves a confirmation (`auto`) as the centred dialog at 820 px', () => {
    setTablet()
    render(<EditGuardian presentation="auto" />)
    const dialog = panelOf()
    expect(dialog).not.toHaveClass('h-full')
    expect(dialog).toHaveClass('rounded-xl')
    expect(dialog.parentElement).toHaveClass('justify-center')
  })
})

describe('the scrim (frame 2.0.2 .scrim: the overlay at .32 light and .56 dark, no blur)', () => {
  it('a centred dialog dims with the sheet scrim, never a blur', () => {
    setDesktop()
    render(
      <Modal open onClose={vi.fn()} title="Cancel today's roll?">
        <p>body</p>
      </Modal>,
    )
    const scrim = document.querySelector('.ef-sheet-scrim')
    expect(scrim).not.toBeNull()
    expect(document.querySelector('[class*="backdrop-blur"]')).toBeNull()
  })
})
