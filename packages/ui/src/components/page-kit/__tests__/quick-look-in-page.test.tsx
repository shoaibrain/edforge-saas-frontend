/**
 * Quick look in the page (#790 S6-07, P-2 boards 6 and 13): `?sel=` opens
 * the card beside the table (384 px Students, 400 px Payments) at 1280 and
 * up, in the page flow above it below 1280; the table keeps its key columns
 * while it is open; Esc or the open row's second click closes it and focus
 * goes back to the row; the footer link opens the record; a phone row pushes
 * the record.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { resetViewport, setPhone } from '../../../../../../test-utils/phone'
import { RowLink } from '../../data-table/RowLink'
import { visibleFields, type FieldSpec } from '../../data-table/list-spec'
import { useListUrlState, type ListSearch } from '../../data-table/list-url'
import { QuickLookFrame, QuickLookPanel } from '../QuickLookPanel'
import { useQuickLook } from '../use-quick-look'

interface Student {
  id: string
  name: string
  guardian: string
  family: string
  rate: number
}

const rows: Student[] = [
  { id: 's1', name: 'Manisha Sherpa', guardian: 'Rajendra Sherpa', family: '1 sibling', rate: 90 },
  { id: 's2', name: 'Kshitiz Pandey', guardian: 'Usha Pandey', family: '2 siblings', rate: 97 },
]

const fields: FieldSpec<Student>[] = [
  { id: 'student', label: 'Student', value: (s) => s.name, card: 'title', priority: 1 },
  { id: 'guardian', label: 'Guardian', value: (s) => s.guardian, card: 'meta', priority: 1 },
  { id: 'family', label: 'Family', value: (s) => s.family, card: 'none', priority: 3 },
  { id: 'attendance', label: 'Attendance', value: (s) => `${s.rate}%`, card: 'none', priority: 2 },
]

const push = vi.fn()

/** A list wired the way a module wires one: the URL, the table and the card. */
function StudentsList({ initial = {} as Record<string, unknown>, width }: { initial?: Record<string, unknown>; width?: 384 | 400 }) {
  const [url, setUrl] = useState<Record<string, unknown>>(initial)
  const navigate = (next: ListSearch) =>
    setUrl((prev) => {
      const out: Record<string, unknown> = { ...prev, ...next }
      for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k]
      window.history.replaceState(null, '', `/academics/students${new URLSearchParams(out as Record<string, string>).toString() ? `?${new URLSearchParams(out as Record<string, string>)}` : ''}`)
      return out
    })
  const list = useListUrlState(url, navigate, { filterIds: [] })
  const look = useQuickLook({ sel: list.query.sel, onSelect: list.select, recordHref: (id) => `/academics/students/${id}`, onPush: push })
  const open = rows.find((r) => r.id === list.query.sel)
  return (
    <QuickLookFrame
      width={width}
      panel={
        open && (
          <QuickLookPanel label="Student quick look" title={open.name} onClose={look.close} fullRecord={look.fullRecord(open.id, 'Open profile')}>
            <p>{open.guardian}</p>
          </QuickLookPanel>
        )
      }
    >
      <table role="grid">
        <thead>
          <tr>
            {visibleFields(fields, { layout: 'desktop', quickLook: look.open }).map((f) => (
              <th key={f.id}>{f.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="relative">
              {visibleFields(fields, { layout: 'desktop', quickLook: look.open }).map((f, i) => (
                <td key={f.id}>
                  {i === 0 ? (
                    <RowLink href={look.href(r.id)} onOpen={() => look.onOpen(r.id)} data-row-id={r.id}>
                      {f.value(r)}
                    </RowLink>
                  ) : (
                    f.value(r)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </QuickLookFrame>
  )
}

afterEach(() => {
  resetViewport()
  push.mockReset()
  window.history.replaceState(null, '', '/')
})

const heads = () => within(screen.getByRole('grid')).getAllByRole('columnheader').map((th) => th.textContent)

describe('Quick look in the page', () => {
  it('opens from ?sel= in the URL beside the table and drops the secondary columns', () => {
    render(<StudentsList initial={{ sel: 's2' }} />)
    const panel = screen.getByRole('complementary', { name: 'Student quick look' })
    expect(panel).toHaveTextContent('Kshitiz Pandey')
    expect(heads()).toEqual(['Student', 'Guardian'])
    const frame = panel.closest('[data-quick-look]')!
    expect(frame.getAttribute('data-quick-look')).toBe('open')
    // 384 px beside the table at 1280 and up, sticky; in the flow above the table below.
    expect(frame.className).toContain('xl:grid-cols-[minmax(0,1fr)_24rem]')
    const slot = panel.closest('[data-quick-look-slot]')!
    expect(slot.className).toContain('xl:sticky')
    expect(slot.className).toContain('xl:order-last')
    expect(frame.firstElementChild).toBe(slot)
  })

  it('takes 400 px for Payments', () => {
    render(<StudentsList initial={{ sel: 's1' }} width={400} />)
    expect(screen.getByRole('complementary').closest('[data-quick-look]')!.className).toContain('xl:grid-cols-[minmax(0,1fr)_25rem]')
  })

  it('a row links to its quick look; a click opens it, and clicking the open row closes it', () => {
    window.history.replaceState(null, '', '/academics/students')
    render(<StudentsList />)
    expect(screen.queryByRole('complementary')).toBeNull()
    expect(heads()).toEqual(['Student', 'Guardian', 'Family', 'Attendance'])
    const link = screen.getByRole('link', { name: 'Manisha Sherpa' })
    expect(link).toHaveAttribute('href', '/academics/students?sel=s1')
    fireEvent.click(link)
    expect(screen.getByRole('complementary', { name: 'Student quick look' })).toHaveTextContent('Manisha Sherpa')
    expect(window.location.search).toBe('?sel=s1')
    // The open row links back to the list.
    expect(screen.getByRole('link', { name: 'Manisha Sherpa' })).toHaveAttribute('href', '/academics/students')
    fireEvent.click(screen.getByRole('link', { name: 'Manisha Sherpa' }))
    expect(screen.queryByRole('complementary')).toBeNull()
    expect(heads()).toEqual(['Student', 'Guardian', 'Family', 'Attendance'])
  })

  it('Esc closes it and hands focus back to the row', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame'] })
    try {
      render(<StudentsList initial={{ sel: 's2' }} />)
      fireEvent.keyDown(document.body, { key: 'Escape' })
      expect(screen.queryByRole('complementary')).toBeNull()
      act(() => vi.advanceTimersToNextFrame())
      expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Kshitiz Pandey' }))
    } finally {
      vi.useRealTimers()
    }
  })

  it('the close button closes it too', () => {
    render(<StudentsList initial={{ sel: 's2' }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('complementary')).toBeNull()
  })

  it('the footer link opens the full record', () => {
    render(<StudentsList initial={{ sel: 's1' }} />)
    const record = within(screen.getByRole('complementary')).getByRole('link', { name: 'Open profile' })
    expect(record).toHaveAttribute('href', '/academics/students/s1')
    expect(fireEvent.click(record)).toBe(false)
    expect(push).toHaveBeenCalledWith('/academics/students/s1')
    push.mockClear()
    expect(fireEvent.click(record, { ctrlKey: true })).toBe(true)
    expect(push).not.toHaveBeenCalled()
  })

  it('on a phone a row pushes the record', () => {
    setPhone()
    render(<StudentsList />)
    const link = screen.getByRole('link', { name: 'Kshitiz Pandey' })
    expect(link).toHaveAttribute('href', '/academics/students/s2')
    fireEvent.click(link)
    expect(push).toHaveBeenCalledWith('/academics/students/s2')
    expect(screen.queryByRole('complementary')).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
