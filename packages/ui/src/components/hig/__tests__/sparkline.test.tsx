/**
 * Sparkline (#717 F0b): a bare polyline with the last point dotted; nothing
 * at all for fewer than two values.
 */
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Sparkline } from '..'

describe('Sparkline', () => {
  it('draws a named polyline in the tone mark with a dot on the last value', () => {
    const { container } = render(<Sparkline values={[1, 3, 2, 5]} tone="success" label="Attendance rising" />)
    const svg = screen.getByRole('img', { name: 'Attendance rising' })
    expect(svg).toHaveAttribute('width', '64')
    expect(svg).toHaveAttribute('height', '20')
    const line = container.querySelector('polyline')!
    expect(line.getAttribute('points')!.split(' ')).toHaveLength(4)
    expect(line).toHaveAttribute('stroke', 'rgb(var(--state-success-mark))')
    const dot = container.querySelector('circle[data-last]')!
    const last = line.getAttribute('points')!.split(' ').at(-1)!.split(',')
    expect([dot.getAttribute('cx'), dot.getAttribute('cy')]).toEqual(last)
    expect(container.querySelector('line, text')).toBeNull()
  })

  it('puts the highest value at the top and honours width and height', () => {
    const { container } = render(<Sparkline values={[0, 10]} tone="finance" label="s" width={100} height={40} />)
    const [first, second] = container.querySelector('polyline')!.getAttribute('points')!.split(' ').map((p) => p.split(',').map(Number))
    expect(first[1]).toBeGreaterThan(second[1])
    expect(second[0]).toBeLessThanOrEqual(100)
  })

  it('omits the dot when highlightLast is false and draws flat data mid-height', () => {
    const { container } = render(<Sparkline values={[4, 4, 4]} tone="neutral" highlightLast={false} label="s" />)
    expect(container.querySelector('circle')).toBeNull()
    const ys = container.querySelector('polyline')!.getAttribute('points')!.split(' ').map((p) => p.split(',')[1])
    expect(new Set(ys)).toEqual(new Set(['10']))
  })

  it('renders nothing for fewer than two values', () => {
    const { container, rerender } = render(<Sparkline values={[]} tone="danger" label="s" />)
    expect(container).toBeEmptyDOMElement()
    rerender(<Sparkline values={[7]} tone="danger" label="s" />)
    expect(container).toBeEmptyDOMElement()
  })
})
