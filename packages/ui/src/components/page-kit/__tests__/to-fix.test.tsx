/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * S6-02: TodoCards `variant="fix"`, the one "To fix" column (R4-5). Each item
 * is a count and a label; pressing it applies its filter key (`check=` or
 * `flag=`), pressing it again takes it off.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { i18n, initI18n } from '@edforge/i18n'
import { TodoCards, type FixItem } from '../TodoCards'
import { PulseBand, PulseSection } from '../Pulse'
import { expectAccessible } from './a11y-check'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(async () => {
  cleanup()
  if (i18n.language !== 'en') await i18n.changeLanguage('en')
})

const ITEMS: FixItem[] = [
  { id: 'below90', tone: 'red', count: 11, label: 'Below 90%', filter: { key: 'flag', value: 'below90' } },
  { id: 'noClassroom', tone: 'orange', count: 2, label: 'Not in a classroom', filter: { key: 'check', value: 'noClassroom' } },
  { id: 'noPhone', tone: 'gold', count: 5, label: 'No guardian phone', filter: { key: 'check', value: 'noPhone' } },
  { id: 'duplicates', tone: 'gold', count: 2, label: 'Possible duplicates', filter: { key: 'check', value: 'duplicates' } },
]

function Band(props: { items?: FixItem[]; active?: Partial<Record<'check' | 'flag', string>>; onApply?: (k: 'check' | 'flag', v: string | undefined) => void }) {
  return (
    <PulseBand label="Students summary">
      <PulseSection tone="violet" label="Enrolled" value="272" unit="active students" />
      <TodoCards variant="fix" items={props.items ?? ITEMS} active={props.active} onApply={props.onApply ?? vi.fn()} />
    </PulseBand>
  )
}

describe('TodoCards variant="fix"', () => {
  it('is the band column named "To fix": one flag per item, count then label', async () => {
    const { container } = render(<Band />)
    const group = screen.getByRole('group', { name: 'To fix' })
    const flags = within(group).getAllByRole('button')
    expect(flags.map((f) => f.textContent)).toEqual(['11 Below 90%', '2 Not in a classroom', '5 No guardian phone', '2 Possible duplicates'])
    expect(screen.getByText('To fix')).toBeInTheDocument()
    for (const f of flags) expect(f).toHaveAttribute('aria-pressed', 'false')
    await expectAccessible(container)
  })

  it('applies the item’s filter key when pressed: flag= for a flag, check= for a check', () => {
    const onApply = vi.fn()
    render(<Band onApply={onApply} />)
    fireEvent.click(screen.getByRole('button', { name: '11 Below 90%' }))
    expect(onApply).toHaveBeenLastCalledWith('flag', 'below90')
    fireEvent.click(screen.getByRole('button', { name: '2 Possible duplicates' }))
    expect(onApply).toHaveBeenLastCalledWith('check', 'duplicates')
  })

  it('shows the filter that is on as pressed, and takes it off when pressed again', () => {
    const onApply = vi.fn()
    render(<Band active={{ check: 'noPhone' }} onApply={onApply} />)
    const on = screen.getByRole('button', { name: '5 No guardian phone' })
    expect(on).toHaveAttribute('aria-pressed', 'true')
    expect(on).toHaveClass('shadow-[inset_0_0_0_1.5px_currentColor]')
    expect(screen.getByRole('button', { name: '2 Possible duplicates' })).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(on)
    expect(onApply).toHaveBeenLastCalledWith('check', undefined)
  })

  it('leaves out an item with nothing to fix and one whose count is not known, but keeps a pressed one', () => {
    const items: FixItem[] = [
      { ...ITEMS[0], count: 0 },
      { ...ITEMS[1], count: null },
      { ...ITEMS[2], count: undefined },
      ITEMS[3],
      { id: 'left', tone: 'gold', count: 0, label: 'Left this week', filter: { key: 'flag', value: 'left' } },
    ]
    render(<Band items={items} active={{ flag: 'left' }} />)
    const flags = within(screen.getByRole('group', { name: 'To fix' })).getAllByRole('button')
    expect(flags.map((f) => f.textContent)).toEqual(['2 Possible duplicates', '0 Left this week'])
    expect(screen.queryByText(/Below 90%/)).toBeNull()
    expect(screen.queryByText(/0 ?Below/)).toBeNull()
  })

  it('says "Nothing to fix" when every count is known and zero, and draws nothing when none is known', () => {
    const { unmount } = render(<Band items={ITEMS.map((i) => ({ ...i, count: 0 }))} />)
    expect(screen.getByText('Nothing to fix')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'To fix' })).toBeNull()
    unmount()
    render(<Band items={ITEMS.map((i) => ({ ...i, count: null }))} />)
    expect(screen.queryByText('To fix')).toBeNull()
    expect(screen.queryByText('Nothing to fix')).toBeNull()
  })

  it('names the column and writes the counts in Nepali under ne', async () => {
    await i18n.changeLanguage('ne')
    const onApply = vi.fn()
    render(<Band onApply={onApply} />)
    const group = screen.getByRole('group', { name: 'मिलाउनुपर्ने' })
    fireEvent.click(within(group).getByRole('button', { name: '११ Below 90%' }))
    expect(onApply).toHaveBeenCalledWith('flag', 'below90')
  })

  it('draws the round-4 flag: 34 px high, 13/600 label, 15/700 count in tabular figures', () => {
    render(<Band />)
    const flag = screen.getByRole('button', { name: '11 Below 90%' })
    expect(flag).toHaveClass('min-h-8.5', 'rounded-[9px]', 'text-phone-footnote', 'font-semibold', 'bg-[rgb(var(--crayon-red-soft))]')
    expect(within(flag).getByText('11')).toHaveClass('text-phone-subhead', 'font-bold', 'tabular-nums')
  })

  it('keeps the cards variant as it was', () => {
    render(<TodoCards label="Now" items={[{ id: 'a', tone: 'violet', title: 'Publish results', body: '20 result cards', cta: 'Review', href: '/exams' }]} />)
    expect(screen.getByRole('list', { name: 'Now' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Publish results/ })).toHaveAttribute('href', '/exams')
  })
})
