import { render } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { getDockPlace } from '@edforge/config/dock-place'
import { initI18n } from '@edforge/i18n'
import CalendarScreen from '../CalendarScreen'

const state = vi.hoisted(() => ({ canEdit: true, search: {} as { school?: string } }))
const navigate = vi.hoisted(() => vi.fn())
vi.mock('../index', () => ({ default: () => null }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => state.search }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (select: (s: { activeSchoolId: string }) => unknown) => select({ activeSchoolId: 's1' }) }))
vi.mock('../../../lib/scheduling/access', () => ({ useSchedulingAccess: () => ({ canEditCalendar: state.canEdit }) }))

beforeAll(async () => {
  await initI18n().changeLanguage('en')
  await (await import('@edforge/i18n')).loadNamespaces('calendar')
})
beforeEach(() => {
  state.canEdit = true
  state.search = {}
})

describe('the calendar’s dock job', () => {
  it('offers Add an event to who may write the calendar, opening the form', () => {
    render(<CalendarScreen />)
    getDockPlace()?.jobs?.['Add an event']?.onPress()
    expect(navigate).toHaveBeenCalledWith({ to: '/academics/setup/year', search: { select: 'event:new' } })
  })

  it('leaves the dock alone without that right, or on another school’s calendar', () => {
    state.canEdit = false
    const { unmount } = render(<CalendarScreen />)
    expect(getDockPlace()).toBeNull()
    unmount()
    state.canEdit = true
    state.search = { school: 's2' }
    render(<CalendarScreen />)
    expect(getDockPlace()).toBeNull()
  })
})
