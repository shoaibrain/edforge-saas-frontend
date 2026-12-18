/**
 * Button feel (polish spec PL-2, PL-3; design language M-5, M-11).
 */
import { describe, expect, it, vi, afterEach } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { Button, BUSY_SPINNER_DELAY_MS } from '../Button'

describe('Button', () => {
  afterEach(() => vi.useRealTimers())

  it('carries the press hook and names its transitions (no transition-all)', () => {
    render(<Button>Save</Button>)
    const button = screen.getByRole('button', { name: 'Save' })
    expect(button.className).toContain('ef-btn')
    expect(button.className).not.toContain('transition-all')
  })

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
})
