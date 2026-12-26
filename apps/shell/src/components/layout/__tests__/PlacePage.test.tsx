import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import type { V2PageSource } from '../../../config/nav-v2-pages'

const state = vi.hoisted(() => ({ user: null as Record<string, unknown> | null, v2: true, school: 'school-1' as string | null }))
vi.mock('../../../stores/auth.store', () => ({ useAuthStore: Object.assign((selector: (s: unknown) => unknown) => selector({ user: state.user }), { getState: () => ({ user: state.user }) }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: Object.assign((selector: (s: unknown) => unknown) => selector({ activeSchoolId: state.school }), { getState: () => ({ activeSchoolId: state.school }) }) }))
vi.mock('../../../config/nav-v2', async (actual) => ({ ...(await actual<object>()), v2FrameOn: () => state.v2 }))

import { placePage } from '../PlacePage'

const TEACHER = { userId: 'u-2', globalRole: 'StandardUser', assignments: { 'school-1': 'Teacher' } }
const PARENT = { userId: 'u-4', globalRole: 'StandardUser', assignments: { 'school-1': 'Parent' } }
const Before = Object.assign(() => <p>today&apos;s page</p>, { preload: vi.fn(async () => {}) })
const SOURCE: V2PageSource = {
  roles: { today: ['teacher'] },
  loaders: { today: () => Promise.resolve({ default: () => <p>the v2 Today</p> }) },
}

describe('placePage: a place route renders its v2 page for the roles it is built for', () => {
  it('the v2 page for a listed role, with v2Frame on', async () => {
    Object.assign(state, { user: TEACHER, v2: true })
    const Page = placePage('today', Before, SOURCE)
    render(<Page />)
    expect(await screen.findByText('the v2 Today')).toBeInTheDocument()
    expect(screen.queryByText("today's page")).not.toBeInTheDocument()
    // The mark is set by an effect, which can run after the page's first paint.
    await waitFor(() => expect(document.documentElement.dataset.v2Place).toBe('today'))
  })

  it("today's page for a role the page doesn't list, a place with no page, or v2Frame off", () => {
    Object.assign(state, { user: PARENT, v2: true })
    const Today = placePage('today', Before, SOURCE)
    const { unmount } = render(<Today />)
    expect(screen.getByText("today's page")).toBeInTheDocument()
    expect(document.documentElement.dataset.v2Place).toBeUndefined()
    unmount()
    Object.assign(state, { user: TEACHER, v2: true })
    const Calendar = placePage('calendar', Before, SOURCE)
    const second = render(<Calendar />)
    expect(screen.getByText("today's page")).toBeInTheDocument()
    second.unmount()
    Object.assign(state, { user: TEACHER, v2: false })
    render(<Today />)
    expect(screen.getByText("today's page")).toBeInTheDocument()
  })

  describe('preload fetches only the page that will show', () => {
    const load = vi.fn(async () => ({ default: () => <p>the v2 Today</p> }))
    const Today = placePage('today', Before, { roles: { today: ['teacher'] }, loaders: { today: load } })
    const preload = async (user: typeof TEACHER | typeof PARENT, v2: boolean, school: string | null = 'school-1') => {
      Object.assign(state, { user, v2, school })
      load.mockClear()
      Before.preload.mockClear()
      await Today.preload?.()
      state.school = 'school-1'
      return { v2Page: load.mock.calls.length, oldPage: Before.preload.mock.calls.length }
    }

    it('the v2 page alone for a role that gets it', async () => {
      expect(await preload(TEACHER, true)).toEqual({ v2Page: 1, oldPage: 0 })
    })

    it('the old page alone for a role without a v2 page, or with v2Frame off', async () => {
      expect(await preload(PARENT, true)).toEqual({ v2Page: 0, oldPage: 1 })
      expect(await preload(TEACHER, false)).toEqual({ v2Page: 0, oldPage: 1 })
    })

    it('neither while the school, or the job at it, is not known yet', async () => {
      expect(await preload(TEACHER, true, null)).toEqual({ v2Page: 0, oldPage: 0 })
      expect(await preload({ ...TEACHER, assignments: {} } as unknown as typeof TEACHER, true)).toEqual({ v2Page: 0, oldPage: 0 })
    })
  })
})
