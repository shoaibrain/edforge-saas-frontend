import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type * as Hooks from '@edforge/api-client/hooks'

const state = vi.hoisted(() => ({ earlier: undefined as unknown, status: 'published', role: '' as string, roles: [] as string[], sent: vi.fn(), family: {} as Record<string, unknown> }))

vi.mock('@edforge/api-client/hooks', async (orig) => {
  const real = await orig<typeof Hooks>()
  return {
    ...real,
    useForms: (_s: string, o: { role: string }) => (state.roles.push(o.role), { state: 'ready', data: { items: [] }, refetch: vi.fn() }),
    useForm: (_s: string, _f: string, o: { role: string }) => (
      state.roles.push(o.role),
      {
        state: 'ready',
        refetch: vi.fn(),
        data: {
          formId: 'f1',
          schoolId: 'sc',
          title: 'Museum trip',
          dueDate: '2999-03-01',
          status: state.status,
          requiresSignature: true,
          questions: [{ id: 'go', type: 'yes_no', label: 'May your child go?', required: true }],
          children: [{ studentId: 's1' }],
        },
      }
    ),
    useFormResponse: (_s: string, _f: string, _c: string, o: { role: string }) => (state.roles.push(o.role), { state: state.earlier ? 'ready' : 'missing', data: state.earlier, refetch: vi.fn() }),
    useSendForm: (_s: string, _f: string, _c: string, role: string) => (state.roles.push(role), { mutate: state.sent, isPending: false, isPaused: false, isError: false }),
  }
})
vi.mock('../../../../hooks/useParentChildren', () => ({ useParentChildren: () => ({ children: [{ studentId: 's1', firstName: 'Ethan', lastName: 'Carter', gradeLevel: '8' }], isParent: true, isLoading: false, refetch: vi.fn(), ...state.family }) }))
vi.mock('@edforge/config/dock-place', () => ({ useDockPlace: vi.fn(), useFramePage: vi.fn() }))

import { AnswerForm } from '../AnswerForm'

const draw = () => render(<AnswerForm schoolId="sc" formId="f1" childId="s1" when={{ language: 'en', today: '2027-02-10', yesterdayWord: 'Yesterday' }} onOpen={vi.fn()} />)

describe('AnswerForm', () => {
  beforeEach(() => {
    state.earlier = undefined
    state.status = 'published'
    state.roles = []
    state.family = {}
    state.sent.mockReset()
  })
  afterEach(cleanup)

  it('says so when the children cannot be read or none is linked, and masks the name for replay', () => {
    state.family = { children: [], error: new Error('down') }
    draw()
    expect(screen.getByRole('button', { name: /try again|access\.retry/i })).toBeTruthy()
    cleanup()
    state.family = { children: [] }
    draw()
    expect(screen.getByText(/no child is linked|noChildren/i)).toBeTruthy()
    cleanup()
    state.family = {}
    draw()
    expect(screen.getByRole('heading', { level: 1 }).closest('[data-clarity-mask="true"]')).toBeTruthy()
  })

  it('sends nothing until every needed answer and the signature are there, then sends as a parent', () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: /sign and send|signSend/i }))
    expect(state.sent).not.toHaveBeenCalled()
    fireEvent.click(screen.getAllByRole('radio')[0]!)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Sarah Carter' } })
    fireEvent.click(screen.getByRole('button', { name: /sign and send|signSend/i }))
    expect(state.sent.mock.calls[0]![0]).toEqual({ answers: { go: true }, signatureName: 'Sarah Carter' })
    expect(new Set(state.roles)).toEqual(new Set(['Parent']))
  })

  it('shows what was sent, and changing it sends the version', () => {
    state.earlier = { formId: 'f1', studentId: 's1', answers: { go: false }, submittedBy: 'u', submittedAt: '2027-02-09T19:42:00Z', version: 2 }
    draw()
    expect(screen.queryByRole('radio')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /change/i }))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Sarah Carter' } })
    fireEvent.click(screen.getByRole('button', { name: /save|form\.save/i }))
    expect(state.sent.mock.calls[0]![0]).toMatchObject({ answers: { go: false }, version: 2 })
  })

  it('a closed form can only be read', () => {
    state.status = 'closed'
    draw()
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('radio')).toBeNull()
  })
})
