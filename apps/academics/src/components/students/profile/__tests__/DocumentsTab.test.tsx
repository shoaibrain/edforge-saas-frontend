/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, type AxiosResponse } from 'axios'
import { FakeXhr, fileOf } from '../../../../lib/__tests__/fake-xhr'
import { DocumentsTab } from '../DocumentsTab'

const apiGet = vi.fn()
const apiPost = vi.fn()
const apiDelete = vi.fn()
let flags: Record<string, boolean> = {}
const apiPut = vi.fn()
vi.mock('../../../../lib/api', () => ({
  api: {},
  apiGet: (...a: unknown[]) => apiGet(...a),
  apiPost: (...a: unknown[]) => apiPost(...a),
  apiPatch: vi.fn(),
  apiPut: (...a: unknown[]) => apiPut(...a),
  apiDelete: (...a: unknown[]) => apiDelete(...a),
}))
vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return { ABACContext: createContext({ user: { globalRole: 'TenantAdmin' } }), useAcadFlag: (flag: string) => flags[flag] ?? false }
})
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }))

const envelope = (status: number, data: Record<string, unknown>) =>
  new AxiosError('Refused', 'ERR_BAD_REQUEST', undefined, undefined, { status, data: { statusCode: status, timestamp: '2026-11-24T00:00:00Z', ...data } } as AxiosResponse)

const STUDENT = 'st-1'
const SCHOOL = 'sch-1'
const birth = {
  documentId: 'd1', studentId: STUDENT, schoolId: SCHOOL, documentType: 'birth_certificate', fileName: 'birth.pdf', fileType: 'application/pdf', fileSize: 2048,
  issuerDocumentIdentificationCode: 'BC-77', status: 'ready', uploadedAt: '2026-11-20T04:00:00.000Z', uploadedBy: 'u1', downloadUrl: 'https://storage.example/d1',
}

function renderTab(canEdit = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(<QueryClientProvider client={client}><DocumentsTab studentId={STUDENT} schoolId={SCHOOL} canEdit={canEdit} /></QueryClientProvider>)
}

beforeEach(() => {
  flags = {}
  for (const m of [apiGet, apiPost, apiDelete, apiPut]) m.mockReset()
  FakeXhr.reset()
  vi.stubGlobal('XMLHttpRequest', FakeXhr)
})
afterEach(() => vi.unstubAllGlobals())

