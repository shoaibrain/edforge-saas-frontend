/**
 * `/settings/school/year` behind calendarHomes (SY-01, plan §3.5): off keeps
 * the old planner; on sends dates/terms/holidays to the planner's panel and
 * keeps `?step=day` (Periods and bells, PD-01) and an explicit visit from
 * "Open in the old planner".
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

const flags = vi.hoisted(() => ({ homes: false }))
const nav = vi.hoisted(() => ({ search: {} as Record<string, unknown>, redirected: null as null | { to: string; search: unknown; replace?: boolean } }))

vi.mock('@edforge/abac', () => ({ useCalendarFlag: () => flags.homes }))
vi.mock('@tanstack/react-router', () => ({
  useSearch: () => nav.search,
  Navigate: (props: { to: string; search: unknown; replace?: boolean }) => {
    nav.redirected = props
    return null
  },
}))
vi.mock('@/pages/settings/school/year', () => ({ default: () => <p>The old planner</p> }))
vi.mock('@/components/layout/LoadingScreen', () => ({ LoadingScreen: () => null }))

import SettingsSchoolYearGate from '../legacy-redirect'
import { allowLegacyPlanner } from '../search'

beforeEach(() => {
  flags.homes = false
  nav.search = {}
  nav.redirected = null
})

describe('old school year URL', () => {
  it('stays on the old planner while calendarHomes is off', async () => {
    nav.search = { step: 'terms' }
    render(<SettingsSchoolYearGate />)
    expect(await screen.findByText('The old planner')).toBeInTheDocument()
    expect(nav.redirected).toBeNull()
  })

  it.each([
    [undefined, {}],
    ['dates', {}],
    ['terms', { panel: 'terms' }],
    ['holidays', { panel: 'holidays' }],
  ])('sends step=%s to the planner while calendarHomes is on', (step, search) => {
    flags.homes = true
    nav.search = step ? { step } : {}
    render(<SettingsSchoolYearGate />)
    expect(nav.redirected).toEqual({ to: '/academics/setup/year', search, replace: true })
  })

  it('keeps the school day step on the old planner until Periods and bells exists', async () => {
    flags.homes = true
    nav.search = { step: 'day' }
    render(<SettingsSchoolYearGate />)
    expect(await screen.findByText('The old planner')).toBeInTheDocument()
    expect(nav.redirected).toBeNull()
  })

  it('lets "Open in the old planner" through for the rest of the page load', async () => {
    flags.homes = true
    nav.search = { step: 'terms' }
    allowLegacyPlanner()
    render(<SettingsSchoolYearGate />)
    expect(await screen.findByText('The old planner')).toBeInTheDocument()
    expect(nav.redirected).toBeNull()
  })
})
