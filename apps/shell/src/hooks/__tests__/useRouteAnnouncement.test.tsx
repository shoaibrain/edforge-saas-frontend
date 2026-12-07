/** #752 A11Y-6: the tab title names the section on every load; the announcement names the page by its h1. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render } from '@testing-library/react'

const route = vi.hoisted(() => ({ pathname: '/finance/accounts/a1', title: 'Finance' }))
vi.mock('@tanstack/react-router', () => ({ useLocation: () => ({ pathname: route.pathname }) }))
vi.mock('../useSidebarModule', () => ({ useSidebarModule: () => ({ config: { title: route.title } }) }))

import { useRouteAnnouncement } from '../useFocusManagement'

function Probe() {
  useRouteAnnouncement()
  return null
}

afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('useRouteAnnouncement', () => {
  it('titles a first load by its section, never by the h1 (which can be a student name)', () => {
    document.body.innerHTML = '<h1>Asha Rai</h1>'
    render(<Probe />)
    expect(document.title).toBe('Finance · EdForge')
  })

  it('announces the new page by its h1 once it renders', async () => {
    vi.useFakeTimers()
    const { rerender } = render(<Probe />)
    route.pathname = '/home'
    route.title = 'Today'
    rerender(<Probe />)
    expect(document.title).toBe('Today · EdForge')
    await act(async () => {
      vi.advanceTimersByTime(300)
    })
    const h1 = document.createElement('h1')
    h1.textContent = 'Today'
    await act(async () => {
      document.body.appendChild(h1)
      await Promise.resolve()
    })
    await act(async () => {
      vi.advanceTimersByTime(20)
    })
    expect(document.getElementById('sr-announcer')?.textContent).toBe('Navigated to Today')
  })
})
