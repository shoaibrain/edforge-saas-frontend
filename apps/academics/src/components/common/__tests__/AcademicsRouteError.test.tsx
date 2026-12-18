import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { AcademicsRouteError } from '../AcademicsRouteError'

describe('AcademicsRouteError', () => {
  it('says the page could not open and retries', () => {
    const reset = vi.fn()
    render(<AcademicsRouteError error={new Error('boom')} reset={reset} info={undefined} />)
    expect(screen.getByRole('alert')).toHaveTextContent("This page couldn't open")
    expect(screen.queryByText('boom')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(reset).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Back to Academics' })).toBeInTheDocument()
  })
})
