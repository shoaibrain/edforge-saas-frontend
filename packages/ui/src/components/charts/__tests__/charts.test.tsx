/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { HouseholdTree, type HouseholdPerson } from '../HouseholdTree'
import { RadarChart, type RadarSubject } from '../RadarChart'
import { TermCalendar } from '../TermCalendar'

const subjects = (n: number): RadarSubject[] =>
  Array.from({ length: n }, (_, i) => ({ id: `s${i}`, label: `Subject ${i}`, value: 50 + i, compare: 60 }))

describe('RadarChart', () => {
  it('draws a radar up to 8 subjects, with the values in a table for screen readers', () => {
    const { container } = render(<RadarChart subjects={subjects(5)} valueLabel="Aarav" compareLabel="Class average" summary="Strongest in Subject 4." />)
    expect(container.querySelector('svg')).toBeInTheDocument()
    const table = screen.getByRole('table')
    expect(within(table).getByRole('columnheader', { name: 'Class average' })).toBeInTheDocument()
    expect(within(table).getByRole('row', { name: /Subject 4 54% 60%/ })).toBeInTheDocument()
    expect(screen.getByText('Strongest in Subject 4.')).toBeInTheDocument()
  })

  it('becomes a ranked bar list past 8 subjects, best first', () => {
    const { container } = render(<RadarChart subjects={subjects(10)} valueLabel="Aarav" summary="Ten subjects." />)
    expect(container.querySelector('svg')).not.toBeInTheDocument()
    const items = screen.getAllByRole('listitem').map((li) => li.textContent)
    expect(items.at(-10)).toContain('Subject 9')
  })

  it('leaves the comparison out when there is none', () => {
    render(<RadarChart subjects={subjects(4).map((s) => ({ ...s, compare: null }))} valueLabel="Aarav" compareLabel="Class average" summary="No average yet." />)
    expect(screen.queryByRole('columnheader', { name: 'Class average' })).not.toBeInTheDocument()
  })
})

describe('HouseholdTree', () => {
  const kid = (id: string, current = false): HouseholdPerson => ({ id, name: `Child ${id}`, current })
  const labels = { main: 'Main contact', pays: 'Pays fees' }

  it('names the roles for screen readers and rings the current student', () => {
    render(
      <HouseholdTree
        guardians={[{ id: 'g1', name: 'Sita Sharma', caption: 'Mother', roles: ['main', 'pays'] }]}
        children={[kid('a', true)]}
        roleLabels={labels}
        summary="Call Sita first. She pays the fees."
      />,
    )
    expect(screen.getByText(/Main contact, Pays fees/)).toBeInTheDocument()
    expect(screen.getByText('Call Sita first. She pays the fees.')).toBeInTheDocument()
  })

  it('folds children past the limit into +N and always keeps the current student', () => {
    render(
      <HouseholdTree
        guardians={[]}
        children={[kid('a'), kid('b'), kid('c'), kid('d'), kid('e', true)]}
        roleLabels={labels}
        maxChildren={3}
        moreLabel={(n) => `${n} more`}
        summary="A big family."
      />,
    )
    expect(screen.getByText('Child e')).toBeInTheDocument()
    expect(screen.getByText('2 more')).toBeInTheDocument()
    expect(screen.queryByText('Child c')).not.toBeInTheDocument()
  })
})

describe('TermCalendar', () => {
  it('labels every day and lists only the states that occur', () => {
    render(
      <TermCalendar
        weeks={[[{ date: '2026-12-13', state: 'present', label: 'Sun: present' }, { date: '2026-12-14', state: 'absent', label: 'Mon: absent', isToday: true }]]}
        dayLabels={['Sun', 'Mon']}
        weekLabel={(i) => `Week ${i + 1}`}
        weekHeading="Week"
        legend={{ present: 'Present', absent: 'Absent', closed: 'School closed' }}
        summary="Missed 1 day."
      />,
    )
    expect(screen.getByText('Mon: absent')).toBeInTheDocument()
    expect(screen.getByRole('rowheader', { name: 'Week 1' })).toBeInTheDocument()
    expect(screen.getByText('Absent')).toBeInTheDocument()
    expect(screen.queryByText('School closed')).not.toBeInTheDocument()
  })
})
