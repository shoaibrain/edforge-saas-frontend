/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * S7-03 (#897): tablet lists at 820 px. The list keeps the desktop table
 * with the board's `tb: false` columns dropped (`TABLET_HIDDEN`, priority 3
 * in a ListSpec), and the header's secondary actions move behind one More
 * pill from 768 to 1023 px while the primary keeps its place.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, renderHook, screen, within } from '@testing-library/react'
import { i18n, initI18n } from '@edforge/i18n'
import { Download, Upload } from 'lucide-react'
import { resetViewport, setTablet } from '../../../../../../test-utils/phone'
import { useBreakpoint } from '../../../hooks/useBreakpoint'
import { LegacyDataTable } from '../../data-table/DataTable'
import { TABLET_HIDDEN, fieldColumns, type FieldSpec } from '../../data-table/list-spec'
import { PageActions } from '../PageActions'
import { expectAccessible } from './a11y-check'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => setTablet())

afterEach(async () => {
  resetViewport()
  if (i18n.language !== 'en') await i18n.changeLanguage('en')
})

function StudentsActions({ onImport = vi.fn(), onReports = vi.fn(), onArchive = vi.fn() }: { onImport?: () => void; onReports?: () => void; onArchive?: () => void }) {
  return (
    <PageActions
      secondary={[
        { label: 'Import students', icon: <Upload className="h-4 w-4" />, onSelect: onImport },
        { label: 'Reports', onSelect: onReports, disabled: true, disabledReason: 'Nothing to report yet' },
      ]}
      overflow={[{ label: 'Archive', danger: true, onSelect: onArchive }]}
      overflowLabel="More actions"
      primary={<button type="button" className="h-11">Add student</button>}
    />
  )
}

describe('PageActions at 820 px', () => {
  it('is the tablet shell at 820 px', () => {
    expect(renderHook(() => useBreakpoint()).result.current).toBe('tablet')
  })

  it('puts the secondary actions behind a 44 px More pill and keeps the primary beside it', async () => {
    const { container } = render(<StudentsActions />)
    const more = screen.getByRole('button', { name: 'More' })
    expect(more).toHaveClass('h-11')
    expect(more).toHaveAttribute('aria-haspopup', 'menu')
    expect(more.closest('[data-actions]')).toHaveAttribute('data-actions', 'tablet')
    expect(more.closest('[data-actions]')).toHaveClass('flex', 'lg:hidden')
    // The desktop buttons are there for 1024 px and up only.
    const desktop = container.querySelector('[data-actions="desktop"]')!
    expect(desktop).toHaveClass('hidden', 'lg:flex')
    expect(within(desktop as HTMLElement).getByRole('button', { name: 'Import students' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add student' }).closest('[data-actions]')).toBeNull()
    await expectAccessible(container)
  })

  it('opens More with the secondary actions, then the overflow ones, and runs the one picked', () => {
    const onImport = vi.fn()
    render(<StudentsActions onImport={onImport} />)
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    const menu = screen.getByRole('menu', { name: 'More' })
    const items = within(menu).getAllByRole('menuitem')
    expect(items.map((i) => i.textContent)).toEqual(['Import students', 'ReportsNothing to report yet', 'Archive'])
    expect(items[1]).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(items[0]!)
    expect(onImport).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menu', { name: 'More' })).toBeNull()
  })

  it('keeps the overflow ⋯ after the primary on desktop', () => {
    const { container } = render(<StudentsActions />)
    const overflow = container.querySelector('[data-actions="overflow"]')!
    expect(overflow).toHaveClass('hidden', 'lg:flex')
    expect(within(overflow as HTMLElement).getByRole('button', { name: 'More actions' })).toBeInTheDocument()
    const order = [...container.querySelector('[data-page-actions]')!.children].map((el) => el.getAttribute('data-actions') ?? el.textContent)
    expect(order).toEqual(['desktop', 'tablet', 'Add student', 'overflow'])
  })

  it('draws the page’s own desktop button when it passes one, and only its words go into More', () => {
    render(<PageActions secondary={[{ label: 'Export', icon: <Download className="h-4 w-4" />, onSelect: vi.fn(), node: <a href="/export">Export</a> }]} />)
    expect(screen.getByRole('link', { name: 'Export' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    expect(screen.getByRole('menuitem', { name: 'Export' })).toBeInTheDocument()
  })

  it('shows no More when there is nothing secondary, and nothing at all without actions', () => {
    const { container, rerender } = render(<PageActions primary={<button type="button">Record leave</button>} />)
    expect(screen.queryByRole('button', { name: 'More' })).toBeNull()
    rerender(<PageActions />)
    expect(container).toBeEmptyDOMElement()
  })

  it('names its actions as a group when given a label, and is no group without one (S7-08)', () => {
    const { rerender } = render(<PageActions label="Actions" secondary={[{ label: 'Export', onSelect: vi.fn() }]} />)
    expect(screen.getByRole('group', { name: 'Actions' })).toHaveAttribute('data-page-actions')
    rerender(<PageActions secondary={[{ label: 'Export', onSelect: vi.fn() }]} />)
    expect(screen.queryByRole('group')).toBeNull()
  })

  it('names More in Nepali', async () => {
    await i18n.changeLanguage('ne')
    render(<StudentsActions />)
    expect(screen.getByRole('button', { name: 'थप' })).toBeInTheDocument()
  })
})

interface Person {
  id: string
  name: string
  classrooms: number
  login: string
}

// The P-2 Staff columns: Person, Classrooms, Login. Tablet drops Classrooms (`tb: false`).
const staffFields: FieldSpec<Person>[] = [
  { id: 'person', label: 'Person', value: (p) => p.name, card: 'title', priority: 1 },
  { id: 'classrooms', label: 'Classrooms', value: (p) => `${p.classrooms} classrooms`, card: 'none', priority: 3 },
  { id: 'login', label: 'Login', value: (p) => p.login, card: 'trailing', priority: 2 },
]

describe('Tablet columns at 820 px', () => {
  it('drops a priority-3 column on a tablet: the desktop columns mark it TABLET_HIDDEN, head and cells', () => {
    expect(TABLET_HIDDEN).toBe('md:max-lg:hidden')
    const columns = fieldColumns(staffFields, { layout: 'desktop' })
    render(<LegacyDataTable columns={columns} data={[{ id: 'p1', name: 'Gita Bista', classrooms: 2, login: 'Signs in' }]} />)
    const head = screen.getByRole('columnheader', { name: 'Classrooms' })
    expect(head.className).toContain(TABLET_HIDDEN)
    expect(screen.getByRole('cell', { name: '2 classrooms' }).className).toContain(TABLET_HIDDEN)
    for (const kept of ['Person', 'Login']) expect(screen.getByRole('columnheader', { name: kept }).className).not.toContain(TABLET_HIDDEN)
  })

  it('leaves it out of the tablet layout altogether', () => {
    expect(fieldColumns(staffFields, { layout: 'tablet' }).map((c) => c.id)).toEqual(['person', 'login'])
    expect(fieldColumns(staffFields, { layout: 'tablet' }).every((c) => !String((c.meta as { className?: string })?.className ?? '').includes(TABLET_HIDDEN))).toBe(true)
  })
})
