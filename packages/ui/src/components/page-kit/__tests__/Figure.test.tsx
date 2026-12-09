/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Figure } from '../Figure'
import { figureAttrs } from '../figure-attrs'

describe('Figure (the figure-parity marker, S3-21)', () => {
  it('marks the text with the glossary name and the raw value it was formatted from', () => {
    render(<Figure name="owed" value={20_000_000}>NPR 2.00 crore</Figure>)
    const el = screen.getByTestId('figure-owed')
    expect(el).toHaveTextContent('NPR 2.00 crore')
    expect(el).toHaveAttribute('data-value', '20000000')
  })

  it('marks nothing while the figure is not known', () => {
    render(<Figure name="students" value={null}>—</Figure>)
    expect(screen.queryByTestId('figure-students')).toBeNull()
    expect(screen.getByText('—')).toBeInTheDocument()
  })

  it('gives the attributes for a non-text element', () => {
    expect(figureAttrs('classroomsTaken', '4/10')).toEqual({ 'data-testid': 'figure-classroomsTaken', 'data-value': '4/10' })
  })
})
