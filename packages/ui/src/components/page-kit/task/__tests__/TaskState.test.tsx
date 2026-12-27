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
    expect(retry).not.toHaveClass('touch:hidden')
    await userEvent.click(retry)
    expect(onRetry).toHaveBeenCalled()
  })

  it('leaves the button to the foot on touch when the page puts it there', () => {
    render(<TaskLoadError title="Couldn't load" onRetry={() => {}} inFoot />)
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveClass('touch:hidden')
  })

  it('draws no access as the same state card on every device', () => {
    const { container } = render(<TaskNoAccess title="Covers are set by the school's leaders" who="Ask the office." />)
    expect(container.firstElementChild).toHaveClass('ef-state')
    expect(screen.getByRole('link', { name: 'Back to Today' })).toHaveAttribute('href', '/home')
  })
})
