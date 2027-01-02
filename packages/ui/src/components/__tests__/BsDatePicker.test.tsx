import { describe, it, expect, vi, afterEach } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { bsToGregorian, getBsMonthName, gregorianToBs } from '@aibrains/shared-types'

// The English fallback (defaultValue) with its values filled in, so messages read as the user sees them.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      typeof o?.defaultValue === 'string' ? o.defaultValue.replace(/{{(\w+)}}/g, (_, n: string) => String(o[n] ?? '')) : k,
    i18n: { language: 'en' },
  }),
}))

import { BsDatePicker, DateInput } from '../BsDatePicker'

afterEach(cleanup)

const today = '2026-11-13'
const bsToday = gregorianToBs(today)
const dayButton = (day: number) =>
  screen.getByRole('button', { name: `${day} ${getBsMonthName(bsToday.month, 'en')} ${bsToday.year}` }) as HTMLButtonElement

describe('BsDatePicker', () => {
  it("opens on the given today's month when there is no value", () => {
    render(<BsDatePicker onChange={vi.fn()} today={today} />)
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toBe(
      `Bikram Sambat calendar: ${getBsMonthName(bsToday.month, 'en')} ${bsToday.year}`,
    )
  })

  it('days after maxDate cannot be picked; maxDate itself can', () => {
    const onChange = vi.fn()
    render(<BsDatePicker onChange={onChange} today={today} maxDate={today} />)

    expect(dayButton(bsToday.day).disabled).toBe(false)
    const tomorrow = dayButton(bsToday.day + 1)
    expect(tomorrow.disabled).toBe(true)
    fireEvent.click(tomorrow)
    expect(onChange).not.toHaveBeenCalled()

    fireEvent.click(dayButton(bsToday.day))
    expect(onChange).toHaveBeenCalledWith(bsToGregorian(bsToday.year, bsToday.month, bsToday.day))
  })
})

describe('BsDatePicker AD hint (#752 CAL-7)', () => {
  it('names the AD months a BS month spans: Chaitra 2083 is Mar – Apr 2027', () => {
    render(<BsDatePicker onChange={vi.fn()} today="2027-04-13" />)
    expect(screen.getByText('Mar – Apr 2027')).toBeTruthy()
    expect(screen.queryByText(/~2026/)).toBeNull()
    cleanup()
    render(<BsDatePicker onChange={vi.fn()} today="2026-12-20" />)
    expect(screen.getByText('Dec 2026 – Jan 2027')).toBeTruthy()
  })
})

describe('DateInput on Bikram Sambat', () => {
  it('shows the picked day first, then the month and year', () => {
    render(<DateInput value="2026-11-24" onChange={vi.fn()} calendarSystem="bikram_sambat" label="From" />)
    expect(screen.getByText('8 Mangsir 2083')).toBeTruthy()
  })

  it('names a compact field with the day-first date', () => {
    render(<DateInput value="2026-11-24" onChange={vi.fn()} calendarSystem="bikram_sambat" label="From" compact />)
    expect(screen.getByRole('button', { name: 'From: 8 Mangsir 2083' })).toBeTruthy()
  })
})

