import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import type { V2PageSource } from '../../../config/nav-v2-pages'

const state = vi.hoisted(() => ({ user: null as Record<string, unknown> | null, v2: true }))
vi.mock('../../../stores/auth.store', () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: state.user }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-1' }) }))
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

  it("keeps the route component's preload", () => {
    expect(placePage('today', Before, SOURCE).preload).toBe(Before.preload)
  })
})
