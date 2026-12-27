/**
 * FIN-6.6 production defect: the real save sequence over MSW, with the real
 * student and finance hooks. A refetch between a refusal and the next save
 * must not reset the editor, a balance-only save sends no profile PATCH, and
 * a refused balance never reports success.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import type { SetupServerApi } from 'msw/node'

// The workspace MSW server (started by the root vitest setup). Loaded by a
// non-literal path so the academics typecheck does not pull in the root
// test-utils fixtures, which are typed against other packages.
const SERVER_MODULE = '../../../../../../test-utils/mocks/server'
const { server } = (await import(/* @vite-ignore */ SERVER_MODULE)) as { server: SetupServerApi }

const toasts = vi.hoisted(() => ({ success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() }))
vi.mock('sonner', () => ({ toast: toasts }))
vi.mock('@edforge/auth', () => ({ getIdToken: async () => 'test-token' }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string, o?: { amount?: string }) => (o?.amount ? `${k} ${o.amount}` : k), i18n: { language: 'en' } }), i18n: { t: (k: string) => k } }))
vi.mock('@edforge/abac', () => ({ useIsConcessionApprover: () => true }))
vi.mock('@edforge/config/school-context-channel', () => ({
  getSchoolContext: () => ({ resolvedSettings: { currency: 'NPR', timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' } }),
  onSchoolChange: () => () => undefined,
}))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 's-1' }))
vi.mock('@edforge/api-client/school-reads', async (importOriginal) => ({ ...(await importOriginal<object>()), useSchoolEnabledGradeOptions: () => ({ options: [{ value: '5', label: 'Grade 5' }] }) }))

import { EditStudentModal } from '../EditStudentModal'

const baseStudent = {
  studentId: 'stu-1',
  firstName: 'Asha',
  lastName: 'Thakur',
  fullName: 'Asha Thakur',
  dateOfBirth: '2015-01-01',
  gender: 'female',
  currentGradeLevel: '5',
  contactInfo: {},
}
const account = { id: 'acct-1', studentId: 'stu-1', openingBalance: 300, openingBalanceAsOf: '2026-04-01', openingBalanceNote: 'old' }

let calls: { patch: number; puts: Array<{ body: Record<string, unknown>; key: string | null }> }
let putAnswers: Array<{ status: number; body: Record<string, unknown> }>

beforeEach(() => {
  calls = { patch: 0, puts: [] }
  putAnswers = []
  Object.values(toasts).forEach((f) => f.mockReset())
  server.use(
    http.patch('*/academics/students/:id', () => {
      calls.patch += 1
      return HttpResponse.json(baseStudent)
    }),
    // A fresh object every time: each read is a "refetch" of the same account.
    http.get('*/finance/schools/s-1/student-accounts', () => HttpResponse.json({ items: [{ ...account }], hasMore: false })),
    http.put('*/finance/schools/s-1/student-accounts/acct-1/opening-balance', async ({ request }) => {
      calls.puts.push({ body: (await request.json()) as Record<string, unknown>, key: request.headers.get('Idempotency-Key') })
      const answer = putAnswers.shift() ?? { status: 200, body: { account, ledgerEntryId: 'l-1', isRevision: true } }
      return HttpResponse.json(answer.body, { status: answer.status })
    }),
  )
})
afterEach(() => {
  cleanup()
  server.resetHandlers()
})

function setup(extra: Record<string, unknown> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const onClose = vi.fn()
  const wrap = (children: ReactNode) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  const view = render(wrap(<EditStudentModal open onClose={onClose} student={{ ...baseStudent, ...extra } as never} />))
  // The page refetches the student: same id, a new object.
  const refetch = async () => {
    view.rerender(wrap(<EditStudentModal open onClose={onClose} student={{ ...baseStudent } as never} />))
    await act(async () => {
      await client.invalidateQueries()
    })
  }
  return { onClose, refetch }
}

const field = (name: string) => document.querySelector(`[name="${name}"]`) as HTMLInputElement

async function save() {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/ }))
  })
  const revise = await screen.findByRole('button', { name: 'studentsModule.previousDues.revise' }).catch(() => null)
  if (revise) await act(async () => fireEvent.click(revise))
}

async function ready() {
  await waitFor(() => expect(field('openingBalance')?.value).toBe('300'))
}

