import { beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { createRef } from 'react'
import { initI18n } from '@edforge/i18n'
import { CalendarBar } from '../CalendarBar'
import { DayNumber } from '../DayNumber'
import { ItemTile } from '../ItemTile'
import { LayerDot } from '../LayerDot'
import { QuickLook } from '../QuickLook'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

describe('LayerDot (CL-7)', () => {
  it('is a 7px dot in the layer colour, a ring when hidden, never black', () => {
    const { container } = render(
      <>
        <LayerDot layer="terms" />
        <LayerDot layer="leave" />
        <LayerDot layer="fees" off />
      </>,
    )
    const [terms, leave, off] = [...container.querySelectorAll('i')]
    expect(terms).toHaveClass('h-[7px]', 'w-[7px]', 'bg-[rgb(var(--area-academics-mark))]')
    expect(leave).toHaveClass('shadow-[inset_0_0_0_1.5px_rgb(var(--area-people-mark))]')
    expect(off).toHaveAttribute('data-off')
    expect(off).not.toHaveClass('bg-[rgb(var(--area-finance-mark))]')
    expect(container.innerHTML).not.toMatch(/bg-black|text-black/)
  })
})

describe('DayNumber (CL-7, C-3)', () => {
  it('draws today as a filled tint circle with the on-tint numeral, and a picked day as tint-soft with a ring', () => {
    render(
      <>
        <DayNumber today>16</DayNumber>
        <DayNumber picked>17</DayNumber>
        <DayNumber today picked>18</DayNumber>
        <DayNumber off>19</DayNumber>
      </>,
    )
    expect(screen.getByText('16')).toHaveClass('bg-[rgb(var(--tint))]', 'text-[rgb(var(--on-tint))]')
    expect(screen.getByText('17')).toHaveClass('bg-[rgb(var(--tint-soft))]', 'shadow-[inset_0_0_0_1.5px_rgb(var(--tint-ink))]')
    // One "today" mark: today never also wears the picked ring.
    expect(screen.getByText('18')).toHaveAttribute('data-today')
    expect(screen.getByText('18')).not.toHaveAttribute('data-picked')
    expect(screen.getByText('19')).toHaveClass('text-[rgb(var(--text-tertiary))]')
  })
})

describe('ItemTile (CL-7)', () => {
  it('is a warm neutral tile with the layer dot, an exam in violet-soft, a picked tile in tint-soft, and status as its own amber word', () => {
    render(
      <>
        <ItemTile layer="events" title="Fire drill" lines={[['10:15 AM']]} label="Fire drill" onSelect={vi.fn()} />
        <ItemTile layer="terms" title="Exams begin" exam label="Exams begin" onSelect={vi.fn()} />
        <ItemTile layer="leave" title="Sunita Rai, sick leave" status="Waiting for you" label="Sunita Rai" onSelect={vi.fn()} picked />
      </>,
    )
    expect(screen.getByRole('button', { name: 'Fire drill' })).toHaveClass('bg-[rgb(var(--background-tertiary))]')
    expect(screen.getByRole('button', { name: 'Fire drill' })).toHaveTextContent('10:15 AM')
    expect(screen.getByRole('button', { name: 'Exams begin' })).toHaveClass('bg-[rgb(var(--cal-exam-soft))]', 'text-[rgb(var(--cal-exam-ink))]')
    const picked = screen.getByRole('button', { name: 'Sunita Rai' })
    expect(picked).toHaveClass('bg-[rgb(var(--tint-soft))]')
    expect(picked).toHaveAttribute('aria-pressed', 'true')
    expect(within(picked).getByText('Waiting for you')).toHaveClass('text-[rgb(var(--state-warning-fg))]')
    expect(picked.querySelector('[data-layer-dot="leave"]')).not.toBeNull()
  })

  it('steps from the full title to a shorter one and then drops the place before the time while the tile overflows', () => {
    const overflow = [true, true, true, false]
    let reads = 0
    const scrollHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight')
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, get: () => (overflow[Math.min(reads++, overflow.length - 1)] ? 80 : 20) })
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 40 })
    try {
      render(<ItemTile layer="events" title="Dental check, Grades 1 and 2" lines={[['10:00 AM', 'Health room']]} label="Dental" onSelect={vi.fn()} />)
      expect(screen.getByRole('button', { name: 'Dental' })).toHaveTextContent('Dental check10:00 AM')
    } finally {
      if (scrollHeight) Object.defineProperty(HTMLElement.prototype, 'scrollHeight', scrollHeight)
      else delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollHeight
      delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientHeight
    }
  })

  it('shows every word whole when nothing overflows', () => {
    render(<ItemTile layer="events" title="Road safety talk, Grades 4 and 5" lines={[['11:00 AM', 'Hall']]} label="Road safety" onSelect={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Road safety' })).toHaveTextContent('Road safety talk, Grades 4 and 511:00 AM · Hall')
  })
})

