import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ListRow } from '../GroupedList'

describe('ListRow second line', () => {
  it('stays on one line unless asked to wrap', () => {
    const { rerender } = render(<ul><ListRow title="Ava Reed" subtitle="Science A · Math B" /></ul>)
    expect(screen.getByText('Science A · Math B')).toHaveClass('truncate')
    rerender(<ul><ListRow title="Ava Reed" subtitle="Science A · Math B" wrapSubtitle /></ul>)
    expect(screen.getByText('Science A · Math B')).not.toHaveClass('truncate')
    expect(screen.getByText('Science A · Math B')).toHaveClass('break-words')
  })
})
