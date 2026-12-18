import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse, type HttpHandler } from 'msw'
import type { SetupServerApi } from 'msw/node'
import { ABACContext } from '@edforge/abac'
import { initI18n } from '@edforge/i18n'
import { getPhoneChrome } from '@edforge/config/phone-chrome'

const ROOT = '../../../../../../../../test-utils'
const { server } = (await import(/* @vite-ignore */ `${ROOT}/mocks/server`)) as { server: SetupServerApi }
const { academicsScenario } = (await import(/* @vite-ignore */ `${ROOT}/mocks/academics-scenarios`)) as { academicsScenario: (name: string) => HttpHandler[] }
const { REVIEW_IDS } = (await import(/* @vite-ignore */ `${ROOT}/fixtures/review-school`)) as { REVIEW_IDS: { schoolId: string } }
const { setDesktop, setPhone, resetViewport } = (await import(/* @vite-ignore */ `${ROOT}/phone`)) as { setPhone: () => void; setDesktop: () => void; resetViewport: () => void }

const TOKEN = `e30.${btoa(JSON.stringify({ 'custom:tenantId': 'tenant-review' }))}.sig`
vi.mock('@edforge/auth', () => ({ getIdToken: async () => TOKEN }))
vi.mock('@edforge/date-utils', async () => ({ ...(await vi.importActual<object>('@edforge/date-utils')), schoolToday: () => '2026-12-16' }))
vi.mock('@edforge/config/school-context-channel', async (original) => {
  const context = { resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', currency: 'NPR' } }
  return { ...(await original<object>()), getSchoolContext: () => context, onSchoolChange: () => () => undefined }
})

const nav = vi.hoisted(() => ({ pushed: [] as unknown[], school: '' }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params, search: _s, ...rest }: { children: ReactNode; to: string; params?: Record<string, string>; search?: unknown }) => (
    <a href={params ? to.replace('$studentId', params.studentId) : to} {...rest}>
      {children}
    </a>
  ),
  useNavigate: () => (o: unknown) => nav.pushed.push(o),
  useRouter: () => ({ buildLocation: () => ({ publicHref: '/' }) }),
}))
vi.mock('../../../../../stores/app.store', () => ({ useActiveSchoolId: () => nav.school }))

import { AddStudentPage } from '../AddStudentPage'

interface Sent {
  requestId?: string
  student: Record<string, unknown> & { guardians?: unknown[] }
  enrollment: Record<string, unknown>
  family?: unknown
}

const SCHOOL = REVIEW_IDS.schoolId
const ADMIN = { id: 'u-admin', globalRole: 'TenantAdmin' }
const TEACHER = { id: 'u-teacher', globalRole: 'User', assignments: { [SCHOOL]: 'teacher' } }

function show(user: object = ADMIN) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user, activeSchoolId: SCHOOL, isFullAccess: false } as never}>
        <AddStudentPage />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )
}

const use = (state: string, ...own: HttpHandler[]) => server.use(...own, ...academicsScenario(`academics-students-admit:${state}`))
const admitButton = () => screen.getByRole('button', { name: /^Admit/ })
const step = (name: string) => screen.getByRole('region', { name })
const cont = (name: string) => fireEvent.click(within(step(name)).getByRole('button', { name: /^(Continue|Done)$/ }))

async function family(linked = true) {
  fireEvent.change(await screen.findByLabelText("Guardian's mobile"), { target: { value: '9841-220913' } })
  await screen.findByText("This number is Mina Thapa's", {}, { timeout: 4000 })
  fireEvent.click(screen.getByRole('button', { name: linked ? "Link as Aarav's sibling" : 'Different family' }))
  if (linked) await waitFor(() => expect(screen.getByLabelText("Father's name")).toHaveValue('Ram Bahadur Thapa'))
  cont('Family')
}

