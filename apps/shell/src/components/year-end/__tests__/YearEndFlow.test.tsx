/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { YearEndFlow } from '../YearEndFlow'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const FROM = { id: 'aaaaaaaa-0000-0000-0000-000000000001', name: '2083', status: 'active' }
const NEXT = { id: 'aaaaaaaa-0000-0000-0000-000000000002', name: '2084', status: 'planning' }
const OLD = { id: 'aaaaaaaa-0000-0000-0000-000000000000', name: '2082', status: 'completed' }

vi.mock('@edforge/i18n', async () => {
  const en = (await import('../../../../../../packages/i18n/src/locales/en/settings.json')).default as Record<string, unknown>
  const resolve = (key: string): unknown => key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), en)
  const t = (key: string, p?: Record<string, unknown>) => {
    const plural = typeof p?.count === 'number' && p.count !== 1 ? resolve(`${key}_other`) : undefined
    const v = plural ?? resolve(key)
    if (typeof v !== 'string') return (p?.defaultValue as string) ?? key
    return p ? v.replace(/\{\{(\w+)\}\}/g, (_, k) => String(p[k] ?? '')) : v
  }
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }) }
})

const apiGet = vi.fn()
const apiPost = vi.fn()
vi.mock('@/lib/api', () => ({ apiGet: (...a: unknown[]) => apiGet(...a), apiPost: (...a: unknown[]) => apiPost(...a) }))

const envelope = (status: number, message: string) =>
  Object.assign(new Error(message), { response: { status, data: { statusCode: status, errorCode: 'ERR', message } } })

const result = (id: string, name: string, over: Record<string, unknown> = {}) => ({
  enrollmentId: id,
  studentId: `s-${id}`,
  studentName: name,
  eligible: true,
  suggestedDecision: 'promoted',
  retainedReasons: [],
  details: { overallPassedSubjects: 6, overallFailedSubjects: 0, failedSubjectIds: [], attendancePct: 92, passingThresholdPct: 35, minAttendancePct: 80 },
  ...over,
})

const evaluation = (grade: string, results: unknown[], extra: Record<string, unknown> = {}) => ({
  fromAyId: FROM.id, targetAyId: NEXT.id, gradeLevel: grade, schoolId: SCHOOL, evaluatedCount: results.length, results, ...extra,
})

const EVAL_5 = evaluation('5', [
  result('e1', 'Asha Rai'),
  result('e2', 'Bikash Thapa', {
    eligible: false,
    suggestedDecision: 'retained',
    retainedReasons: ['subject_failure', 'attendance_failure'],
    details: { overallPassedSubjects: 4, overallFailedSubjects: 2, failedSubjectIds: ['a', 'b'], attendancePct: 61, passingThresholdPct: 35, minAttendancePct: 80 },
  }),
], { endedEnrollments: [{ enrollmentId: 'e9', studentId: 's9', studentName: 'Chandra KC', status: 'transferred', reason: 'the enrollment has already ended (transferred)' }] })

function routePost(url: string) {
  if (url.includes('/promote-from?') && url.includes('gradeLevel=5')) return Promise.resolve(EVAL_5)
  if (url.includes('/promote-from?') && url.includes('gradeLevel=6')) return Promise.resolve(evaluation('6', [result('e7', 'Dipa Gurung')]))
  return Promise.reject(new Error(`unexpected ${url}`))
}

const wrap = (canPromote = true, years: { id: string; name: string; status: string; startDate?: string; endDate?: string }[] = [OLD, FROM, NEXT], from: typeof years[number] = FROM) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <YearEndFlow schoolId={SCHOOL} year={from} years={years} calendarSystem="gregorian" canPromote={canPromote} canClose onClose={vi.fn()} />
    </QueryClientProvider>,
  )

async function chooseNextYear() {
  await userEvent.selectOptions(await screen.findByRole('combobox', { name: /Students move up into/ }), '2084')
}

