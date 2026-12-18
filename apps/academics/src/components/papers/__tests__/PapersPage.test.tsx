/// <reference types="@testing-library/jest-dom" />
import type * as UsePapers from '../usePapers'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { StudentDocumentResponseDto } from '@aibrains/shared-types'

const role = vi.hoisted(() => ({ current: { manager: true, hold: true, guardian: false } }))
const flags = vi.hoisted(() => ({ acadStudentDocuments: true }))
const api = vi.hoisted(() => ({ listPapers: vi.fn(), deletePaper: vi.fn(), restorePaper: vi.fn(), setPaperHold: vi.fn() }))

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), useParams: () => ({ studentId: 'stu-1' }) }))
vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return { ABACContext: createContext(null) }
})
vi.mock('@edforge/api-client/features', () => ({ useFeature: (k: keyof typeof flags) => flags[k] ?? false }))
vi.mock('@edforge/api-client/school-life', async () => ({ ...(await vi.importActual<object>('@edforge/api-client/school-life')), ...api }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'sch-1' }))
vi.mock('../../../hooks/useStudents', () => ({ useStudentAtSchool: () => ({ data: { firstName: 'Aarav', lastName: 'Sharma' } }) }))
vi.mock('../usePapers', async () => {
  const actual = await vi.importActual<typeof UsePapers>('../usePapers')
  return { ...actual, usePapersRole: () => role.current }
})

import { PapersPage } from '../PapersPage'

const paper = (over: Partial<StudentDocumentResponseDto>): StudentDocumentResponseDto => ({
  documentId: 'd-1',
  studentId: 'stu-1',
  schoolId: 'sch-1',
  documentType: 'birth_certificate',
  fileName: 'birth.pdf',
  fileType: 'application/pdf',
  fileSize: 1000,
  status: 'ready',
  uploadedAt: '2026-12-01T00:00:00Z',
  uploadedBy: 'u-1',
  downloadUrl: 'https://files.test/birth.pdf',
  ...over,
})
const TC = paper({ documentId: 'd-2', documentType: 'transfer_certificate', fileName: 'tc.pdf', uploadedAt: '2026-12-13T00:00:00Z', replacesDocumentId: '11111111-1111-4111-8111-111111111111' })
const BIRTH = paper({})
const PHOTO = paper({ documentId: 'd-3', documentType: 'photo', fileName: 'p.jpg', fileType: 'image/jpeg', uploadedAt: '2026-04-17T00:00:00Z' })

const wrap = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <PapersPage />
    </QueryClientProvider>,
  )

beforeEach(() => {
  vi.clearAllMocks()
  flags.acadStudentDocuments = true
  role.current = { manager: true, hold: true, guardian: false }
  api.listPapers.mockResolvedValue({ items: [TC, BIRTH, PHOTO] })
  api.deletePaper.mockResolvedValue(undefined)
  api.restorePaper.mockResolvedValue(BIRTH)
})

describe('PapersPage', () => {
  it('lists the papers on file with the newer copy named in the lead', async () => {
    wrap()
    expect(await screen.findByText(/3 papers on file\. Transfer certificate has a newer copy\./)).toBeInTheDocument()
    expect(screen.getAllByText('Birth certificate').length).toBeGreaterThan(0)
    expect(screen.getAllByRole('button', { name: 'Add a paper' }).length).toBeGreaterThan(0)
  })

  it('lets the principal put the open paper on legal hold and asks for a reason', async () => {
    wrap()
    await userEvent.click(await screen.findByRole('button', { name: 'Put on legal hold' }))
    const go = screen.getByRole('button', { name: /Put Transfer certificate on hold/ })
    expect(go).toBeDisabled()
    await userEvent.type(screen.getByLabelText(/Why/), 'District office asked for it')
    expect(go).toBeEnabled()
  })

  it('shows a vice principal who can place a hold instead of the action', async () => {
    role.current = { manager: true, hold: false, guardian: false }
    wrap()
    expect(await screen.findByText(/Only the principal or an organization admin can put a paper on legal hold/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Put on legal hold' })).toBeNull()
  })

  it('takes replace and delete away while a paper is held', async () => {
    api.listPapers.mockResolvedValue({ items: [{ ...TC, legalHold: true }, BIRTH] })
    wrap()
    expect(await screen.findByText(/Replace and delete are off while it's on hold/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete this paper' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Replace with a new copy' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Release the hold' })).toBeInTheDocument()
  })

  it('says a new file is being checked', async () => {
    api.listPapers.mockResolvedValue({ items: [paper({ documentId: 'd-9', documentType: 'other', documentTitle: 'Grade 2 mark sheet', status: 'scanning', downloadUrl: undefined }), BIRTH] })
    wrap()
    expect(await screen.findByText(/A new paper is being checked\. It joins Aarav's file in about 20 seconds\./)).toBeInTheDocument()
    expect(screen.getAllByText('Checking the file').length).toBeGreaterThan(0)
  })

  it('offers a clean copy when a file did not pass the safety check', async () => {
    api.listPapers.mockResolvedValue({ items: [paper({ documentId: 'd-9', status: 'quarantined', downloadUrl: undefined })] })
    wrap()
    expect(await screen.findByRole('button', { name: 'Upload a clean copy' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete this file' })).toBeInTheDocument()
  })

  it('deletes after confirming and offers Restore', async () => {
    api.deletePaper.mockImplementation(async () => { api.listPapers.mockResolvedValue({ items: [BIRTH, PHOTO] }) })
    wrap()
    await userEvent.click(await screen.findByRole('button', { name: 'Delete this paper' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(api.deletePaper).toHaveBeenCalledWith('stu-1', 'd-2', 'sch-1'))
    expect(await screen.findByRole('button', { name: 'Restore' })).toBeInTheDocument()
  })

  it('gives a guardian a read-only shelf', async () => {
    role.current = { manager: false, hold: false, guardian: true }
    wrap()
    expect(await screen.findByText('The school keeps 3 papers for Aarav.')).toBeInTheDocument()
    expect(screen.getByText(/ask the school office/)).toBeInTheDocument()
    expect(screen.queryAllByRole('button', { name: 'Add a paper' })).toHaveLength(0)
    expect(screen.queryByRole('button', { name: /legal hold|Delete|Replace/ })).toBeNull()
    expect(api.listPapers).toHaveBeenCalledWith('stu-1', 'sch-1', 'Parent')
  })

  it('shows a calm line and reads nothing when the switch is off', async () => {
    flags.acadStudentDocuments = false
    wrap()
    expect(await screen.findByText(/keeps students' papers at the office/)).toBeInTheDocument()
    expect(api.listPapers).not.toHaveBeenCalled()
  })
})
