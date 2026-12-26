import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Tabs } from '../Tabs'

const tabs = [
  { id: 'now', label: 'Scoring' },
  { id: 'later', label: 'Results', disabled: true },
]

describe('Tabs with a tab that cannot be chosen', () => {
  for (const variant of ['line', 'segmented'] as const) {
    it(`dims it unless told not to (${variant})`, () => {
      const { rerender } = render(<Tabs variant={variant} tabs={tabs} value="now" onChange={vi.fn()} />)
      expect(screen.getByRole('tab', { name: 'Results' })).toHaveClass('disabled:opacity-50')
      rerender(<Tabs variant={variant} dimDisabled={false} tabs={tabs} value="now" onChange={vi.fn()} />)
      const later = screen.getByRole('tab', { name: 'Results' })
      expect(later).not.toHaveClass('disabled:opacity-50')
      expect(later).toBeDisabled()
    })
  }
})
