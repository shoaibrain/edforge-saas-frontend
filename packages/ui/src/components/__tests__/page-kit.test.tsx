import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'

const toastInfo = vi.fn((..._args: unknown[]) => 'toast-id')
const toastDismiss = vi.fn()
vi.mock('sonner', () => ({ toast: { info: (...a: unknown[]) => toastInfo(...a), dismiss: (...a: unknown[]) => toastDismiss(...a) } }))

import {
  MonthStrip,
  monthBarHeight,
  PillSelect,
  SearchPill,
  QuickLookPanel,
  QuickLookBlock,
  QuickLookLine,
  YearChip,
  ActivityTimeline,
  createBackendPending,
  type ActivityItem,
  type MonthStripMonth,
} from '../page-kit'
import { PdfAction } from '../PdfAction'

afterEach(() => {
  cleanup()
  toastInfo.mockClear()
  toastDismiss.mockClear()
})

const MONTHS: MonthStripMonth[] = ['Baishakh', 'Jestha', 'Ashadh'].map((label, i) => ({
  key: String(i),
  label,
  series: [
    { tone: 'gold', value: (i + 1) * 100 },
    { tone: 'teal', value: (i + 1) * 50 },
  ],
  value: `${(i + 1) * 100}`,
  sub: `${50}%`,
  now: i === 1,
  later: i === 2,
  ariaLabel: `${label}: ${(i + 1) * 100}`,
}))

function Strip({ initial = '1' }: { initial?: string | null }) {
  const [value, setValue] = useState<string | null>(initial)
  return (
    <MonthStrip
      months={MONTHS}
      value={value}
      onChange={setValue}
      label="Month"
      nowLabel="Now"
      all={{ label: 'All year', value: '600', sub: '50%', ariaLabel: 'All year: 600' }}
    />
  )
}

