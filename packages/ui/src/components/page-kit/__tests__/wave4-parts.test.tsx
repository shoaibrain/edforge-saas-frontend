/// <reference types="@testing-library/jest-dom/vitest" />
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MoreMenu } from '../MoreMenu'
import { ConfirmSheet } from '../ConfirmSheet'
import { FilterChips, AlertChip } from '../FilterChips'
import { CursorPager } from '../Pager'
import { MonthStrip } from '../MonthStrip'
import { PageHero } from '../PageHero'
import { TodoCards } from '../TodoCards'
import { Tabs } from '../../Tabs'

describe('MoreMenu', () => {
  it('opens a menu, moves focus with arrows over enabled items, and Escape returns focus', async () => {
    const onEdit = vi.fn()
    render(
      <MoreMenu
        label="More actions"
        items={[
          { label: 'Edit exam…', onSelect: onEdit },
          { label: 'Print', disabled: true, disabledReason: 'Coming soon' },
          { label: 'Back to Draft…', onSelect: vi.fn() },
          { label: 'Delete exam…', danger: true, onSelect: vi.fn() },
        ]}
      />,
    )
    const trigger = screen.getByRole('button', { name: 'More actions' })
    fireEvent.click(trigger)
    const menu = screen.getByRole('menu')
    const items = screen.getAllByRole('menuitem')
    await waitFor(() => expect(items[0]).toHaveFocus())
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(screen.getByRole('menuitem', { name: /Back to Draft/ })).toHaveFocus()
    expect(screen.getByRole('menuitem', { name: /Print/ })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByText('Coming soon')).toBeInTheDocument()
    expect(screen.getByRole('separator')).toBeInTheDocument()
    fireEvent.keyDown(menu, { key: 'Escape' })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
    fireEvent.click(trigger)
    fireEvent.click(screen.getByRole('menuitem', { name: /Edit exam/ }))
    expect(onEdit).toHaveBeenCalled()
  })
})

describe('ConfirmSheet', () => {
  it('is an alertdialog with checks, progress and two buttons', () => {
    const onConfirm = vi.fn()
    render(
      <ConfirmSheet
        open
        title="Close the exam?"
        body="Marks lock."
        checks={[{ id: 'a', status: 'warn', label: '3 papers have blanks' }]}
        confirmLabel="Close exam"
        cancelLabel="Cancel"
        tone="danger"
        progress="Working…"
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />,
    )
    const dialog = screen.getByRole('alertdialog')
    expect(dialog).toHaveTextContent('Marks lock.')
    expect(screen.getByText('3 papers have blanks')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Working…')
    fireEvent.click(screen.getByRole('button', { name: 'Close exam' }))
    expect(onConfirm).toHaveBeenCalled()
  })
})

describe('chips, pager, strip, hero, cards, tabs', () => {
  it('chips are toggle buttons', () => {
    const onPick = vi.fn()
    render(
      <>
        <FilterChips label="Status" chips={[{ id: 'all', label: 'All', count: 7, pressed: true }, { id: 'draft', label: 'Draft', count: 2, pressed: false }]} onPick={onPick} />
        <AlertChip label="Needs action" count={3} pressed={false} onClick={vi.fn()} />
      </>,
    )
    expect(screen.getByRole('button', { name: /All\s*7/ })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: /Draft\s*2/ }))
    expect(onPick).toHaveBeenCalledWith('draft')
    expect(screen.getByRole('button', { name: /Needs action/ })).toHaveAttribute('aria-pressed', 'false')
  })

  it('cursor pager has no totals and disables what it cannot do', () => {
    const onNext = vi.fn()
    render(<CursorPager hasPrev={false} hasNext onPrev={vi.fn()} onNext={onNext} labels={{ previous: 'Prev', next: 'Next', nav: 'Pages' }} />)
    expect(screen.getByRole('button', { name: 'Prev' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(onNext).toHaveBeenCalled()
  })

  it('month strip takes any number of columns and draws ticks', () => {
    const { container } = render(
      <MonthStrip
        months={[1, 2, 3].map((n) => ({ key: `t${n}`, label: `Term ${n}`, series: [{ tone: 'blue', value: 1 }, { tone: 'neutral', value: 1, short: true }], value: '2', ariaLabel: `Term ${n}` }))}
        value="t2"
        onChange={vi.fn()}
        label="Terms"
        nowLabel="Now"
        marks="ticks"
        all={{ label: 'All year', value: '6', ariaLabel: 'All year' }}
      />,
    )
    const group = screen.getByRole('radiogroup', { name: 'Terms' })
    expect(group.getAttribute('style')).toContain('repeat(3, minmax(2.75rem, 1fr)) minmax(min-content, auto)')
    expect(screen.getAllByRole('radio')).toHaveLength(4)
    expect(screen.getByRole('radio', { name: 'Term 2' })).toHaveAttribute('aria-checked', 'true')
    expect(container.querySelectorAll('.h-1').length).toBe(3)
    // All year stays in view while the months scroll sideways (a tablet at 820).
    expect(screen.getByRole('radio', { name: 'All year' }).className).toMatch(/\bsticky\b.*\bright-0\b/)
    // Never narrower than its own figure: at large text a fixed 88px cut the K off "$273.2K".
    expect(screen.getByRole('radio', { name: 'All year' }).style.minWidth).toBe('88px')
    // "Now" as written: the approved screens set nothing in capitals
    for (const el of screen.getAllByText('Now')) expect(el.className).not.toMatch(/uppercase|tracking-/)
  })

  it('hero shows a blocked primary with its reason', () => {
    render(<PageHero title="Mid-term" primary={{ label: 'Schedule exam', onClick: vi.fn(), disabled: true, reason: 'Add a paper first.' }} steps={{ count: 5, current: 1, ariaLabel: 'Step 1 of 5: Draft', label: 'Step 1 of 5' }} />)
    const btn = screen.getByRole('button', { name: 'Schedule exam' })
    expect(btn).toBeDisabled()
    expect(btn).toHaveAccessibleDescription('Add a paper first.')
    expect(screen.getByRole('img', { name: 'Step 1 of 5: Draft' })).toBeInTheDocument()
  })

  it('todo cards are links or buttons', () => {
    render(<TodoCards label="To do" items={[{ id: 'a', tone: 'orange', title: 'Mid-term ends today', body: 'Marks still open.', cta: 'See who is behind', href: '/x' }]} />)
    expect(screen.getByRole('link', { name: /Mid-term ends today/ })).toHaveAttribute('href', '/x')
  })

  it('tabs carry a text badge and control their panel', () => {
    render(<Tabs value="marks" onChange={vi.fn()} tabs={[{ id: 'marks', label: 'Marks', badge: '62%', badgeLabel: '62% marked', panelId: 'p-marks' }]} />)
    const tab = screen.getByRole('tab', { name: /Marks/ })
    expect(tab).toHaveAttribute('aria-controls', 'p-marks')
    expect(tab).toHaveAttribute('id', 'p-marks-tab')
    expect(screen.getByLabelText('62% marked')).toHaveTextContent('62%')
  })
})
