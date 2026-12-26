/**
 * The task screen frame (FS-8): the task bar's Cancel, title and one filled
 * button, and the save bar's room on the page and ride above the keyboard.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { getPhoneChrome, setShellTaskBar } from '@edforge/config/phone-chrome'
import { MobilePageFrame, StickySaveBar, TaskBar, useTaskFrame } from '..'
import { resetViewport, setDesktop, setPhone, setTablet } from '../../../../../../test-utils/phone'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

describe('TaskBar', () => {
  it('carries Cancel, the title and the one filled button on a phone', () => {
    const onCancel = vi.fn()
    const onPress = vi.fn()
    render(<TaskBar title="Grade 5 A attendance" onCancel={onCancel} done={{ label: 'Save attendance', onPress }} />)
    // The bar's title is the system face, semibold, not the display face (T-1: Anek is for large titles).
    expect(screen.getByRole('heading', { level: 1, name: 'Grade 5 A attendance' })).toHaveClass('font-sans', 'font-semibold')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole('button', { name: 'Save attendance' }))
    expect(onPress).toHaveBeenCalledOnce()
    expect(document.querySelector('[data-task-bar="phone"]')!.className).toContain('ef-bar')
  })

  it('disables the button until the task can finish', () => {
    const onPress = vi.fn()
    render(<TaskBar title="Bill students" onCancel={vi.fn()} done={{ label: 'Check', onPress, enabled: false }} />)
    const done = screen.getByRole('button', { name: 'Check' })
    expect(done).toBeDisabled()
    fireEvent.click(done)
    expect(onPress).not.toHaveBeenCalled()
  })

  it('on an iPad keeps the button in the save bar and reads Cancel in Nepali', async () => {
    await act(async () => {
      await initI18n().changeLanguage('ne')
    })
    render(<TaskBar variant="tablet" title="बिल" onCancel={vi.fn()} done={{ label: 'जाँच', onPress: vi.fn() }} />)
    expect(screen.getByRole('button', { name: 'रद्द' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'जाँच' })).not.toBeInTheDocument()
    await act(async () => {
      await initI18n().changeLanguage('en')
    })
  })
})

describe('StickySaveBar room and keyboard', () => {
  const realRO = globalThis.ResizeObserver
  const realVV = Object.getOwnPropertyDescriptor(window, 'visualViewport')
  afterEach(() => {
    globalThis.ResizeObserver = realRO
    if (realVV) Object.defineProperty(window, 'visualViewport', realVV)
    else delete (window as { visualViewport?: unknown }).visualViewport
    document.documentElement.style.removeProperty('--ef-savebar-h')
  })

  it('publishes its height as the page room, follows it, and removes it when it goes', () => {
    let notify: () => void = () => {}
    globalThis.ResizeObserver = class {
      constructor(cb: () => void) {
        notify = cb
      }
      observe() {}
      disconnect() {}
      unobserve() {}
    } as unknown as typeof ResizeObserver
    let height = 88
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ height }) as DOMRect)
    const { unmount } = render(<StickySaveBar summary="38 present" primary={{ label: 'Save attendance' }} />)
    const root = document.documentElement.style
    expect(root.getPropertyValue('--ef-savebar-h')).toBe('88px')
    height = 120
    act(() => notify())
    expect(root.getPropertyValue('--ef-savebar-h')).toBe('120px')
    unmount()
    expect(root.getPropertyValue('--ef-savebar-h')).toBe('')
    vi.restoreAllMocks()
  })

  it('rides above the soft keyboard', () => {
    const listeners: Record<string, () => void> = {}
    const vv = { height: 800, offsetTop: 0, addEventListener: (k: string, f: () => void) => (listeners[k] = f), removeEventListener: vi.fn() }
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 })
    const { container } = render(<StickySaveBar primary={{ label: 'Save attendance' }} />)
    const bar = container.querySelector('[data-save-bar]') as HTMLElement
    expect(bar.style.bottom).toBe('calc(20px + var(--content-safe-bottom, 0px))')
    vv.height = 480
    act(() => listeners.resize())
    expect(bar.style.bottom).toBe('330px')
    vv.height = 800
    act(() => listeners.resize())
    expect(bar.style.bottom).toBe('calc(20px + var(--content-safe-bottom, 0px))')
  })
})

describe('the kit task bar and save pill (FS-8 fixes)', () => {
  const touch = (on: boolean) => {
    const base = window.matchMedia
    window.matchMedia = ((q: string) => (q === '(hover: none) and (pointer: coarse)' ? { ...base(q), matches: on } : base(q))) as typeof window.matchMedia
  }
  afterEach(() => {
    resetViewport()
    document.getElementById('main-content')?.remove()
    vi.restoreAllMocks()
  })

  it("Cancel carries the kit's ✕", () => {
    render(<TaskBar title="Add staff" onCancel={vi.fn()} />)
    expect(document.querySelector('[data-task-cancel] svg')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
  })

  it('floats as a pill 10px in and 28px up on a phone, over the content pane', () => {
    setPhone()
    const bar = render(<StickySaveBar primary={{ label: 'Add staff' }} />).container.querySelector('[data-save-bar]') as HTMLElement
    expect(bar.dataset.device).toBe('phone')
    expect(bar.className).toContain('rounded-[32px]')
    expect(bar.style.left).toBe('10px')
    expect(bar.style.right).toBe('10px')
    expect(bar.style.bottom).toBe('calc(28px + var(--content-safe-bottom, 0px))')
    expect(document.querySelector('[data-save-bar-room]')).not.toBeNull()
  })

  it('is 560px wide and centred on a touch iPad', () => {
    setTablet()
    touch(true)
    const bar = render(<StickySaveBar primary={{ label: 'Save' }} />).container.querySelector('[data-save-bar]') as HTMLElement
    expect(bar.dataset.device).toBe('ipad')
    expect(bar.style.width).toBe('560px')
    expect(bar.style.left).toMatch(/100vw - 0px - 560px/)
  })

  it('on a desktop sits 32px in from the content pane, 20px up, with the large radius', () => {
    setDesktop()
    const pane = document.createElement('div')
    pane.id = 'main-content'
    document.body.appendChild(pane)
    vi.spyOn(pane, 'getBoundingClientRect').mockReturnValue({ left: 248, right: 1024, width: 776 } as DOMRect)
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 })
    const bar = render(<StickySaveBar primary={{ label: 'Save' }} />, { container: pane.appendChild(document.createElement('div')) }).container.querySelector('[data-save-bar]') as HTMLElement
    expect(bar.dataset.device).toBe('desktop')
    expect(bar.className).toContain('rounded-[var(--radius-lg)]')
    expect(bar.style.left).toBe('280px')
    expect(bar.style.right).toBe('32px')
    expect(bar.style.bottom).toBe('calc(20px + var(--content-safe-bottom, 0px))')
  })

  it('a task page names itself in the shell bar on a phone and a touch iPad, never on a desktop', () => {
    const Page = () => <p>{String(useTaskFrame({ title: 'Add staff' }))}</p>
    setPhone()
    const { unmount } = render(<Page />)
    expect(screen.getByText('true')).toBeInTheDocument()
    expect(getPhoneChrome()?.task?.title).toBe('Add staff')
    unmount()
    setTablet()
    touch(true)
    const ipad = render(<Page />)
    expect(screen.getByText('true')).toBeInTheDocument()
    ipad.unmount()
    resetViewport()
    setDesktop()
    render(<Page />)
    expect(screen.getByText('false')).toBeInTheDocument()
  })
})

describe('a page frame on a task screen (FS-8)', () => {
  afterEach(() => {
    act(() => setShellTaskBar(false))
    resetViewport()
  })

  it('leaves the title and Cancel to the shell task bar: one h1, one Cancel, which still leaves the page', () => {
    setPhone()
    const leave = vi.fn()
    act(() => setShellTaskBar(true))
    render(
      <MobilePageFrame title="Take a payment" back={{ label: 'Cancel', chevron: false, onPress: leave }}>
        <p>Who is paying?</p>
      </MobilePageFrame>,
    )
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull()
    const task = getPhoneChrome()?.task
    expect(task?.title).toBe('Take a payment')
    task?.onCancel?.()
    expect(leave).toHaveBeenCalledOnce()
  })

  it('draws its own bar and title where the shell has no task bar', () => {
    setPhone()
    render(
      <MobilePageFrame title="Take a payment" back={{ label: 'Cancel', chevron: false, onPress: vi.fn() }}>
        <p>Who is paying?</p>
      </MobilePageFrame>,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Take a payment' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
  })
})

describe('a pushed page frame on a touch iPad (kit ipadHead() .pback)', () => {
  const touch = (on: boolean) => {
    const base = window.matchMedia
    window.matchMedia = ((q: string) => (q === '(hover: none) and (pointer: coarse)' ? { ...base(q), matches: on } : base(q))) as typeof window.matchMedia
  }
  afterEach(() => resetViewport())

  it("hands the shell head its own words for the way back; a desktop publishes nothing", () => {
    const toSetup = vi.fn()
    setTablet()
    touch(true)
    const ipad = render(
      <MobilePageFrame title="2083" back={{ label: 'School setup', onPress: toSetup }}>
        <p>The year</p>
      </MobilePageFrame>,
    )
    const chrome = getPhoneChrome()
    expect(chrome?.chrome).toBe('pushed')
    expect(chrome?.pageBack?.label).toBe('School setup')
    chrome?.pageBack?.onPress?.()
    expect(toSetup).toHaveBeenCalledOnce()
    ipad.unmount()
    resetViewport()
    setDesktop()
    render(
      <MobilePageFrame title="2083" back={{ label: 'School setup', onPress: toSetup }}>
        <p>The year</p>
      </MobilePageFrame>,
    )
    expect(getPhoneChrome()).toBeNull()
  })
})
