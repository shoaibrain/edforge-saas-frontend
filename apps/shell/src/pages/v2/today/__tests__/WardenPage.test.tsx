// The design's residence head at Alder Ridge School on Wednesday February 10 2027.
import { render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { server } from '../../../../../../../test-utils/mocks/server'
import { sampleSchoolHandlers } from '../../../../../../../test-utils/mocks/sample-school'
import { SAMPLE, sessionPersona } from '../../../../../../../test-utils/fixtures/sample-school'
import { useAuthStore } from '../../../../stores/auth.store'

vi.mock('../../../../lib/shell-context', () => ({ useShell: () => ({ setActiveSchool: () => {} }), useSettings: () => ({ timezone: 'America/Denver', currency: 'USD', locale: 'en-US', dateFormat: 'MMM D, YYYY' }) }))
vi.mock('../useTermName', () => ({ useTermName: () => 'Winter term' }))
vi.mock('@edforge/date-utils', async (orig) => ({ ...(await orig<object>()), schoolToday: () => '2027-02-10' }))

import { WardenPage } from '../WardenPage'

const hrefs: Record<string, string> = {}

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } })
  return render(
    <QueryClientProvider client={client}>
      <WardenPage schoolId={SAMPLE.school.id} href={(to) => hrefs[to] ?? null} />
    </QueryClientProvider>,
  )
}

const wait = { timeout: 5000 }
const section = async (name: string) => within((await screen.findByRole('heading', { name }, wait)).closest('section')!)

vi.setConfig({ testTimeout: 20_000 })

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  server.use(...sampleSchoolHandlers({ persona: 'warden' }))
  useAuthStore.setState({ user: { id: sessionPersona('warden').persona.userId } as never })
})

describe('a residence head’s Today', () => {
  it('has the passes waiting, who is out and the count for tonight, with no button to a page that is not on', async () => {
    show()
    expect(await screen.findByRole('heading', { name: '2 weekend pass requests' }, wait)).toBeInTheDocument()
    expect(screen.getByText(/^Rosa Shepherd: Ridgeton Center, tomorrow, 10:00 AM to 1:00 PM\. Katherine Miller:/)).toBeInTheDocument()
    const out = await section('Out on a pass')
    expect(await out.findByText('3 students, each with an approved pass.', undefined, wait)).toBeInTheDocument()
    expect(out.getByText('Home · due back today, 5:00 PM')).toBeInTheDocument()
    const tonight = await section('Tonight')
    expect(await tonight.findByText('33 to count. 3 out on a pass.', undefined, wait)).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('says the passes couldn’t be read rather than that none are waiting', async () => {
    server.use(http.get('*/academics/schools/:schoolId/residential-leaves', () => new HttpResponse(null, { status: 500 })))
    show()
    expect(await screen.findByText("Couldn't load the passes. The rest of Today is up to date.", undefined, wait)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'No pass is waiting for your answer' })).not.toBeInTheDocument()
    expect(screen.queryByText(/to count/)).not.toBeInTheDocument()
  })
})