describe('BsDatePicker: typed date, year and month jumps, defaultYear (CAL-10)', () => {
  const typed = () => screen.getByLabelText('Type the date (BS)') as HTMLInputElement
  const type = (text: string) => {
    fireEvent.change(typed(), { target: { value: text } })
    fireEvent.keyDown(typed(), { key: 'Enter' })
  }
  const mangsir = getBsMonthName(8, 'en')

  it('takes a typed YYYY/MM/DD in BS and emits the Gregorian day', () => {
    const onChange = vi.fn()
    render(<BsDatePicker onChange={onChange} today={today} />)
    type('2083/08/15')
    expect(onChange).toHaveBeenCalledWith(bsToGregorian(2083, 8, 15))
  })

  it('reads Nepali digits and other separators', () => {
    const onChange = vi.fn()
    render(<BsDatePicker onChange={onChange} today={today} />)
    type('२०८३/०८/१५')
    expect(onChange).toHaveBeenLastCalledWith(bsToGregorian(2083, 8, 15))
    type('2070-1-5')
    expect(onChange).toHaveBeenLastCalledWith(bsToGregorian(2070, 1, 5))
  })

  it('refuses a day past the real end of the BS month, and says why', () => {
    const onChange = vi.fn()
    render(<BsDatePicker onChange={onChange} today={today} />)
    type('2083/08/30')
    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toBe(`${mangsir} 2083 has 29 days.`)
    expect(typed().getAttribute('aria-invalid')).toBe('true')
    expect(typed().getAttribute('aria-describedby')).toContain(screen.getByRole('alert').id)
  })

  it('explains the shape, an unsupported year, a bad month and a date past maxDate', () => {
    const onChange = vi.fn()
    render(<BsDatePicker onChange={onChange} today={today} maxDate={today} />)
    type('15 Mangsir')
    expect(screen.getByRole('alert').textContent).toMatch(/^Type the date as YYYY\/MM\/DD in BS/)
    type('1990/01/01')
    expect(screen.getByRole('alert').textContent).toBe('The year must be between 2000 and 2090 BS.')
    type('2080/13/01')
    expect(screen.getByRole('alert').textContent).toBe('The month must be 01 to 12.')
    type('2083/12/01')
    expect(screen.getByRole('alert').textContent).toBe(`Pick a date on or before ${bsToday.day} ${getBsMonthName(bsToday.month, 'en')} ${bsToday.year}.`)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('Enter in the typed field never submits the surrounding form', () => {
    const onSubmit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault())
    render(
      <form onSubmit={onSubmit}>
        <BsDatePicker onChange={vi.fn()} today={today} />
      </form>,
    )
    type('2083/08/15')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('opens on defaultYear (in today\'s month) when there is no value', () => {
    render(<BsDatePicker onChange={vi.fn()} today={today} defaultYear={bsToday.year - 10} />)
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toBe(
      `Bikram Sambat calendar: ${getBsMonthName(bsToday.month, 'en')} ${bsToday.year - 10}`,
    )
    expect((screen.getByRole('combobox', { name: 'Year' }) as HTMLSelectElement).value).toBe(String(bsToday.year - 10))
  })

  it('a value wins over defaultYear', () => {
    render(<BsDatePicker value="2026-11-24" onChange={vi.fn()} today={today} defaultYear={2050} />)
    const bs = gregorianToBs('2026-11-24')
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toBe(`Bikram Sambat calendar: ${getBsMonthName(bs.month, 'en')} ${bs.year}`)
    expect(typed().value).toBe(`${bs.year}/${String(bs.month).padStart(2, '0')}/${String(bs.day).padStart(2, '0')}`)
  })

  it('jumps by the Year and Month selects, then a day is one click', () => {
    const onChange = vi.fn()
    render(<BsDatePicker onChange={onChange} today={today} maxDate={today} />)
    const year = screen.getByRole('combobox', { name: 'Year' }) as HTMLSelectElement
    // Years run newest first and stop at maxDate's year.
    expect(within(year).getAllByRole('option')[0]!.textContent).toBe(`${bsToday.year} BS`)
    fireEvent.change(year, { target: { value: '2073' } })
    fireEvent.change(screen.getByRole('combobox', { name: 'Month' }), { target: { value: '3' } })
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toBe(`Bikram Sambat calendar: ${getBsMonthName(3, 'en')} 2073`)
    fireEvent.click(screen.getByRole('button', { name: `5 ${getBsMonthName(3, 'en')} 2073` }))
    expect(onChange).toHaveBeenCalledWith(bsToGregorian(2073, 3, 5))
  })
})

describe('DateInput on Bikram Sambat: defaultYear (CAL-10)', () => {
  it('opens the picker on defaultYear when empty, and a typed date fills the field', () => {
    const onChange = vi.fn()
    render(<DateInput onChange={onChange} calendarSystem="bikram_sambat" today={today} max={today} defaultYear={bsToday.year - 30} />)
    fireEvent.click(screen.getByRole('button', { name: /Select date \(BS\)/ }))
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toBe(
      `Bikram Sambat calendar: ${getBsMonthName(bsToday.month, 'en')} ${bsToday.year - 30}`,
    )
    const field = screen.getByLabelText('Type the date (BS)')
    fireEvent.change(field, { target: { value: '2053/04/12' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledWith(bsToGregorian(2053, 4, 12))
    // Picking closes the calendar.
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('closes on Enter when the typed date, in Nepali digits, is the one already picked (#779 QA F1)', () => {
    const value = bsToGregorian(2053, 4, 12)
    const onChange = vi.fn()
    render(<DateInput value={value} onChange={onChange} calendarSystem="bikram_sambat" today={today} max={today} />)
    fireEvent.click(screen.getByRole('button', { name: /2053/ }))
    const field = screen.getByLabelText('Type the date (BS)')
    fireEvent.change(field, { target: { value: '२०५३/०४/१२' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledWith(value)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('selects the shown date when the typed field gets focus, so typing replaces it (#779 re-test R12)', () => {
    const value = bsToGregorian(2070, 5, 12)
    render(<BsDatePicker value={value} onChange={vi.fn()} today={today} autoFocusTyped />)
    const field = screen.getByLabelText('Type the date (BS)') as HTMLInputElement
    expect(document.activeElement).toBe(field)
    expect(field.value).toBe('2070/05/12')
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, field.value.length])
  })
})

describe('DateInput on the Gregorian calendar (HQ decision 4b on #976)', () => {
  it('links its label to the field without an id and is 16px on a phone, so iOS does not zoom in', () => {
    render(<DateInput label="Received on" value="2026-11-24" onChange={() => {}} calendarSystem="gregorian" />)
    const field = screen.getByLabelText('Received on') as HTMLInputElement
    expect(field.type).toBe('date')
    expect(field.className).toContain('phone:text-base')
    expect(field.className).toContain('phone:min-h-11')
  })
})

describe('DateInput on phones, in both calendars (#976 QA P1-2)', () => {
  const phoneSized = (el: HTMLElement) => {
    expect(el.className).toContain('phone:text-base')
    expect(el.className).toContain('phone:min-h-11')
  }

  it('gregorian: the label names the 16px, 44px-tall field, with no id passed', () => {
    render(<DateInput label="Received on" value="2026-11-24" onChange={() => {}} calendarSystem="gregorian" />)
    const field = screen.getByLabelText('Received on') as HTMLInputElement
    expect(field.type).toBe('date')
    phoneSized(field)
  })

  it('bikram_sambat: the label is wired to the trigger (generated id), which is 16px and 44px tall', () => {
    const value = bsToGregorian(2083, 8, 12)
    render(<DateInput label="Received on" value={value} onChange={() => {}} calendarSystem="bikram_sambat" today={today} />)
    const label = screen.getByText('Received on')
    const trigger = screen.getByRole('button', { name: `Received on 12 ${getBsMonthName(8, 'en')} 2083` })
    expect(trigger.id).toBeTruthy()
    expect(label.getAttribute('for')).toBe(trigger.id)
    expect(screen.getByLabelText(/Received on/)).toBe(trigger)
    phoneSized(trigger)
  })

  it('bikram_sambat: a passed id is the one the label points at', () => {
    render(<DateInput id="paid-on" label="Received on" onChange={() => {}} calendarSystem="bikram_sambat" today={today} />)
    expect(screen.getByText('Received on').getAttribute('for')).toBe('paid-on')
    expect(document.getElementById('paid-on')?.tagName).toBe('BUTTON')
  })

  it('bikram_sambat: the typed YYYY/MM/DD field is labelled, 16px and 44px tall', () => {
    render(<DateInput label="Received on" onChange={() => {}} calendarSystem="bikram_sambat" today={today} />)
    fireEvent.click(screen.getByRole('button', { name: /Received on/ }))
    const typed = screen.getByLabelText('Type the date (BS)') as HTMLInputElement
    expect(typed.placeholder).toBe('YYYY/MM/DD')
    phoneSized(typed)
  })
})

describe('DateInput popup on a short screen', () => {
  const open = (triggerTop: number, screenHeight: number) => {
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top: triggerTop, bottom: triggerTop + 40, left: 100 } as DOMRect)
    const height = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(440)
    vi.stubGlobal('innerHeight', screenHeight)
    render(<DateInput calendarSystem="bikram_sambat" label="Starts" onChange={vi.fn()} today="2027-02-10" />)
    fireEvent.click(screen.getByRole('button', { name: /Starts/ }))
    const style = screen.getByRole('dialog').parentElement!.style
    rect.mockRestore()
    height.mockRestore()
    vi.unstubAllGlobals()
    return style
  }

  it.each([
    ['under the field when it fits', 100, 900, '144px'],
    ['above it when only that fits', 600, 720, '156px'],
    ['over it, all on screen, when neither does', 360, 720, '272px'],
    ['from the top when the screen is shorter than the panel', 200, 400, '8px'],
  ])('places it %s', (_, triggerTop, screenHeight, top) => {
    const style = open(triggerTop, screenHeight)
    expect(style.top).toBe(top)
    expect(style.maxHeight).toBe(`${screenHeight - parseInt(top, 10) - 8}px`)
    expect(style.overflowY).toBe('auto')
  })
})

describe('DateInput on the Gregorian calendar', () => {
  it('reads the date as the school writes it, over the native field', () => {
    const onChange = vi.fn()
    const { container } = render(<DateInput id="starts" value="2027-02-10" onChange={onChange} />)
    expect(screen.getByText('Feb 10, 2027')).toHaveAttribute('aria-hidden', 'true')
    const field = container.querySelector<HTMLInputElement>('input[type="date"]')!
    expect(field.value).toBe('2027-02-10')
    fireEvent.change(field, { target: { value: '2027-02-12' } })
    expect(onChange).toHaveBeenCalledWith('2027-02-12')
  })

  it('leaves the native field alone while there is no date', () => {
    const { container } = render(<DateInput value="" onChange={vi.fn()} />)
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull()
  })
})
