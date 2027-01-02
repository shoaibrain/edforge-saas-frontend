/**
 * Button feel (polish spec PL-2, PL-3; design language M-5, M-11).
 */
import { describe, expect, it, vi, afterEach } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { Button, BUSY_SPINNER_DELAY_MS } from '../Button'

describe('Button', () => {
  afterEach(() => vi.useRealTimers())

  it('keeps the label while saving and shows no spinner before 300ms', () => {
    vi.useFakeTimers()
    const { container } = render(<Button isLoading>Save</Button>)
    const button = screen.getByRole('button', { name: 'Save' })
    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(button.textContent).toBe('Save')
    expect(container.querySelector('.ef-btn-spinner')).toBeNull()
    act(() => vi.advanceTimersByTime(BUSY_SPINNER_DELAY_MS - 1))
    expect(container.querySelector('.ef-btn-spinner')).toBeNull()
    act(() => vi.advanceTimersByTime(1))
    expect(container.querySelector('.ef-btn-spinner')).not.toBeNull()
    expect(button.textContent).toBe('Save')
  })

  it('ignores clicks while saving but keeps focus on the button', () => {
    const onClick = vi.fn()
    render(<Button isLoading onClick={onClick}>Save</Button>)
    const button = screen.getByRole('button', { name: 'Save' })
    button.focus()
    fireEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
    expect(button).not.toBeDisabled()
    expect(document.activeElement).toBe(button)
  })

  it('does not submit its form a second time while saving', () => {
    const onSubmit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault())
    render(
      <form onSubmit={onSubmit}>
        <Button type="submit" isLoading>Save</Button>
      </form>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('clicks normally once the save is done', () => {
    const onClick = vi.fn()
    const { rerender } = render(<Button isLoading onClick={onClick}>Save</Button>)
    rerender(<Button onClick={onClick}>Save</Button>)
    const button = screen.getByRole('button', { name: 'Save' })
    expect(button).not.toHaveAttribute('aria-busy')
    fireEvent.click(button)
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('a disabled button that is saving stays disabled and still reads busy', () => {
    render(<Button disabled isLoading>Save</Button>)
    const button = screen.getByRole('button', { name: 'Save' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
  })

  it.each([
    ['no icon', <span key="c">Save</span>, false],
    ['a trailing icon', ['Next', <svg key="i" />], false],
    ['a leading icon', [<svg key="i" />, 'Add'], true],
  ])('with %s the spinner takes no new room (R-20)', (_what, children, takesIconSlot) => {
    vi.useFakeTimers()
    const { container } = render(<Button isLoading>{children}</Button>)
    act(() => vi.advanceTimersByTime(BUSY_SPINNER_DELAY_MS))
    const spinner = container.querySelector('.ef-btn-spinner')!
    expect(spinner.classList.contains('ef-btn-spinner--slot')).toBe(takesIconSlot)
    expect(spinner.classList.contains('absolute')).toBe(!takesIconSlot)
  })

  it('on sm the mark is 8px, inside the 12px start padding', () => {
    vi.useFakeTimers()
    const { container } = render(<Button size="sm" isLoading>Save</Button>)
    act(() => vi.advanceTimersByTime(BUSY_SPINNER_DELAY_MS))
    expect(container.querySelector('.ef-btn-spinner')!.classList.contains('w-2!')).toBe(true) // important: the button's 18px icon rule must not stretch it
  })
})

// HQ QA P1-8 (#978): 44 px to tap on touch, without drawing the button any bigger.
// jsdom applies no media queries, so this checks the classes.
describe('Button touch targets', () => {
  const classes = (name: string) => screen.getByRole('button', { name }).className.split(/\s+/)
  const HIT = ['touch:after:absolute', 'touch:after:min-h-11', 'touch:after:min-w-11']
  const touchSizes = (name: string) => classes(name).filter((c) => /^touch:(min-)?[hw]-/.test(c))
  const hit = (name: string) => classes(name).filter((c) => c.startsWith('touch:after:'))

  it.each(['primary', 'secondary', 'outline', 'ghost', 'tonal', 'danger'] as const)(
    'a %s button keeps its box and takes taps over 44px on touch',
    (variant) => {
      render(
        <>
          <Button variant={variant} size="sm">Small</Button>
          <Button variant={variant}>Medium</Button>
          <Button variant={variant} size="icon" aria-label="Close" />
        </>,
      )
      expect(classes('Small')).toContain('h-8')
      expect(classes('Medium')).toContain('h-10')
      expect(classes('Close')).toEqual(expect.arrayContaining(['h-10', 'w-10']))
      for (const name of ['Small', 'Medium', 'Close']) {
        expect(touchSizes(name)).toEqual([])
        expect(classes(name)).toEqual(expect.arrayContaining(['relative', ...HIT]))
      }
    },
  )

  it('leaves a link button inside text as tall as its text', () => {
    render(<Button variant="link" size="sm" className="h-auto px-0">Try again</Button>)
    expect(classes('Try again')).toContain('h-auto')
    expect(touchSizes('Try again')).toEqual([])
    expect(hit('Try again')).toEqual([])
  })

  it('leaves a kit button, already 44px on touch, as it was', () => {
    render(<Button variant="plain">Import</Button>)
    expect(classes('Import')).toContain('touch:h-11')
    expect(hit('Import')).toEqual([])
  })

  it('does not pull a button its caller placed back into the flow', () => {
    render(<Button size="icon" aria-label="Close" className="absolute right-2 top-2" />)
    expect(classes('Close')).toContain('absolute')
    expect(classes('Close')).not.toContain('relative')
  })
})
