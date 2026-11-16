/**
 * FIN-AG.2: agreement dates are picked in the school's calendar (BS for a
 * PABSON school), echoed in both calendars and POSTed as ISO AD, through the
 * real hook, api-client and MSW, on the one-page new-agreement form. The AG-D8
 * rules stop Save client-side, the far-date warning is acknowledged and sent,
 * and the backend's date codes come back on the date they concern.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react'
import { useEffect } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../../../../test-utils/mocks/server'
import type * as StudentsSection from '../AgreementStudentsSection'
import type * as FinanceServices from '@edforge/finance-services'

const settings = vi.hoisted(() => ({
  current: {
    currency: 'NPR',
    timezone: 'Asia/Kathmandu',
    dateFormat: 'YYYY-MM-DD',
    timeFormat: '12h',
    calendarSystem: 'bikram_sambat',
    enableDualDateDisplay: true,
    numberFormat: 'south_asian',
    locale: 'en-US',
    weekStartsOn: 'sunday',
  },
}))

vi.mock('@edforge/auth', () => ({ getIdToken: async () => 'test-token' }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('@edforge/abac', () => ({ usePermission: () => true }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => settings.current,
  useFinanceSettingsReady: () => true,
}))
vi.mock('@edforge/types/use-currency', () => ({ useCurrency: () => ({ format: (n: number) => String(n) }) }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
}))

const t = (k: string, o?: Record<string, unknown>) => {
  if (!o) return k
  const { defaultValue: _d, ...rest } = o
  return Object.keys(rest).length ? `${k} ${JSON.stringify(rest)}` : k
}
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t, i18n: { language: 'en' } }),
}))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t, i18n: { language: 'en' } }),
}))

// Students and payer are not under test: fill them with a valid family on mount.
vi.mock('../AgreementStudentsSection', async (importOriginal) => ({
  ...(await importOriginal<typeof StudentsSection>()),
  AgreementStudentsSection: ({ onChange }: { onChange: (p: Record<string, unknown>) => void }) => {
    useEffect(() => {
      onChange({
        title: 'Siblings',
        payerName: 'Payer',
        members: [{ studentId: 'stu-a', studentName: 'Student A' }],
      })
    }, [])
    return <div>students</div>
  },
  AgreementPayerSection: () => <div>payer</div>,
}))
// The reads beside the form are not under test; the create goes through the real hook.
vi.mock('@edforge/finance-services', async (importOriginal) => ({
  ...(await importOriginal<typeof FinanceServices>()),
  useFeeStructures: () => ({ data: [] }),
  useCurrentAcademicYear: () => ({ data: undefined }),
  useEnrolledStudents: () => ({ data: undefined }),
  getStudentAgreementSummary: async () => ({ items: [] }),
}))

import { AgreementCreateForm } from '../AgreementCreateForm'

const CREATE_URL = '*/finance/schools/s-1/agreements'

function renderForm() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const onComplete = vi.fn()
  render(
    <QueryClientProvider client={client}>
      <AgreementCreateForm schoolId="s-1" onComplete={onComplete} />
    </QueryClientProvider>,
  )
  return { onComplete }
}

const save = () => fireEvent.click(screen.getByRole('button', { name: /agreement\.form\.summary\.save/ }))

/** Students are in; pick Tuition and put the whole total on the one student. */
async function fillAmounts() {
  await screen.findByText('students')
  fireEvent.click(within(screen.getByTestId('finance-wizard-feetypes')).getAllByRole('button')[0])
  const [total, allocation] = screen
    .getAllByRole('textbox')
    .filter((el) => el.getAttribute('inputmode') === 'decimal')
  fireEvent.change(total, { target: { value: '12000' } })
  fireEvent.change(allocation, { target: { value: '12000' } })
}

/** Open a BS date field and pick a day, moving whole years first. */
function pickBs(fieldIndex: number, label: string, years = 0) {
  fireEvent.click(document.querySelectorAll('button[aria-haspopup="dialog"]')[fieldIndex])
  const picker = screen.getByRole('dialog', { name: /Bikram Sambat calendar/ })
  for (let i = 0; i < years; i++) fireEvent.click(within(picker).getByRole('button', { name: /^Next year/ }))
  fireEvent.click(within(picker).getByRole('button', { name: label }))
}

