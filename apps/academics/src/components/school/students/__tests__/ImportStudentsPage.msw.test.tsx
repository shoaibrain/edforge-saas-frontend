/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, type HttpHandler } from 'msw'
import type { SetupServerApi } from 'msw/node'
import { ABACContext } from '@edforge/abac'
import { initI18n } from '@edforge/i18n'

const ROOT = '../../../../../../../test-utils'
const { server } = (await import(/* @vite-ignore */ `${ROOT}/mocks/server`)) as { server: SetupServerApi }
const { academicsScenario } = (await import(/* @vite-ignore */ `${ROOT}/mocks/academics-scenarios`)) as { academicsScenario: (name: string) => HttpHandler[] }
const { REVIEW_IDS } = (await import(/* @vite-ignore */ `${ROOT}/fixtures/review-school`)) as { REVIEW_IDS: { schoolId: string } }
const { setPhone, setDesktop, resetViewport } = (await import(/* @vite-ignore */ `${ROOT}/phone`)) as { setPhone: () => void; setDesktop: () => void; resetViewport: () => void }

const TOKEN = `e30.${btoa(JSON.stringify({ 'custom:tenantId': 'tenant-review' }))}.sig`
const nav = vi.hoisted(() => ({
  calls: [] as { to: string; search?: unknown }[],
  app: [] as string[],
  download: [] as string[],
  context: { resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' } },
}))
vi.mock('@edforge/auth', () => ({ getIdToken: async () => TOKEN }))
vi.mock('@edforge/date-utils', async () => ({ ...(await vi.importActual<object>('@edforge/date-utils')), schoolToday: () => '2026-12-16' }))
vi.mock('@edforge/config/school-context-channel', () => ({
  getSchoolContext: () => nav.context,
  onSchoolChange: () => () => undefined,
  navigateApp: (to: string) => nav.app.push(to),
}))
vi.mock('@tanstack/react-router', () => ({
  useSearch: () => ({}),
  useNavigate: () => (o: { to: string; search?: unknown }) => nav.calls.push(o),
}))
vi.mock('../../../../stores/app.store', async () => ({ useActiveSchoolId: () => '00000001-0000-4000-8000-000000000001' }))
vi.mock('../../../../lib/school/classrooms', async () => ({
  ...(await vi.importActual<object>('../../../../lib/school/classrooms')),
  downloadCsv: (csv: string) => nav.download.push(csv),
}))

import { ImportStudentsPage } from '../ImportStudentsPage'

const SCHOOL = REVIEW_IDS.schoolId
const ADMIN = { id: 'u-admin', globalRole: 'TenantAdmin' }
const TEACHER = { id: 'u-teacher', globalRole: 'User', assignments: { [SCHOOL]: 'teacher' } }

const LIST = [
  ['Student Name', 'DOB', 'Gender', 'Class', 'Parent Mobile'],
  ['Aayusha Rai', '२०७१/०४/१२', 'F', '7 A', '9841000001'],
  ['Bibek Thapa', '2071/13/02', 'M', '7 B', '9841000002'],
  ['Kiran Yadav', '2072/01/05', 'M', '7C', '9841000003'],
  ['Sita Gurung', '2070/05/20', 'F', '9', '9841000004'],
  ['Hari Kc', '2070/02/11', 'M', 'LKG', '9841000005'],
]
const tsv = (rows: string[][]) => rows.map((r) => r.join('\t')).join('\n')

function show(user: object = ADMIN) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user, activeSchoolId: SCHOOL, isFullAccess: false } as never}>
        <ImportStudentsPage />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )
}
const use = (state: string, ...own: HttpHandler[]) => server.use(...own, ...academicsScenario(`academics-students-import:${state}`))

async function paste(text: string) {
  const u = userEvent.setup()
  await u.click(await screen.findByRole('button', { name: 'Paste cells' }))
  const box = screen.getByRole('textbox', { name: 'Cells from Google Sheets' })
  await u.click(box)
  await u.paste(text)
  await u.click(screen.getByRole('button', { name: 'Use these cells' }))
  return u
}

