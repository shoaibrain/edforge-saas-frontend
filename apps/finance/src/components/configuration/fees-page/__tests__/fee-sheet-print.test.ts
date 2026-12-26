/**
 * The fee sheet popup inherits this page's CSP, which allows no inline
 * script: the page is written without one and printed from here.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { printFeeSchedule, type SheetModel } from '../fee-sheet'

const model: SheetModel = {
  groups: [{ group: 'tuition', optIn: false, rows: [{ name: '<b>Tuition</b>', per: 'per month', cells: [{ amount: 2800, whole: false }] }] }],
  totals: [2800],
}

const input = {
  title: 'Fees 2083',
  subtitle: 'Sunshine School',
  model,
  grades: ['1'],
  gradeLabel: (g: string) => `Grade ${g}`,
  money: (n: number) => `Rs ${n}`,
  labels: { fee: 'Fee', perYear: (a: string) => `${a} / year`, none: '—', total: 'Total', optIn: 'Opt-in', group: (g: string) => g, note: 'Note' },
}

function fakeWindow(readyState = 'complete') {
  const doc = { open: vi.fn(), write: vi.fn(), close: vi.fn(), readyState }
  return { document: doc, focus: vi.fn(), print: vi.fn(), onload: null as unknown }
}

afterEach(() => vi.restoreAllMocks())

describe('printFeeSchedule', () => {
  it('writes the sheet with no inline script and prints it from here', () => {
    const win = fakeWindow()
    vi.spyOn(window, 'open').mockReturnValue(win as unknown as Window)

    expect(printFeeSchedule(input)).toBe(true)

    const html = win.document.write.mock.calls[0][0] as string
    expect(html).not.toMatch(/<script/i)
    expect(html).not.toMatch(/\son[a-z]+\s*=/i)
    expect(html).toContain('&lt;b&gt;Tuition&lt;/b&gt;')
    expect(win.print).toHaveBeenCalledTimes(1)
  })

  it('splits many grades into tables that fit the paper, each grade once, the total once per table', () => {
    const win = fakeWindow()
    vi.spyOn(window, 'open').mockReturnValue(win as unknown as Window)
    const grades = Array.from({ length: 15 }, (_, i) => String(i + 1))
    const wide: SheetModel = {
      groups: [{ group: 'tuition', optIn: false, rows: [{ name: 'Tuition', per: 'per month', cells: grades.map(() => ({ amount: 2800, whole: false })) }] }],
      totals: grades.map(() => 2800),
    }

    printFeeSchedule({ ...input, schoolName: 'Sunshine School', model: wide, grades })

    const doc = new DOMParser().parseFromString(win.document.write.mock.calls[0][0] as string, 'text/html')
    const tables = [...doc.querySelectorAll('table')]
    expect(tables).toHaveLength(2)
    expect(tables.flatMap((t) => [...t.querySelectorAll('thead th')].slice(1).map((th) => th.textContent))).toEqual(grades.map((g) => `Grade ${g}`))
    expect(tables.every((t) => t.querySelectorAll('thead th').length <= 9)).toBe(true)
    expect(doc.querySelectorAll('tfoot')).toHaveLength(0)
    expect(doc.querySelectorAll('tr.tot')).toHaveLength(2)
    expect(doc.querySelector('.school')?.textContent).toBe('Sunshine School')
  })

  it('waits for the page to load before printing when it is not ready yet', () => {
    const win = fakeWindow('loading')
    vi.spyOn(window, 'open').mockReturnValue(win as unknown as Window)

    printFeeSchedule(input)
    expect(win.print).not.toHaveBeenCalled()
    ;(win.onload as () => void)()
    expect(win.print).toHaveBeenCalledTimes(1)
  })

  it('says so when the popup is blocked', () => {
    vi.spyOn(window, 'open').mockReturnValue(null)
    expect(printFeeSchedule(input)).toBe(false)
  })
})