function captureCreate(status = 201, body: Record<string, unknown> = { id: 'agr-new' }) {
  const bodies: Array<Record<string, unknown>> = []
  server.use(
    http.post(CREATE_URL, async ({ request }) => {
      bodies.push((await request.json()) as Record<string, unknown>)
      return HttpResponse.json(body, { status })
    }),
  )
  return bodies
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  // 06:00 UTC is 11:45 in Kathmandu: the school's today is 2026-11-15 (BS 2083/07/30).
  vi.setSystemTime(new Date('2026-11-15T06:00:00Z'))
  settings.current = { ...settings.current, calendarSystem: 'bikram_sambat' }
})

afterEach(() => {
  vi.useRealTimers()
  cleanup()
})

describe('agreement dates in a BS school', () => {
  it('BS picks are echoed in both calendars and POSTed as ISO AD', async () => {
    const bodies = captureCreate()
    const { onComplete } = renderForm()
    await fillAmounts()

    pickBs(0, '23 Kartik 2083')
    pickBs(1, '22 Kartik 2084', 1)

    expect(screen.getByTestId('agreement-effectiveFrom-echo')).toHaveTextContent(
      'agreement.wizard.terms.dateEcho {"ad":"2026-11-08","bs":"2083/07/23"}',
    )
    expect(screen.getByTestId('agreement-effectiveTo-echo')).toHaveTextContent('"ad":"2027-11-08"')
    expect(screen.getByText('agreement.wizard.terms.termLength {"count":366}')).toBeInTheDocument()

    save()
    await waitFor(() => expect(onComplete).toHaveBeenCalledWith('agr-new'))
    expect(bodies[0]).toMatchObject({ effectiveFrom: '2026-11-08', effectiveTo: '2027-11-08', billingFrequency: 'annual' })
    expect(bodies[0]).not.toHaveProperty('acknowledgeDateWarning')
  })
})

describe('AG-D8 date rules stop Save', () => {
  beforeEach(() => {
    settings.current = { ...settings.current, calendarSystem: 'gregorian' }
  })

  const typeDates = (from: string, to: string) => {
    fireEvent.change(document.getElementById('agreement-effectiveFrom')!, { target: { value: from } })
    fireEvent.change(document.getElementById('agreement-effectiveTo')!, { target: { value: to } })
  }

  it.each([
    ['a BS date typed as AD', '2083-07-23', '2083-12-30', 'agreement.wizard.validation.dateOutOfRange'],
    ['from after to', '2027-03-01', '2027-01-01', 'agreement.wizard.validation.dateOrder'],
    ['a term over 400 days', '2026-11-01', '2027-12-06', 'agreement.wizard.validation.termTooLong {"max":400}'],
    ['a term already ended', '2026-01-01', '2026-11-14', 'agreement.wizard.validation.alreadyEnded'],
  ])('%s', async (_case, from, to, message) => {
    const bodies = captureCreate()
    renderForm()
    await fillAmounts()
    typeDates(from, to)
    expect(screen.getAllByText(message).length).toBeGreaterThan(0)
    save()
    expect(screen.getByRole('alert')).toHaveTextContent(/agreement\.form\.summary\.fix/)
    expect(bodies).toHaveLength(0)
  })

  it('a BS year typed as AD is offered converted', async () => {
    renderForm()
    await fillAmounts()
    typeDates('2083-07-23', '2083-12-30')
    fireEvent.click(screen.getAllByRole('button', { name: /agreement\.form\.term\.useAd/ })[0])
    expect((document.getElementById('agreement-effectiveFrom') as HTMLInputElement).value).toContain('2026-11-08')
  })

  it('a date beyond two years needs the acknowledgement, which is sent', async () => {
    const bodies = captureCreate()
    renderForm()
    await fillAmounts()
    typeDates('2028-12-01', '2029-06-30')

    expect(screen.getByText('agreement.wizard.terms.dateWarning')).toBeInTheDocument()
    save()
    expect(bodies).toHaveLength(0)
    fireEvent.click(screen.getByRole('checkbox', { name: 'agreement.wizard.terms.acknowledgeDateWarning' }))
    save()

    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toMatchObject({ effectiveFrom: '2028-12-01', acknowledgeDateWarning: true })
  })

  it('a changed date needs a fresh acknowledgement', async () => {
    renderForm()
    await fillAmounts()
    typeDates('2028-12-01', '2029-06-30')
    const box = screen.getByRole('checkbox', { name: 'agreement.wizard.terms.acknowledgeDateWarning' })
    fireEvent.click(box)
    expect(box).toBeChecked()
    fireEvent.change(document.getElementById('agreement-effectiveTo')!, { target: { value: '2029-07-01' } })
    expect(screen.getByRole('checkbox', { name: 'agreement.wizard.terms.acknowledgeDateWarning' })).not.toBeChecked()
  })
})

