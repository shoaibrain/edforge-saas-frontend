/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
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

const wrap = (canPromote = true, years = [OLD, FROM, NEXT]) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <YearEndFlow schoolId={SCHOOL} year={FROM} years={years} calendarSystem="gregorian" canPromote={canPromote} canClose onClose={vi.fn()} />
    </QueryClientProvider>,
  )

async function chooseNextYear() {
  await userEvent.click(await screen.findByRole('button', { name: /Students move up into/ }))
  await userEvent.click(screen.getByRole('option', { name: '2084' }))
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
    await userEvent.click(screen.getByRole('button', { name: 'Decision for Bikash Thapa' }))
    await userEvent.click(screen.getByRole('option', { name: 'Move up to Grade 6' }))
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
    await userEvent.click(screen.getByRole('button', { name: 'Decision for Dipa Gurung' }))
    expect(screen.queryByRole('option', { name: /Move up/ })).not.toBeInTheDocument()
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
