import { cleanup, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as Hooks from '@edforge/api-client/hooks'
import { BOARD_NOTICES, boardReceipts } from '../../../../../../../../test-utils/fixtures/sample-school/notice-board'
import { NoticeBoard } from '../NoticeBoard'

const state = vi.hoisted(() => ({ list: 'ready', stale: false, items: [] as unknown[], receipts: 'ready', role: 'admin', letterheadFailed: false }))

vi.mock('@edforge/api-client/hooks', async (orig) => ({
  ...(await orig<typeof Hooks>()),
  usePeopleGroups: () => ({ state: 'ready', data: { items: [] } }),
  useNotices: () => ({ state: state.list, stale: state.stale, data: state.list === 'ready' ? { items: state.items } : undefined, refetch: vi.fn() }),
  useNoticeReceipts: (_s: string, id: string) => ({ state: state.receipts, stale: false, data: state.receipts === 'ready' ? boardReceipts(id) : undefined, refetch: vi.fn() }),
  useUpdateNotice: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('@tanstack/react-router', async (orig) => ({
  ...(await orig<object>()),
  useRouter: () => ({ history: { push: vi.fn() } }),
  Link: ({ children }: { children: React.ReactNode }) => <a href="#notice">{children}</a>,
}))
vi.mock('../useBrand', () => ({ useBrand: () => ({ brand: null, failed: state.letterheadFailed, retry: vi.fn() }) }))
vi.mock('../../../../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'America/Denver' }) }))
vi.mock('../../../../../stores/app.store', () => ({ useAppStore: (pick: (s: object) => unknown) => pick({ activeSchoolId: 'sc' }) }))
vi.mock('../../../../../stores/auth.store', () => ({ useAuthStore: (pick: (s: object) => unknown) => pick({ user: {} }) }))
vi.mock('../../../../../config/nav-v2', () => ({ v2Role: () => state.role, placeHref: () => null }))
vi.mock('../../../PageTitle', () => ({ PageTitle: ({ title }: { title: string }) => <h1>{title}</h1> }))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-02-10T18:06:00.000Z') })
  cleanup()
  Object.assign(state, { list: 'ready', stale: false, items: BOARD_NOTICES, receipts: 'ready', role: 'admin', letterheadFailed: false })
})

describe('the notice board', () => {
  it('lists the notices and who read the newest live one', () => {
    render(<NoticeBoard sendId={BOARD_NOTICES[0].noticeId} />)
    expect(screen.getByText('31 read it, 22 acknowledged.')).toBeTruthy()
    expect(screen.getByText('27 read · 19 acknowledged')).toBeTruthy()
    expect(screen.getByText('Winter uniform from Feb 25')).toBeTruthy()
  })

  it('never counts nobody when the receipts could not be read', () => {
    state.receipts = 'failed'
    render(<NoticeBoard sendId={BOARD_NOTICES[0].noticeId} />)
    expect(screen.getByText(/Couldn’t load who read it/)).toBeTruthy()
    expect(screen.queryByText(/read it, /)).toBeNull()
    expect(screen.queryByText('Who read it')).toBeNull()
  })

  it('does not say there are no notices when the read failed or is stale', () => {
    state.list = 'failed'
    render(<NoticeBoard sendId={null} />)
    expect(screen.getByText("Couldn't load notices")).toBeTruthy()
    cleanup()
    Object.assign(state, { list: 'ready', stale: true, items: [] })
    render(<NoticeBoard sendId={null} />)
    expect(screen.queryByText('No notices yet')).toBeNull()
  })

  it('says the letterhead could not be read and still shows the words', () => {
    state.letterheadFailed = true
    render(<NoticeBoard sendId={BOARD_NOTICES[0].noticeId} />)
    expect(screen.getByText('Couldn’t load the school’s letterhead')).toBeTruthy()
    expect(screen.getByText(/Because of the road work/)).toBeTruthy()
  })

  it('is closed to a teacher', () => {
    state.role = 'teacher'
    render(<NoticeBoard sendId={null} />)
    expect(screen.getByText('You can’t open the notice board')).toBeTruthy()
  })
})
