/// <reference types="@testing-library/jest-dom/vitest" />
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { TermStrip, type TermStripMonth } from '../TermStrip'
import { AgainstTheClass } from '../AgainstTheClass'
import { expectAccessible } from './a11y-check'

const KEY = { present: 'At school', absent: 'Absent', late: 'Late', holiday: 'Holiday' }
const months: TermStripMonth[] = [
  { key: '2083-07', label: 'Kartik', days: ['present', 'off', 'holiday', 'late'] },
  { key: '2083-08', label: 'Mangsir', days: ['absent', 'present', 'today', 'future'] },
]

describe('TermStrip', () => {
  it('is one picture with one sentence, a line per month and a mark per day', async () => {
    const { container } = render(<TermStrip months={months} label="At school 95% of 6 school days" figure="95%" caption="at school this term" keyLabels={KEY} note="Absent 1 day." />)
    expect(screen.getByRole('img', { name: 'At school 95% of 6 school days' })).toBeInTheDocument()
    expect(container.querySelectorAll('[data-month]')).toHaveLength(2)
    expect(container.querySelectorAll('[data-month="2083-08"] [data-day]')).toHaveLength(4)
    expect(container.querySelector('[data-day="absent"]')).toHaveClass('bg-state-danger-mark')
    expect(container.querySelector('[data-day="off"]')).not.toHaveClass('bg-state-neutral-mark')
    expect(screen.getByText('95%')).toBeInTheDocument()
    expect(screen.getByText('Absent 1 day.')).toBeInTheDocument()
    for (const k of Object.values(KEY)) expect(screen.getByText(k)).toBeInTheDocument()
    await expectAccessible(container)
  })
})

describe('AgainstTheClass', () => {
  it('draws the mark as a bar and the class average as a tick, each line named', async () => {
    const { container } = render(
      <AgainstTheClass
        caption="First terminal · out of 100"
        averageLabel="class average"
        rows={[
          { key: 'm', label: 'Mathematics', value: 91, max: 100, average: 64, display: '91', ariaLabel: 'Mathematics: 91 of 100, class average 64' },
          { key: 's', label: 'Social studies', value: 36, max: 50, average: null, display: '36', ariaLabel: 'Social studies: 36 of 50' },
        ]}
      />,
    )
    expect(screen.getByRole('img', { name: 'Mathematics: 91 of 100, class average 64' })).toBeInTheDocument()
    expect(container.querySelectorAll('[data-average]')).toHaveLength(1)
    expect(screen.getByText('class average')).toBeInTheDocument()
    await expectAccessible(container)
  })

  it('drops the key when no line has an average', () => {
    render(<AgainstTheClass averageLabel="class average" rows={[{ key: 'e', label: 'English', value: 7, max: 10, display: '7', ariaLabel: 'English: 7 of 10' }]} />)
    expect(screen.queryByText('class average')).not.toBeInTheDocument()
  })
})
