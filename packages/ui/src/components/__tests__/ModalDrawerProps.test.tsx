/**
 * P2b primitive extensions on Modal / Drawer / Sheet — the props that let
 * hand-rolled dialogs migrate without losing behavior:
 * - Modal: icon, ReactNode title/description, closeDisabled, pinned footer
 * - Drawer: 2xl, headerActions, padded, ReactNode title
 * Each prop must hold in BOTH presentations (desktop dialog/drawer and the
 * phone sheet).
 */

import { describe, it, expect, vi } from 'vitest'
import { act, render, screen, fireEvent } from '@testing-library/react'
import { Modal } from '../Modal'
import { Drawer } from '../Drawer'

function installMatchMedia(width: number) {
  window.matchMedia = vi.fn((query: string) => {
    const min = query.match(/min-width:\s*(\d+)px/)
    const max = query.match(/max-width:\s*(\d+)px/)
    const matches = min ? width >= Number(min[1]) : max ? width <= Number(max[1]) : false
    return {
      matches,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }
  }) as unknown as typeof window.matchMedia
}

const PRESENTATIONS = [
  { name: 'desktop dialog', width: 1280 },
  { name: 'phone sheet', width: 375 },
] as const

describe.each(PRESENTATIONS)('Modal extensions — $name', ({ width }) => {
  it('renders icon and ReactNode title/description; title stays the accessible name', async () => {
    installMatchMedia(width)
    render(
      <Modal presentation="auto"
        open
        onClose={() => {}}
        title={
          <>
            Edit year <span data-testid="badge">Active</span>
          </>
        }
        description={
          <>
            This is <strong>irreversible</strong>
          </>
        }
        icon={<span data-testid="icon" />}
      >
        <p>body</p>
      </Modal>,
    )
    expect(screen.getByRole('dialog', { name: 'Edit year Active' })).toBeTruthy()
    expect(screen.getByTestId('icon')).toBeTruthy()
    expect(screen.getByTestId('badge')).toBeTruthy()
    expect(screen.getByText('irreversible').tagName).toBe('STRONG')
    await act(async () => {})
  })

  it('closeDisabled blocks Esc and disables the X', async () => {
    installMatchMedia(width)
    const onClose = vi.fn()
    render(
      <Modal presentation="auto" open onClose={onClose} title="Generate" closeDisabled>
        <input aria-label="field" />
      </Modal>,
    )
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()
    expect((screen.getByRole('button', { name: 'Close modal' }) as HTMLButtonElement).disabled).toBe(
      true,
    )
    await act(async () => {})
  })

  it('pins the footer outside the scrolling body', async () => {
    installMatchMedia(width)
    render(
      <Modal presentation="auto" open onClose={() => {}} title="Fee" footer={<button>Save</button>}>
        <p data-testid="body">long form</p>
      </Modal>,
    )
    const save = screen.getByRole('button', { name: 'Save' })
    const body = screen.getByTestId('body').parentElement!
    // The footer is a sibling of the body, never inside it.
    expect(body.contains(save)).toBe(false)
    expect(save.parentElement!.parentElement).toBe(body.parentElement)
    await act(async () => {})
  })
})

describe.each(PRESENTATIONS)('Drawer extensions — $name', ({ width }) => {
  it('renders headerActions before the close button and a ReactNode title', async () => {
    installMatchMedia(width)
    render(
      <Drawer presentation="auto"
        open
        onClose={() => {}}
        title={
          <>
            Staff Details <span>Editing</span>
          </>
        }
        headerActions={<button>More actions</button>}
      >
        <p>body</p>
      </Drawer>,
    )
    expect(screen.getByRole('dialog', { name: 'Staff Details Editing' })).toBeTruthy()
    const actions = screen.getByRole('button', { name: 'More actions' })
    const close = screen.getByRole('button', { name: 'Close drawer' })
    expect(actions.compareDocumentPosition(close) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await act(async () => {})
  })

  it('padded={false} drops the body padding', async () => {
    installMatchMedia(width)
    render(
      <Drawer presentation="auto" open onClose={() => {}} title="Grade 5" padded={false}>
        <div data-testid="hero">hero</div>
      </Drawer>,
    )
    const body = screen.getByTestId('hero').parentElement!
    expect(body.className).not.toMatch(/\bpx-6\b|ef-sheet-body--padded/)
    await act(async () => {})
  })
})

describe('Drawer on desktop', () => {
  it('is the kit\'s one 400px panel, opening from the right unless asked for the left', async () => {
    installMatchMedia(1280)
    const { rerender } = render(
      <Drawer presentation="auto" open onClose={() => {}} title="Staff">
        <p>body</p>
      </Drawer>,
    )
    const panel = screen.getByRole('dialog').querySelector('.ef-panel') ?? screen.getByText('Staff').closest('.ef-panel')
    expect(panel).not.toBeNull()
    expect(panel).not.toHaveClass('ef-panel--left')
    rerender(
      <Drawer presentation="auto" open onClose={() => {}} title="Staff" side="left">
        <p>body</p>
      </Drawer>,
    )
    expect(screen.getByText('Staff').closest('.ef-panel')).toHaveClass('ef-panel--left')
    await act(async () => {})
  })

  it('heads with the kit\'s title, sub and round close', async () => {
    installMatchMedia(1280)
    render(
      <Drawer presentation="auto" open onClose={() => {}} title="Apply to schools" description="Lunch 12:00 PM">
        <p>body</p>
      </Drawer>,
    )
    expect(screen.getByRole('heading', { name: 'Apply to schools' })).toHaveClass('ef-sheet-title')
    expect(screen.getByText('Lunch 12:00 PM')).toHaveClass('ef-sheet-sub')
    expect(screen.getByRole('button', { name: 'Close drawer' })).toHaveClass('ef-sheet-close')
    await act(async () => {})
  })
})

describe.each(PRESENTATIONS)('Drawer bodyLayout="fill" — $name', ({ width }) => {
  it('hands scrolling and the pinned footer to the children', async () => {
    installMatchMedia(width)
    render(
      <Drawer presentation="auto" open onClose={() => {}} title="Result cards" bodyLayout="fill">
        <div data-testid="scroller" className="flex-1 overflow-y-auto">
          list
        </div>
        <div data-testid="own-footer" className="shrink-0">
          <button>Publish</button>
        </div>
      </Drawer>,
    )
    const body = screen.getByTestId('scroller').parentElement!
    // The view's own footer is a direct child of the body, not inside a
    // scroll container the body imposes.
    expect(screen.getByTestId('own-footer').parentElement).toBe(body)
    expect(body.className).not.toMatch(/\boverflow-y-auto\b|\bpx-6\b|ef-sheet-body--padded/)
    expect(body.className).toMatch(/flex-col|ef-sheet-body--fill/)
    await act(async () => {})
  })
})