describe('Import students (AC-06) over the review school', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    nav.calls.length = 0
    nav.app.length = 0
    nav.download.length = 0
    setDesktop()
  })
  afterEach(() => resetViewport())

  it('upload: Bring a list, with the template carrying this year\'s classes, and no stale Students tab link', async () => {
    use('upload')
    show()
    expect(await screen.findByRole('region', { name: 'Bring your list' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Import students' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText(/with this year's 18 classes already in its Class column/)).toBeInTheDocument())
    await userEvent.click(screen.getByRole('button', { name: 'Download the template' }))
    expect(nav.download[0].split('\n')[0]).toBe("Name,Date of birth,Gender,Class and section,Guardian's name,Guardian's mobile")
    expect(nav.download[0]).toContain('\n,,,7 B,,')
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('matched: a saved set of columns is used, and changing one asks which field it is', async () => {
    use('matched')
    show()
    const u = await paste(tsv(LIST))
    expect(await screen.findByText(/Same columns as your import of/)).toBeInTheDocument()
    expect(nav.calls.at(-1)).toMatchObject({ to: '/students/import', search: { step: 'match' }, replace: true })
    await u.click(screen.getByRole('button', { name: 'Change Gender' }))
    const dialog = await screen.findByRole('dialog', { name: 'Which field is Gender?' })
    await u.click(within(dialog).getByRole('button', { name: 'Not used' }))
    expect(await screen.findByText('No column for Gender yet. Use Change on the column that holds it.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Check the rows' })).toBeDisabled()
  })

  it('default and done: questions answered once, a row to fix, Add, then Undo keeps who has attendance', async () => {
    let sent: { students: { birthDate: string; section?: string }[] } | null = null
    use(
      'done',
      http.post('*/academics/students/import', async ({ request }) => {
        const body = (await request.clone().json()) as { dryRun?: boolean; students: { birthDate: string; section?: string }[] }
        if (body.dryRun) sent = body
        return undefined
      }),
    )
    show()
    const u = await paste(tsv(LIST))
    await u.click(await screen.findByRole('button', { name: 'Check the rows' }))
    expect(await screen.findByText('1 row says "7C". Which class is that?')).toBeInTheDocument()
    expect(screen.getByText('There is no 7C this year. Your classes in Grade 7 are 7 A and 7 B.')).toBeInTheDocument()
    expect(screen.getByText('5 birthdays like 2071/04/12. Are they in BS?')).toBeInTheDocument()
    expect(sent!.students[0].birthDate).toBe('2014-07-28')
    expect(screen.getAllByText('No month 13').length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: /Add 3 students/ })).toBeEnabled()

    await u.click(screen.getByRole('button', { name: '7 B' }))
    // The answer changed what Add would send: it waits for that check, not the last one.
    expect(screen.getByRole('button', { name: /Add \d students/ })).toBeDisabled()
    await waitFor(() => expect(screen.getByRole('button', { name: /Add 4 students/ })).toBeEnabled())
    expect(screen.getByText('1 row left out if you add now')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: /Add 4 students/ }))

    expect(await screen.findByText('4 students added')).toBeInTheDocument()
    expect(screen.getByText(/1 row was left out; download it with a Why column/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Where they went' })).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Download rows left out' }))
    expect(nav.download[0]).toBe("Student Name,DOB,Gender,Class,Parent Mobile,Why\nBibek Thapa,2071/13/02,M,7 B,9841000002,No month 13")

    await u.click(screen.getByRole('button', { name: 'Undo this import' }))
    const dialog = await screen.findByRole('dialog', { name: 'Undo this import?' })
    await u.click(within(dialog).getByRole('button', { name: 'Undo the import' }))
    expect(await screen.findByText('Removed 2 students')).toBeInTheDocument()
    expect(screen.getByText('2 were kept because they already have attendance: Aayusha Rai and Kiran Yadav.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Where they were' })).toBeInTheDocument()
  })

  it('clear: no questions and no rows to fix', async () => {
    use('clear')
    show()
    const u = await paste(tsv([LIST[0], ['Aayusha Rai', '2014-07-28', 'F', '7 A', ''], ['Sita Gurung', '2013-09-05', 'F', '9', ''], ['Hari Kc', '2013-05-24', 'M', 'LKG', '']]))
    await u.click(await screen.findByRole('button', { name: 'Check the rows' }))
    expect(await screen.findByText('All 3 are ready')).toBeInTheDocument()
    expect(screen.getByText('No questions. Into 3 classes, in the order of the sheet.')).toBeInTheDocument()
  })

  it('wrong: a staff list is caught on the device, and can still go on', async () => {
    use('wrong')
    show()
    const u = await paste(tsv([['Name', 'Designation', 'Date of joining', 'PAN'], ['Mina Shrestha', 'Teacher', '2079/04/01', '301234567']]))
    expect(await screen.findByText('This looks like a staff list: it has Designation, Date of joining, and PAN columns, and no birthdays.')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'It is students, carry on' }))
    expect(await screen.findByRole('button', { name: 'Check the rows' })).toBeDisabled()
  })

  it('big: over 1,000 rows is refused before anything is sent', async () => {
    use('big')
    show()
    const rows = Array.from({ length: 1001 }, (_, i) => [`Student ${i}`, '2070/01/01', 'F', '1 A', ''])
    await paste(tsv([LIST[0], ...rows]))
    expect(await screen.findByText('Pasted cells has 1,001 rows. One import takes up to 1,000: split the list by class and bring each part.')).toBeInTheDocument()
  })

  it('partial: rows the server could not save are offered again', async () => {
    use('partial')
    show()
    const u = await paste(tsv([LIST[0], LIST[1], LIST[4], LIST[5]]))
    await u.click(await screen.findByRole('button', { name: 'Check the rows' }))
    await u.click(await screen.findByRole('button', { name: /Add 3 students/ }))
    expect(await screen.findByText("1 added. 2 couldn't be saved")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try those 2 again' })).toBeInTheDocument()
  })

  it('stopped: the job ended part way, and carrying on sends only the rows it never reached', async () => {
    const starts: number[] = []
    use(
      'stopped',
      http.post('*/academics/students/import', async ({ request }) => {
        const body = (await request.clone().json()) as { background?: boolean; students: unknown[] }
        if (body.background) starts.push(body.students.length)
        return undefined
      }),
    )
    show()
    const u = await paste(tsv([LIST[0], LIST[1], LIST[4], LIST[5]]))
    await u.click(await screen.findByRole('button', { name: 'Check the rows' }))
    await u.click(await screen.findByRole('button', { name: /Add 3 students/ }))
    expect(await screen.findByText('Adding stopped at 1 of 3. Nothing was added twice.')).toBeInTheDocument()
    expect(screen.getByText('The connection to the database dropped. Carrying on starts from row 3.')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Carry on from row 3' }))
    await waitFor(() => expect(starts).toEqual([3, 2]))
  })

  it('running: coming back while a job runs shows its progress', async () => {
    use('running')
    show()
    expect(await screen.findByText('Adding 412 students')).toBeInTheDocument()
  })

  it('no-access: a teacher is sent back to Today', async () => {
    use('no-access')
    show(TEACHER)
    expect(await screen.findByText('Only the office imports students')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Back to Today' }))
    expect(nav.app).toEqual(['/home'])
  })

  it('error: the year read fails and the page offers to try again', async () => {
    use('error')
    show()
    expect(await screen.findByText("Import couldn't open")).toBeInTheDocument()
  })

  it('phone: matching is a task screen, with no title row and no button of its own', async () => {
    setPhone()
    use('matched')
    show()
    await paste(tsv(LIST))
    expect(await screen.findByText(/Same columns as your import of/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Check the rows' })).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Import students' })).toHaveClass('sr-only')
  })
})
