/**
 * The account sheet channel (#760, spike CA-6): who asks for the sheet, and
 * the trip from a setup row to its page and back to the opener.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  accountTripFor,
  clearAccountSheetRequest,
  currentHistoryIndex,
  isAccountSheetRequested,
  keepAccountTripOn,
  openAccountSheet,
  returnToAccount,
  startAccountTrip,
  subscribeAccountSheet,
} from '../account-sheet'

const STORE_KEY = '__edforgeAccountSheet'

/** A router entry: TanStack writes its index into each history state. */
function push(path: string, index: number, extra: Record<string, unknown> = {}) {
  window.history.pushState({ __TSR_index: index, ...extra }, '', path)
}

function replace(path: string, index: number) {
  window.history.replaceState({ __TSR_index: index }, '', path)
}

function popstate(): Promise<void> {
  return new Promise((resolve) => window.addEventListener('popstate', () => resolve(), { once: true }))
}

beforeEach(() => {
  delete (globalThis as Record<string, unknown>)[STORE_KEY]
  sessionStorage.clear()
  replace('/home', 0)
})

afterEach(() => {
  clearAccountSheetRequest()
})

describe('asking for the sheet', () => {
  it('records one request until the sheet takes it, and tells every listener', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeAccountSheet(listener)
    openAccountSheet()
    openAccountSheet()
    expect(isAccountSheetRequested()).toBe(true)
    expect(listener).toHaveBeenCalledTimes(1)
    clearAccountSheetRequest()
    expect(isAccountSheetRequested()).toBe(false)
    expect(listener).toHaveBeenCalledTimes(2)
    unsubscribe()
  })

  it('shares one store between the shell and every remote', () => {
    openAccountSheet()
    const shared = (globalThis as unknown as Record<string, { requested: boolean }>)[STORE_KEY]
    expect(shared.requested).toBe(true)
  })
})

describe('the trip from a setup row', () => {
  it('reads the router index of the entry on screen', () => {
    push('/academics', 4)
    expect(currentHistoryIndex()).toBe(4)
    window.history.pushState(null, '', '/elsewhere')
    expect(currentHistoryIndex()).toBeNull()
  })

  it('gives the setup page the opener index when the row replaces the sheet entry, one more when it pushes', () => {
    push('/academics', 3)
    startAccountTrip({ from: '/academics', to: '/academics/setup/year', replace: true })
    replace('/academics/setup/year', 3)
    expect(accountTripFor('/academics/setup/year')).toEqual({ from: '/academics', to: '/academics/setup/year', toIndex: 3 })

    startAccountTrip({ from: '/academics', to: '/people/roles', replace: false })
    expect(accountTripFor('/people/roles')).toBeNull()
    push('/people/roles', 4)
    expect(accountTripFor('/people/roles')?.toIndex).toBe(4)
  })

  it('reads on the setup page alone, and holds while the person is on a page below it', () => {
    push('/home', 2)
    startAccountTrip({ from: '/home', to: '/settings', replace: true })
    replace('/settings', 2)
    expect(accountTripFor('/settings')).not.toBeNull()
    expect(accountTripFor('/settings/')).not.toBeNull()
    expect(accountTripFor('/settingsx')).toBeNull()
    push('/settings/account', 3)
    // Your profile goes back to Settings, not to the opener.
    expect(accountTripFor('/settings/account')).toBeNull()
    keepAccountTripOn('/settings/account')
    push('/settings', 4)
    keepAccountTripOn('/settings')
    expect(accountTripFor('/settings')).not.toBeNull()
    keepAccountTripOn('/home')
    expect(accountTripFor('/settings')).toBeNull()
  })

  it('does not hold on an older entry of the same page', () => {
    push('/academics/setup/year', 1)
    push('/academics', 2)
    startAccountTrip({ from: '/academics', to: '/academics/setup/year', replace: true })
    replace('/academics/setup/year', 2)
    window.history.replaceState({ __TSR_index: 1 }, '', '/academics/setup/year')
    expect(accountTripFor('/academics/setup/year')).toBeNull()
  })

  it('ends when the person leaves the setup page another way', () => {
    push('/home', 1)
    startAccountTrip({ from: '/home', to: '/settings/account', replace: true })
    replace('/settings/account', 1)
    keepAccountTripOn('/settings/account')
    expect(accountTripFor('/settings/account')).not.toBeNull()
    keepAccountTripOn('/finance/payments')
    push('/settings/account', 2)
    expect(accountTripFor('/settings/account')).toBeNull()
  })

  it('survives a reload of the setup page', () => {
    push('/home', 1)
    startAccountTrip({ from: '/home', to: '/people/access', replace: true })
    replace('/people/access', 1)
    delete (globalThis as Record<string, unknown>)[STORE_KEY]
    expect(accountTripFor('/people/access')).toEqual({ from: '/home', to: '/people/access', toIndex: 1 })
  })

  it('ignores a damaged saved trip', () => {
    sessionStorage.setItem('edforge.accountTrip', '{"from":1}')
    expect(accountTripFor('/people/access')).toBeNull()
    sessionStorage.setItem('edforge.accountTrip', 'not json')
    delete (globalThis as Record<string, unknown>)[STORE_KEY]
    expect(accountTripFor('/people/access')).toBeNull()
  })
})

describe('"‹ Account"', () => {
  it('does nothing off a trip', () => {
    push('/people/access', 1)
    const go = vi.spyOn(window.history, 'go')
    expect(returnToAccount('/people/access')).toBe(false)
    expect(go).not.toHaveBeenCalled()
    go.mockRestore()
  })

  it('goes back to the opener entry itself, then shows the sheet there and ends the trip', async () => {
    push('/academics', 5)
    // The sheet's own entry, then the row takes it over.
    push('/academics', 5, { efSheet: 'k' })
    startAccountTrip({ from: '/academics', to: '/academics/setup/year', replace: true })
    replace('/academics/setup/year', 5)
    // Two screens deeper inside the planner.
    push('/academics/setup/year?view=term', 6)
    push('/academics/setup/year?view=month', 7)

    const go = vi.spyOn(window.history, 'go')
    const arrived = popstate()
    expect(returnToAccount('/academics/setup/year')).toBe(true)
    expect(go).toHaveBeenCalledWith(-3)
    await arrived
    await Promise.resolve()
    expect(window.location.pathname).toBe('/academics')
    expect(window.history.state).toMatchObject({ __TSR_index: 5 })
    expect(window.history.state).not.toHaveProperty('efSheet')
    expect(isAccountSheetRequested()).toBe(true)
    expect(accountTripFor('/academics/setup/year')).toBeNull()
    go.mockRestore()
  })
})
