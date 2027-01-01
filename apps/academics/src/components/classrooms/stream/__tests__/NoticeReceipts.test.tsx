import { render, screen, fireEvent } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NoticeReceipts } from '../NoticeReceipts'

const state = { data: undefined as unknown, refused: false, formRemind: false }
const mutate = vi.fn()

vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (key: string, o?: object) => `${key.replace('classroom.receipts.', '')} ${JSON.stringify(o ?? {})}`, i18n: { language: 'en' } }) }))
vi.mock('@edforge/api-client/features', () => ({ useFeature: (k: string) => (k === 'acadFormRemind' ? state.formRemind : true) }))
vi.mock('@edforge/api-client/hooks', () => ({
  useNoticeReaders: () => (state.refused ? { state: 'refused' } : { state: 'ready', data: state.data }),
  useRemindNotice: () => ({ mutate, isPending: false }),
}))

const parent = (studentId: string, extra: object = {}) => ({ party: `guardian:${studentId}:${Math.random()}`, kind: 'guardian', name: 'A parent', students: [{ studentId, name: 'A student' }], ...extra })

/** Three families: both of one's parents read it, one read it, one didn't. */
const readers = (extra: object = {}) => ({
  requiresAck: false,
  read: [parent('a'), parent('a'), parent('b', { acknowledgedAt: '2027-02-10T09:00:00Z' })],
  notRead: [parent('c')],
  ...extra,
})

const show = () => render(<NoticeReceipts schoolId="sch" noticeId="n1" />)

describe('who has seen a notice', () => {
  beforeEach(() => {
    state.data = readers()
    state.refused = false
    state.formRemind = false
    mutate.mockClear()
  })

  it('counts families, not parents, and reminds the rest', () => {
    show()
    expect(screen.getByRole('progressbar', { name: 'seen {"done":2,"count":3}' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'remind {"count":1}' }))
    expect(mutate).toHaveBeenCalledWith('n1', expect.anything())
  })

  it('counts acknowledgements where the notice asks for them', () => {
    state.data = readers({ requiresAck: true })
    show()
    expect(screen.getByRole('progressbar', { name: 'acknowledged {"done":1,"count":3}' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'remind {"count":1}' })).toBeInTheDocument()
  })

  it('counts those still to acknowledge where the server reminds them again', () => {
    state.data = readers({ requiresAck: true })
    state.formRemind = true
    show()
    expect(screen.getByRole('button', { name: 'remind {"count":2}' })).toBeInTheDocument()
  })

  it('says a reminder went instead of offering another', () => {
    state.data = readers({ remindedToday: { date: '2027-02-10', at: '2027-02-10T09:00:00Z', count: 1 } })
    show()
    expect(screen.getByText('remindedToday {}')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('shows nothing to someone the server refuses', () => {
    state.refused = true
    const { container } = show()
    expect(container).toBeEmptyDOMElement()
  })
})