beforeEach(() => {
  apiGet.mockReset()
  apiPost.mockReset()
  apiGet.mockResolvedValue({ enabledGradeLevels: ['6', '5'] })
  apiPost.mockImplementation(routePost)
})

describe('YearEndFlow — promote students', () => {
  it('asks for next year first when there is none to move into', async () => {
    wrap(true, [OLD, FROM])
    expect(await screen.findByText('Create next year first in Years, then come back to promote students into it.')).toBeInTheDocument()
  })

  it('evaluates a grade into the chosen year and shows each suggestion with its reasons', async () => {
    wrap()
    await chooseNextYear()
    expect(await screen.findByText('Asha Rai')).toBeInTheDocument()
    expect(apiPost).toHaveBeenCalledWith(`/academics/schools/${SCHOOL}/academic-years/${FROM.id}/promote-from?targetAyId=${NEXT.id}&gradeLevel=5`, {})
    expect(screen.getByText('Passed every subject · attendance 92%')).toBeInTheDocument()
    expect(screen.getByText('Below 35% in 2 subjects')).toBeInTheDocument()
    expect(screen.getByText('Attendance 61%, needs 80%')).toBeInTheDocument()
    expect(screen.getByText('Chandra KC · transferred')).toBeInTheDocument()
    expect(screen.getByText('1 moves up to Grade 6 in 2084')).toBeInTheDocument()
    expect(screen.getByText(/1 repeats Grade 5/)).toBeInTheDocument()
  })

  it('commits the decisions as staff left them, after the confirm', async () => {
    apiPost.mockImplementation((url: string, body: unknown) =>
      url.endsWith('/commit') ? Promise.resolve({ fromAyId: FROM.id, targetAyId: NEXT.id, schoolId: SCHOOL, committedCount: 2, chunksTotal: 1, chunksSucceeded: 1, body }) : routePost(url),
    )
    wrap()
    await chooseNextYear()
    await screen.findByText('Bikash Thapa')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Decision for Bikash Thapa' }), 'Move up to Grade 6')
    expect(screen.getByText('Changed from the suggestion')).toBeInTheDocument()
    const apply = screen.getByRole('button', { name: 'Apply for Grade 5' })
    expect(apply).toBeDisabled()
    await userEvent.click(screen.getByRole('checkbox', { name: "I've checked every decision." }))
    await userEvent.click(apply)
    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith(`/academics/schools/${SCHOOL}/academic-years/${FROM.id}/promote-from/${NEXT.id}/commit`, {
        decisions: [
          { enrollmentId: 'e1', decision: 'promoted', targetGradeLevel: '6' },
          { enrollmentId: 'e2', decision: 'promoted', targetGradeLevel: '6' },
        ],
      }),
    )
    expect(await screen.findByText('2 decisions saved for Grade 5.')).toBeInTheDocument()
  })

  it('lists refused decisions and sends again only the ones a retry can fix', async () => {
    let commits = 0
    apiPost.mockImplementation((url: string) => {
      if (!url.endsWith('/commit')) return routePost(url)
      commits += 1
      return Promise.resolve(
        commits === 1
          ? { fromAyId: FROM.id, targetAyId: NEXT.id, schoolId: SCHOOL, committedCount: 0, chunksTotal: 1, chunksSucceeded: 0, failures: [
              { enrollmentId: 'e1', reason: 'chunk transaction canceled; retry' },
              { enrollmentId: 'e2', reason: 'the student already has an enrollment in the target year; retrying will not help' },
            ] }
          : { fromAyId: FROM.id, targetAyId: NEXT.id, schoolId: SCHOOL, committedCount: 1, chunksTotal: 1, chunksSucceeded: 1 },
      )
    })
    wrap()
    await chooseNextYear()
    await screen.findByText('Asha Rai')
    await userEvent.click(screen.getByRole('checkbox', { name: "I've checked every decision." }))
    await userEvent.click(screen.getByRole('button', { name: 'Apply for Grade 5' }))
    expect(await screen.findByText('2 students not saved')).toBeInTheDocument()
    expect(screen.getByText('Not saved this time. Try again.')).toBeInTheDocument()
    expect(screen.getByText('Already enrolled in the next year.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try 1 again' }))
    await waitFor(() => expect(apiPost).toHaveBeenLastCalledWith(expect.stringMatching(/\/commit$/), { decisions: [{ enrollmentId: 'e1', decision: 'promoted', targetGradeLevel: '6' }] }))
    expect(await screen.findByText('1 student not saved')).toBeInTheDocument()
    expect(screen.getByText('Already enrolled in the next year.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /again/ })).not.toBeInTheDocument()
  })

  it('starts the top grade on Graduate, with no grade to move up to', async () => {
    wrap()
    await chooseNextYear()
    await userEvent.click(await screen.findByRole('button', { name: 'Grade 6' }))
    expect(await screen.findByText('Dipa Gurung')).toBeInTheDocument()
    expect(screen.getByText('1 graduates and leaves the school today')).toBeInTheDocument()
    const decision = screen.getByRole('combobox', { name: 'Decision for Dipa Gurung' })
    expect(within(decision).getByRole('option', { name: /Graduate/ })).toBeInTheDocument()
    expect(within(decision).queryByRole('option', { name: /Move up/ })).not.toBeInTheDocument()
  })

  it('shows suggestions but no apply for a role that cannot commit', async () => {
    wrap(false)
    await chooseNextYear()
    await screen.findByText('Asha Rai')
    expect(screen.queryByRole('button', { name: 'Apply for Grade 5' })).not.toBeInTheDocument()
    expect(screen.getByText("Your role can see the suggestions but can't apply them.")).toBeInTheDocument()
  })

  it('says so when the evaluation is refused for the role', async () => {
    apiPost.mockRejectedValue(envelope(403, 'Forbidden'))
    wrap()
    await chooseNextYear()
    expect(await screen.findByText("Your role can't do this.")).toBeInTheDocument()
  })
})

