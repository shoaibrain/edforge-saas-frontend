/**
 * The shared parts at the sizes and surfaces design 2 draws (kit bundle.css and
 * the academics screens). Each case is a look the design gate reads on many pages.
 */
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Button } from '../Button'
import { Segmented } from '../Segmented'
import { OptionCardGroup } from '../guided-form/OptionCardGroup'
import { GroupedList, ListRow } from '../hig/GroupedList'
import { LedgerGrid, LedgerPartCell, LedgerRow, LedgerStudent, ScoreInput } from '../page-kit/ledger'
import { DoorTitle } from '../page-kit/public-door'
import { FactsLine } from '../page-kit/FactsLine'
import { RecordGroup, RecordRow } from '../page-kit/record'
import { TaskChecks, TaskStep } from '../page-kit/task'

describe('shared looks', () => {
  it.each(['primary', 'secondary', 'outline', 'ghost', 'tonal', 'danger'] as const)('a %s button is 14/22 semibold, radius 12, with an 18px icon (.ef-btn)', (variant) => {
    render(<Button variant={variant}>Save</Button>)
    const button = screen.getByRole('button', { name: 'Save' })
    expect(button).toHaveClass('font-semibold', 'rounded-xl', 'leading-5.5', '[&_svg]:size-[18px]')
    expect(button.className).not.toMatch(/\bshadow-sm\b|font-medium|rounded-(lg|md)\b/)
  })

  it('the chosen segment stands on the design\'s own ground, which is lighter than a card in the dark', () => {
    render(<Segmented aria-label="View" options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }]} value="day" onChange={() => {}} />)
    expect(screen.getByRole('radio', { name: 'Day' }).className).toContain('bg-[rgb(var(--segment-selected))]')
    expect(screen.getByRole('radio', { name: 'Week' }).className).not.toContain('--segment-selected')
  })

  it('a grouped list keeps its look while it loads', () => {
    const { container } = render(<GroupedList aria-label="Classes" isLoading><ListRow title="8 A" /></GroupedList>)
    expect(container.querySelector('.rounded-xl')).not.toBeNull()
    expect(container.innerHTML).not.toMatch(/phone:rounded-2xl|divide-y-\[0\.5px\]/)
  })

  it('a chosen option card is the soft tint inside a 1.5px tint ring, whatever area asks (C-3)', () => {
    render(
      <OptionCardGroup
        label="How the papers run"
        options={[{ value: 'one', title: 'Each class on its own', hint: 'One paper at a time' }, { value: 'two', title: 'Classes in shifts' }]}
        value="one"
        onChange={() => {}}
      />,
    )
    const [chosen, other] = screen.getAllByRole('radio')
    expect(chosen).toHaveClass('bg-tint-soft', 'shadow-[inset_0_0_0_1.5px_rgb(var(--tint-ink))]')
    expect(screen.getByText('One paper at a time')).toHaveClass('text-xs', 'leading-4', 'text-text-secondary')
    expect(other).not.toHaveClass('bg-tint-soft')
  })

  it('a step card and the checks card lift with the raised shadow, and take a hairline in the dark', () => {
    render(
      <>
        <TaskStep id="fees" n={3} title="Fees" numbered={{ state: 'current' }}>x</TaskStep>
        <TaskChecks title="Before it goes out" checks={[{ id: 'a', title: '3 boarders', detail: 'On their invoices.' }]} />
      </>,
    )
    for (const part of [screen.getByRole('heading', { name: 'Fees' }), screen.getByText('Before it goes out')]) {
      expect(part.closest('.shadow-raised')).toHaveClass('dark:shadow-none', 'dark:ring-[0.5px]')
    }
  })

  it('a step still to do is quiet, and an answered one is softer than the one in hand', () => {
    render(
      <>
        <TaskStep id="a" n={1} title="Papers" numbered={{ state: 'done', answer: '7 papers' }}>x</TaskStep>
        <TaskStep id="b" n={2} title="Dates" numbered={{ state: 'current' }}>x</TaskStep>
        <TaskStep id="c" n={3} title="Families" numbered={{ state: 'todo' }}>x</TaskStep>
      </>,
    )
    expect(screen.getByRole('heading', { name: 'Families' })).toHaveClass('text-[rgb(var(--text-tertiary))]')
    expect(screen.getByRole('heading', { name: 'Papers' })).toHaveClass('text-[rgb(var(--text-primary))]')
    expect(screen.getByText('1')).toHaveClass('bg-[rgb(var(--text-secondary))]')
    expect(screen.getByText('2')).toHaveClass('bg-[rgb(var(--text-primary))]')
  })

  it('the score table is radius 14 and its boxes radius 8', () => {
    const { container } = render(
      <LedgerGrid studentLabel="Student" parts={[{ id: 'theory', label: 'Theory', outOf: 75 }]} total={{ label: 'Total', outOf: 75 }} moreLabel="More">
        <LedgerRow rowId="0">
          <LedgerStudent name="Dylan Brooks" />
          <LedgerPartCell><ScoreInput aria-label="Theory for Dylan Brooks" defaultValue="45" /></LedgerPartCell>
        </LedgerRow>
      </LedgerGrid>,
    )
    expect(container.querySelector('table')).toHaveClass('rounded-[14px]')
    expect(screen.getByRole('textbox', { name: 'Theory for Dylan Brooks' })).toHaveClass('rounded-[var(--radius-sm)]')
  })

  it('a ruled group draws a hairline between rows and 15/20 semibold titles; the others draw neither (.lgrp .li)', () => {
    render(
      <>
        <RecordGroup heading="Exams" variant="ruled"><RecordRow title="Unit test 2" /><RecordRow title="Finals" /></RecordGroup>
        <RecordGroup heading="This term"><RecordRow title="Attendance" /></RecordGroup>
      </>,
    )
    const [ruled, plain] = screen.getAllByRole('list')
    expect(ruled).toHaveClass('divide-y-[0.5px]', 'divide-separator')
    expect(plain!.className).not.toContain('divide-y')
    expect(screen.getByText('Unit test 2')).toHaveClass('text-phone-subhead', 'leading-5', 'font-semibold')
    expect(screen.getByText('Attendance')).toHaveClass('text-base', 'leading-5.5', 'font-medium')
  })

  it('a sentence of facts reads at 14/22, and a public page title at the display tracking', () => {
    render(
      <>
        <FactsLine variant="sentence" items={[{ value: '7', label: 'papers' }]} label="Facts" />
        <DoorTitle>Ask about a place</DoorTitle>
      </>,
    )
    expect(screen.getByRole('list', { name: 'Facts' })).toHaveClass('text-sm', 'leading-5.5')
    expect(screen.getByRole('heading', { name: 'Ask about a place' })).toHaveClass('tracking-[-0.005em]')
  })
})
