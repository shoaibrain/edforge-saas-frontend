/**
 * Filters in the address (FE #1290): the search, the preset, each dropdown
 * filter and the sort are parsed from the address and written back to it, so
 * a list opened from a link, a bookmark or the back button is the list that
 * was left. Back and forward on a real router are in the pilot page's test
 * (apps/shell users-access-url.test.tsx).
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { listSearch, parseListSearch, type ListSearch } from '../../data-table/list-url'
import { tableUrlOptions, useTableUrlState } from '../url-state'
import { Pupils, address, pupilSheet } from './harness'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

const opts = tableUrlOptions(pupilSheet)

describe('tableUrlOptions', () => {
  it('takes the preset and filter keys and the sortable columns from the sheet', () => {
    expect(opts).toEqual({ filterIds: ['status', 'grade'], singleIds: ['status', 'grade'], sortKeys: ['name', 'grade'], defaultSort: undefined, sizes: undefined })
  })
})

describe('parse and serialize', () => {
  it('parses search, preset, filter and sort', () => {
    expect(parseListSearch({ q: 'aar', status: 'absent', grade: '6', sort: '-grade' }, opts)).toEqual({
      q: 'aar',
      filters: { status: 'absent', grade: '6' },
      sel: undefined,
      page: 1,
      size: 25,
      sort: { key: 'grade', dir: 'desc' },
    })
  })

  it('drops what does not parse: an unknown sort, an empty search, a key the sheet does not name', () => {
    const q = parseListSearch({ q: '   ', sort: 'guardian', colour: 'red', status: '' }, opts)
    expect(q.q).toBeUndefined()
    expect(q.sort).toBeUndefined()
    expect(q.filters).toEqual({})
  })

  it('a single-valued filter keeps only its first value', () => {
    expect(parseListSearch({ grade: '6,7' }, opts).filters).toEqual({ grade: '6' })
  })

  it('round-trips: serialize then parse gives the same query', () => {
    const query = parseListSearch({ q: 'Gurung', status: 'in', grade: '7', sort: 'name', page: '2' }, opts)
    const written = listSearch(query, opts)
    expect(written).toEqual({ q: 'Gurung', sel: undefined, page: '2', size: undefined, sort: 'name', filters: undefined, status: 'in', grade: '7' })
    expect(parseListSearch(written, opts)).toEqual(query)
  })

  it('leaves defaults out of the address', () => {
    expect(Object.values(listSearch(parseListSearch({}, opts), opts)).filter((v) => v !== undefined)).toEqual([])
  })
})

describe('useTableUrlState', () => {
  function hook(initial: Record<string, unknown>) {
    const state = { search: initial }
    const navigate = (next: ListSearch) => {
      const merged: Record<string, unknown> = { ...state.search, ...next }
      for (const k of Object.keys(merged)) if (merged[k] === undefined) delete merged[k]
      state.search = merged
    }
    const r = renderHook(({ raw }) => useTableUrlState(raw, navigate, pupilSheet), { initialProps: { raw: initial } })
    const sync = () => r.rerender({ raw: state.search })
    return { r, state, sync }
  }

  it('reads the preset and a filter; narrowed follows them', () => {
    const { r } = hook({ status: 'absent', grade: '7' })
    expect(r.result.current.preset).toBe('absent')
    expect(r.result.current.filter('grade')).toBe('7')
    expect(r.result.current.narrowed).toBe(true)
  })

  it('setPreset and setFilter write their keys and go back to page 1', () => {
    const { r, state, sync } = hook({ page: '3' })
    act(() => r.result.current.setPreset('in'))
    expect(state.search).toEqual({ status: 'in' })
    sync()
    act(() => r.result.current.setFilter('grade', '6'))
    expect(state.search).toEqual({ status: 'in', grade: '6' })
    sync()
    act(() => r.result.current.setPreset(undefined))
    expect(state.search).toEqual({ grade: '6' })
  })

  it('cycleSort goes ascending, descending, then back to the list order', () => {
    const { r, state, sync } = hook({})
    act(() => r.result.current.cycleSort('grade'))
    expect(state.search.sort).toBe('grade')
    sync()
    act(() => r.result.current.cycleSort('grade'))
    expect(state.search.sort).toBe('-grade')
    sync()
    act(() => r.result.current.cycleSort('grade'))
    expect(state.search).not.toHaveProperty('sort')
  })

  it('clear drops the search and every filter', () => {
    const { r, state } = hook({ q: 'rai', status: 'in', grade: '7', sort: 'name' })
    act(() => r.result.current.clear())
    expect(state.search).toEqual({ sort: 'name' })
  })
})

describe('the table keeps its list in the address', () => {
  it('typing, a preset, a filter pill and a sort head each land in the address', async () => {
    render(<Pupils />)
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search Students' }), { target: { value: 'a' } })
    await waitFor(() => expect(address.search).toEqual({ q: 'a' }))
    fireEvent.click(within(screen.getByRole('group', { name: 'Show' })).getByRole('button', { name: 'In' }))
    expect(address.search).toEqual({ q: 'a', status: 'in' })
    fireEvent.click(screen.getByRole('button', { name: 'Class: All' }))
    fireEvent.click(await screen.findByRole('option', { name: 'Grade 7' }))
    await waitFor(() => expect(address.search).toEqual({ q: 'a', status: 'in', grade: '7' }))
    fireEvent.click(within(screen.getByRole('columnheader', { name: 'Student' })).getByRole('button'))
    expect(address.search).toEqual({ q: 'a', status: 'in', grade: '7', sort: 'name' })
    expect(screen.getAllByRole('row')).toHaveLength(2)
    expect(screen.getByText('Diya Rai')).toBeInTheDocument()
  })

  it('an address opens the list it names: search box, pressed preset, pill and order', () => {
    render(<Pupils initial={{ q: 'a', status: 'in', grade: '6', sort: '-name' }} />)
    expect(screen.getByRole('searchbox', { name: 'Search Students' })).toHaveValue('a')
    expect(within(screen.getByRole('group', { name: 'Show' })).getByRole('button', { name: 'In' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Class: Grade 6' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Student' })).toHaveAttribute('aria-sort', 'descending')
    const names = screen.getAllByRole('row').slice(1).map((r) => within(r).getByText(/Sharma|Thapa|Karki|Gurung|Rai/, { selector: 'b' }).textContent)
    expect(names).toEqual(['Chiran Thapa', 'Aarav Sharma'])
  })
})
