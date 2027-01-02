/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { IdCardsPage } from '../IdCardsPage'
import { printsPhoto } from '../useIdCards'

const may = vi.hoisted(() => ({ on: true, allowed: true }))
const api = vi.hoisted(() => ({ print: vi.fn(), docs: vi.fn() }))
vi.mock('../useMayPrintIdCards', () => ({ useMayPrintIdCards: () => may }))
vi.mock('@tanstack/react-router', () => ({ useSearch: () => ({ section: 's-9A' }), Navigate: () => null }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../services/id-card.service', () => ({ studentIdCardsPdf: api.print }))
vi.mock('../../../../services/academic-files.service', () => ({ getStudentDocuments: api.docs }))
vi.mock('../../../../lib/download', () => ({ saveFile: vi.fn() }))
vi.mock('../../../../hooks/useSections', () => ({
  useSection: () => ({ data: { sectionName: 'Grade 9 A', academicYearId: 'y1' }, isPending: false, isError: false }),
  useSectionRoster: () => ({
    data: { students: [{ studentId: 'b', studentName: 'Nora Wright', studentNumber: '2' }, { studentId: 'a', studentName: 'Lucas Hill', studentNumber: '1' }] },
    isPending: false,
    isError: false,
    dataUpdatedAt: 0,
  }),
}))
vi.mock('../../../../hooks/useSchool', () => ({ useAcademicYears: () => ({ data: [{ yearId: 'y1', endDate: '2099-06-11' }], isPending: false, isError: false }) }))

const photo = { documentType: 'photo', schoolId: 'school-1', status: 'ready', fileSize: 1000, fileType: 'image/jpeg' }

function open() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <IdCardsPage />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  may.on = true
  may.allowed = true
  api.print.mockReset().mockResolvedValue(new Blob())
  api.docs.mockReset().mockImplementation((id: string) => Promise.resolve({ items: id === 'a' ? [photo] : [] }))
})

describe('Print ID cards', () => {
  it('prints the classroom on A4 sheets and names who has no photo', async () => {
    open()
    expect(await screen.findByText('2 cards on 1 sheet. 1 student has no photo yet.')).toBeInTheDocument()
    expect(screen.getByText('2 · prints an empty photo box')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '9 to an A4 sheet' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Print 2 cards · 1 sheet' }))
    expect(api.print).toHaveBeenCalledWith({ schoolId: 'school-1', sectionId: 's-9A', layout: 'sheet' })
  })

  it('prints only the chosen students, one card per page', async () => {
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'One card per page' }))
    await userEvent.click(screen.getByRole('button', { name: 'Choose students' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Nora Wright' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Print 1 card' }))
    expect(api.print).toHaveBeenCalledWith({ schoolId: 'school-1', sectionId: 's-9A', studentIds: ['b'], layout: 'single' })
  })

  it('never reads a failed photo check as everyone having one', async () => {
    api.docs.mockRejectedValue(new Error('no'))
    open()
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t check who has a photo.')
    expect(screen.getByText('2 cards on 1 sheet.')).toBeInTheDocument()
  })

  it('shows the off state when the server refuses because the switch is off', async () => {
    api.print.mockRejectedValue({ response: { status: 409, data: { code: 'ID_CARDS_DISABLED' } } })
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'Print 2 cards · 1 sheet' }))
    await waitFor(() => expect(screen.getByText('ID cards aren’t printed from EdForge here')).toBeInTheDocument())
  })

  it('reads no student and offers no print to anyone but the school office', () => {
    may.allowed = false
    open()
    expect(screen.getByText('The school office prints ID cards')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Print/ })).toBeNull()
    expect(api.docs).not.toHaveBeenCalled()
  })

  it('counts only a photo the server can print', () => {
    expect(printsPhoto([photo] as never, 'school-1')).toBe(true)
    expect(printsPhoto([{ ...photo, fileSize: 3 * 1024 * 1024 }] as never, 'school-1')).toBe(false)
    expect(printsPhoto([{ ...photo, fileType: 'image/webp' }] as never, 'school-1')).toBe(false)
    expect(printsPhoto([{ ...photo, status: 'pending' }] as never, 'school-1')).toBe(false)
  })
})