describe('DocumentsTab', () => {
  it('lists the documents from the server with a download link, and no writes while acadStudentDocuments is off', async () => {
    apiGet.mockResolvedValue({ items: [birth] })
    renderTab()
    await userEvent.click(await screen.findByRole('button', { name: /^Birth certificate/ }))
    expect(apiGet).toHaveBeenCalledWith(`/academics/students/${STUDENT}/documents`, { schoolId: SCHOOL })
    expect(screen.getByText(/No\. BC-77/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Download birth.pdf' })).toHaveAttribute('href', 'https://storage.example/d1')
    expect(screen.queryByRole('button', { name: /Add a paper/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove birth.pdf' })).not.toBeInTheDocument()
  })

  it('shows the empty state', async () => {
    apiGet.mockResolvedValueOnce({ items: [] })
    renderTab()
    expect(await screen.findByText('Papers the school adds appear here.')).toBeInTheDocument()
  })

  it('says the list failed to load, with a retry', async () => {
    apiGet.mockRejectedValue(new Error('Network Error'))
    renderTab()
    expect(await screen.findByText("Couldn't load the papers")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('hides the writes without the edit permission even with the flag on', async () => {
    flags = { acadStudentDocuments: true }
    apiGet.mockResolvedValue({ items: [birth] })
    renderTab(false)
    await screen.findByRole('button', { name: /^Birth certificate/ })
    expect(screen.queryByRole('button', { name: /Add a paper/ })).not.toBeInTheDocument()
  })

  it('uploads a document through the presigned flow with its number, when the flag is on', async () => {
    flags = { acadStudentDocuments: true }
    apiGet.mockResolvedValue({ items: [] })
    apiPost
      .mockResolvedValueOnce({ document: { ...birth, documentId: 'd2', status: 'pending' }, uploadUrl: 'https://storage.example/put-d2', uploadExpiresIn: 300 })
      .mockResolvedValueOnce({ ...birth, documentId: 'd2' })
    const user = userEvent.setup()
    renderTab()
    await user.click(await screen.findByRole('button', { name: /Add a paper/ }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByRole('textbox', { name: /Certificate number/ }), 'BC-88')
    await user.upload(within(dialog).getByLabelText('Choose file'), fileOf('birth.pdf', 'application/pdf', 2048))
    expect(within(dialog).getByText(/Ready to upload/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Upload' }))
    await waitFor(() => expect(apiPost).toHaveBeenCalledTimes(2))
    expect(apiPost).toHaveBeenNthCalledWith(1, `/academics/students/${STUDENT}/documents?schoolId=${SCHOOL}`, {
      documentType: 'birth_certificate', issuerDocumentIdentificationCode: 'BC-88', fileName: 'birth.pdf', fileType: 'application/pdf', fileSize: 2048,
    })
    expect(FakeXhr.sent[0]).toMatchObject({ method: 'PUT', url: 'https://storage.example/put-d2', headers: { 'Content-Type': 'application/pdf' } })
    expect(apiPost).toHaveBeenNthCalledWith(2, `/academics/students/${STUDENT}/documents/d2/complete?schoolId=${SCHOOL}`)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('keeps the dialog open with the reason when the server refuses (STUDENT_DOCUMENTS_DISABLED)', async () => {
    flags = { acadStudentDocuments: true }
    apiGet.mockResolvedValue({ items: [] })
    apiPost.mockRejectedValueOnce(envelope(409, { code: 'STUDENT_DOCUMENTS_DISABLED', message: 'off', meta: { flag: 'acadStudentDocuments' } }))
    const user = userEvent.setup()
    renderTab()
    await user.click(await screen.findByRole('button', { name: /Add a paper/ }))
    const dialog = screen.getByRole('dialog')
    await user.upload(within(dialog).getByLabelText('Choose file'), fileOf('birth.pdf', 'application/pdf'))
    await user.click(within(dialog).getByRole('button', { name: 'Upload' }))
    expect(await within(dialog).findByText('Student documents are not turned on for this school yet.')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Try again' })).toBeEnabled()
    expect(FakeXhr.sent).toHaveLength(0)
  })

  it('a photo takes only images', async () => {
    flags = { acadStudentDocuments: true }
    apiGet.mockResolvedValue({ items: [] })
    const user = userEvent.setup({ applyAccept: false })
    renderTab()
    await user.click(await screen.findByRole('button', { name: /Add a paper/ }))
    const dialog = screen.getByRole('dialog')
    await user.selectOptions(within(dialog).getByRole('combobox', { name: /^Document/ }), 'photo')
    await user.upload(within(dialog).getByLabelText('Choose file'), fileOf('scan.pdf', 'application/pdf'))
    expect(within(dialog).getByText(/This kind of file can't be added/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Upload' })).toBeDisabled()
  })

  it('removes a document after a confirm, and says why when refused (DOCUMENT_NOT_FOUND)', async () => {
    flags = { acadStudentDocuments: true }
    apiGet.mockResolvedValue({ items: [birth] })
    apiDelete.mockRejectedValueOnce(envelope(404, { code: 'DOCUMENT_NOT_FOUND', message: 'gone', meta: { documentId: 'd1' } }))
    const user = userEvent.setup()
    renderTab()
    await user.click(await screen.findByRole('button', { name: /^Birth certificate/ }))
    await user.click(await screen.findByRole('button', { name: 'Remove birth.pdf' }))
    await user.click(await screen.findByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith(`/academics/students/${STUDENT}/documents/d1?schoolId=${SCHOOL}`))
    expect(await screen.findByText('This document was removed meanwhile.')).toBeInTheDocument()
  })

  it('restores a removed paper, and holds one with a reason', async () => {
    flags = { acadStudentDocuments: true }
    apiGet.mockResolvedValue({ items: [birth] })
    apiDelete.mockResolvedValue(undefined)
    apiPost.mockResolvedValue(birth)
    apiPut.mockResolvedValue({ ...birth, legalHold: true })
    const user = userEvent.setup()
    renderTab()
    await user.click(await screen.findByRole('button', { name: /^Birth certificate/ }))
    await user.click(await screen.findByRole('button', { name: 'Put on legal hold' }))
    await user.type(screen.getByRole('textbox', { name: /Why it is being held/ }), 'Court order')
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Put on legal hold' }))
    await waitFor(() => expect(apiPut).toHaveBeenCalledWith(`/academics/students/${STUDENT}/documents/d1/legal-hold?schoolId=${SCHOOL}`, { legalHold: true, reason: 'Court order' }))
    await user.click(await screen.findByRole('button', { name: 'Remove birth.pdf' }))
    await user.click(await screen.findByRole('button', { name: 'Remove' }))
    await user.click(await screen.findByRole('button', { name: 'Restore' }))
    await waitFor(() => expect(apiPost).toHaveBeenCalledWith(`/academics/students/${STUDENT}/documents/d1/restore?schoolId=${SCHOOL}`))
  })

  it('keeps the number when a certificate is replaced', async () => {
    flags = { acadStudentDocuments: true }
    apiGet.mockResolvedValue({ items: [birth] })
    const user = userEvent.setup()
    renderTab()
    await user.click(await screen.findByRole('button', { name: /^Birth certificate/ }))
    await user.click(await screen.findByRole('button', { name: 'Replace with a new copy' }))
    expect(screen.getByRole('textbox', { name: /Certificate number/ })).toHaveValue('BC-77')
  })
})