describe('MonthStrip', () => {
  it('is a radio group with the picked month checked and the current month marked', () => {
    render(<Strip />)
    expect(screen.getByRole('radiogroup', { name: 'Month' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Jestha: 200' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: 'Baishakh: 100' }).getAttribute('aria-checked')).toBe('false')
  })

  it('keeps one tab stop and moves with the arrow keys, Home and End', () => {
    render(<Strip />)
    const radios = screen.getAllByRole('radio')
    expect(radios.filter((r) => r.getAttribute('tabindex') === '0')).toHaveLength(1)
    const jestha = screen.getByRole('radio', { name: 'Jestha: 200' })
    jestha.focus()
    fireEvent.keyDown(jestha, { key: 'ArrowRight' })
    expect(screen.getByRole('radio', { name: 'Ashadh: 300' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Ashadh: 300' }), { key: 'End' })
    expect(screen.getByRole('radio', { name: 'All year: 600' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.keyDown(screen.getByRole('radio', { name: 'All year: 600' }), { key: 'Home' })
    expect(screen.getByRole('radio', { name: 'Baishakh: 100' }).getAttribute('aria-checked')).toBe('true')
  })

  it('picks the whole year with null', async () => {
    render(<Strip />)
    await userEvent.click(screen.getByRole('radio', { name: 'All year: 600' }))
    expect(screen.getByRole('radio', { name: 'All year: 600' }).getAttribute('aria-checked')).toBe('true')
  })
})

describe('monthBarHeight', () => {
  it('scales to the tallest and never draws less than a baseline', () => {
    expect(monthBarHeight(100, 100)).toBe(56)
    expect(monthBarHeight(50, 100)).toBe(28)
    expect(monthBarHeight(0, 100)).toBe(2)
    expect(monthBarHeight(1, 100000)).toBe(2)
    expect(monthBarHeight(10, 0)).toBe(2)
  })
})

describe('PillSelect', () => {
  it('names itself with its filter and value, and changes on pick', async () => {
    const onChange = vi.fn()
    render(<PillSelect label="Grade" value="all" options={[{ value: 'all', label: 'All' }, { value: '9', label: 'Grade 9' }]} onChange={onChange} />)
    const button = screen.getByRole('button', { name: 'Grade: All' })
    await userEvent.click(button)
    await userEvent.click(await screen.findByRole('option', { name: 'Grade 9' }))
    expect(onChange).toHaveBeenCalledWith('9')
  })
})

describe('SearchPill', () => {
  it('reports typing and clears', async () => {
    function Box() {
      const [q, setQ] = useState('')
      return <SearchPill value={q} onChange={setQ} placeholder="Invoice, student or guardian" />
    }
    render(<Box />)
    const input = screen.getByRole('searchbox', { name: 'Invoice, student or guardian' })
    await userEvent.type(input, 'Aarohi')
    expect((input as HTMLInputElement).value).toBe('Aarohi')
    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    expect((input as HTMLInputElement).value).toBe('')
  })
})

describe('QuickLookPanel', () => {
  it('closes on Esc and hands focus back', () => {
    const onClose = vi.fn()
    const returnFocus = vi.fn()
    render(
      <QuickLookPanel label="Invoice quick look" title="INV-1" onClose={onClose} closeLabel="Close quick look" returnFocus={returnFocus}>
        <QuickLookBlock title="On this invoice">
          <QuickLookLine label="Transport" sub="INV-1" value="900" />
        </QuickLookBlock>
      </QuickLookPanel>,
    )
    const panel = screen.getByRole('complementary', { name: 'Invoice quick look' })
    fireEvent.keyDown(panel, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(returnFocus).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('heading', { name: 'On this invoice' })).toBeTruthy()
  })

  it('closes from its button', async () => {
    const onClose = vi.fn()
    render(<QuickLookPanel label="Receipt quick look" title="RCP-1" onClose={onClose} closeLabel="Close quick look" />)
    await userEvent.click(screen.getByRole('button', { name: 'Close quick look' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('leads with the top content beside the close button when there is no title', async () => {
    const onClose = vi.fn()
    render(<QuickLookPanel label="Person details" onClose={onClose} closeLabel="Close" top={<h2>Avery Example</h2>} />)
    const panel = screen.getByRole('complementary', { name: 'Person details' })
    const heading = within(panel).getByRole('heading', { name: 'Avery Example' })
    const close = within(panel).getByRole('button', { name: 'Close' })
    expect(heading.compareDocumentPosition(close) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await userEvent.click(close)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('leaves Esc to a dialog open on top of the page', () => {
    const onClose = vi.fn()
    render(
      <>
        <QuickLookPanel label="Person details" title="P-1" onClose={onClose} closeLabel="Close" />
        <div role="dialog" aria-label="Confirm" />
      </>,
    )
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()
  })

  it('opens as a full-height sheet on a phone, with a 44px close, and Esc closes it once (XC-07)', async () => {
    const desktop = window.matchMedia
    window.matchMedia = vi.fn((query: string) => ({
      matches: query.includes('max-width: 767px'),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia
    try {
      const onClose = vi.fn()
      render(
        <QuickLookPanel label="Staff quick look" title="S-1" onClose={onClose} closeLabel="Close quick look">
          <QuickLookBlock title="Work">
            <QuickLookLine label="Class 5 A" value="Maths" />
          </QuickLookBlock>
        </QuickLookPanel>,
      )
      const sheet = await screen.findByRole('dialog', { name: 'Staff quick look' })
      expect(document.querySelector('[data-sheet]')).toHaveAttribute('data-height', 'full')
      expect(screen.queryByRole('complementary')).toBeNull()
      expect(within(sheet).getByRole('heading', { name: 'Work' })).toBeTruthy()
      expect(within(sheet).getByRole('button', { name: 'Close quick look' })).toHaveClass('h-11', 'w-11')
      fireEvent.keyDown(sheet, { key: 'Escape' })
      expect(onClose).toHaveBeenCalledTimes(1)
    } finally {
      window.matchMedia = desktop
    }
  })

  it('puts a block action beside its title', () => {
    render(
      <QuickLookBlock title="Devices" aside={<button type="button">Sign out everywhere…</button>}>
        <p>Signed in on 2 devices</p>
      </QuickLookBlock>,
    )
    expect(screen.getByRole('heading', { name: 'Devices' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Sign out everywhere…' })).toBeTruthy()
  })
})

describe('ActivityTimeline', () => {
  const items: ActivityItem[] = [
    { id: 'e1', kind: 'sign_in', tone: 'blue', title: 'Signed in on Chrome on Windows', when: '9 Mangsir 2083 · Nov 24, 2026' },
    { id: 'e2', kind: 'audit', tone: 'gold', title: 'Roles at Hillside School ended', when: '8 Mangsir 2083 · Nov 23, 2026', detail: 'Reason: Left the school' },
  ]

  it('lists each event newest first with its kind, detail and when', () => {
    render(<ActivityTimeline label="Access timeline" items={items} empty="Nothing yet" showOlderLabel="Show older" />)
    const list = screen.getByRole('list', { name: 'Access timeline' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows.map((r) => r.getAttribute('data-kind'))).toEqual(['sign_in', 'audit'])
    expect(within(rows[1]).getByText('Reason: Left the school')).toBeTruthy()
    expect(within(rows[1]).getByText('8 Mangsir 2083 · Nov 23, 2026')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Show older' })).toBeNull()
  })

  it('offers Show older while there is more', async () => {
    const onShowOlder = vi.fn()
    render(<ActivityTimeline label="Access timeline" items={items} empty="Nothing yet" hasMore onShowOlder={onShowOlder} showOlderLabel="Show older" />)
    await userEvent.click(screen.getByRole('button', { name: 'Show older' }))
    expect(onShowOlder).toHaveBeenCalledTimes(1)
  })

  it('says so when there is nothing, but not while older entries may still come', () => {
    const { rerender } = render(<ActivityTimeline label="Access timeline" items={[]} empty="Nothing yet" showOlderLabel="Show older" />)
    expect(screen.getByText('Nothing yet')).toBeTruthy()
    rerender(<ActivityTimeline label="Access timeline" items={[]} empty="Nothing yet" hasMore onShowOlder={vi.fn()} showOlderLabel="Show older" />)
    expect(screen.queryByText('Nothing yet')).toBeNull()
    expect(screen.getByRole('button', { name: 'Show older' })).toBeTruthy()
  })
})

describe('YearChip', () => {
  it('uses the words it is given', () => {
    render(
      <YearChip
        years={[{ yearId: 'y1', name: '2083', isCurrent: true }]}
        value="y1"
        onChange={() => {}}
        hue="gold"
        labels={{ label: 'Year', current: 'Current', closed: 'Closed', change: (y, s) => `Academic year ${y}, ${s}. Change year` }}
      />,
    )
    expect(screen.getByRole('button', { name: 'Academic year 2083, Current. Change year' })).toBeTruthy()
  })
})

describe('createBackendPending', () => {
  let info: ReturnType<typeof vi.spyOn>
  beforeEach(() => {
    info = vi.spyOn(console, 'info').mockImplementation(() => {})
  })
  afterEach(() => info.mockRestore())

  it('logs every endpoint and toasts once per feature', () => {
    const { backendPending, resetBackendPendingForTest } = createBackendPending<'GET /a' | 'GET /b'>()
    backendPending('Month report', ['GET /a', 'GET /b'])
    backendPending('Month report', ['GET /a'])
    expect(info).toHaveBeenCalledTimes(3)
    expect(toastInfo).toHaveBeenCalledTimes(1)
    resetBackendPendingForTest()
    backendPending('Month report', ['GET /a'])
    expect(toastInfo).toHaveBeenCalledTimes(2)
  })

  it('answers every click when asked, replacing the last toast', () => {
    const { backendPending } = createBackendPending<'POST /send'>()
    backendPending('Send', ['POST /send'], { everyClick: true })
    backendPending('Send', ['POST /send'], { everyClick: true })
    expect(toastInfo).toHaveBeenCalledTimes(2)
    expect(toastDismiss).toHaveBeenCalledWith('toast-id')
  })

  it('keeps instances apart', () => {
    const a = createBackendPending<'X'>()
    const b = createBackendPending<'X'>()
    a.backendPending('Same', ['X'])
    b.backendPending('Same', ['X'])
    expect(toastInfo).toHaveBeenCalledTimes(2)
  })
})

describe('PdfAction pdf tone', () => {
  it('rests with a red tile and keeps the quiet tone as the default', () => {
    const { rerender } = render(<PdfAction label="Receipt PDF" />)
    const quiet = screen.getByRole('button', { name: 'Receipt PDF' }).querySelector('[data-file-mark]') as HTMLElement
    expect(quiet.className).toContain('--file-tile')
    rerender(<PdfAction label="Receipt PDF" tone="pdf" />)
    const red = screen.getByRole('button', { name: 'Receipt PDF' }).querySelector('[data-file-mark]') as HTMLElement
    expect(red.className).toContain('bg-[rgb(var(--file-pdf))]')
  })
})
