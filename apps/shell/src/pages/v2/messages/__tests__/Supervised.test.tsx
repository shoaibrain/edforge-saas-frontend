import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type * as Ui from '@edforge/ui'
import type * as Hooks from '@edforge/api-client/hooks'

const state = vi.hoisted(() => ({ device: 'desktop', rows: [] as object[], opened: [] as string[], latest: {} as Record<string, unknown>, older: undefined as unknown }))

vi.mock('@edforge/ui', async (orig) => ({ ...(await orig<typeof Ui>()), useConversationDevice: () => state.device }))
vi.mock('@edforge/api-client/hooks', async (orig) => ({
  ...(await orig<typeof Hooks>()),
  useSupervisedConversations: () => ({ state: 'ready', rows: state.rows, hasMore: true, loadMore: vi.fn(), refetch: vi.fn() }),
  useConversationMessages: (_s: string, id: string, o: { before?: number }) => {
    if (o.before !== undefined) return { state: 'ready', data: state.older, refetch: vi.fn() }
    if (!state.opened.includes(id)) state.opened.push(id)
    return { refetch: vi.fn(), state: 'ready', ...state.latest }
  },
}))
vi.mock('../useAbout', () => ({ useAbout: () => ({ line: () => undefined }) }))

import { Supervised } from '../Supervised'

const talk = (id: string, name: string) => ({ conversationId: id, kind: 'direct', members: [{ party: { kind: 'guardian', id: `g-${id}` }, label: name }, { party: { kind: 'staff', id: 't1' }, label: 'Claire Greene' }], lastMessageAt: '2027-02-10T17:00:00Z', lastMessagePreview: '' })
const lines = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => ({ seq: from + i, sender: { kind: 'staff', id: 't1' }, text: `Line ${from + i}.`, sentAt: '2027-02-10T16:00:00Z' }))
const page = (openId?: string) => <Supervised schoolId="sc" openId={openId} persona="principal" school="Alder Ridge School" when={{ today: '2027-02-10', timeZone: 'America/Denver', language: 'en' } as never} online readAt="10:00 AM" onOpen={vi.fn()} />

describe('Supervised reads only what a leader chose or sees', () => {
  beforeEach(() => {
    state.device = 'desktop'
    state.rows = [talk('c1', 'Brenda Cooper'), talk('c2', 'Smita Rao'), talk('c3', 'Miguel Ortiz')]
    state.opened = []
    state.older = undefined
    state.latest = { data: { items: lines(31, 60), nextBefore: 31 } }
  })
  afterEach(cleanup)

  it('opens the first conversation on arrival and no other while searching or reordering', () => {
    state.rows = [...state.rows, ...Array.from({ length: 20 }, (_, i) => talk(`x${i}`, `Other ${i}`))]
    const view = render(page())
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'smi' } })
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'mig' } })
    state.rows = [...state.rows].reverse()
    view.rerender(page())
    expect(state.opened).toEqual(['c1'])
  })

  it('reads nothing on a phone until a row is chosen', () => {
    state.device = 'phone'
    render(page())
    expect(state.opened).toEqual([])
  })

  it('keeps every line shown when new messages move the latest window', () => {
    const view = render(page('c1'))
    state.older = { items: lines(1, 30) }
    fireEvent.click(screen.getByRole('button', { name: /earlier/i }))
    state.latest = { data: { items: lines(33, 62), nextBefore: 33 } }
    view.rerender(page('c1'))
    for (const n of [1, 31, 32, 33, 62]) expect(screen.getByText(`Line ${n}.`)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /earlier/i })).toBeNull()
  })

  it('offers the gap again when more arrived than one window holds', () => {
    const view = render(page('c1'))
    state.latest = { data: { items: lines(100, 129), nextBefore: 100 } }
    view.rerender(page('c1'))
    expect(screen.queryByText('Line 31.')).toBeNull()
    expect(screen.getByRole('button', { name: /earlier/i })).toBeTruthy()
  })

  it('says a refused thread is not theirs, with nothing to try again', () => {
    state.latest = { state: 'refused', data: undefined }
    render(page('c1'))
    expect(screen.queryByRole('button', { name: /try again|retry/i })).toBeNull()
    expect(screen.queryByText('Line 31.')).toBeNull()
  })
})
