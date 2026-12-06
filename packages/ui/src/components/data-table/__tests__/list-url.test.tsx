import { describe, it, expect, vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { encodeFilters } from '../../hig/filters'
import { listQueryKey, listSearch, parseListSearch, parseListSort, useListUrlState, type ListSearch, type ListUrlOptions } from '../list-url'

const opts: ListUrlOptions = {
  filterIds: ['grade', 'check', 'status'],
  singleIds: ['status'],
  sortKeys: ['name', 'rate'],
}

/** What the router does with `navigate({ search: (prev) => ({ ...prev, ...next }) })`: undefined drops the key. */
function merge(prev: Record<string, unknown>, next: ListSearch): Record<string, unknown> {
  const out: Record<string, unknown> = { ...prev, ...next }
  for (const key of Object.keys(out)) if (out[key] === undefined) delete out[key]
  return out
}

describe('parseListSearch / listSearch', () => {
  it('round-trips q, filters, sel, page, size and sort through discrete keys', () => {
    const query = {
      q: 'Sherpa',
      filters: { grade: ['1', '10'], check: ['low_attendance'], status: 'left' },
      sel: 's-12',
      page: 3,
      size: 50,
      sort: { key: 'rate', dir: 'desc' as const },
    }
    const search = listSearch(query, opts)
    expect(search).toEqual({ q: 'Sherpa', sel: 's-12', page: '3', size: '50', sort: '-rate', filters: undefined, grade: '1,10', check: 'low_attendance', status: 'left' })
    expect(parseListSearch(search, opts)).toEqual(query)
  })

  it('leaves the defaults out of the URL: page 1, 25 rows, the list order, no filter', () => {
    const query = parseListSearch({}, opts)
    expect(query).toEqual({ q: undefined, filters: {}, sel: undefined, page: 1, size: 25, sort: undefined })
    expect(merge({}, listSearch(query, opts))).toEqual({})
  })

  it('keeps a comma inside a value', () => {
    const search = listSearch({ filters: { grade: ['a,b', 'c%d'] }, page: 1, size: 25 }, opts)
    expect(parseListSearch(search, opts).filters).toEqual({ grade: ['a,b', 'c%d'] })
  })

  it('drops what does not parse: a page of 0, a size not offered, an unknown sort, a reserved filter id', () => {
    const query = parseListSearch({ page: '0', size: '30', sort: '-age', q: '   ', sel: 42 }, { ...opts, filterIds: [...opts.filterIds, 'page'] })
    expect(query.page).toBe(1)
    expect(query.size).toBe(25)
    expect(query.sort).toBeUndefined()
    expect(query.q).toBeUndefined()
    expect(query.sel).toBe('42')
    expect(parseListSearch({ size: 100, page: 2 }, opts)).toMatchObject({ size: 100, page: 2 })
  })

  it('parses the sort with its direction', () => {
    expect(parseListSort('name', ['name'])).toEqual({ key: 'name', dir: 'asc' })
    expect(parseListSort('-name', ['name'])).toEqual({ key: 'name', dir: 'desc' })
    expect(parseListSort('-name', [])).toBeUndefined()
  })

  it('still parses the phone `filters=` link, and a write replaces it with discrete keys', () => {
    const phone = { filters: encodeFilters({ grade: ['7'], check: ['no_phone'] }), q: 'Rai' }
    const query = parseListSearch(phone, opts)
    expect(query.filters).toEqual({ grade: ['7'], check: ['no_phone'] })
    const written = merge(phone, listSearch(query, opts))
    expect(written).toEqual({ q: 'Rai', grade: '7', check: 'no_phone' })
    expect(parseListSearch(written, opts)).toEqual(query)
  })

  it('lets a discrete key win over the phone blob', () => {
    expect(parseListSearch({ filters: 'grade:7', grade: '8' }, opts).filters).toEqual({ grade: ['8'] })
  })
})

describe('listQueryKey', () => {
  const base = parseListSearch({ q: 'Rai', grade: '7,8', sort: 'name' }, opts)

  it('never changes with sel, so opening Quick look adds no read', () => {
    expect(listQueryKey({ ...base, sel: 's-1' })).toEqual(listQueryKey(base))
  })

  it('ignores page and size on a device-paged list, and keys them when the server pages', () => {
    expect(listQueryKey({ ...base, page: 4, size: 100 })).toEqual(listQueryKey(base))
    expect(listQueryKey({ ...base, page: 4 }, { serverPaged: true })).not.toEqual(listQueryKey(base, { serverPaged: true }))
  })

  it('is the same whatever order the filters came in', () => {
    const other = parseListSearch({ q: 'Rai', grade: '8,7', sort: 'name' }, opts)
    expect(listQueryKey(other)).toEqual(listQueryKey(base))
  })
})

describe('useListUrlState', () => {
  function setup(initial: Record<string, unknown>) {
    let url: Record<string, unknown> = initial
    const navigate = vi.fn((next: ListSearch) => {
      url = merge(url, next)
    })
    const hook = renderHook(({ raw }) => useListUrlState(raw, navigate, opts), { initialProps: { raw: url } })
    const sync = () => hook.rerender({ raw: url })
    return { hook, navigate, sync, url: () => url }
  }

  it('a new filter goes back to page 1; paging and Quick look keep the filters', () => {
    const { hook, sync, url } = setup({ grade: '7', page: '3' })
    act(() => hook.result.current.set({ filters: { grade: ['7'], check: ['low_attendance'] } }))
    sync()
    expect(url()).toEqual({ grade: '7', check: 'low_attendance' })
    act(() => hook.result.current.set({ page: 2 }))
    sync()
    act(() => hook.result.current.select('s-9'))
    sync()
    expect(url()).toEqual({ grade: '7', check: 'low_attendance', page: '2', sel: 's-9' })
    expect(hook.result.current.query.page).toBe(2)
  })

  it('toggle closes the open row and clear drops search and filters', () => {
    const { hook, sync, url } = setup({ q: 'Rai', grade: '7', sel: 's-1' })
    act(() => hook.result.current.toggle('s-1'))
    sync()
    expect(url()).toEqual({ q: 'Rai', grade: '7' })
    act(() => hook.result.current.toggle('s-2'))
    sync()
    expect(url().sel).toBe('s-2')
    act(() => hook.result.current.clear())
    sync()
    expect(url()).toEqual({ sel: 's-2' })
  })

  it('crossing 768 px keeps the state: the phone and desktop read the same URL the same way', () => {
    // The phone writes through the same hook; the desktop then mounts on that URL.
    const phone = setup({})
    act(() => phone.hook.result.current.set({ q: 'Sherpa', filters: { check: ['no_phone'] }, size: 50 }))
    phone.sync()
    const desktop = renderHook(() => useListUrlState(phone.url(), vi.fn(), opts))
    expect(desktop.result.current.query).toEqual(phone.hook.result.current.query)
    expect(desktop.result.current.query).toMatchObject({ q: 'Sherpa', filters: { check: ['no_phone'] }, size: 50, page: 1 })
  })

  it('keeps the same query object while the URL is unchanged', () => {
    const raw = { grade: '7' }
    const { result, rerender } = renderHook(({ o }) => useListUrlState(raw, vi.fn(), o), { initialProps: { o: { ...opts } } })
    const first = result.current.query
    rerender({ o: { ...opts } })
    expect(result.current.query).toBe(first)
  })
})
