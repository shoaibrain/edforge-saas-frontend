/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * Round 4 C-08: the hand-drawn overview charts. The drawing is hidden from
 * screen readers; the figure names itself and carries the same figures as a
 * table. Bars are scaled to the largest, and a 0 draws no bar.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { ChartFigure, ColumnChart, HorizontalBars, ProgressBarChart, type ChartBar } from '../Charts'
import { expectAccessible } from './a11y-check'

const bars: ChartBar[] = [
  { id: 'notDue', label: 'Not due', value: 90000, display: 'NPR 90,000', tone: 'blue' },
  { id: 'late1', label: '1–30 days', value: 45000, display: 'NPR 45,000', tone: 'gold' },
  { id: 'late60', label: '60+ days', value: 0, display: 'NPR 0', tone: 'red' },
]


describe('ChartFigure', () => {
  it('names the figure by its title and gives the figures as a table', async () => {
    const { container } = render(
      <ChartFigure
        title="Owed by age"
        takeaway="Most of it is not due yet."
        table={{ head: ['Age', 'Owed'], rows: [['Not due', 'NPR 90,000'], ['1–30 days', 'NPR 45,000']] }}
        foot="Previous dues NPR 12,000"
      >
        <HorizontalBars bars={bars} />
      </ChartFigure>,
    )
    const fig = screen.getByRole('figure', { name: 'Owed by age' })
    expect(fig).toHaveTextContent('Most of it is not due yet.')
    expect(fig).toHaveTextContent('Previous dues NPR 12,000')
    const table = within(fig).getByRole('table', { name: 'Owed by age' })
    expect(within(table).getByRole('rowheader', { name: 'Not due' })).toBeInTheDocument()
    expect(within(table).getByRole('cell', { name: 'NPR 45,000' })).toBeInTheDocument()
    // The drawing is hidden: the table says it once.
    expect(container.querySelector('[aria-hidden="true"] [data-chart-row="notDue"]')).not.toBeNull()
    await expectAccessible(container)
  })

  it('carries one link at the end of its head row', () => {
    const onClick = vi.fn()
    render(
      <ChartFigure title="Paid by method" table={{ head: ['Method', 'Share'], rows: [] }} more={{ label: 'Payments', href: '/finance/payments', onClick }}>
        <span />
      </ChartFigure>,
    )
    const link = screen.getByRole('link', { name: /Payments/ })
    expect(link).toHaveAttribute('href', '/finance/payments')
    fireEvent.click(link)
    expect(onClick).toHaveBeenCalledOnce()
  })
})

describe('HorizontalBars', () => {
  it('scales each bar to the largest and draws none for a 0', () => {
    const { container } = render(<HorizontalBars bars={bars} />)
    const bar = (id: string) => container.querySelector(`[data-chart-row="${id}"] [data-chart-bar]`) as HTMLElement
    expect(bar('notDue').style.width).toBe('100%')
    expect(bar('late1').style.width).toBe('50%')
    expect(bar('late60').style.width).toBe('0%')
    expect(container).toHaveTextContent('NPR 45,000')
  })

  it('keeps a small amount visible as a sliver', () => {
    const { container } = render(<HorizontalBars bars={[{ ...bars[0], value: 100000 }, { ...bars[1], value: 1 }]} />)
    expect((container.querySelector('[data-chart-row="late1"] [data-chart-bar]') as HTMLElement).style.width).toBe('1.5%')
  })
})

describe('ProgressBarChart', () => {
  it('draws the share of the whole, with its figures under it', () => {
    const { container } = render(<ProgressBarChart value={68} max={100} lead="68%" start="Collected NPR 14.6 lakh" end="of NPR 21.5 lakh billed" />)
    expect((container.querySelector('[data-chart-bar]') as HTMLElement).style.width).toBe('68%')
    expect(container).toHaveTextContent('68%')
    expect(container).toHaveTextContent('of NPR 21.5 lakh billed')
  })

  it('draws nothing when there is no whole', () => {
    const { container } = render(<ProgressBarChart value={10} max={0} />)
    expect((container.querySelector('[data-chart-bar]') as HTMLElement).style.width).toBe('0%')
  })
})

describe('ColumnChart', () => {
  it('draws a column per step, scaled to the tallest', () => {
    const { container } = render(<ColumnChart columns={[{ id: 'a', label: 'Baisakh', value: 20, display: '20', tone: 'teal' }, { id: 'b', label: 'Jestha', value: 40, display: '40', tone: 'teal' }]} />)
    const col = (id: string) => container.querySelector(`[data-chart-row="${id}"] [data-chart-bar]`) as HTMLElement
    expect(col('a').style.height).toBe('50%')
    expect(col('b').style.height).toBe('100%')
    expect(container).toHaveTextContent('Jestha')
  })
})