async function child(over: { last?: string } = {}) {
  fireEvent.change(await screen.findByLabelText('Given name'), { target: { value: 'Anish' } })
  fireEvent.change(screen.getByLabelText('Family name'), { target: { value: over.last ?? 'Thapa' } })
  fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '2017-10-26' } })
  fireEvent.click(screen.getByRole('radio', { name: 'Boy' }))
  fireEvent.click(screen.getByRole('radio', { name: 'From another school' }))
  fireEvent.change(await screen.findByLabelText('Previous school'), { target: { value: 'Shree Janajyoti School' } })
  await userEvent.click(screen.getByRole('button', { name: 'Last grade passed' }))
  await userEvent.click(await screen.findByRole('option', { name: 'Grade 3' }))
  cont('Child')
}

async function toSection() {
  await family()
  await child()
  await screen.findByText('Next after Grade 3 passed.')
}

describe('Admit a student (AC-05) over the review school', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    nav.pushed.length = 0
    nav.school = SCHOOL
    setDesktop()
  })
  afterEach(() => resetViewport())

  it('start: the family step first, the import link, and Admit waiting on the family', async () => {
    use('start')
    show()
    expect(await screen.findByRole('heading', { level: 1, name: 'Admit a student' })).toBeInTheDocument()
    expect(await screen.findByLabelText("Guardian's mobile")).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Import a list.' })).toHaveAttribute('href', '/students/import')
    expect(admitButton()).toBeDisabled()
    expect(screen.getAllByText('Next: the family').length).toBeGreaterThan(0)
    expect(screen.queryByText(/roll/i)).toBeNull()
  })

  it('family: the mobile finds Aarav Thapa\'s mother, and linking fills the parents from his record', async () => {
    use('family')
    show()
    await family()
    expect(screen.getByText(/Mina Thapa, mother · 9841-220913 · Aarav Thapa's sibling/)).toBeInTheDocument()
    expect(screen.getByText('Linked with Aarav Thapa, Grade 7')).toBeInTheDocument()
  })

  it('family: an unknown mobile starts a new family and asks for the guardian', async () => {
    let asked = ''
    use('family', http.get('/api/academics/schools/:schoolId/families/search', ({ request }) => {
      asked = new URL(request.url).searchParams.get('q') ?? ''
      return HttpResponse.json({ items: [], hasMore: false, total: 0 })
    }))
    show()
    fireEvent.change(await screen.findByLabelText("Guardian's mobile"), { target: { value: '9800000001' } })
    expect(await screen.findByText('No family here has this mobile. A new family starts with this child.', {}, { timeout: 4000 })).toBeInTheDocument()
    expect(asked).toBe('9800000001')
    expect(screen.getByLabelText("Guardian's name")).toBeInTheDocument()
  })

  it('default: the grade follows the last grade passed and the sections show teacher, room and seats', async () => {
    use('default')
    show()
    await toSection()
    const a = await screen.findByRole('button', { name: /Kamal Maharjan/ })
    expect(a).toHaveTextContent('27 of 35 seats · Room 201')
    expect(screen.getByRole('button', { name: /Nabin Rai/ })).toHaveTextContent('26 of 35 seats · Room 202 · the smaller one')
    expect(screen.getAllByText('Next: choose a section').length).toBeGreaterThan(0)
    expect(screen.getByText(/Grade 4 has 17 open seats/)).toBeInTheDocument()
  })

  it('done: one admission with the section, residency, EMIS-free student and the sibling\'s new family, then the outcome', async () => {
    let body = {} as Sent
    use('done', http.post('/api/academics/schools/:schoolId/years/:yearId/admissions', async ({ request }) => {
      body = (await request.json()) as Sent
      return HttpResponse.json({ studentId: '00000063-0000-4000-8000-000000000001', studentNumber: 'SMS-2083-0439', enrollmentId: 'e1', outcome: 'admitted' }, { status: 201 })
    }))
    show()
    await toSection()
    fireEvent.click(await screen.findByRole('button', { name: /Nabin Rai/ }))
    cont('Class and section')
    fireEvent.click(await screen.findByRole('radio', { name: 'Day scholar' }))
    cont('Services and money')
    await waitFor(() => expect(admitButton()).toBeEnabled())
    expect(admitButton()).toHaveTextContent('Admit Anish')
    fireEvent.click(admitButton())
    expect(await screen.findByRole('heading', { name: 'Anish Thapa is in Grade 4 B' })).toBeInTheDocument()
    expect(screen.getByText(/ID SMS-2083-0439\. Nabin Rai will see Anish in tomorrow's attendance\./)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: "Open Anish's record" })).toHaveAttribute('href', '/students/00000063-0000-4000-8000-000000000001')
    expect(body.requestId).toEqual(expect.any(String))
    expect(body.student).toMatchObject({ firstName: 'Anish', lastName: 'Thapa', gender: 'male', residency: 'day_scholar', fatherName: 'Ram Bahadur Thapa', motherName: 'Mina Thapa', isTransferred: true })
    expect(body.student.guardians).toEqual([expect.objectContaining({ firstName: 'Mina', lastName: 'Thapa', relationship: 'mother', phone: '9841220913' })])
    expect(body.student).not.toHaveProperty('notes')
    expect(body.enrollment).toMatchObject({ gradeLevel: '4', enrollmentType: 'transfer', lastGradePassed: '3', previousSchoolName: 'Shree Janajyoti School' })
    expect(body.enrollment.sectionId).toEqual(expect.any(String))
    expect(body.enrollment).not.toHaveProperty('rollNumber')
    expect(body.family).toEqual({ create: { name: 'Thapa family', primaryContact: { name: 'Mina Thapa', phone: '9841220913' } } })
  })

  it('invalid: a missing family name holds the child step and names the fix', async () => {
    use('invalid')
    show()
    await family()
    await child({ last: '' })
    expect(await screen.findAllByText('Add the family name as it is on the birth certificate.')).not.toHaveLength(0)
    expect(within(step('Child')).getByLabelText('Family name')).toBeInTheDocument()
    expect(admitButton()).toBeDisabled()
  })

  it('invalid: the server refusing the admission says why and keeps the form', async () => {
    use('invalid')
    show()
    await toSection()
    fireEvent.click(await screen.findByRole('button', { name: /Nabin Rai/ }))
    cont('Class and section')
    fireEvent.click(await screen.findByRole('radio', { name: 'Boarder' }))
    cont('Services and money')
    await waitFor(() => expect(admitButton()).toBeEnabled())
    fireEvent.click(admitButton())
    expect(await screen.findByText('Choose a class with an open seat.')).toBeInTheDocument()
  })

  it('invalid: a plain schema refusal is said by its field, a coded one in the alert too', async () => {
    const refuse = (code: string | undefined) =>
      http.post('*/academics/schools/:schoolId/years/:yearId/admissions', () =>
        HttpResponse.json(
          { statusCode: 400, errorCode: 'BAD_REQUEST', ...(code ? { code } : {}), message: code ? 'Grade 4 is full for this year.' : 'Validation failed', details: { validationErrors: [{ path: 'enrollment.gradeLevel', message: 'Choose a grade with an open seat' }] } },
          { status: 400 },
        ),
      )
    const admitWith = async () => {
      await toSection()
      fireEvent.click(await screen.findByRole('button', { name: /Nabin Rai/ }))
      cont('Class and section')
      fireEvent.click(await screen.findByRole('radio', { name: 'Boarder' }))
      cont('Services and money')
      await waitFor(() => expect(admitButton()).toBeEnabled())
      fireEvent.click(admitButton())
    }
    use('start', refuse(undefined))
    const view = show()
    await admitWith()
    expect(await screen.findByText('Choose a grade with an open seat')).toBeInTheDocument()
    expect(screen.queryByText('Validation failed')).toBeNull()
    view.unmount()
    use('start', refuse('GRADE_FULL'))
    show()
    await admitWith()
    expect(await screen.findByText('Grade 4 is full for this year.')).toBeInTheDocument()
  })

  it('save for later: a retry sends the same Idempotency-Key, and a refusal with no field is said', async () => {
    const keys: Array<string | null> = []
    let answer = 0
    use(
      'start',
      http.post('*/academics/students', ({ request }) => {
        keys.push(request.headers.get('Idempotency-Key'))
        answer += 1
        return answer === 1
          ? HttpResponse.json({ statusCode: 504, errorCode: 'GATEWAY_TIMEOUT', message: 'The server took too long to answer.' }, { status: 504 })
          : HttpResponse.json({ statusCode: 409, errorCode: 'CONFLICT', code: 'STUDENT_EXISTS', message: 'Anish Thapa is already on the roll of this school.' }, { status: 409 })
      }),
    )
    show()
    await family()
    await child()
    const later = screen.getAllByRole('button', { name: 'Save for later' })[0]!
    await waitFor(() => expect(later).toBeEnabled())
    fireEvent.click(later)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    await waitFor(() => expect(later).toBeEnabled())
    fireEvent.click(later)
    expect(await screen.findByText('Anish Thapa is already on the roll of this school.')).toBeInTheDocument()
    expect(keys).toHaveLength(2)
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/)
    expect(keys[1]).toBe(keys[0])
    expect(nav.pushed).toEqual([])
  })

  it('error: seats that could not be checked keep what was typed and offer Try again', async () => {
    use('error')
    show()
    await family()
    await child()
    expect(await screen.findByText("Seats in Grade 4 couldn't be checked. Everything you typed is kept.")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(admitButton()).toBeDisabled()
  })

  it('saving: Admit shows it is admitting while the admission runs', async () => {
    use('saving')
    show()
    await toSection()
    fireEvent.click(await screen.findByRole('button', { name: /Kamal Maharjan/ }))
    cont('Class and section')
    fireEvent.click(await screen.findByRole('radio', { name: 'Day scholar' }))
    cont('Services and money')
    await waitFor(() => expect(admitButton()).toBeEnabled())
    fireEvent.click(admitButton())
    await waitFor(() => expect(screen.getByRole('button', { name: /Admitting/ })).toHaveAttribute('aria-busy', 'true'))
  })

  it('loading: the form waits on the school year', async () => {
    use('loading')
    show()
    expect(await screen.findByText('Loading the admission form')).toBeInTheDocument()
  })

  it('no-access: a teacher is told who admits students', async () => {
    use('no-access')
    show(TEACHER)
    expect(await screen.findByText('Only the office admits students')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Students' })).toHaveAttribute('href', '/academics/students')
    expect(screen.queryByLabelText("Guardian's mobile")).toBeNull()
  })

  it('phone: the save bar carries Admit and the steps stack', async () => {
    setPhone()
    use('start')
    show()
    expect(await screen.findByLabelText("Guardian's mobile")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Admit/ })).toBeDisabled()
  })

  it('phone, done: the task is over, so the shell draws "‹ Students" and the task name, with no dock (#1402)', async () => {
    setPhone()
    use('done', http.post('/api/academics/schools/:schoolId/years/:yearId/admissions', () =>
      HttpResponse.json({ studentId: '00000063-0000-4000-8000-000000000001', studentNumber: 'SMS-2083-0439', enrollmentId: 'e1', outcome: 'admitted' }, { status: 201 }),
    ))
    show()
    await toSection()
    fireEvent.click(await screen.findByRole('button', { name: /Nabin Rai/ }))
    cont('Class and section')
    fireEvent.click(await screen.findByRole('radio', { name: 'Day scholar' }))
    cont('Services and money')
    await waitFor(() => expect(admitButton()).toBeEnabled())
    fireEvent.click(admitButton())
    expect(await screen.findByRole('heading', { name: 'Anish Thapa is in Grade 4 B' })).toBeInTheDocument()
    expect(getPhoneChrome()).toMatchObject({ title: 'Admit a student', taskDone: true, hideTabBar: true, pageBack: expect.objectContaining({ label: 'Students', href: '/academics/students' }) })
    expect(screen.queryByRole('heading', { level: 1, name: 'Admit a student' })).not.toBeInTheDocument()
  })
})
