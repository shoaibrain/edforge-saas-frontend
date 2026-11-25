/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, type AxiosResponse } from 'axios'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { RollNumbersWorkspace } from '../RollNumbersWorkspace'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const apiGet = vi.fn()
const apiPut = vi.fn()
const toastSuccess = vi.fn()

vi.mock('../../../../lib/api', () => ({
  api: {},
  apiGet: (...a: unknown[]) => apiGet(...a),
  apiPost: vi.fn(),
  apiPut: (...a: unknown[]) => apiPut(...a),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}))
vi.mock('sonner', () => ({ toast: { success: (...a: unknown[]) => toastSuccess(...a), error: vi.fn(), info: vi.fn() } }))

const envelope = (status: number, data: Record<string, unknown>) =>
  new AxiosError('Refused', 'ERR_BAD_REQUEST', undefined, undefined, { status, data: { statusCode: status, timestamp: '2026-11-24T00:00:00Z', ...data } } as AxiosResponse)

const student = (studentId: string, studentName: string, rollNumber?: string) => ({
  studentId,
  studentName,
  studentNumber: `S-${studentId}`,
  currentGradeLevel: '5',
  sectionId: 'sec-1',
  enrolledAt: '2026-05-12',
  ...(rollNumber && { rollNumber }),
})

const section = { sectionId: 'sec-1', schoolId: SCHOOL, courseName: 'Science', sectionNumber: '5 A', maxEnrollment: 200 } as SectionResponseDto

function roster(students: ReturnType<typeof student>[]) {
  apiGet.mockResolvedValue({ sectionId: 'sec-1', students, totalCount: students.length })
}

function open() {
  const onDone = vi.fn()
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <RollNumbersWorkspace section={section} schoolId={SCHOOL} onDone={onDone} />
    </QueryClientProvider>,
  )
  return { onDone }
}

const box = (name: string) => screen.getByRole('textbox', { name: `Roll number for ${name}` })
const save = () => screen.getByRole('button', { name: 'Save roll numbers' })

beforeEach(() => {
  vi.clearAllMocks()
  apiPut.mockImplementation((_url: string, body: { items: Array<{ studentId: string; rollNumber: string | null }> }) =>
    Promise.resolve({ sectionId: 'sec-1', updated: body.items.length, items: body.items }),
  )
})

describe('RollNumbersWorkspace', () => {
  it('lists the roster in roll order and saves only what changed', async () => {
    roster([student('a', 'Mina'), student('b', 'Asha', '2'), student('c', 'Bina', '1')])
    const { onDone } = open()
    const list = await screen.findByRole('list', { name: 'Roll numbers' })
    expect(apiGet).toHaveBeenCalledWith('/academics/sections/sec-1/students', { schoolId: SCHOOL })
    expect(within(list).getAllByRole('textbox').map((i) => [i.getAttribute('aria-label'), (i as HTMLInputElement).value])).toEqual([
      ['Roll number for Bina', '1'],
      ['Roll number for Asha', '2'],
      ['Roll number for Mina', ''],
    ])
    expect(save()).toBeDisabled()
    expect(screen.getByText('No changes')).toBeInTheDocument()

    await userEvent.type(box('Mina'), ' 3 ')
    await userEvent.clear(box('Asha'))
    expect(screen.getByText('2 changes not saved')).toBeInTheDocument()
    await userEvent.click(save())

    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(apiPut).toHaveBeenCalledTimes(1)
    expect(apiPut).toHaveBeenCalledWith(`/academics/sections/sec-1/roll-numbers?schoolId=${SCHOOL}`, {
      items: [
        { studentId: 'b', rollNumber: null },
        { studentId: 'a', rollNumber: '3' },
      ],
    })
    expect(toastSuccess).toHaveBeenCalledWith('Roll numbers saved')
  })

  it('numbers by name, and a number given twice holds the save', async () => {
    roster([student('a', 'Mina', '7'), student('b', 'Asha'), student('c', 'Bina')])
    open()
    await screen.findByRole('list', { name: 'Roll numbers' })
    await userEvent.click(screen.getByRole('button', { name: 'Number by name' }))
    expect([box('Asha'), box('Bina'), box('Mina')].map((i) => (i as HTMLInputElement).value)).toEqual(['1', '2', '3'])
    expect(screen.getByText('3 changes not saved')).toBeInTheDocument()

    await userEvent.clear(box('Mina'))
    await userEvent.type(box('Mina'), '1')
    expect(box('Mina')).toHaveAttribute('aria-invalid', 'true')
    expect(box('Mina')).toHaveAccessibleDescription('Also given to Asha')
    expect(box('Asha')).toHaveAccessibleDescription('Also given to Mina')
    expect(screen.getByText('1 number is given to more than one student')).toBeInTheDocument()
    expect(save()).toBeDisabled()
  })

  it('saves more than 98 students in requests of at most 98', async () => {
    roster(Array.from({ length: 120 }, (_, i) => student(`s${String(i).padStart(3, '0')}`, `Student ${String(i).padStart(3, '0')}`)))
    const { onDone } = open()
    await screen.findByRole('list', { name: 'Roll numbers' })
    await userEvent.click(screen.getByRole('button', { name: 'Number by name' }))
    await userEvent.click(save())
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(apiPut).toHaveBeenCalledTimes(2)
    const sizes = apiPut.mock.calls.map(([url, body]) => [url, body.items.length])
    expect(sizes).toEqual([
      [`/academics/sections/sec-1/roll-numbers?schoolId=${SCHOOL}`, 98],
      [`/academics/sections/sec-1/roll-numbers?schoolId=${SCHOOL}`, 22],
    ])
    expect(apiPut.mock.calls[1][1].items.at(-1)).toEqual({ studentId: 's119', rollNumber: '120' })
  })

  it('shows a refusal in place: turned off on the server', async () => {
    roster([student('a', 'Mina')])
    apiPut.mockRejectedValue(envelope(409, { code: 'ROLL_NUMBERS_DISABLED', message: 'Roll numbers are not turned on for this tenant (POL-A1)', meta: { flag: 'acadRollNumbers' } }))
    const { onDone } = open()
    await screen.findByRole('list', { name: 'Roll numbers' })
    await userEvent.type(box('Mina'), '1')
    await userEvent.click(save())
    expect(await screen.findByRole('alert')).toHaveTextContent('Roll numbers are not turned on for this school yet. Nothing was saved.')
    expect(onDone).not.toHaveBeenCalled()
    expect(apiGet).toHaveBeenCalledTimes(1)
  })

  it('reloads the roster when someone changed the numbers meanwhile, keeping what was typed', async () => {
    roster([student('a', 'Mina'), student('b', 'Asha')])
    apiPut.mockRejectedValue(envelope(409, { code: 'ROLL_NUMBERS_CHANGED', message: 'The classroom\'s roll numbers changed meanwhile; read the roster again and retry' }))
    open()
    await screen.findByRole('list', { name: 'Roll numbers' })
    await userEvent.type(box('Mina'), '1')
    roster([student('a', 'Mina'), student('b', 'Asha', '1')])
    await userEvent.click(save())
    expect(await screen.findByRole('alert')).toHaveTextContent("Someone changed this classroom's roll numbers meanwhile.")
    await waitFor(() => expect(apiGet).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(box('Asha')).toHaveValue('1'))
    expect(box('Mina')).toHaveValue('1')
    expect(box('Mina')).toHaveAccessibleDescription('Also given to Asha')
  })

  it('says when the classroom has no students', async () => {
    roster([])
    open()
    expect(await screen.findByText('No students yet')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Number by name' })).toBeDisabled()
  })
})
