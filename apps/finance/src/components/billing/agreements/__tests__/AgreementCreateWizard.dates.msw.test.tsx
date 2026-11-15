/**
 * FIN-AG.2: agreement dates are picked in the school's calendar (BS for a
 * PABSON school), echoed in both calendars and POSTed as ISO AD, through the
 * real hook, api-client and MSW. The AG-D8 rules block the step client-side,
 * the far-date warning is acknowledged and sent, and the backend's date codes
 * come back as the wizard's own messages.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react'
import { useEffect } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../../../../test-utils/mocks/server'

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

// Step 1 is not under test: fill it with a valid family on mount.
vi.mock('../Step1FamilyMembers', () => ({
  Step1FamilyMembers: ({ onChange }: { onChange: (p: Record<string, unknown>) => void }) => {
    useEffect(() => {
      onChange({
        title: 'Siblings',
        payerName: 'Payer',
        members: [{ studentId: 'stu-a', studentName: 'Student A' }],
      })
    }, [])
    return <div>step 1</div>
  },
}))

import { AgreementCreateWizard } from '../AgreementCreateWizard'

const CREATE_URL = '*/finance/schools/s-1/agreements'

function renderWizard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const onComplete = vi.fn()
  render(
    <QueryClientProvider client={client}>
      <AgreementCreateWizard schoolId="s-1" onComplete={onComplete} onCancel={vi.fn()} />
    </QueryClientProvider>,
  )
  return { onComplete }
}

const next = () => fireEvent.click(screen.getByRole('button', { name: /agreement\.wizard\.footer\.next/ }))

async function toTerms() {
  await waitFor(() => expect(screen.getByRole('button', { name: /footer\.next/ })).toBeEnabled())
  next()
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

const createDraft = () =>
  fireEvent.click(screen.getByRole('button', { name: /agreement\.wizard\.review\.createDraft/ }))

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
    const { onComplete } = renderWizard()
    await toTerms()

    pickBs(0, '23 Kartik 2083')
    pickBs(1, '22 Kartik 2084', 1)

    expect(screen.getByTestId('agreement-effectiveFrom-echo')).toHaveTextContent(
      'agreement.wizard.terms.dateEcho {"ad":"2026-11-08","bs":"2083/07/23"}',
    )
    expect(screen.getByTestId('agreement-effectiveTo-echo')).toHaveTextContent('"ad":"2027-11-08"')
    expect(screen.getByText('agreement.wizard.terms.termLength {"count":365}')).toBeInTheDocument()

    next()
    expect(screen.getByTestId('agreement-review-period')).toHaveTextContent(/2083\/07\/23.*2084\/07\/22/)
    createDraft()

    await waitFor(() => expect(onComplete).toHaveBeenCalledWith('agr-new'))
    expect(bodies[0]).toMatchObject({ effectiveFrom: '2026-11-08', effectiveTo: '2027-11-08' })
    expect(bodies[0]).not.toHaveProperty('acknowledgeDateWarning')
  })
})

describe('AG-D8 date rules block the Terms step', () => {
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
    ['a term over 400 days', '2026-11-01', '2027-12-07', 'agreement.wizard.validation.termTooLong {"max":400}'],
    ['a term already ended', '2026-01-01', '2026-11-14', 'agreement.wizard.validation.alreadyEnded'],
  ])('%s', async (_case, from, to, message) => {
    renderWizard()
    await toTerms()
    typeDates(from, to)
    expect(screen.getByText(message)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /footer\.next/ })).toBeDisabled()
  })

  it('marks an out-of-range date instead of showing a BS date', async () => {
    renderWizard()
    await toTerms()
    typeDates('2083-07-23', '2083-12-30')
    expect(screen.getByTestId('agreement-effectiveFrom-echo')).toHaveTextContent(
      'agreement.wizard.terms.dateEchoOutOfRange {"ad":"2083-07-23","marker":"dates.outsideBsRange"}',
    )
  })

  it('a date beyond two years needs the acknowledgement, which is sent', async () => {
    const bodies = captureCreate()
    renderWizard()
    await toTerms()
    typeDates('2028-12-01', '2029-06-30')

    expect(screen.getByText('agreement.wizard.terms.dateWarning')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /footer\.next/ })).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox', { name: 'agreement.wizard.terms.acknowledgeDateWarning' }))
    next()
    createDraft()

    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toMatchObject({ effectiveFrom: '2028-12-01', acknowledgeDateWarning: true })
  })

  it('a changed date needs a fresh acknowledgement', async () => {
    renderWizard()
    await toTerms()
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
    renderWizard()
    await toTerms()
    fireEvent.change(document.getElementById('agreement-effectiveFrom')!, { target: { value: '2026-12-01' } })
    fireEvent.change(document.getElementById('agreement-effectiveTo')!, { target: { value: '2027-06-30' } })
    next()
    createDraft()
    await waitFor(() => expect(bodies.length).toBeGreaterThan(0))
    return bodies
  }

  const refusal = (code: string, message = 'refused') => ({ statusCode: 400, errorCode: 'BAD_REQUEST', code, message })

  it.each([
    ['AGREEMENT_DATE_OUT_OF_RANGE', 'agreement.wizard.validation.dateOutOfRange'],
    ['AGREEMENT_DATE_ORDER', 'agreement.wizard.validation.dateOrder'],
    ['AGREEMENT_TERM_TOO_LONG', 'agreement.wizard.validation.termTooLong {"max":400}'],
    ['AGREEMENT_ALREADY_ENDED', 'agreement.wizard.validation.alreadyEnded'],
  ])('%s is shown under the dates on the Terms step', async (code, message) => {
    await submitWith(400, refusal(code))
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByTestId('finance-wizard-feetypes')).toBeInTheDocument()
  })

  it('an unknown 400 shows the server message', async () => {
    await submitWith(400, refusal('SOMETHING_NEW', 'The server explains why'))
    expect(await screen.findByText('The server explains why')).toBeInTheDocument()
  })

  it('a server-side date warning asks for the acknowledgement, and the retry carries it', async () => {
    const bodies = await submitWith(400, refusal('AGREEMENT_DATE_WARNING'))
    const box = await screen.findByRole('checkbox', { name: 'agreement.wizard.terms.acknowledgeDateWarning' })
    expect(screen.getByRole('button', { name: /footer\.next/ })).toBeDisabled()

    server.use(
      http.post(CREATE_URL, async ({ request }) => {
        bodies.push((await request.json()) as Record<string, unknown>)
        return HttpResponse.json({ id: 'agr-new' }, { status: 201 })
      }),
    )
    fireEvent.click(box)
    next()
    createDraft()
    await waitFor(() => expect(bodies).toHaveLength(2))
    expect(bodies[1].acknowledgeDateWarning).toBe(true)
  })
})