describe('backend date refusals', () => {
  beforeEach(() => {
    settings.current = { ...settings.current, calendarSystem: 'gregorian' }
  })

  async function submitWith(status: number, body: Record<string, unknown>) {
    const bodies = captureCreate(status, body)
    renderForm()
    await fillAmounts()
    fireEvent.change(document.getElementById('agreement-effectiveFrom')!, { target: { value: '2026-12-01' } })
    fireEvent.change(document.getElementById('agreement-effectiveTo')!, { target: { value: '2027-06-30' } })
    save()
    await waitFor(() => expect(bodies.length).toBeGreaterThan(0))
    return bodies
  }

  // Service-thrown refusal: `field` names the date.
  const refusal = (code: string, field = 'effectiveTo', message = 'refused') => ({
    statusCode: 400, errorCode: 'BAD_REQUEST', code, message, field, effectiveFrom: '2026-12-01', effectiveTo: '2027-06-30',
  })
  // Validation-pipe refusal: the field is `errors[0].path[0]`.
  const pipeRefusal = (code: string, field: string) => ({
    statusCode: 400, errorCode: 'BAD_REQUEST', code, message: 'Validation failed',
    errors: [{ path: [field], message: 'refused', code: 'custom' }],
    details: { validationErrors: [{ path: field, message: 'refused' }] },
  })

  /** The field wrapper (label + control + error) of a date field. */
  const fieldOf = (field: string) => document.getElementById(`agreement-${field}`)!.parentElement!

  it.each([
    ['AGREEMENT_DATE_OUT_OF_RANGE', 'effectiveFrom', 'agreement.wizard.validation.dateOutOfRange'],
    ['AGREEMENT_DATE_ORDER', 'effectiveTo', 'agreement.wizard.validation.dateOrder'],
    ['AGREEMENT_TERM_TOO_LONG', 'effectiveTo', 'agreement.wizard.validation.termTooLong {"max":400}'],
    ['AGREEMENT_ALREADY_ENDED', 'effectiveTo', 'agreement.wizard.validation.alreadyEnded'],
  ])('%s is shown on %s', async (code, field, message) => {
    await submitWith(400, refusal(code, field))
    await waitFor(() => expect(fieldOf(field)).toHaveTextContent(message))
  })

  it('a validation-pipe refusal is placed on errors[0].path[0]', async () => {
    await submitWith(400, pipeRefusal('AGREEMENT_DATE_OUT_OF_RANGE', 'effectiveFrom'))
    await waitFor(() => expect(fieldOf('effectiveFrom')).toHaveTextContent('agreement.wizard.validation.dateOutOfRange'))
    expect(fieldOf('effectiveTo')).not.toHaveTextContent('agreement.wizard.validation.dateOutOfRange')
  })

  it('an unknown 400 shows the server message', async () => {
    await submitWith(400, { statusCode: 400, code: 'SOMETHING_NEW', message: 'The server explains why' })
    expect(await screen.findByText('The server explains why')).toBeInTheDocument()
  })

  it('the 409 date warning asks for the acknowledgement, and the retry carries it', async () => {
    const bodies = await submitWith(409, {
      statusCode: 409, errorCode: 'CONFLICT', code: 'AGREEMENT_DATE_WARNING', message: 'far',
      warnings: [{ code: 'AGREEMENT_DATE_FAR_FROM_TODAY', field: 'effectiveTo', date: '2027-06-30', today: '2026-11-15', message: 'far' }],
    })
    const box = await screen.findByRole('checkbox', { name: 'agreement.wizard.terms.acknowledgeDateWarning' })
    server.use(
      http.post(CREATE_URL, async ({ request }) => {
        bodies.push((await request.json()) as Record<string, unknown>)
        return HttpResponse.json({ id: 'agr-new' }, { status: 201 })
      }),
    )
    fireEvent.click(box)
    save()
    await waitFor(() => expect(bodies).toHaveLength(2))
    const { acknowledgeDateWarning, ...rest } = bodies[1]
    expect(acknowledgeDateWarning).toBe(true)
    expect(rest).toEqual(bodies[0])
  })
})
