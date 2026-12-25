/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { CloseStep } from '../CloseStep'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const FROM = { id: 'aaaaaaaa-0000-0000-0000-000000000001', name: '2083', status: 'active', endDate: '2026-03-31' }
const NEXT = { id: 'aaaaaaaa-0000-0000-0000-000000000002', name: '2084', status: 'planning' }

vi.mock('@edforge/i18n', async () => {
  const en = (await import('../../../../../../packages/i18n/src/locales/en/settings-pages.json')).default as Record<string, unknown>
  const resolve = (key: string): unknown => key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), en)
  const t = (key: string, p?: Record<string, unknown>) => {
    const plural = typeof p?.count === 'number' && p.count !== 1 ? resolve(`${key}_other`) : undefined
    const v = plural ?? resolve(key)
    if (typeof v !== 'string') return key
    return p ? v.replace(/\{\{(\w+)\}\}/g, (_, k) => String(p[k] ?? '')) : v
  }
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }) }
})

const apiPost = vi.fn()
vi.mock('@/lib/api', () => ({ apiGet: vi.fn(), apiPost: (...a: unknown[]) => apiPost(...a) }))
const setCurrent = vi.fn()
vi.mock('@/services/tenant.service', () => ({ tenantService: { setCurrentAcademicYear: (...a: unknown[]) => setCurrent(...a) } }))

const envelope = (status: number, message: string) =>
  Object.assign(new Error(message), { response: { status, data: { statusCode: status, errorCode: 'ERR', message } } })

const wrap = (canClose = true, { year = FROM, unpromoted = [] as string[] | null } = {}) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CloseStep schoolId={SCHOOL} year={year} years={[year, NEXT]} calendarSystem="gregorian" canClose={canClose} nextYearId={NEXT.id} unpromotedGrades={unpromoted} />
    </QueryClientProvider>,
  )

async function closeYear() {
  const apply = screen.getByRole('button', { name: 'Close 2083' })
  expect(apply).toBeDisabled()
  await userEvent.click(screen.getByRole('checkbox', { name: "I understand this can't be undone." }))
  await userEvent.click(apply)
}

beforeEach(() => {
  apiPost.mockReset()
  setCurrent.mockReset()
})

describe('CloseStep', () => {
  it('closes the year on its last day after the confirm, and shows the counts', async () => {
    apiPost.mockResolvedValue({ closed: 40, alreadyClosed: 3, errors: 0 })
    wrap()
    expect(screen.getByText(/Every student still enrolled in 2083 finishes the year on/)).toBeInTheDocument()
    await closeYear()
    await waitFor(() => expect(apiPost).toHaveBeenCalledWith(`/academics/schools/${SCHOOL}/years/${FROM.id}/enrollments/close-year`, { lastDayOfSchool: '2026-03-31' }))
    expect(await screen.findByText('40')).toBeInTheDocument()
    expect(screen.getByText('Already closed')).toBeInTheDocument()
    expect(screen.getByText(/2083 is closed as of/)).toBeInTheDocument()
  })

  it('offers to run the close again when some enrollments failed', async () => {
    apiPost.mockResolvedValueOnce({ closed: 38, alreadyClosed: 3, errors: 2 }).mockResolvedValueOnce({ closed: 2, alreadyClosed: 41, errors: 0 })
    wrap()
    await closeYear()
    expect(await screen.findByText("2 enrollments couldn't be closed. Run the close again; it skips the ones already closed.")).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Close again' }))
    await waitFor(() => expect(apiPost).toHaveBeenCalledTimes(2))
    expect(await screen.findByText(/2083 is closed as of/)).toBeInTheDocument()
  })

  it('then makes the year students moved into current', async () => {
    apiPost.mockResolvedValue({ closed: 1, alreadyClosed: 0, errors: 0 })
    setCurrent.mockResolvedValue({})
    wrap()
    await closeYear()
    await userEvent.click(await screen.findByRole('button', { name: 'Make 2084 current' }))
    await waitFor(() => expect(setCurrent).toHaveBeenCalledWith(SCHOOL, NEXT.id))
    expect(await screen.findByText('2084 is now the current year.')).toBeInTheDocument()
  })

  it('shows the server refusal in place', async () => {
    apiPost.mockRejectedValue(envelope(400, "Academic year must be in 'active' or 'completed' status to close. Current: planning"))
    wrap()
    await closeYear()
    expect(await screen.findByText(/must be in 'active' or 'completed' status/)).toBeInTheDocument()
  })

  it("defaults the last day to the year's end even when that is still ahead", async () => {
    apiPost.mockResolvedValue({ closed: 1, alreadyClosed: 0, errors: 0 })
    wrap(true, { year: { ...FROM, endDate: '2099-03-31' } })
    expect(screen.queryByText(/Students finish the year early/)).not.toBeInTheDocument()
    await closeYear()
    await waitFor(() => expect(apiPost).toHaveBeenCalledWith(expect.any(String), { lastDayOfSchool: '2099-03-31' }))
  })

  it("warns when the chosen last day is before the year's end", () => {
    const { container } = wrap()
    fireEvent.change(container.querySelector('input[type="date"]')!, { target: { value: '2026-02-15' } })
    expect(screen.getByText(/is before 2083 ends on .*Students finish the year early\./)).toBeInTheDocument()
  })

  it('lists the grades not promoted yet and asks for an extra confirm before closing', async () => {
    apiPost.mockResolvedValue({ closed: 1, alreadyClosed: 0, errors: 0 })
    wrap(true, { unpromoted: ['Grade 5', 'Grade 6'] })
    expect(screen.getByText('2 grades not promoted yet')).toBeInTheDocument()
    expect(screen.getByText(/^Grade 5, Grade 6\. A closed enrollment can't be promoted/)).toBeInTheDocument()
    expect(screen.queryByText('Every grade is promoted.')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox', { name: "I understand this can't be undone." }))
    const apply = screen.getByRole('button', { name: 'Close 2083' })
    expect(apply).toBeDisabled()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Close anyway. These students get no promotion decision.' }))
    expect(apply).toBeEnabled()
    await userEvent.click(apply)
    await waitFor(() => expect(apiPost).toHaveBeenCalledTimes(1))
  })

  it('says every grade is promoted when none is left', () => {
    wrap()
    expect(screen.getByText('Every grade is promoted.')).toBeInTheDocument()
    expect(screen.queryByText(/not promoted yet/)).not.toBeInTheDocument()
  })

  it('tells a role without enrollment edits that it cannot close', () => {
    wrap(false)
    expect(screen.getByText("Your role can't close enrollments.")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Close 2083' })).not.toBeInTheDocument()
  })
})