const noResult = (id: string, name: string, attendancePct: number | null = null) =>
  result(id, name, {
    eligible: false,
    suggestedDecision: 'retained',
    retainedReasons: ['no_terminal_card'],
    details: { overallPassedSubjects: 0, overallFailedSubjects: 0, failedSubjectIds: [], attendancePct, passingThresholdPct: 35, minAttendancePct: 80 },
  })

describe('YearEndFlow — target year', () => {
  const DATED_FROM = { ...FROM, startDate: '2026-04-14', endDate: '2027-04-13' }
  const LATER = { id: 'y-later', name: '2085', status: 'planning', startDate: '2028-04-13', endDate: '2029-04-13' }
  const SOONER = { id: 'y-sooner', name: '2084', status: 'planning', startDate: '2027-04-14', endDate: '2028-04-12' }
  const OVERLAP = { id: 'y-overlap', name: 'Overlap', status: 'planning', startDate: '2026-09-01', endDate: '2027-08-31' }

  it('lists only years starting after this one ends, by start date, with their dates', async () => {
    wrap(true, [LATER, DATED_FROM, OVERLAP, SOONER], DATED_FROM)
    const target = await screen.findByRole('combobox', { name: /Students move up into/ })
    // The first option is the placeholder.
    const names = within(target).getAllByRole('option').slice(1).map((o) => o.textContent)
    expect(names).toHaveLength(2)
    expect(names[0]).toMatch(/^2084 · .*2027/)
    expect(names[1]).toMatch(/^2085 · .*2028/)
    expect(screen.queryByText(/No year starts after/)).not.toBeInTheDocument()
  })

  it('falls back to years that overlap, with a note, when none starts after the end', async () => {
    wrap(true, [DATED_FROM, OVERLAP], DATED_FROM)
    expect(await screen.findByText('No year starts after 2083 ends, so years that overlap it are listed. Check the dates before choosing.')).toBeInTheDocument()
    const target = screen.getByRole('combobox', { name: /Students move up into/ })
    expect(within(target).getByRole('option', { name: /^Overlap · / })).toBeInTheDocument()
  })
})

