import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { CoverOffer, CoverOfferAction } from '@edforge/api-client/hooks'
import { coverFree, drawnOffer } from '../../../../../../../../test-utils/mocks/sample-school-cover'

type Options = { onSuccess?: (o: CoverOffer) => void; onError?: (e: unknown) => void }
const server = vi.hoisted(() => ({
  online: true,
  offers: [] as CoverOffer[],
  toasts: [] as { message: string; onUndo?: () => void }[],
  posted: [] as unknown[],
  patched: [] as CoverOfferAction[],
  fail: null as string | null,
  told: true,
}))

const answer = (offer: CoverOffer, options?: Options) =>
  server.fail ? options?.onError?.({ response: { data: { code: server.fail } } }) : options?.onSuccess?.(offer)

vi.mock('@edforge/api-client/hooks', () => ({
  useCoverFree: () => ({ state: 'ready', data: coverFree(), refetch: vi.fn() }),
  useCoverOffers: () => ({ state: 'ready', data: { items: server.offers }, refetch: vi.fn() }),
  useOfferCover: () => ({ isPending: false, mutate: (body: unknown, o?: Options) => { server.posted.push(body); answer({ ...drawnOffer('asked'), substituteNotified: server.told }, o) } }),
  useCoverOfferAction: () => ({ isPending: false, mutate: (body: CoverOfferAction, o?: Options) => { server.patched.push(body); answer({ ...drawnOffer('asked'), substituteNotified: server.told }, o) } }),
  useSectionsSummary: () => ({ data: { items: [] } }),
  useTimetable: () => ({ data: { periods: [] } }),
}))
vi.mock('@edforge/ui', async (actual) => ({ ...(await actual<object>()), showHigToast: (t: { message: string; onUndo?: () => void }) => server.toasts.push(t), useOnlineStatus: () => server.online }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), Link: ({ to, children, ...rest }: { to: string; children: unknown }) => <a href={to} {...rest}>{children as never}</a> }))
vi.mock('../../../../../stores/auth.store', () => ({ useAuthStore: (select: (s: unknown) => unknown) => select({ user: { name: 'Sam Porter' } }) }))
vi.mock('../../../../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'America/Denver' }) }))
vi.mock('../../../../../hooks/useCurrentUserAvatar', () => ({ useCurrentUserAvatar: () => null }))

import { CoverTask } from '../CoverTask'

const { period, free } = coverFree()
const task = () => <CoverTask schoolId="s" sectionId={period.sectionId} classPeriodId={period.classPeriodId} />
const press = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }))
const pick = (name: string | null) => fireEvent.click(screen.getByRole('radio', { name: new RegExp(name ?? '') }))

beforeEach(() => {
  // The sheet's own morning: the period still runs, so an accepted cover can be cancelled.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-02-10T10:48:00-07:00') })
  Object.assign(server, { offers: [], toasts: [], posted: [], patched: [], fail: null, told: true, online: true })
})
afterEach(() => vi.useRealTimers())

describe('Cover a class: what a failed or repeated save leaves behind', () => {
  it('a failed Assign that did land shows the cover, with Done and no retry that would undo it', () => {
    server.fail = 'SERVER_ERROR'
    const view = render(task())
    press('Assign')
    expect(screen.getByText("Couldn't assign it.")).toBeInTheDocument()
    server.offers = [drawnOffer('covered')]
    view.rerender(task())
    expect(screen.queryByText("Couldn't assign it.")).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
    server.patched = []
    press('Done')
    expect(server.patched).toEqual([])
  })

  it('asking a second teacher while one ask waits says so and sends nothing', () => {
    server.offers = [drawnOffer('asked')]
    render(task())
    pick(free[1].name)
    press('Ask')
    expect(screen.getByRole('status')).toHaveTextContent(`Couldn't ask. Still waiting for ${free[0].name}.`)
    expect(server.posted).toEqual([])
    expect(screen.getByRole('button', { name: 'Assign' })).toBeInTheDocument()
    pick(free[0].name)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('Ask again has no Undo, so the first ask stays', () => {
    server.offers = [drawnOffer('asked')]
    render(task())
    press('Ask again')
    expect(server.patched).toEqual([{ offerId: 'cover-0', action: 'remind' }])
    expect(server.toasts).toEqual([{ message: `Asked ${free[0].name} again` }])
  })

  it('Undo in the banner cancels an accepted cover at the version on screen', () => {
    server.offers = [drawnOffer('covered')]
    render(task())
    press('Undo')
    expect(server.patched).toEqual([{ offerId: server.offers[0].offerId, action: 'release', version: server.offers[0].version }])
  })

  it.each(['COVER_RELEASE_NOT_ARRANGER', 'COVER_PERIOD_ENDED'])('%s keeps the cover and offers no retry', (code) => {
    server.offers = [drawnOffer('covered')]
    server.fail = code
    render(task())
    press('Undo')
    expect(screen.getByText("Couldn't undo it.")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  })

  it('has no Undo once the period has ended', () => {
    vi.setSystemTime(new Date('2027-02-10T11:00:00-07:00'))
    server.offers = [drawnOffer('covered')]
    render(task())
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
  })

  it.each([false, true])('after Undo, a teacher who was told = %s', (told) => {
    server.told = told
    server.offers = [drawnOffer('covered')]
    const view = render(task())
    press('Undo')
    server.offers = []
    view.rerender(task())
    const line = screen.queryByText(`Cover canceled, but ${free[0].name} wasn't told. Let ${free[0].name?.split(' ')[0]} know yourself.`)
    expect(!!line).toBe(!told)
  })
})

describe('Cover a class: with no internet', () => {
  it('says so and keeps Ask, Assign and Undo off, since nothing is held to send later', () => {
    server.online = false
    const view = render(task())
    expect(screen.getByText("No internet. You can't ask or assign until you're back online.")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ask' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Assign' })).toBeDisabled()
    server.offers = [drawnOffer('covered')]
    view.rerender(task())
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled()
  })
})

describe('Cover a class: what the server says back', () => {
  it('a teacher taken since the list was read is said so, with no retry that cannot work', () => {
    server.fail = 'COVER_STAFF_BUSY'
    render(task())
    press('Assign')
    expect(screen.getByRole('status')).toHaveTextContent('isn’t free this period any more.')
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  })

  it('an assigned teacher whose message did not go is named for the leader to tell', () => {
    server.told = false
    const view = render(task())
    press('Assign')
    server.offers = [drawnOffer('covered')]
    view.rerender(task())
    expect(screen.getByText(new RegExp(`${free[0].name} wasn’t told\\.`))).toBeInTheDocument()
  })
})
