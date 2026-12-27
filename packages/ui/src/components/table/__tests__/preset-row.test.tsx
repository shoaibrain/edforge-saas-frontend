/** PresetRow: the table toolbar's presets on their own, for a list that is not a table (the Exams list). */
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setDesktop, setPhone } from '../../../../../../test-utils/phone'
import { PresetRow } from '../Toolbar'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
afterEach(() => resetViewport())

const ITEMS = [
  { value: 'all', label: 'All', count: 14 },
  { value: 'scheduled', label: 'Scheduled', count: 5 },
  { value: 'closed', label: 'Closed', count: 0 },
]

function Exams() {
  const [value, setValue] = useState('all')
  return <PresetRow label="Show" items={ITEMS} value={value} onChange={setValue} />
}

describe('PresetRow', () => {
  it('presses one preset at a time and moves on a click', () => {
    setDesktop()
    render(<Exams />)
    const group = screen.getByRole('group', { name: 'Show' })
    expect(within(group).getByRole('button', { name: /All\s*14/ })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(group).getByRole('button', { name: /Scheduled\s*5/ }))
    expect(within(group).getByRole('button', { name: /Scheduled\s*5/ })).toHaveAttribute('aria-pressed', 'true')
    expect(within(group).getByRole('button', { name: /All\s*14/ })).toHaveAttribute('aria-pressed', 'false')
  })

  it('steps out an empty preset in the quiet header, and keeps it on a phone', () => {
    setDesktop()
    const desk = render(<Exams />)
    expect(screen.queryByRole('button', { name: /Closed/ })).not.toBeInTheDocument()
    desk.unmount()
    setPhone()
    render(<Exams />)
    expect(screen.getByRole('button', { name: /Closed\s*0/ })).toBeInTheDocument()
  })
})
