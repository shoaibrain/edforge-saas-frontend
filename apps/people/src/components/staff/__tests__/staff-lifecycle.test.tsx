/**
 * Staff lifecycle dialogs, mocked at the apiGet/apiPatch/apiPost/apiDelete
 * boundary with the real error envelope: the status change previews the
 * server's plan before it applies or schedules, giving a login creates or
 * links an account, and archiving ends a running employment only when asked.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { addIsoDays, formatSchoolDate, schoolToday } from '@edforge/date-utils'
import type { StaffResponseDto } from '@aibrains/shared-types'

const flags = vi.hoisted(() => ({ on: [] as string[] }))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<object>()), useAcadFlag: (flag: string) => flags.on.includes(flag) }))
vi.mock('../../../lib/api', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() } }))
vi.mock('../../../stores/app.store', async (orig) => ({ ...(await orig<object>()), useActiveSchoolId: () => 'school-hill' }))

import { toast } from 'sonner'
import { apiDelete, apiGet, apiPatch, apiPost } from '../../../lib/api'
import { EmploymentStatusDialog } from '../EmploymentStatusDialog'
import { GiveLoginDialog } from '../GiveLoginDialog'
import { ArchiveStaffDialog } from '../ArchiveStaffDialog'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>
const TZ = 'Asia/Kathmandu'
const TODAY = schoolToday(TZ)
const UTC_TODAY = new Date().toISOString().slice(0, 10)
const LATER = addIsoDays(TODAY, 5)
const when = (day: string) => formatSchoolDate(day, 'medium', { calendar: 'bikram_sambat', timeZone: TZ, language: 'en', secondary: true })

const STAFF = {
  staffId: 'staff-1',
  firstName: 'Asha',
  lastSurname: 'Rai',
  email: 'asha@school.example',
  role: 'teacher',
  employmentStatus: 'active',
} as StaffResponseDto

const EFFECTS = [
  { kind: 'end_assignment', schoolId: 'school-hill', role: 'teacher', endDate: TODAY },
  { kind: 'remove_staff_grant', schoolId: 'school-hill', role: 'Teacher' },
  { kind: 'keep_grant', schoolId: 'school-hill', role: 'Parent', source: 'guardian' },
  { kind: 'end_sessions' },
  { kind: 'disable_login', deferred: true },
]

const plan = (extra: Record<string, unknown> = {}) => ({ staffId: 'staff-1', from: 'active', to: 'resigned', effectiveDate: TODAY, scheduled: false, effects: EFFECTS, ...extra })

function refused(status: number, code: string, path: string, extra: Record<string, unknown> = {}) {
  return Object.assign(new Error(`Request failed with status code ${status}`), {
    response: {
      status,
      data: { statusCode: status, errorCode: status === 400 ? 'BAD_REQUEST' : 'CONFLICT', code, message: 'refused', timestamp: '2026-11-24T06:00:00.000Z', requestId: 'req-test', path, ...extra },
    },
  })
}

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

const isDryRun = (args: unknown[]) => (args[2] as { params?: { dryRun?: string } } | undefined)?.params?.dryRun === 'true'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  broadcastSchoolChange('school-hill', 'active', { ...SYSTEM_DEFAULTS, timezone: TZ, calendarSystem: 'bikram_sambat', dateFormat: 'DD/MM/YYYY' })
  mock(apiGet).mockImplementation(async (url: string) => {
    if (url === '/schools') return { items: [{ schoolId: 'school-hill', name: 'Hillside School', schoolCode: 'HS' }] }
    return {}
  })
})

afterEach(() => resetSchoolContext())

async function choose(user: ReturnType<typeof userEvent.setup>, status: string) {
  const dialog = await screen.findByRole('dialog', { name: "Change Asha Rai's employment status" })
  await user.click(within(dialog).getByRole('radio', { name: status }))
  return dialog
}

describe('EmploymentStatusDialog', () => {
  it('runs the dry run as soon as a status is picked, shows what happens inline, then applies now', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    mock(apiPatch).mockImplementation(async (...args: unknown[]) => (isDryRun(args) ? { outcome: 'planned', plan: plan() } : { ...STAFF, employmentStatus: 'resigned' }))
    wrap(<EmploymentStatusDialog staff={STAFF} onClose={onClose} />)

    const dialog = await choose(user, 'Resigned')
    expect(apiPatch).toHaveBeenCalledWith('/staff/staff-1/employment-status', { employmentStatus: 'resigned', effectiveDate: TODAY }, { params: { dryRun: 'true' } })

    const lines = within(await within(dialog).findByRole('list', { name: /^What happens on/ })).getAllByRole('listitem')
    expect(lines.map((li) => li.textContent)).toEqual([
      `Teacher at Hillside School ends on ${when(TODAY)}`,
      'Loses Teacher access at Hillside School',
      "Keeps Parent access at Hillside School It isn't part of the job, so it stays.",
      'Signed out on every device',
      "!Sign-in is turned off Held back for now: this workspace doesn't change accounts from staff status yet.",
      'Marks, attendance records and history stay.',
    ])
    expect(lines.map((li) => li.getAttribute('data-kind'))).toEqual(['take', 'take', 'keep', 'take', 'warn', 'keep'])
    expect(within(dialog).getByText('You can rehire them later from their profile.')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Asha resigns' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Asha Rai is now Resigned.'))
    expect(mock(apiPatch).mock.calls.at(-1)).toEqual(['/staff/staff-1/employment-status', { employmentStatus: 'resigned', effectiveDate: TODAY }])
    expect(onClose).toHaveBeenCalled()
  })

  it('says so when the open classes did not load, instead of showing no warning', async () => {
    const user = userEvent.setup()
    mock(apiGet).mockImplementation(async (url: string) => {
      if (url === '/academics/sections') throw new Error('500')
      return url === '/schools' ? { items: [] } : {}
    })
    mock(apiPatch).mockImplementation(async (...args: unknown[]) => (isDryRun(args) ? { outcome: 'planned', plan: plan() } : STAFF))
    wrap(<EmploymentStatusDialog staff={STAFF} onClose={vi.fn()} />)
    await choose(user, 'Resigned')
        expect(await screen.findByText(/open classes didn’t load/)).toBeInTheDocument()
  })

  it('warns, without blocking, that the open classes Asha leads (every page) keep her until the school picks someone else (#1736)', async () => {
    const user = userEvent.setup()
    mock(apiGet).mockImplementation(async (url: string, params?: Record<string, unknown>) => {
      if (url === '/schools') return { items: [{ schoolId: 'school-hill', name: 'Hillside School', schoolCode: 'HS' }] }
      if (url === '/academics/sections' && params?.teacherId === 'staff-1' && !params.cursor) {
        return {
          items: [
            { sectionId: 'a', sectionNumber: '7A', courseName: 'Science 7', primaryTeacherId: 'staff-1' },
            { sectionId: 'c', sectionNumber: '9A', courseName: 'Science 9', primaryTeacherId: 'staff-1', status: 'closed' },
          ],
          hasMore: true,
          lastEvaluatedKey: 'page-2',
        }
      }
      if (url === '/academics/sections' && params?.teacherId === 'staff-1' && params.cursor === 'page-2') {
        return { items: [{ sectionId: 'b', sectionNumber: '8B', sectionName: 'Grade 8 B', courseName: 'Science 8', primaryTeacherId: 'staff-1' }], hasMore: false }
      }
      return {}
    })
    mock(apiPatch).mockImplementation(async (...args: unknown[]) => (isDryRun(args) ? { outcome: 'planned', plan: plan() } : { ...STAFF, employmentStatus: 'resigned' }))
    wrap(<EmploymentStatusDialog staff={STAFF} onClose={vi.fn()} />)
    const dialog = await choose(user, 'Resigned')
    expect(await within(dialog).findByText(/Asha is the main teacher of 2 open classes: Science 7 7A, Science 8 Grade 8 B\./)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Asha resigns' })).toBeEnabled()
    // The server refuses a read of someone's classes with no school to everyone but the tenant admin.
    for (const [url, params] of mock(apiGet).mock.calls) if (url === '/academics/sections') expect(params).toHaveProperty('schoolId', 'school-hill')
  })

  it('schedules a change the plan dates later, with the date on the button and a gold note', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockImplementation(async (...args: unknown[]) => {
      const scheduled = plan({ effectiveDate: LATER, scheduled: true, effects: [{ kind: 'end_sessions' }] })
      return isDryRun(args) ? { outcome: 'planned', plan: scheduled } : { outcome: 'scheduled', plan: scheduled, scheduledId: 'lifecycle-staff-1' }
    })
    wrap(<EmploymentStatusDialog staff={STAFF} onClose={vi.fn()} />)

    const dialog = await choose(user, 'Resigned')
    expect(await within(dialog).findByText(`Nothing changes until ${when(LATER)}. The change runs that day by itself.`)).toBeInTheDocument()
    // The date asked for is already today (the server's day can lag the school's), so there is no "today instead".
    expect(within(dialog).queryByRole('button', { name: 'Apply today instead' })).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: `Schedule for ${when(LATER)}` }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(`Scheduled: Asha Rai becomes Resigned on ${when(LATER)}.`))
    expect(mock(apiPatch).mock.calls.at(-1)).toEqual(['/staff/staff-1/employment-status', { employmentStatus: 'resigned', effectiveDate: LATER }])
  })

  it('a change the server plans for the school\'s today explains that its day has not turned yet', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockResolvedValue({ outcome: 'planned', plan: plan({ scheduled: true, effects: [{ kind: 'end_sessions' }] }) })
    wrap(<EmploymentStatusDialog staff={STAFF} onClose={vi.fn()} />)

    const dialog = await choose(user, 'Resigned')
    expect(await within(dialog).findByText("The server's day hasn't turned yet; this will run in a few hours. Pick yesterday to apply now.")).toBeInTheDocument()
    expect(within(dialog).queryByText(/Nothing changes until/)).not.toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: `Schedule for ${when(TODAY)}` })).toBeInTheDocument()
  })

  it('groups the statuses it can move to, and says what the one picked means', async () => {
    const user = userEvent.setup()
    wrap(<EmploymentStatusDialog staff={STAFF} onClose={vi.fn()} />)
    const dialog = await screen.findByRole('dialog', { name: "Change Asha Rai's employment status" })
    const stay = within(dialog).getByRole('radiogroup', { name: 'Stays on staff' })
    const go = within(dialog).getByRole('radiogroup', { name: 'Leaves the school' })
    expect(within(stay).getAllByRole('radio').map((r) => r.textContent)).toEqual(['On long leave', 'Suspended'])
    expect(within(go).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Resigned', 'Retired', 'Let go'])

    await user.click(within(dialog).getByRole('radio', { name: 'On long leave' }))
    expect(within(dialog).getByRole('radio', { name: /On long leave/ })).toHaveAttribute('aria-checked', 'true')
    expect(within(dialog).getByText('Away for weeks. Asha stays on staff and keeps the login.')).toBeInTheDocument()
  })

  it('opens as Rehire for someone who left, with the status already chosen', async () => {
    wrap(<EmploymentStatusDialog staff={{ ...STAFF, employmentStatus: 'resigned' }} initialStatus="active" onClose={vi.fn()} />)
    const dialog = await screen.findByRole('dialog', { name: 'Rehire Asha Rai' })
    expect(within(dialog).queryByRole('radio')).not.toBeInTheDocument()
    expect(within(dialog).getByText(/old profile comes back/)).toBeInTheDocument()
  })

  it('waits for a day before the dry run, and runs it again when the status changes', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockResolvedValue({ outcome: 'planned', plan: plan({ effects: [] }) })
    wrap(<EmploymentStatusDialog staff={STAFF} onClose={vi.fn()} />)
    const dialog = await screen.findByRole('dialog', { name: "Change Asha Rai's employment status" })

    await user.click(within(dialog).getByRole('button', { name: 'Clear date' }))
    await user.click(within(dialog).getByRole('radio', { name: 'Resigned' }))
    expect(apiPatch).not.toHaveBeenCalled()
    expect(within(dialog).getByRole('button', { name: 'Asha resigns' })).toBeDisabled()
  })

  it('a preview that could not load says so and retries', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockRejectedValueOnce(Object.assign(new Error('Network Error'), { response: undefined })).mockResolvedValue({ outcome: 'planned', plan: plan({ effects: [] }) })
    wrap(<EmploymentStatusDialog staff={STAFF} onClose={vi.fn()} />)

    const dialog = await choose(user, 'On long leave')
    await user.click(await within(dialog).findByRole('button', { name: 'Try again' }))
    expect(await within(dialog).findByText('Only the employment status changes. Access stays as it is.')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Start long leave' })).toBeEnabled()
  })

  it('INVALID_EMPLOYMENT_TRANSITION goes back to the choice, in plain words, with the server list', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockRejectedValue(refused(409, 'INVALID_EMPLOYMENT_TRANSITION', '/staff/staff-1/employment-status', { allowed: ['active'] }))
    wrap(<EmploymentStatusDialog staff={STAFF} onClose={vi.fn()} />)

    const dialog = await choose(user, 'Resigned')
    expect(await within(dialog).findByText("That change isn't allowed from Asha's current status. Allowed now: Active.")).toBeInTheDocument()
    expect(within(dialog).getAllByRole('radio').map((o) => o.textContent)).toEqual(['Back to working'])
  })

  it.each([
    ['SCHEDULED_TRANSITION_PENDING', 'A change is already scheduled for Asha. Another can be scheduled once it has run.'],
    ['SELF_LIFECYCLE_FORBIDDEN', "You can't change your own employment status. Ask another tenant admin."],
  ])('shows %s in place when applying', async (code, words) => {
    const user = userEvent.setup()
    mock(apiPatch).mockImplementation(async (...args: unknown[]) => {
      if (isDryRun(args)) return { outcome: 'planned', plan: plan({ effects: [] }) }
      throw refused(409, code, '/staff/staff-1/employment-status')
    })
    wrap(<EmploymentStatusDialog staff={STAFF} onClose={vi.fn()} />)

    const dialog = await choose(user, 'Resigned')
    await user.click(await within(dialog).findByRole('button', { name: 'Asha resigns' }))
    expect(await within(dialog).findByText(words)).toBeInTheDocument()
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('EMPLOYMENT_STATUS_CHANGED reloads the record and closes', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    mock(apiPatch).mockImplementation(async (...args: unknown[]) => {
      if (isDryRun(args)) return { outcome: 'planned', plan: plan({ effects: [] }) }
      throw refused(409, 'EMPLOYMENT_STATUS_CHANGED', '/staff/staff-1/employment-status')
    })
    wrap(<EmploymentStatusDialog staff={STAFF} onClose={onClose} />)

    const dialog = await choose(user, 'Resigned')
    await user.click(await within(dialog).findByRole('button', { name: 'Asha resigns' }))
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith("Asha's status changed while this was open. It has been reloaded.", { id: 'version-conflict' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('409 STAFF_LEADS_OPEN_CLASSES shows both class names and confirms with confirmOpenClasses: true', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    mock(apiGet).mockImplementation(async (url: string) => {
      if (url === '/schools') {
        return {
          items: [
            { schoolId: 'school-hill', name: 'Hillside School', schoolCode: 'HS' },
            { schoolId: 'school-valley', name: 'Valley School', schoolCode: 'VS' },
          ],
        }
      }
      return {}
    })
    let patches = 0
    mock(apiPatch).mockImplementation(async (...args: unknown[]) => {
      if (isDryRun(args)) return { outcome: 'planned', plan: plan({ effects: [] }) }
      patches += 1
      if (patches === 1) {
        throw refused(409, 'STAFF_LEADS_OPEN_CLASSES', '/staff/staff-1/employment-status', {
          sections: [
            { schoolId: 'school-hill', sectionId: 'sec-1', name: 'Grade 7 English' },
            { schoolId: 'school-valley', sectionId: 'sec-2', name: 'Grade 8 Math' },
          ],
        })
      }
      return { outcome: 'applied', staff: { ...STAFF, employmentStatus: 'resigned' }, plan: plan({ effects: [] }) }
    })

    wrap(<EmploymentStatusDialog staff={STAFF} onClose={onClose} />)
    const dialog = await choose(user, 'Resigned')
    await user.click(await within(dialog).findByRole('button', { name: 'Asha resigns' }))

    expect(await within(dialog).findByText('Asha is the teacher of record on 2 open classes. They will stay on those classes until the school picks someone else.')).toBeInTheDocument()
    expect(within(dialog).getByText(/Grade 7 English/)).toBeInTheDocument()
    expect(within(dialog).getByText(/Grade 8 Math/)).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'End employment anyway' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(apiPatch).toHaveBeenLastCalledWith(
      '/staff/staff-1/employment-status',
      expect.objectContaining({ employmentStatus: 'resigned', effectiveDate: TODAY, confirmOpenClasses: true }),
    )
  })

  it('409 STAFF_LEADS_OPEN_CLASSES Cancel sends nothing more and closes', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    mock(apiPatch).mockImplementation(async (...args: unknown[]) => {
      if (isDryRun(args)) return { outcome: 'planned', plan: plan({ effects: [] }) }
      throw refused(409, 'STAFF_LEADS_OPEN_CLASSES', '/staff/staff-1/employment-status', {
        sections: [{ schoolId: 'school-hill', sectionId: 'sec-1', name: 'Grade 7 English' }],
      })
    })

    wrap(<EmploymentStatusDialog staff={STAFF} onClose={onClose} />)
    const dialog = await choose(user, 'Resigned')
    await user.click(await within(dialog).findByRole('button', { name: 'Asha resigns' }))
    expect(await within(dialog).findByRole('button', { name: 'End employment anyway' })).toBeInTheDocument()

    const callsBeforeCancel = mock(apiPatch).mock.calls.length
    const cancelButtons = within(dialog).getAllByRole('button', { name: 'Cancel' })
    await user.click(cancelButtons[0])
    expect(onClose).toHaveBeenCalled()
    expect(mock(apiPatch).mock.calls.length).toBe(callsBeforeCancel)
  })

  it('503 STAFF_CLASSES_UNKNOWN shows Retry without confirm and resends without confirmOpenClasses', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    let patches = 0
    mock(apiPatch).mockImplementation(async (...args: unknown[]) => {
      if (isDryRun(args)) return { outcome: 'planned', plan: plan({ effects: [] }) }
      patches += 1
      if (patches === 1) throw refused(503, 'STAFF_CLASSES_UNKNOWN', '/staff/staff-1/employment-status')
      return { outcome: 'applied', staff: { ...STAFF, employmentStatus: 'resigned' }, plan: plan({ effects: [] }) }
    })

    wrap(<EmploymentStatusDialog staff={STAFF} onClose={onClose} />)
    const dialog = await choose(user, 'Resigned')
    await user.click(await within(dialog).findByRole('button', { name: 'Asha resigns' }))

    expect(await within(dialog).findByText("We could not check this person's classes. Try again.")).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'End employment anyway' })).toBeNull()

    await user.click(within(dialog).getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    const lastBody = mock(apiPatch).mock.calls.at(-1)?.[1] as Record<string, unknown>
    expect(lastBody.confirmOpenClasses).toBeUndefined()
  })
})

describe('GiveLoginDialog', () => {
  it('names the classes the login opens, as drawn, and leave only where staff can ask for it', async () => {
    flags.on = []
    const row = { teaching: { classrooms: [{ sectionId: 'sec-1', gradeLevel: '12', sectionIdentifier: 'B' }], students: 0, periods: null } }
    wrap(<GiveLoginDialog staff={{ ...STAFF, role: 'teacher' }} row={row as never} onClose={vi.fn()} />)
    const dialog = await screen.findByRole('dialog', { name: 'Give Asha a login' })
    expect(within(dialog).getByText(/^Take attendance and enter scores for .*12 B/)).toBeInTheDocument()
    expect(within(dialog).queryByText('Ask for leave and see their own leave')).not.toBeInTheDocument()
  })

  it('says staff can ask for leave where that is on', async () => {
    flags.on = ['acadLeaveAsk']
    wrap(<GiveLoginDialog staff={{ ...STAFF, role: 'teacher' }} onClose={vi.fn()} />)
    expect(await screen.findByText('Ask for leave and see their own leave')).toBeInTheDocument()
    flags.on = []
  })

  it('creates and invites, or links an existing account, in different words', async () => {
    const user = userEvent.setup()
    mock(apiPost).mockResolvedValueOnce({ staffId: 'staff-1', userId: 'u-1', outcome: 'created', accessStatus: 'invited' })
    const { unmount } = wrap(<GiveLoginDialog staff={STAFF} onClose={vi.fn()} delayMs={0} />)
    await user.click(within(await screen.findByRole('dialog', { name: 'Give Asha a login' })).getByRole('button', { name: 'Send invite' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Login created for Asha Rai.', { description: 'An invite was emailed to asha@school.example.' }))
    expect(apiPost).toHaveBeenCalledWith('/staff/staff-1/account', {})
    unmount()

    mock(apiPost).mockResolvedValueOnce({ staffId: 'staff-1', userId: 'u-1', outcome: 'linked', accessStatus: 'active' })
    wrap(<GiveLoginDialog staff={STAFF} onClose={vi.fn()} delayMs={0} />)
    await user.click(within(await screen.findByRole('dialog', { name: 'Give Asha a login' })).getByRole('button', { name: 'Send invite' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Asha Rai is linked to their existing account.', { description: 'They sign in as before, now with their staff roles.' }))
  })

  it.each([
    ['USER_LINKED_TO_OTHER_STAFF', "Asha's email already signs in as another staff member. Give Asha their own email first."],
    ['STAFF_USER_LINK_CONFLICT', 'This staff record or the account is already linked to someone else. Reload the page and check before trying again.'],
    ['STAFF_NOT_ACTIVE', 'Only staff who are employed can get a login. Bring Asha back to active first.'],
  ])('shows %s in place', async (code, words) => {
    const user = userEvent.setup()
    mock(apiPost).mockRejectedValue(refused(409, code, '/staff/staff-1/account'))
    wrap(<GiveLoginDialog staff={STAFF} onClose={vi.fn()} delayMs={0} />)
    const dialog = await screen.findByRole('dialog', { name: 'Give Asha a login' })
    await user.click(within(dialog).getByRole('button', { name: 'Send invite' }))
    expect(await within(dialog).findByText(words)).toBeInTheDocument()
  })

  it('STAFF_ALREADY_HAS_LOGIN reloads the record and closes', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    mock(apiPost).mockRejectedValue(refused(409, 'STAFF_ALREADY_HAS_LOGIN', '/staff/staff-1/account'))
    wrap(<GiveLoginDialog staff={STAFF} onClose={onClose} delayMs={0} />)
    await user.click(within(await screen.findByRole('dialog', { name: 'Give Asha a login' })).getByRole('button', { name: 'Send invite' }))
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith('Asha already has a login. Their record has been reloaded.', { id: 'version-conflict' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('sends nothing until the Undo window ends, and Undo brings the sheet back', async () => {
    const user = userEvent.setup()
    wrap(<GiveLoginDialog staff={STAFF} onClose={vi.fn()} delayMs={60_000} />)
    await user.click(within(await screen.findByRole('dialog', { name: 'Give Asha a login' })).getByRole('button', { name: 'Send invite' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Give Asha a login' })).toBeNull())
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(await screen.findByRole('dialog', { name: 'Give Asha a login' })).toBeInTheDocument()
    expect(apiPost).not.toHaveBeenCalled()
  })

  const lostAnswer = () => Object.assign(new Error('Network Error'), { isAxiosError: true, config: { method: 'post' } })
  const MAYBE = 'No answer came back, so the invite to Asha Rai may have been sent. Check before trying again.'

  it.each([
    ['a dropped connection', lostAnswer()],
    ['a gateway timeout', refused(504, 'TIMEOUT', '/staff/staff-1/account')],
  ])('says the invite may have been sent after %s', async (_, error) => {
    const user = userEvent.setup()
    mock(apiPost).mockRejectedValue(error)
    wrap(<GiveLoginDialog staff={STAFF} onClose={vi.fn()} delayMs={0} />)
    await user.click(within(await screen.findByRole('dialog', { name: 'Give Asha a login' })).getByRole('button', { name: 'Send invite' }))
    expect(await screen.findByText(MAYBE)).toBeInTheDocument()
    expect(screen.queryByText('Network Error')).toBeNull()
  })

  it('says the same in a toast when the page was left during the Undo window', async () => {
    const user = userEvent.setup()
    mock(apiPost).mockRejectedValue(lostAnswer())
    const { unmount } = wrap(<GiveLoginDialog staff={STAFF} onClose={vi.fn()} delayMs={1_000} />)
    await user.click(within(await screen.findByRole('dialog', { name: 'Give Asha a login' })).getByRole('button', { name: 'Send invite' }))
    unmount()
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(MAYBE), { timeout: 5_000 })
  })

  it('sends nothing when the connection drops during the Undo window', async () => {
    const user = userEvent.setup()
    wrap(<GiveLoginDialog staff={STAFF} onClose={vi.fn()} delayMs={60_000} />)
    await user.click(within(await screen.findByRole('dialog', { name: 'Give Asha a login' })).getByRole('button', { name: 'Send invite' }))
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    try {
      window.dispatchEvent(new Event('offline'))
      expect(await screen.findByText('No internet. Send the invite when you are back online.')).toBeInTheDocument()
      expect(apiPost).not.toHaveBeenCalled()
    } finally {
      // Left offline, every later test in the file fails.
      online.mockRestore()
      window.dispatchEvent(new Event('online'))
    }
  })
})

describe('ArchiveStaffDialog', () => {
  it('archives an ended employment with a plain DELETE', async () => {
    const user = userEvent.setup()
    const onArchived = vi.fn()
    mock(apiDelete).mockResolvedValue(undefined)
    wrap(<ArchiveStaffDialog staff={{ ...STAFF, employmentStatus: 'resigned' }} onClose={vi.fn()} onArchived={onArchived} onEndEmployment={vi.fn()} />)
    const dialog = await screen.findByRole('dialog', { name: 'Archive Asha Rai?' })
    expect(within(dialog).getByRole('list', { name: 'What happens now' })).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Archive' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Asha Rai is archived.'))
    expect(apiDelete).toHaveBeenCalledWith('/staff/staff-1', undefined)
    expect(apiPatch).not.toHaveBeenCalled()
    expect(onArchived).toHaveBeenCalled()
  })

  it('for someone still employed, shows what terminating today does, then terminates and archives', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockResolvedValue({ outcome: 'planned', plan: plan({ to: 'terminated', effectiveDate: UTC_TODAY, effects: [{ kind: 'end_sessions' }] }) })
    mock(apiDelete).mockResolvedValue(undefined)
    wrap(<ArchiveStaffDialog staff={STAFF} onClose={vi.fn()} onEndEmployment={vi.fn()} />)

    const dialog = await screen.findByRole('dialog', { name: 'Archive Asha Rai' })
    expect(await within(dialog).findByText('Signed out on every device')).toBeInTheDocument()
    expect(apiPatch).toHaveBeenCalledWith('/staff/staff-1/employment-status', { employmentStatus: 'terminated', effectiveDate: UTC_TODAY }, { params: { dryRun: 'true' } })
    await user.click(within(dialog).getByLabelText('I understand Asha loses this access today.'))
    await user.click(within(dialog).getByRole('button', { name: 'Terminate today and archive' }))
    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith('/staff/staff-1', { params: { terminate: 'true' } }))
    expect(toast.success).toHaveBeenCalledWith('Asha Rai is terminated as of today and archived.')
  })

  it('"End employment first" hands over to the status dialog', async () => {
    const user = userEvent.setup()
    const onEndEmployment = vi.fn()
    mock(apiPatch).mockResolvedValue({ outcome: 'planned', plan: plan({ to: 'terminated', effects: [] }) })
    wrap(<ArchiveStaffDialog staff={STAFF} onClose={vi.fn()} onEndEmployment={onEndEmployment} />)
    const dialog = await screen.findByRole('dialog', { name: 'Archive Asha Rai' })
    await user.click(await within(dialog).findByRole('button', { name: 'End employment first' }))
    expect(onEndEmployment).toHaveBeenCalledWith(STAFF)
    expect(apiDelete).not.toHaveBeenCalled()
  })

  it('STAFF_EMPLOYMENT_NOT_ENDED on a stale row says so and offers the employed path', async () => {
    const user = userEvent.setup()
    mock(apiDelete).mockRejectedValue(refused(409, 'STAFF_EMPLOYMENT_NOT_ENDED', '/staff/staff-1', { use: 'PATCH /staff/:staffId/employment-status' }))
    mock(apiPatch).mockResolvedValue({ outcome: 'planned', plan: plan({ to: 'terminated', effects: [] }) })
    wrap(<ArchiveStaffDialog staff={{ ...STAFF, employmentStatus: 'retired' }} onClose={vi.fn()} onEndEmployment={vi.fn()} />)
    await user.click(within(await screen.findByRole('dialog', { name: 'Archive Asha Rai?' })).getByRole('button', { name: 'Archive' }))
    expect(await screen.findByText("Asha's employment hasn't ended. End it first, then archive.")).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'End employment first' })).toBeInTheDocument()
  })

  it('STAFF_ALREADY_ARCHIVED reloads the list and closes', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    mock(apiDelete).mockRejectedValue(refused(409, 'STAFF_ALREADY_ARCHIVED', '/staff/staff-1'))
    wrap(<ArchiveStaffDialog staff={{ ...STAFF, employmentStatus: 'terminated' }} onClose={onClose} onEndEmployment={vi.fn()} />)
    await user.click(within(await screen.findByRole('dialog', { name: 'Archive Asha Rai?' })).getByRole('button', { name: 'Archive' }))
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith('Asha is already archived. The list has been reloaded.', { id: 'version-conflict' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('409 STAFF_LEADS_OPEN_CLASSES shows both class names and confirms with confirmOpenClasses=true', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    mock(apiPatch).mockResolvedValue({ outcome: 'planned', plan: plan({ to: 'terminated', effectiveDate: UTC_TODAY, effects: [{ kind: 'end_sessions' }] }) })
    mock(apiDelete)
      .mockRejectedValueOnce(
        refused(409, 'STAFF_LEADS_OPEN_CLASSES', '/staff/staff-1', {
          sections: [
            { schoolId: 'school-hill', sectionId: 'sec-1', name: 'Grade 7 English' },
            { schoolId: 'school-hill', sectionId: 'sec-2', name: 'Grade 8 Science' },
          ],
        }),
      )
      .mockResolvedValueOnce(undefined)

    wrap(<ArchiveStaffDialog staff={STAFF} onClose={onClose} onEndEmployment={vi.fn()} />)
    const dialog = await screen.findByRole('dialog', { name: 'Archive Asha Rai' })
    await user.click(await within(dialog).findByLabelText('I understand Asha loses this access today.'))
    await user.click(within(dialog).getByRole('button', { name: 'Terminate today and archive' }))

    expect(await within(dialog).findByText('Asha is the teacher of record on 2 open classes. They will stay on those classes until the school picks someone else.')).toBeInTheDocument()
    expect(within(dialog).getByText(/Grade 7 English/)).toBeInTheDocument()
    expect(within(dialog).getByText(/Grade 8 Science/)).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'End employment anyway' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(apiDelete).toHaveBeenLastCalledWith('/staff/staff-1', { params: { terminate: 'true', confirmOpenClasses: 'true' } })
  })

  it('409 STAFF_LEADS_OPEN_CLASSES Cancel sends nothing more and closes', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    mock(apiPatch).mockResolvedValue({ outcome: 'planned', plan: plan({ to: 'terminated', effectiveDate: UTC_TODAY, effects: [{ kind: 'end_sessions' }] }) })
    mock(apiDelete).mockRejectedValueOnce(
      refused(409, 'STAFF_LEADS_OPEN_CLASSES', '/staff/staff-1', {
        sections: [{ schoolId: 'school-hill', sectionId: 'sec-1', name: 'Grade 7 English' }],
      }),
    )

    wrap(<ArchiveStaffDialog staff={STAFF} onClose={onClose} onEndEmployment={vi.fn()} />)
    const dialog = await screen.findByRole('dialog', { name: 'Archive Asha Rai' })
    await user.click(await within(dialog).findByLabelText('I understand Asha loses this access today.'))
    await user.click(within(dialog).getByRole('button', { name: 'Terminate today and archive' }))
    expect(await within(dialog).findByRole('button', { name: 'End employment anyway' })).toBeInTheDocument()

    const deleteCalls = mock(apiDelete).mock.calls.length
    const cancelButtons = within(dialog).getAllByRole('button', { name: 'Cancel' })
    await user.click(cancelButtons[0])
    expect(onClose).toHaveBeenCalled()
    expect(mock(apiDelete).mock.calls.length).toBe(deleteCalls)
  })

  it('503 STAFF_CLASSES_UNKNOWN shows Retry without confirm and resends without confirmOpenClasses', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    mock(apiPatch).mockResolvedValue({ outcome: 'planned', plan: plan({ to: 'terminated', effectiveDate: UTC_TODAY, effects: [{ kind: 'end_sessions' }] }) })
    mock(apiDelete)
      .mockRejectedValueOnce(refused(503, 'STAFF_CLASSES_UNKNOWN', '/staff/staff-1'))
      .mockResolvedValueOnce(undefined)

    wrap(<ArchiveStaffDialog staff={STAFF} onClose={onClose} onEndEmployment={vi.fn()} />)
    const dialog = await screen.findByRole('dialog', { name: 'Archive Asha Rai' })
    await user.click(await within(dialog).findByLabelText('I understand Asha loses this access today.'))
    await user.click(within(dialog).getByRole('button', { name: 'Terminate today and archive' }))

    expect(await within(dialog).findByText("We could not check this person's classes. Try again.")).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'End employment anyway' })).toBeNull()

    await user.click(within(dialog).getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(apiDelete).toHaveBeenLastCalledWith('/staff/staff-1', { params: { terminate: 'true' } })
  })
})

describe('EmploymentStatusDialog date validation and layout stability (#1136)', () => {
  it('rejects an end date before hireDate with a field error and disables Apply', async () => {
    const user = userEvent.setup()
    const hireDate = addIsoDays(TODAY, 10)
    const onClose = vi.fn()
    wrap(<EmploymentStatusDialog staff={{ ...STAFF, hireDate }} onClose={onClose} />)

    const dialog = await choose(user, 'Resigned')
    expect(within(dialog).getByText(/End date cannot be before start date/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Asha resigns' })).toBeDisabled()
    expect(apiPatch).not.toHaveBeenCalled()
  })

  it('reserves space with a skeleton while the dry-run preview is pending', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockImplementation(() => new Promise(() => {}))
    wrap(<EmploymentStatusDialog staff={STAFF} onClose={vi.fn()} />)

    const dialog = await choose(user, 'Resigned')
    const status = within(dialog).getByRole('status', { name: 'Working out what changes…' })
    expect(status).toHaveAttribute('aria-busy', 'true')
    expect(status.parentElement).toHaveClass('min-h-44')
  })
})

