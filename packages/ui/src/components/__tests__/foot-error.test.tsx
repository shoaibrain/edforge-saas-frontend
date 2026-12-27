import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { FootError } from '../states'

describe('FootError (kit .panel-f .sum.sum-bad, FR-4)', () => {
  it('says what didn\u2019t happen in bold, then what that means, as an alert', () => {
    render(<FootError what="Couldn’t add it." rest="Nothing was saved." />)
    const line = screen.getByRole('alert')
    expect(line).toHaveClass('ef-foot-bad')
    expect(line).toHaveTextContent('Couldn’t add it. Nothing was saved.')
    expect(line.querySelector('b')).toHaveTextContent('Couldn’t add it.')
    expect(line.querySelector('svg.lucide-circle-alert')).not.toBeNull()
  })
})
