import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { TaskLoadError, TaskNoAccess } from '../TaskState'

describe('a task that could not load, or is not yours', () => {
  it('draws the state card with a filled Try again', async () => {
    const onRetry = vi.fn()
    render(<TaskLoadError title="Who is free this period couldn't load" onRetry={onRetry} />)
    expect(screen.getByRole('alert')).toHaveClass('ef-state')
    const retry = screen.getByRole('button', { name: 'Try again' })
    await userEvent.click(retry)
    expect(onRetry).toHaveBeenCalled()
  })

  it('leaves the button to the foot on touch when the page puts it there', () => {
    const real = window.matchMedia
    window.matchMedia = (query: string) => ({ matches: true, media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList
    try {
      render(<TaskLoadError title="Couldn't load" onRetry={() => {}} inFoot />)
      expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
    } finally {
      window.matchMedia = real
    }
  })

  it('keeps the button in the card on a computer', () => {
    render(<TaskLoadError title="Couldn't load" onRetry={() => {}} inFoot />)
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('draws no access as the same state card on every device', () => {
    const { container } = render(<TaskNoAccess title="Covers are set by the school's leaders" who="Ask the office." />)
    expect(container.firstElementChild).toHaveClass('ef-state')
    expect(screen.getByRole('link', { name: 'Back to Today' })).toHaveAttribute('href', '/home')
  })
})
