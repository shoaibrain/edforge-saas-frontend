import { useState } from 'react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { axeViolations } from '../../../__tests__/axe'
import { splitYear, type TermSpan } from '..'
import { MonthRibbon, TermBars, type MonthRibbonProps } from '../MonthRibbon'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

const three: TermSpan[] = [
  { id: 'a', name: 'Term 1', startMonth: 1, endMonth: 4 },
  { id: 'b', name: 'Term 2', startMonth: 5, endMonth: 8 },
  { id: 'c', name: 'Term 3', startMonth: 9, endMonth: 12 },
]

function Editor(props: Partial<MonthRibbonProps> & { spy?: (t: TermSpan[]) => void }) {
  const [terms, setTerms] = useState(three)
  return (
    <MonthRibbon
      bsYear={2083}
      {...props}
      terms={terms}
      onChange={(next) => {
        setTerms(next)
        props.spy?.(next)
      }}
    />
  )
}

describe('MonthRibbon', () => {
  it('names each boundary with the month it follows', async () => {
    const { container } = render(<Editor />)
    const first = screen.getByRole('slider', { name: 'Boundary between Term 1 and Term 2' })
    expect(first).toHaveAttribute('aria-valuetext', 'after Shrawan')
    expect(screen.getByRole('slider', { name: 'Boundary between Term 2 and Term 3' })).toHaveAttribute('aria-valuetext', 'after Mangsir')
    expect(screen.getByRole('group', { name: 'Terms by month, 2083' })).toHaveTextContent('Bhadra, Term 2')
    expect(await axeViolations(container)).toEqual([])
  })

  it('moves a boundary one month with the arrow keys', () => {
    const spy = vi.fn()
    render(<Editor spy={spy} />)
    const handle = screen.getByRole('slider', { name: 'Boundary between Term 1 and Term 2' })
    handle.focus()
    fireEvent.keyDown(handle, { key: 'ArrowLeft' })
    expect(spy).toHaveBeenLastCalledWith([
      { ...three[0], endMonth: 3 },
      { ...three[1], startMonth: 4 },
      three[2],
    ])
    expect(screen.getByRole('slider', { name: 'Boundary between Term 1 and Term 2' })).toHaveAttribute('aria-valuetext', 'after Ashadh')
    fireEvent.keyDown(handle, { key: 'ArrowRight' })
    fireEvent.keyDown(handle, { key: 'ArrowRight' })
    expect(handle).toHaveAttribute('aria-valuetext', 'after Bhadra')
  })

  it('stops a boundary before a term would be empty', () => {
    const spy = vi.fn()
    render(<Editor spy={spy} />)
    const handle = screen.getByRole('slider', { name: 'Boundary between Term 2 and Term 3' })
    for (let i = 0; i < 6; i++) fireEvent.keyDown(handle, { key: 'ArrowRight' })
    expect(handle).toHaveAttribute('aria-valuetext', 'after Falgun')
    expect(spy).toHaveBeenCalledTimes(3)
  })

  it('shows each term with its BS range and the counted school days', () => {
    const count = vi.fn((from: string, to: string) => (from === '2026-04-14' && to === '2026-08-16' ? 96 : null))
    render(<Editor countSchoolDays={count} />)
    const cards = within(screen.getByRole('list', { name: 'Terms' })).getAllByRole('listitem')
    expect(cards[0]).toHaveTextContent('1 Baishakh – 31 Shrawan')
    expect(cards[0]).toHaveTextContent('96 school days')
    expect(cards[1]).toHaveTextContent('1 Bhadra – 29 Mangsir')
    expect(cards[1]).not.toHaveTextContent('school days')
    expect(cards[2]).toHaveTextContent('1 Poush – 30 Chaitra')
  })

  it('renames a term from its card', () => {
    const spy = vi.fn()
    render(<Editor spy={spy} />)
    fireEvent.change(screen.getByRole('textbox', { name: 'Name of term 2' }), { target: { value: 'Half-yearly' } })
    expect(spy).toHaveBeenLastCalledWith([three[0], { ...three[1], name: 'Half-yearly' }, three[2]])
    expect(screen.getByRole('slider', { name: 'Boundary between Term 1 and Half-yearly' })).toBeInTheDocument()
  })

  it('has no handles or inputs when disabled', async () => {
    const { container } = render(<MonthRibbon bsYear={2083} terms={three} onChange={() => {}} disabled />)
    expect(screen.queryByRole('slider')).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Term 1')
    expect(await axeViolations(container)).toEqual([])
  })
  it('draws preset bars sized by months', () => {
    const { container } = render(<TermBars terms={splitYear(['A', 'B'])} />)
    const bars = container.firstElementChild!.children
    expect(bars).toHaveLength(2)
    expect(bars[0]).toHaveStyle({ flexGrow: '6' })
    const { container: none } = render(<TermBars terms={[]} />)
    expect(none.firstElementChild!.children).toHaveLength(1)
  })
})