describe('YearEndFlow — students with no results', () => {
  beforeEach(() => {
    apiPost.mockImplementation((url: string) => {
      if (url.endsWith('/commit')) return Promise.resolve({ fromAyId: FROM.id, targetAyId: NEXT.id, schoolId: SCHOOL, committedCount: 3, chunksTotal: 1, chunksSucceeded: 1 })
      if (url.includes('gradeLevel=5')) return Promise.resolve(evaluation('5', [noResult('n1', 'Gita Rai'), noResult('n2', 'Hari KC', 74), result('e1', 'Asha Rai')]))
      return routePost(url)
    })
  })

  it('says there are no results or attendance instead of 0%, and picks no decision for them', async () => {
    wrap()
    await chooseNextYear()
    expect(await screen.findByText('2 students in Grade 5 have no results yet')).toBeInTheDocument()
    expect(screen.getAllByText('No results yet')).toHaveLength(2)
    expect(screen.getByText('No attendance recorded')).toBeInTheDocument()
    expect(screen.getByText('Attendance 74%')).toBeInTheDocument()
    expect(screen.queryByText(/0%/)).not.toBeInTheDocument()
    expect(screen.queryByText(/repeats Grade 5/)).not.toBeInTheDocument()
    expect(screen.getByText('2 students still need a decision')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox', { name: "I've checked every decision." }))
    expect(screen.getByRole('button', { name: 'Apply for Grade 5' })).toBeDisabled()
  })

  it('applies once every student without results has an explicit decision', async () => {
    wrap()
    await chooseNextYear()
    await userEvent.click(await screen.findByRole('button', { name: 'All without results: Repeat Grade 5' }))
    expect(screen.getByText(/2 repeat Grade 5/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox', { name: "I've checked every decision." }))
    await userEvent.click(screen.getByRole('button', { name: 'Apply for Grade 5' }))
    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith(expect.stringMatching(/\/commit$/), {
        decisions: [
          { enrollmentId: 'n1', decision: 'retained' },
          { enrollmentId: 'n2', decision: 'retained' },
          { enrollmentId: 'e1', decision: 'promoted', targetGradeLevel: '6' },
        ],
      }),
    )
  })
})

describe('YearEndFlow — close step', () => {
  it('lists the grades not promoted in this session, and drops a grade once its decisions are saved', async () => {
    apiPost.mockImplementation((url: string) =>
      url.endsWith('/commit') ? Promise.resolve({ fromAyId: FROM.id, targetAyId: NEXT.id, schoolId: SCHOOL, committedCount: 2, chunksTotal: 1, chunksSucceeded: 1 }) : routePost(url),
    )
    wrap()
    await userEvent.click(await screen.findByRole('tab', { name: '2. Close the year' }))
    expect(await screen.findByText('2 grades not promoted yet')).toBeInTheDocument()
    expect(screen.getByText(/^Grade 5, Grade 6\./)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('tab', { name: '1. Promote students' }))
    await chooseNextYear()
    await screen.findByText('Asha Rai')
    await userEvent.click(screen.getByRole('checkbox', { name: "I've checked every decision." }))
    await userEvent.click(screen.getByRole('button', { name: 'Apply for Grade 5' }))
    await screen.findByText('2 decisions saved for Grade 5.')

    await userEvent.click(screen.getByRole('tab', { name: '2. Close the year' }))
    expect(await screen.findByText('1 grade not promoted yet')).toBeInTheDocument()
    expect(screen.getByText(/^Grade 6\./)).toBeInTheDocument()
  })
})
