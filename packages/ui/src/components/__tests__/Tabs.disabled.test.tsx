import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Tabs } from '../Tabs'

const tabs = [
  { id: 'now', label: 'Scoring' },
  { id: 'later', label: 'Results', disabled: true },
]

describe('Tabs with a tab that cannot be chosen', () => {
  it('draws an unreached segment in tertiary text, not faded', () => {
    render(<Tabs variant="segmented" tabs={tabs} value="now" onChange={vi.fn()} />)
    const later = screen.getByRole('tab', { name: 'Results' })
    expect(later).toBeDisabled()
    expect(later).toHaveClass('disabled:text-[rgb(var(--text-tertiary))]')
    expect(later).not.toHaveClass('disabled:opacity-50')
  })

  it('still fades an underlined tab', () => {
    render(<Tabs tabs={tabs} value="now" onChange={vi.fn()} />)
    expect(screen.getByRole('tab', { name: 'Results' })).toHaveClass('disabled:opacity-50')
  })
})
