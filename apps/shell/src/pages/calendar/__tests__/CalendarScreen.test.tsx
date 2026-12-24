import { render, screen } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act } from 'react'
import { getDockPlace } from '@edforge/config/dock-place'
import { initI18n } from '@edforge/i18n'
import CalendarScreen from '../CalendarScreen'

const state = vi.hoisted(() => ({ canEdit: true, search: {} as { school?: string } }))
vi.mock('../index', () => ({ default: () => null }))
vi.mock('../NewEventSheet', () => ({ NewEventSheet: ({ schoolId }: { schoolId: string }) => <p>new event for {schoolId}</p> }))
vi.mock('@tanstack/react-router', () => ({ useSearch: () => state.search }))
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
  it('opens New event over the calendar for who may write it', () => {
    render(<CalendarScreen />)
    expect(screen.queryByText('new event for s1')).toBeNull()
    act(() => getDockPlace()?.jobs?.['Add an event']?.onPress())
    expect(screen.getByText('new event for s1')).toBeInTheDocument()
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
