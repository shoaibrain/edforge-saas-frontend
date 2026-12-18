import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { AcademicsRouteError } from '../AcademicsRouteError'

describe('AcademicsRouteError', () => {
  it('says the page could not open, retries, and goes back to Academics', () => {
    const reset = vi.fn()
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      render(<AcademicsRouteError error={new Error('boom')} reset={reset} info={undefined} />)
      expect(screen.getByRole('alert')).toHaveTextContent("This page couldn't open")
      expect(screen.getByRole('alert')).toHaveTextContent('go back to Academics')
      expect(screen.queryByText('boom')).not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
      expect(reset).toHaveBeenCalledTimes(1)
      fireEvent.click(screen.getByRole('button', { name: 'Back' }))
      expect(assign).toHaveBeenCalledWith('/academics')
    } finally {
      vi.unstubAllGlobals()
      vi.restoreAllMocks()
    }
  })
})