describe('EditStudentModal save sequence (MSW)', () => {
  it('a balance-only edit sends no profile PATCH', async () => {
    const { onClose } = setup()
    await ready()
    fireEvent.change(field('openingBalance'), { target: { value: '350' } })
    await save()
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(calls.patch).toBe(0)
    expect(calls.puts).toHaveLength(1)
    expect(toasts.success).toHaveBeenCalledTimes(1)
  })

  it('409 HAS_HISTORY, then a refetch: amount, warning and key survive; confirm + note → 200', async () => {
    putAnswers.push({ status: 409, body: { code: 'OPENING_BALANCE_HAS_HISTORY' } })
    const { onClose, refetch } = setup()
    await ready()
    fireEvent.change(field('openingBalance'), { target: { value: '350' } })
    await save()
    await screen.findByText(/already has invoices or payments in EdForge/)
    await refetch()
    expect(field('openingBalance').value).toBe('350')
    expect(screen.getByText(/already has invoices or payments in EdForge/)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Save Changes/ })).not.toBeDisabled()
    expect(toasts.success).not.toHaveBeenCalled()

    fireEvent.change(field('openingBalanceNote'), { target: { value: 'Carried from BS 2082 books' } })
    await save()
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(calls.puts).toHaveLength(2)
    expect(calls.puts[1].body).toMatchObject({ amount: 350, confirmExistingHistory: true, note: 'Carried from BS 2082 books' })
    expect(calls.puts[0].key).toBeTruthy()
    expect(calls.patch).toBe(0)
  })

  it('409 BELOW_SETTLED shows its message with the settled amount, and it survives a refetch', async () => {
    putAnswers.push({ status: 409, body: { code: 'OPENING_BALANCE_BELOW_SETTLED', params: { requested: 50, settled: 100 } } })
    const { onClose, refetch } = setup()
    await ready()
    fireEvent.change(field('openingBalance'), { target: { value: '50' } })
    await save()
    await waitFor(() => expect(screen.getAllByText('studentsModule.previousDues.refused.belowSettled NPR 100').length).toBeGreaterThan(0))
    await refetch()
    expect(screen.getAllByText('studentsModule.previousDues.refused.belowSettled NPR 100').length).toBeGreaterThan(0)
    expect(field('openingBalance').value).toBe('50')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('a profile edit with a refused balance saves the profile but reports no success', async () => {
    putAnswers.push({ status: 409, body: { code: 'OPENING_BALANCE_BELOW_SETTLED', params: { requested: 50, settled: 100 } } })
    setup()
    await ready()
    fireEvent.change(field('firstName'), { target: { value: 'Asha Kumari' } })
    fireEvent.change(field('openingBalance'), { target: { value: '50' } })
    await save()
    await waitFor(() => expect(calls.puts).toHaveLength(1))
    expect(calls.patch).toBe(1)
    expect(toasts.success).not.toHaveBeenCalled()
    expect(toasts.warning).toHaveBeenCalledWith('studentsModule.previousDues.profileSavedBalanceNot')
  })

  it('a profile changed elsewhere is refused, keeps what was typed and saves it on the next press', async () => {
    const sent: Array<Record<string, unknown>> = []
    server.use(
      http.get('*/academics/students/:id', () => HttpResponse.json({ ...baseStudent, lastName: 'Sharma', version: 4 })),
      http.patch('*/academics/students/:id', async ({ request }) => {
        sent.push((await request.json()) as Record<string, unknown>)
        return sent.length === 1
          ? HttpResponse.json({ code: 'VERSION_CONFLICT' }, { status: 409 })
          : HttpResponse.json({ ...baseStudent, version: 5 })
      }),
    )
    const { onClose } = setup({ version: 3 })
    await ready()
    fireEvent.change(field('firstName'), { target: { value: 'Asha Kumari' } })
    await save()
    await waitFor(() => expect(field('lastName').value).toBe('Sharma'))
    expect(field('firstName').value).toBe('Asha Kumari')
    expect(onClose).not.toHaveBeenCalled()

    await save()
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(sent).toEqual([{ firstName: 'Asha Kumari', expectedVersion: 3 }, { firstName: 'Asha Kumari', expectedVersion: 4 }])
  })
})
