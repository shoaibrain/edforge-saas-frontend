/** The figure on a parent's Fees: counted from what a page has read, never read for itself. */
import { describe, expect, it } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { paymentKeys } from '@edforge/finance-services'
import { useBillsDueHeld } from '../useParentToday'

const bill = (status: string, amountDue: number) => ({ status, amountDue })
const pages = (items: object[], hasMore = false) => ({ pages: [{ items, hasMore }], pageParams: [undefined] })

function setup() {
  const client = new QueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  const children = () => client.setQueryData(['parent-today', 'children', 's'], [{ studentId: 'a' }, { studentId: 'b' }])
  const bills = (studentId: string, items: object[], hasMore?: boolean) => client.setQueryData(paymentKeys.invoiceList('s', { studentId }), pages(items, hasMore))
  return { client, wrapper, children, bills }
}

describe('useBillsDueHeld', () => {
  it('counts every child’s bills with something left to pay', () => {
    const t = setup()
    t.children()
    t.bills('a', [bill('overdue', 4500), bill('issued', 200), bill('paid', 0), bill('cancelled', 300)])
    t.bills('b', [bill('partially_paid', 50), bill('issued', 0)])
    expect(renderHook(() => useBillsDueHeld('s', true), { wrapper: t.wrapper }).result.current).toBe(3)
  })

  it('has no figure until every child’s bills are read in full, and asks for nothing', async () => {
    const t = setup()
    const { result } = renderHook(() => useBillsDueHeld('s', true), { wrapper: t.wrapper })
    expect(result.current).toBeUndefined()
    act(() => {
      t.children()
      t.bills('a', [bill('overdue', 4500)])
      t.bills('b', [bill('issued', 10)], true)
    })
    expect(result.current).toBeUndefined()
    act(() => void t.bills('b', [bill('issued', 10)]))
    await waitFor(() => expect(result.current).toBe(2))
    expect(t.client.isFetching()).toBe(0)
  })

  it('counts from the parent portal’s children when Fees is opened first', () => {
    const t = setup()
    t.client.setQueryData(['parent-children', 's'], [{ studentId: 'a' }])
    t.bills('a', [bill('overdue', 4500)])
    expect(renderHook(() => useBillsDueHeld('s', true), { wrapper: t.wrapper }).result.current).toBe(1)
  })

  it('reads nothing for anyone who is not asking as a parent', () => {
    const t = setup()
    t.children()
    t.bills('a', [bill('overdue', 4500)])
    t.bills('b', [])
    expect(renderHook(() => useBillsDueHeld('s', false), { wrapper: t.wrapper }).result.current).toBeUndefined()
  })
})
