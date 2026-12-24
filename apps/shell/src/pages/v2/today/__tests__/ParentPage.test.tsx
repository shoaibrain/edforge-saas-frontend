// The design's parent at Alder Ridge School, 10:48 AM on Wednesday February 10 2027: two children.
import { render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { server } from '../../../../../../../test-utils/mocks/server'
import { sampleSchoolHandlers } from '../../../../../../../test-utils/mocks/sample-school'
import { sampleScenarios } from '../../../../../../../test-utils/mocks/sample-school-scenarios'
import { SAMPLE, studentNamed } from '../../../../../../../test-utils/fixtures/sample-school'

vi.mock('../../../../lib/shell-context', () => ({
  useSettings: () => ({ timezone: 'America/Denver', currency: 'USD', locale: 'en-US', dateFormat: 'MMM D, YYYY' }),
  useShell: () => ({ activeSchoolYear: undefined }),
}))
vi.mock('../useSchoolClock', () => ({ useSchoolClock: () => '10:48' }))
vi.mock('../useTermName', () => ({ useTermName: () => 'Winter term' }))
vi.mock('../../../../hooks/useHomeGreeting', () => ({ useHomeGreeting: () => ({ date: 'Wednesday, February 10, 2027' }) }))
vi.mock('@edforge/date-utils', async (orig) => ({ ...(await orig<object>()), schoolToday: () => '2027-02-10' }))

import { ParentPage } from '../ParentPage'

const ANNA = studentNamed('Anna Carter').id
const hrefs: Record<string, string> = { 'family-fees': '/parent-portal/fees' }

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } })
  return render(
    <QueryClientProvider client={client}>
      <ParentPage schoolId={SAMPLE.school.id} href={(to) => hrefs[to] ?? null} />
    </QueryClientProvider>,
  )
}

const card = async (name: string) => within((await screen.findByRole('heading', { level: 2, name }, { timeout: 5000 })).closest('section')!)

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => server.use(...sampleSchoolHandlers({ persona: 'parent' })))

describe('a parent’s Today', () => {
  it('has a card for each child: the mark, homework, exams and what is owed', async () => {
    show()
    const ethan = await card('Ethan')
    expect(ethan.getByText('Grade 8 B')).toBeInTheDocument()
    expect(ethan.getByText('At school since 8:56 AM')).toBeInTheDocument()
    expect(await ethan.findByText('2 assignments due Thursday')).toBeInTheDocument()
    expect(ethan.getByText('Winter term exams begin Friday')).toBeInTheDocument()
    expect(ethan.getByText('$4,500 due')).toBeInTheDocument()
    expect(ethan.getByText('January tuition · 11 days late')).toBeInTheDocument()
    expect(ethan.getByRole('link', { name: 'See fees' })).toHaveAttribute('href', '/parent-portal/fees')

    const anna = await card('Anna')
    expect(anna.getByText('Came in at 10:05 AM, marked late')).toBeInTheDocument()
    expect(anna.getByText('Fees paid up')).toBeInTheDocument()
    expect(anna.queryByRole('link')).not.toBeInTheDocument()
  })

  it('lists what is coming up for them, with the meeting not yet booked', async () => {
    show()
    expect(await screen.findByText('For Ethan and Anna.', undefined, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getByText('Parent-teacher meeting, Grade 8 B')).toBeInTheDocument()
    expect(await screen.findByText(/you haven’t booked a time yet/)).toBeInTheDocument()
    expect(screen.getByText('Winter term exams begin')).toBeInTheDocument()
  })

  it('shows nothing of a child the school restricts them from, nor asks for it', async () => {
    const asked: string[] = []
    server.use(
      http.get('/api/academics/students/:studentId', ({ params }) => {
        const restricted = params.studentId === ANNA
        return HttpResponse.json({ studentId: params.studentId, guardians: [{ guardianId: 'g', contactRestricted: restricted, phone: '555-0100' }] })
      }),
      http.get(`/api/academics/students/${ANNA}/attendance`, () => {
        asked.push('attendance')
        return HttpResponse.json({ items: [] })
      }),
    )
    show()
    expect(await screen.findByText('For Ethan.', undefined, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.queryByText(/Anna/)).not.toBeInTheDocument()
    expect(asked).toEqual([])
  })

  it('says whose day could not be read, and still draws the other', async () => {
    server.use(...sampleScenarios['shell-today-today:error'])
    show()
    expect(await screen.findByText('Couldn’t load Anna’s day', undefined, { timeout: 5000 })).toBeInTheDocument()
    expect((await card('Ethan')).getByText('$4,500 due')).toBeInTheDocument()
  })
})
