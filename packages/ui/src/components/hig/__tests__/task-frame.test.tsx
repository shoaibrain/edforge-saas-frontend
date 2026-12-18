/**
 * The task screen frame (FS-8): the task bar's Cancel, title and one filled
 * button, and the save bar's room on the page and ride above the keyboard.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { StickySaveBar, TaskBar } from '..'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

describe('TaskBar', () => {
  it('carries Cancel, the title and the one filled button on a phone', () => {
    const onCancel = vi.fn()
    const onPress = vi.fn()
    render(<TaskBar title="Grade 5 A attendance" onCancel={onCancel} done={{ label: 'Save attendance', onPress }} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Grade 5 A attendance' })).toBeInTheDocument()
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
    const bar = container.firstElementChild as HTMLElement
    expect(bar.style.transform).toBe('')
    vv.height = 480
    act(() => listeners.resize())
    expect(bar.style.transform).toBe('translateY(-320px)')
    vv.height = 800
    act(() => listeners.resize())
    expect(bar.style.transform).toBe('')
  })
})
