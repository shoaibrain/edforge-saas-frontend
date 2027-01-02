/**
 * Sheet + Modal/Drawer phone presentation (P2 sheet mode).
 *
 * Load-bearing behaviors:
 * - Modal and Drawer render as a bottom sheet on phones with
 *   presentation="auto" (opt-in; the default stays dialog/drawer) and are
 *   unchanged off phones.
 * - The accessible contract survives the switch (dialog name, close label),
 *   so existing call sites and their tests keep working.
 * - ModalFooter/DrawerFooter become sticky sheet footers.
 * - Swipe-down on the grab zone dismisses; closeDisabled and reduced motion
 *   turn swipe off.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react'
import { Sheet } from '../Sheet'
import { Modal, ModalFooter } from '../Modal'
import { Drawer, DrawerFooter } from '../Drawer'
import { shouldDismissSwipe } from '../../hooks/useSheetSwipe'

function installMatchMedia(width: number, { reducedMotion = false } = {}) {
  window.matchMedia = vi.fn((query: string) => {
    const min = query.match(/min-width:\s*(\d+)px/)
    const max = query.match(/max-width:\s*(\d+)px/)
    const matches = min
      ? width >= Number(min[1])
      : max
        ? width <= Number(max[1])
        : query.includes('prefers-reduced-motion')
          ? reducedMotion
          : false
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

const PHONE = 375
const DESKTOP = 1280

const sheetPanel = () => document.querySelector('[data-sheet]') as HTMLElement | null

describe('Sheet', () => {
  beforeEach(() => installMatchMedia(PHONE))

  it('stops taking taps as soon as it starts closing, so the page under it works while it slides away', () => {
    const { rerender } = render(
      <Sheet open onClose={() => {}} title="Account">
        <p>rows</p>
      </Sheet>,
    )
    const layer = document.querySelector('[role="dialog"]') as HTMLElement
    expect(layer).not.toHaveClass('pointer-events-none')
    rerender(
      <Sheet open={false} onClose={() => {}} title="Account">
        <p>rows</p>
      </Sheet>,
    )
    expect(document.querySelector('[role="dialog"]')).toHaveClass('pointer-events-none')
  })

  it('draws the approved phone sheet head: a display-type h2, a round filled close, no line under the title', async () => {
    render(
      <Sheet open onClose={() => {}} title="Wed, Feb 10" description="Decided here">
        <p>body</p>
      </Sheet>,
    )
    const title = screen.getByRole('heading', { level: 2, name: 'Wed, Feb 10' })
    expect(title).toHaveClass('ef-sheet-title')
    const head = title.closest('.ef-sheet-head') as HTMLElement
    expect(head).not.toBeNull()
    expect(head.className).not.toMatch(/border-b/)
    expect(screen.getByText('Decided here')).toHaveClass('ef-sheet-sub')
    expect(screen.getByRole('button', { name: 'Close' })).toHaveClass('ef-sheet-close')
    await act(async () => {})
  })

  it('names the dialog from the title and renders the close button + pinned footer', async () => {
    render(
      <Sheet open onClose={() => {}} title="Filters" footer={<button>Apply</button>}>
        <p>body</p>
      </Sheet>,
    )
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
    expect(
      screen
        .getByRole('button', { name: 'Apply' })
        .parentElement!.classList.contains('ef-sheet-footer'),
    ).toBe(true)
    expect(sheetPanel()!.getAttribute('data-height')).toBe('auto')
    await act(async () => {})
  })

  it('takes the grouped appearance on request and keeps the default otherwise', async () => {
    const { rerender } = render(
      <Sheet open onClose={() => {}} ariaLabel="Account" appearance="grouped">
        <p>rows</p>
      </Sheet>,
    )
    expect(sheetPanel()?.dataset.appearance).toBe('grouped')
    rerender(
      <Sheet open onClose={() => {}} ariaLabel="Account">
        <p>rows</p>
      </Sheet>,
    )
    expect(sheetPanel()?.dataset.appearance).toBeUndefined()
    await act(async () => {})
  })

  it('uses ariaLabel when there is no visible title (shell chrome sheets)', async () => {
    render(
      <Sheet open onClose={() => {}} ariaLabel="Account" padded={false}>
        <button>Sign out</button>
      </Sheet>,
    )
    expect(screen.getByRole('dialog', { name: 'Account' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()
    await act(async () => {})
  })

  it('Esc closes; closeDisabled suppresses Esc and the close button', async () => {
    const onClose = vi.fn()
    const { rerender } = render(
      <Sheet open onClose={onClose} title="T">
        <input aria-label="field" />
      </Sheet>,
    )
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)

    onClose.mockClear()
    rerender(
      <Sheet open onClose={onClose} title="T" closeDisabled>
        <input aria-label="field" />
      </Sheet>,
    )
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect((screen.getByRole('button', { name: 'Close' }) as HTMLButtonElement).disabled).toBe(true)
    expect(onClose).not.toHaveBeenCalled()
    await act(async () => {})
  })
})

describe('swipe-to-dismiss', () => {
  it('shouldDismissSwipe: the kit rule, past a third of the height or faster than 0.6 px/ms on average', () => {
    expect(shouldDismissSwipe(0, 5, 600)).toBe(false) // no downward travel
    expect(shouldDismissSwipe(-50, 5, 600)).toBe(false) // upward drag
    expect(shouldDismissSwipe(200, 0, 600)).toBe(false) // exactly a third stays
    expect(shouldDismissSwipe(201, 0, 600)).toBe(true) // past a third closes
    expect(shouldDismissSwipe(150, 0, 600)).toBe(false) // 25% no longer closes
    expect(shouldDismissSwipe(68, 0, 200)).toBe(true) // a third of a short sheet
    expect(shouldDismissSwipe(10, 0, 0)).toBe(false) // unmeasured: 120px
    expect(shouldDismissSwipe(121, 0, 0)).toBe(true)
    expect(shouldDismissSwipe(20, 0.6, 600)).toBe(false) // 0.6 itself is not a flick
    expect(shouldDismissSwipe(20, 0.61, 600)).toBe(true) // a flick
  })

  function drag(from: number, to: number) {
    const grab = document.querySelector('[data-sheet-grab]') as HTMLElement
    fireEvent.pointerDown(grab, {
      pointerId: 1,
      clientY: from,
      button: 0,
      pointerType: 'touch',
    })
    fireEvent.pointerMove(grab, {
      pointerId: 1,
      clientY: to,
      pointerType: 'touch',
    })
    fireEvent.pointerUp(grab, {
      pointerId: 1,
      clientY: to,
      pointerType: 'touch',
    })
  }

  it('a long drag on the grab zone dismisses', async () => {
    installMatchMedia(PHONE)
    const onClose = vi.fn()
    render(
      <Sheet open onClose={onClose} title="T">
        <p>body</p>
      </Sheet>,
    )
    act(() => drag(100, 400))
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
  })

  // Drag on a 600px sheet with the event clock under the test's control.
  function timedDrag(from: number, to: number, ms: number) {
    Object.defineProperty(sheetPanel()!, 'offsetHeight', { configurable: true, value: 600 })
    const stamp = vi.spyOn(Event.prototype, 'timeStamp', 'get')
    const grab = document.querySelector('[data-sheet-grab]') as HTMLElement
    // Not 0: React reads a 0 timeStamp as missing and uses Date.now().
    stamp.mockReturnValue(1000)
    fireEvent.pointerDown(grab, { pointerId: 1, clientY: from, button: 0 })
    stamp.mockReturnValue(1000 + ms / 2)
    fireEvent.pointerMove(grab, { pointerId: 1, clientY: to })
    const scrimMid = (document.querySelector('.ef-sheet-scrim') as HTMLElement).style.opacity
    stamp.mockReturnValue(1000 + ms)
    fireEvent.pointerUp(grab, { pointerId: 1, clientY: to })
    stamp.mockRestore()
    return scrimMid
  }

  it('a slow drag under a third of the height springs back, and the scrim follows the finger and fades back', async () => {
    installMatchMedia(PHONE)
    const onClose = vi.fn()
    render(
      <Sheet open onClose={onClose} title="T">
        <p>body</p>
      </Sheet>,
    )
    // 150px of 600 in 1s: 0.15 px/ms, a quarter of the height.
    const scrimMid = timedDrag(100, 250, 1000)
    expect(scrimMid).toBe(String(1 - 150 / 600))
    expect(onClose).not.toHaveBeenCalled()
    expect(sheetPanel()!.style.transform).toBe('')
    expect(sheetPanel()!.style.transition).toBe('transform var(--duration-slow) var(--ease-sheet)')
    const scrim = document.querySelector('.ef-sheet-scrim') as HTMLElement
    expect(scrim.style.opacity).toBe('')
    expect(scrim.style.transition).toBe('opacity var(--duration-fast)')
    await act(async () => {})
  })

  it('a flick closes at any distance: the sheet slides on to 110% with ease-in, then leaves', async () => {
    installMatchMedia(PHONE)
    const onClose = vi.fn()
    render(
      <Sheet open onClose={onClose} title="T">
        <p>body</p>
      </Sheet>,
    )
    // 60px in 80ms: 0.75 px/ms.
    timedDrag(100, 160, 80)
    expect(onClose).not.toHaveBeenCalled()
    expect(sheetPanel()!.style.transform).toBe('translateY(110%)')
    expect(sheetPanel()!.style.transition).toBe('transform 220ms var(--ease-in)')
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
  })

  it('past a third of the height closes even when slow', async () => {
    installMatchMedia(PHONE)
    const onClose = vi.fn()
    render(
      <Sheet open onClose={onClose} title="T">
        <p>body</p>
      </Sheet>,
    )
    timedDrag(100, 310, 2000)
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
  })

  it('is off when closeDisabled', async () => {
    installMatchMedia(PHONE)
    const onClose = vi.fn()
    render(
      <Sheet open onClose={onClose} title="T" closeDisabled>
        <p>body</p>
      </Sheet>,
    )
    act(() => drag(100, 400))
    expect(onClose).not.toHaveBeenCalled()
    await act(async () => {})
  })

  it('is off under prefers-reduced-motion', async () => {
    installMatchMedia(PHONE, { reducedMotion: true })
    const onClose = vi.fn()
    render(
      <Sheet open onClose={onClose} title="T">
        <p>body</p>
      </Sheet>,
    )
    act(() => drag(100, 400))
    expect(onClose).not.toHaveBeenCalled()
    await act(async () => {})
  })
})

describe('Modal presentation', () => {
  const modal = (props: Partial<React.ComponentProps<typeof Modal>> = {}) => (
    <Modal open onClose={() => {}} title="Edit student" {...props}>
      <form>
        <input aria-label="Name" />
        <ModalFooter>
          <button type="submit">Save</button>
        </ModalFooter>
      </form>
    </Modal>
  )

  it('default: stays a centred dialog on phones (sheet mode is opt-in)', async () => {
    installMatchMedia(PHONE)
    render(modal())
    expect(sheetPanel()).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Edit student' })).toBeTruthy()
    await act(async () => {})
  })

  it('auto: bottom sheet on phones, with a sticky footer and the same accessible contract', async () => {
    installMatchMedia(PHONE)
    render(modal({ presentation: 'auto' }))
    expect(sheetPanel()).not.toBeNull()
    expect(screen.getByRole('dialog', { name: 'Edit student' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Close modal' })).toBeTruthy()
    expect(
      screen
        .getByRole('button', { name: 'Save' })
        .parentElement!.classList.contains('ef-sheet-footer--inline'),
    ).toBe(true)
    await act(async () => {})
  })

  it('auto: unchanged centred dialog off phones', async () => {
    installMatchMedia(DESKTOP)
    render(modal({ presentation: 'auto' }))
    expect(sheetPanel()).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Edit student' })).toBeTruthy()
    expect(
      screen
        .getByRole('button', { name: 'Save' })
        .parentElement!.classList.contains('ef-sheet-footer'),
    ).toBe(false)
    await act(async () => {})
  })

  it('presentation="dialog" opts out on phones; "sheet" forces it on desktop', async () => {
    installMatchMedia(PHONE)
    const { unmount } = render(modal({ presentation: 'dialog' }))
    expect(sheetPanel()).toBeNull()
    unmount()

    installMatchMedia(DESKTOP)
    render(modal({ presentation: 'sheet' }))
    expect(sheetPanel()).not.toBeNull()
    await act(async () => {})
  })

  it('sheet height follows size: sm–lg fit content, xl+ fill the screen', async () => {
    installMatchMedia(PHONE)
    const { unmount } = render(modal({ presentation: 'auto', size: 'lg' }))
    expect(sheetPanel()!.getAttribute('data-height')).toBe('auto')
    unmount()
    render(modal({ presentation: 'auto', size: '2xl' }))
    expect(sheetPanel()!.getAttribute('data-height')).toBe('full')
    await act(async () => {})
  })
})

describe('Drawer presentation', () => {
  it('default: stays a side drawer on phones (sheet mode is opt-in)', async () => {
    installMatchMedia(PHONE)
    render(
      <Drawer open onClose={() => {}} title="Record payment">
        <p>body</p>
      </Drawer>,
    )
    expect(sheetPanel()).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Record payment' })).toBeTruthy()
    await act(async () => {})
  })

  it('auto: full-height sheet on phones with the pinned footer and closeDisabled honored', async () => {
    installMatchMedia(PHONE)
    const onClose = vi.fn()
    render(
      <Drawer
        open
        onClose={onClose}
        title="Record payment"
        footer={<button>Post</button>}
        closeDisabled
        presentation="auto"
      >
        <p>body</p>
      </Drawer>,
    )
    expect(sheetPanel()!.getAttribute('data-height')).toBe('full')
    expect(screen.getByRole('dialog', { name: 'Record payment' })).toBeTruthy()
    expect(
      screen
        .getByRole('button', { name: 'Post' })
        .parentElement!.classList.contains('ef-sheet-footer'),
    ).toBe(true)
    expect(
      (
        screen.getByRole('button', {
          name: 'Close drawer',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()
    await act(async () => {})
  })

  it('auto: the side panel off phones; DrawerFooter is the panel\'s own foot', async () => {
    installMatchMedia(DESKTOP)
    render(
      <Drawer open onClose={() => {}} title="Record payment" presentation="auto">
        <DrawerFooter>
          <button>Post</button>
        </DrawerFooter>
      </Drawer>,
    )
    expect(sheetPanel()).toBeNull()
    expect(
      screen
        .getByRole('button', { name: 'Post' })
        .parentElement!.classList.contains('ef-sheet-footer'),
    ).toBe(true)
    await act(async () => {})
  })
})

describe('panel element', () => {
  it('is an aside unless the screen asks for a plain box', () => {
    const { unmount } = render(
      <Sheet open onClose={() => {}} title="Panel">
        Body
      </Sheet>
    )
    expect(document.querySelector('[data-sheet]')?.tagName).toBe('ASIDE')
    unmount()
    render(
      <Sheet open onClose={() => {}} title="Panel" panelElement="div">
        Body
      </Sheet>
    )
    expect(document.querySelector('[data-sheet]')?.tagName).toBe('DIV')
  })
})

// The page behind is what prints: an open panel stays off the paper.
describe('printing with a panel open', () => {
  it.each([
    ['sheet', <Sheet key="s" open onClose={() => {}} title="Panel">Body</Sheet>],
    ['drawer', <Drawer key="d" open onClose={() => {}} title="Panel">Body</Drawer>],
  ])('leaves the %s off the page', (_name, panel) => {
    installMatchMedia(1280)
    render(panel)
    expect(screen.getByText('Body').closest('.ef-sheet, .ef-panel')).toHaveClass('print:hidden')
  })
})
