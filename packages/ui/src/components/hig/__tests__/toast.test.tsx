import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { resetViewport, setDesktop, setPhone } from '../../../../../../test-utils/phone'
import { HigToaster, dismissHigToast, showHigToast } from '../toast'

const pill = () => document.querySelector('.ef-toast') as HTMLElement | null

beforeEach(() => {
  vi.useFakeTimers()
  setDesktop()
  render(<HigToaster />)
})
afterEach(() => {
  act(() => {
    vi.runOnlyPendingTimers()
  })
  vi.useRealTimers()
  resetViewport()
})

describe('the confirmation with Undo (kit .toast)', () => {
  it('draws the glass pill: check, sentence, Undo and its draining line, inside a polite live region', () => {
    const onUndo = vi.fn()
    act(() => void showHigToast({ message: 'Saved. 44 in, 1 late, 3 on leave.', onUndo }))
    const region = screen.getByRole('status')
    expect(region).toHaveAttribute('aria-live', 'polite')
    expect(region).toContainElement(pill())
    expect(pill()).toHaveClass('ef-toast', 'ef-glass')
    expect(pill()).toHaveAttribute('data-device', 'desktop')
    expect(pill()!.firstElementChild).toHaveClass('lucide-check')
    expect(pill()).toHaveTextContent('Saved. 44 in, 1 late, 3 on leave.')
    const undo = screen.getByRole('button', { name: 'Undo' })
    expect(undo).toHaveClass('ef-btn', 'plain')
    expect(undo.querySelector('svg')).toHaveClass('lucide-undo-2')
    const line = pill()!.querySelector('.ef-toast-drain > i') as HTMLElement
    expect(line.style.animationDuration).toBe('6000ms')
    fireEvent.click(undo)
    expect(onUndo).toHaveBeenCalledTimes(1)
    expect(pill()).toBeNull()
  })

  it('closes by itself: 6 s with Undo, 4 s without, and draws no line without Undo', () => {
    act(() => void showHigToast({ message: 'Saved.', onUndo: vi.fn() }))
    act(() => void vi.advanceTimersByTime(5900))
    expect(pill()).not.toBeNull()
    act(() => void vi.advanceTimersByTime(200))
    expect(pill()).toBeNull()
    act(() => void showHigToast({ message: 'Saved.' }))
    expect(pill()!.querySelector('.ef-toast-drain')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
    act(() => void vi.advanceTimersByTime(4100))
    expect(pill()).toBeNull()
  })

  it('holds its time while pointed at or focused, and Escape closes it', () => {
    act(() => void showHigToast({ message: 'Marked absent', onUndo: vi.fn() }))
    act(() => void vi.advanceTimersByTime(3000))
    fireEvent.pointerEnter(pill()!)
    expect(pill()).toHaveAttribute('data-paused')
    act(() => void vi.advanceTimersByTime(10000))
    expect(pill()).not.toBeNull()
    fireEvent.pointerLeave(pill()!)
    act(() => void vi.advanceTimersByTime(2900))
    expect(pill()).not.toBeNull()
    act(() => void vi.advanceTimersByTime(200))
    expect(pill()).toBeNull()

    act(() => void showHigToast({ message: 'Marked absent', onUndo: vi.fn() }))
    const undo = screen.getByRole('button', { name: 'Undo' })
    fireEvent.focus(undo)
    act(() => void vi.advanceTimersByTime(10000))
    expect(pill()).not.toBeNull()
    fireEvent.keyDown(undo, { key: 'Escape' })
    expect(pill()).toBeNull()
  })

  it('sends focus back where it came from when it closes from inside, else to the page', () => {
    const from = document.createElement('button')
    const main = document.createElement('main')
    main.id = 'main-content'
    document.body.append(from, main)
    act(() => void showHigToast({ message: 'Marked absent', onUndo: vi.fn() }))
    const undo = screen.getByRole('button', { name: 'Undo' })
    from.focus()
    act(() => undo.focus())
    fireEvent.keyDown(undo, { key: 'Escape' })
    expect(pill()).toBeNull()
    expect(document.activeElement).toBe(from)

    act(() => void showHigToast({ message: 'Marked absent', onUndo: vi.fn() }))
    act(() => screen.getByRole('button', { name: 'Undo' }).focus())
    from.remove()
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(pill()).toBeNull()
    expect(document.activeElement).toBe(main)
    main.remove()
  })

  it('shows one at a time, never takes focus, and closes by id', () => {
    const first = document.createElement('button')
    document.body.appendChild(first)
    first.focus()
    let a = 0
    act(() => void (a = showHigToast({ message: 'One' })))
    act(() => void showHigToast({ message: 'Two', onUndo: vi.fn() }, 'Deshacer'))
    expect(document.querySelectorAll('.ef-toast')).toHaveLength(1)
    expect(pill()).toHaveTextContent('Two')
    expect(screen.getByRole('button', { name: 'Deshacer' })).toBeInTheDocument()
    expect(document.activeElement).toBe(first)
    act(() => dismissHigToast(a))
    expect(pill()).not.toBeNull()
    first.remove()
  })

  it('spans the phone less 12px each side, above the dock', () => {
    setPhone()
    act(() => void showHigToast({ message: 'Saved.', onUndo: vi.fn() }))
    expect(pill()).toHaveAttribute('data-device', 'phone')
    expect(pill()!.style.left).toBe('')
  })
})
