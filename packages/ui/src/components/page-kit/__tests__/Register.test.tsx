/// <reference types="@testing-library/jest-dom/vitest" />
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { Register, type RegisterColumn, type RegisterRow } from '../Register'
import { expectAccessible } from './a11y-check'

const columns: RegisterColumn[] = [
  { key: 'A', label: 'Section A', short: 'A' },
  { key: 'B', label: 'Section B', short: 'B' },
]

function rows(onRemind = vi.fn()): RegisterRow[] {
  return [
    { id: 'lkg', label: 'LKG', cells: [{ column: 'A', value: 18, total: 19 }] },
    {
      id: '4',
      label: 'Grade 4',
      cells: [
        { column: 'A', value: 27, total: 27 },
        { column: 'B', waiting: 'Not yet', action: <button type="button" aria-label="Remind Nabin Rai" onClick={onRemind}>Remind</button> },
      ],
    },
    { id: '9', label: 'Grade 9', cells: [{ column: 'A', value: 15, total: 18, exception: true, note: '3 away' }] },
  ]
}

const noCell = (c: RegisterColumn) => `No ${String(c.label).toLowerCase()}`

describe('Register (grades down, sections across)', () => {
  it('as a table: one row per grade, one column per section, an empty cell named', async () => {
    const { container } = render(<Register layout="table" label="Attendance today" rowHeader="Grade" columns={columns} rows={rows()} noCell={noCell} />)
    const table = screen.getByRole('table', { name: 'Attendance today' })
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Grade', 'Section A', 'Section B'])
    expect(within(table).getAllByRole('rowheader').map((h) => h.textContent)).toEqual(['LKG', 'Grade 4', 'Grade 9'])
    const lkg = within(table).getByRole('row', { name: /LKG/ })
    expect(within(lkg).getByLabelText('No section b')).toBeEmptyDOMElement()
    await expectAccessible(container)
  })

  it('draws ink only on the exceptions', () => {
    render(<Register layout="table" label="Attendance today" rowHeader="Grade" columns={columns} rows={rows()} noCell={noCell} />)
    const quiet = screen.getByText('18').closest('span')!
    expect(quiet.className).toContain('text-secondary')
    expect(quiet.className).not.toContain('font-semibold')
    const low = screen.getByText('15').closest('span')!
    expect(low.className).toContain('text-primary')
    expect(low.className).toContain('font-semibold')
    expect(screen.getByText('3 away')).toBeInTheDocument()
    expect(screen.getByText('Not yet').className).toContain('state-warning-fg')
    expect(document.querySelectorAll('[data-exception]')).toHaveLength(1)
    expect(document.querySelectorAll('[data-waiting]')).toHaveLength(1)
  })

  it('keeps a waiting cell\'s one action', () => {
    const onRemind = vi.fn()
    render(<Register layout="table" label="Attendance today" rowHeader="Grade" columns={columns} rows={rows(onRemind)} noCell={noCell} />)
    fireEvent.click(screen.getByRole('button', { name: 'Remind Nabin Rai' }))
    expect(onRemind).toHaveBeenCalledOnce()
  })

  it('as a board: a card per grade, the section mark only where a grade has several, a waiting grade marked', async () => {
    const { container } = render(<Register layout="board" label="Attendance today" rowHeader="Grade" columns={columns} rows={rows()} noCell={noCell} />)
    const list = screen.getByRole('list', { name: 'Attendance today' })
    const cards = within(list).getAllByRole('listitem')
    expect(cards).toHaveLength(3)
    expect(cards[0]).toHaveTextContent(/^LKG18\/19$/)
    expect(cards[1]).toHaveTextContent('A27/27')
    expect(cards[1]).toHaveAttribute('data-waiting')
    expect(cards[0]).not.toHaveAttribute('data-waiting')
    await expectAccessible(container)
  })
})
