import { beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { DateMenu } from '../DateMenu'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

const props = {
  primary: '27 Mangsir to 4 Poush 2083',
  secondary: '13 to 19 December 2026',
  label: 'Choose a date',
  viewsLabel: 'View',
  month: { year: 2083, month: 9 },
  today: '2026-12-16',
  selected: '2026-12-16',
  daysOff: [6],
  onSelectDay: vi.fn(),
  onMonthChange: vi.fn(),
}

describe('DateMenu', () => {
  it('reads as the range and opens a month to pick from', () => {
    render(<DateMenu {...props} />)
    const trigger = screen.getByRole('button', { name: '27 Mangsir to 4 Poush 2083 13 to 19 December 2026' })
    expect(trigger).toHaveAttribute('aria-haspopup', 'dialog')
    fireEvent.click(trigger)
    expect(screen.getByRole('dialog', { name: 'Choose a date' })).toBeInTheDocument()
  })

  it('names the views on a phone and goes to the one chosen', () => {
    const onChooseView = vi.fn()
    render(<DateMenu {...props} phone views={[{ id: 'day', label: 'Day', current: false }, { id: 'week', label: 'Week', current: true }]} onChooseView={onChooseView} />)
    fireEvent.click(screen.getByRole('button', { name: /27 Mangsir/ }))
    const views = screen.getByRole('group', { name: 'View' })
    expect(within(views).getByRole('button', { name: 'Week' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(views).getByRole('button', { name: 'Day' }))
    expect(onChooseView).toHaveBeenCalledWith('day')
  })
})