describe('CalendarBar (CL-1)', () => {
  const layers = (off: string[] = []) => (['events', 'closures', 'terms', 'staff', 'fees', 'leave'] as const).map((id) => ({ id, on: !off.includes(id) }))
  const setup = (over: Partial<Parameters<typeof CalendarBar>[0]> = {}) => {
    const props = {
      lens: { word: 'school' as const, options: [{ id: 'school' as const, word: 'school' as const }, { id: 'classes' as const, word: 'yours' as const }], onChange: vi.fn() },
      layers: layers(),
      onToggleLayer: vi.fn(),
      find: { open: false, query: '', onOpen: vi.fn(), onClose: vi.fn(), onQuery: vi.fn(), inputRef: createRef<HTMLInputElement>() },
      ...over,
    }
    render(<CalendarBar {...props} />)
    return props
  }

  it('is one row: the lens, Layers with its dots, and Find behind an icon; no count line', () => {
    setup()
    const bar = screen.getByRole('toolbar', { name: 'Show' })
    expect(within(bar).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Showing: Whole school', 'Layers', 'Find an event'])
    expect(bar.querySelectorAll('[data-layer-dot]')).toHaveLength(6)
    expect(bar).not.toHaveTextContent(/of 6/)
  })

  it('shows hidden layers as rings and says "4 of 6"', () => {
    setup({ layers: layers(['events', 'staff']) })
    const button = screen.getByRole('button', { name: /Layers/ })
    expect(button).toHaveTextContent('4 of 6')
    expect(button.querySelectorAll('[data-off]')).toHaveLength(2)
  })

  it('opens the layer list from the keyboard, moves with the arrows and closes with Escape back to the button', () => {
    const props = setup()
    const button = screen.getByRole('button', { name: /Layers/ })
    button.focus()
    fireEvent.click(button)
    const menu = screen.getByRole('menu', { name: 'Layers' })
    const items = within(menu).getAllByRole('menuitemcheckbox')
    expect(items[0]).toHaveFocus()
    fireEvent.keyDown(items[0]!, { key: 'ArrowDown' })
    expect(items[1]).toHaveFocus()
    fireEvent.keyDown(items[1]!, { key: 'ArrowUp' })
    fireEvent.keyDown(items[0]!, { key: 'ArrowUp' })
    expect(items[items.length - 1]).toHaveFocus()
    fireEvent.click(items[2]!)
    expect(props.onToggleLayer).toHaveBeenCalledWith('terms', false)
    fireEvent.keyDown(items[2]!, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(button).toHaveFocus()
  })

  it('offers the lenses a person has, and only one for someone who has one', () => {
    const props = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Showing: Whole school' }))
    const menu = screen.getByRole('menu', { name: 'Who the calendar is for' })
    expect(within(menu).getAllByRole('menuitemradio').map((i) => [i.textContent, i.getAttribute('aria-checked')])).toEqual([
      ['Whole school', 'true'],
      ['Yours', 'false'],
    ])
    fireEvent.click(within(menu).getByRole('menuitemradio', { name: 'Yours' }))
    expect(props.lens.onChange).toHaveBeenCalledWith('classes')
  })

  it('has no menu for a lens that is the only one', () => {
    setup({ lens: { word: 'health', options: [{ id: 'school', word: 'health' }], onChange: vi.fn() } })
    const lens = screen.getByRole('button', { name: 'Showing: Health room' })
    expect(lens).not.toHaveAttribute('aria-haspopup')
    fireEvent.click(lens)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('opens Find into a field, and Escape closes it', () => {
    const find = { open: true, query: 'fair', onOpen: vi.fn(), onClose: vi.fn(), onQuery: vi.fn(), inputRef: createRef<HTMLInputElement>() }
    setup({ find })
    const field = screen.getByRole('searchbox', { name: 'Find an event' })
    fireEvent.change(field, { target: { value: 'fairs' } })
    expect(find.onQuery).toHaveBeenCalledWith('fairs')
    fireEvent.keyDown(field, { key: 'Escape' })
    expect(find.onClose).toHaveBeenCalled()
  })

  it('drops "Showing" and Find on a phone so the lens and Layers share one line', () => {
    setup({ compact: true })
    expect(screen.getByRole('button', { name: 'Showing: Whole school' })).not.toHaveTextContent('Showing')
    expect(screen.queryByRole('button', { name: 'Find an event' })).toBeNull()
  })
})

describe('QuickLook (CL-5)', () => {
  const look = { layer: 'terms' as const, type: 'Exam', title: 'Exams begin', when: 'Friday 3 Poush 2083', whenDetail: 'Dec 18, 2026', facts: [{ label: 'Where', value: 'Rooms 1 to 18' }] }

  it('is a dialog beside the item with the type line, the title, when, the facts and a Close button', () => {
    const onClose = vi.fn()
    render(<QuickLook look={look} closeLabel="Close" onClose={onClose} />)
    const dialog = screen.getByRole('dialog', { name: 'Exams begin' })
    expect(within(dialog).getByText('Exam')).toBeInTheDocument()
    expect(within(dialog).getByRole('heading', { name: 'Exams begin' })).toBeInTheDocument()
    expect(within(dialog).getByText('Friday 3 Poush 2083')).toBeInTheDocument()
    expect(within(dialog).getByText('Rooms 1 to 18')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('is a sheet on a phone with the type line above the title', () => {
    render(<QuickLook sheet look={look} closeLabel="Close" onClose={vi.fn()} />)
    const dialog = screen.getByRole('dialog', { name: /Exams begin/ })
    expect(dialog.textContent!.indexOf('Exam')).toBeLessThan(dialog.textContent!.indexOf('Exams begin'))
  })

  it('draws nothing when nothing is picked', () => {
    const { container } = render(<QuickLook look={null} closeLabel="Close" onClose={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })
})
