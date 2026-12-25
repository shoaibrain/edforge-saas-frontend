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
    expect(container.querySelector('.ef-btn-spinner')!.classList.contains('w-2')).toBe(true)
  })
})

// HQ QA P1-8 (#978): 44 px on touch (below 1024 px, or a coarse pointer), the
// desktop size with a mouse. jsdom applies no media queries, so this checks the classes.
describe('Button touch targets', () => {
  const classes = (name: string) => screen.getByRole('button', { name }).className.split(/\s+/)

  it.each(['primary', 'secondary', 'outline', 'ghost', 'tonal', 'danger', 'link'] as const)(
    'a %s button is 44px high on touch at sm and md, iPad included',
    (variant) => {
      render(
        <>
          <Button variant={variant} size="sm">Small</Button>
          <Button variant={variant}>Medium</Button>
        </>,
      )
      expect(classes('Small')).toEqual(expect.arrayContaining(['h-8', 'touch:h-11']))
      expect(classes('Medium')).toEqual(expect.arrayContaining(['h-10', 'touch:h-11']))
    },
  )

  it('an icon button is 44 by 44 on touch', () => {
    render(<Button size="icon" aria-label="Close" />)
    expect(classes('Close')).toEqual(expect.arrayContaining(['h-10', 'w-10', 'touch:h-11', 'touch:w-11']))
  })
})
