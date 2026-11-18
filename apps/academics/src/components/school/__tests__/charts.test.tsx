import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { LetterColumns, PercentBars, ScatterPlot } from '../Charts'

describe('charts', () => {
  it('bars are labelled and write their values', () => {
    render(<PercentBars label="By grade" passMark={35} passLabel="35 pass" items={[{ key: '5', label: 'Grade 5', value: 88.2, note: '5 students' }, { key: 'x', label: 'Projects', value: null, note: 'none yet' }]} />)
    expect(screen.getByRole('figure', { name: 'By grade' })).toBeInTheDocument()
    expect(screen.getByText('88.2%')).toBeInTheDocument()
    expect(screen.getByText('—')).toBeInTheDocument()
  })

  it('letter columns say their counts', () => {
    render(<LetterColumns label="Students by letter: A 1, E 2" passLabel="Pass mark 35%" letters={[{ letter: 'A', range: '80–100', count: 1, passing: true }, { letter: 'E', range: '0–35', count: 2, passing: false }]} />)
    expect(screen.getByRole('figure', { name: 'Students by letter: A 1, E 2' })).toBeInTheDocument()
    expect(screen.getByText('Pass mark 35%')).toBeInTheDocument()
  })

  it('a scatter point reads out on focus', () => {
    render(<ScatterPlot label="2 students" xLabel="x" yLabel="y" xLine={90} yLine={35} points={[{ key: 'a', x: 95, y: 0, label: 'Zara: at school 95%, classwork 0%' }]} />)
    fireEvent.focus(screen.getByRole('img', { name: 'Zara: at school 95%, classwork 0%' }))
    expect(screen.getByRole('status')).toHaveTextContent('Zara: at school 95%, classwork 0%')
  })
})
