/**
 * Your picture: only a student aged 13 to 18 at a school that allows it sees
 * the page; a file is announced, PUT and completed as the student; a server
 * refusal is said and the school's setting is read again.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { PERSONAS, SCHOOLS } from '@/test/personas'

const state = vi.hoisted(() => ({ dateOfBirth: undefined as string | undefined, features: {} as object, documentsOn: true }))
const api = vi.hoisted(() => ({ apiGet: vi.fn(), apiPost: vi.fn() }))
const getSchoolConfiguration = vi.hoisted(() => vi.fn())
const toast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }))
const showErrorToast = vi.hoisted(() => vi.fn())

vi.mock('@/stores/auth.store', () => ({ useAuthStore: (select: (s: unknown) => unknown) => select({ user: PERSONAS.student }) }))
vi.mock('@/stores/app.store', () => ({ useAppStore: (select: (s: unknown) => unknown) => select({ activeSchoolId: SCHOOLS.scoggins.id }) }))
vi.mock('@/hooks/useStudentIdentity', () => ({
  useStudentIdentity: () => ({ studentId: 's1', studentProfile: { studentId: 's1', firstName: 'Maya', lastName: 'Lee', dateOfBirth: state.dateOfBirth }, isLoading: false }),
}))
vi.mock('@/services/tenant.service', () => ({ tenantService: { getSchoolConfiguration } }))
vi.mock('@/lib/api', () => api)
vi.mock('@edforge/abac', async (importOriginal) => ({ ...(await importOriginal<object>()), useAcadFlag: () => state.documentsOn }))
vi.mock('@/components/RequestIdRef', () => ({ showErrorToast }))
vi.mock('sonner', () => ({ toast }))
vi.mock('../v2/PageTitle', () => ({ PageTitle: ({ title }: { title: string }) => <h1>{title}</h1> }))
vi.mock('@tanstack/react-router', () => ({ Navigate: ({ to }: { to: string }) => <p>went to {to}</p> }))
vi.mock('@edforge/date-utils', async (importOriginal) => ({ ...(await importOriginal<object>()), useSchoolToday: () => '2026-12-18' }))

import YourPicturePage from '../YourPicturePage'

const photo = (uploadedBy: string) => ({ items: [{ documentId: 'd0', documentType: 'photo', status: 'ready', uploadedBy, downloadUrl: 'https://files.example/p.jpg' }] })

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <YourPicturePage />
    </QueryClientProvider>,
  )
}

const pick = async () => {
  const input = await screen.findByLabelText<HTMLInputElement>('yourPicture.add', { selector: 'input' })
  await waitFor(() => expect(screen.getByRole('button', { name: 'yourPicture.add' })).toBeEnabled())
  await userEvent.upload(input, new File(['x'], 'me.jpg', { type: 'image/jpeg' }))
}

beforeEach(() => {
  vi.clearAllMocks()
  state.dateOfBirth = '2011-03-02'
  state.features = { studentSelfPhotoUpload: true }
  state.documentsOn = true
  getSchoolConfiguration.mockImplementation(async () => ({ features: state.features }))
  api.apiGet.mockResolvedValue(photo('office'))
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200 }))
})

describe('YourPicturePage', () => {
  it("sends the student to Today while the school's student documents are off, since the server would refuse the photo", async () => {
    state.documentsOn = false
    show()
    expect(await screen.findByText('went to /home')).toBeInTheDocument()
    expect(api.apiGet).not.toHaveBeenCalled()
  })

  it.each([
    ['under 13', '2018-06-01', true],
    ['past 18', '2007-12-18', true],
    ['with no birth date', undefined, true],
    ['where the school has it off', '2011-03-02', false],
  ])('sends a student %s to Today', async (_, dateOfBirth, on) => {
    state.dateOfBirth = dateOfBirth
    state.features = { studentSelfPhotoUpload: on }
    show()
    expect(await screen.findByText('went to /home')).toBeInTheDocument()
    expect(api.apiGet).not.toHaveBeenCalled()
  })

  it('says the school photo shows only when the school added it', async () => {
    show()
    expect(await screen.findByText('yourPicture.schoolShows')).toBeInTheDocument()
    expect(screen.getByText('yourPicture.facts.idCard')).toBeInTheDocument()
  })

  it('leaves that line out for a photo the student added', async () => {
    api.apiGet.mockResolvedValue(photo(PERSONAS.student.id))
    show()
    await waitFor(() => expect(api.apiGet).toHaveBeenCalled())
    await screen.findByText('yourPicture.facts.idCard')
    expect(screen.queryByText('yourPicture.schoolShows')).toBeNull()
  })

  it('announces, sends and completes the photo as the student', async () => {
    api.apiPost
      .mockResolvedValueOnce({ document: { documentId: 'd1' }, uploadUrl: 'https://files.example/put' })
      .mockResolvedValueOnce({ documentId: 'd1', status: 'ready' })
    show()
    await pick()
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('yourPicture.saved'))
    const asStudent = { meta: { roleContext: 'Student' } }
    expect(api.apiPost).toHaveBeenNthCalledWith(1, `/academics/students/s1/photo?schoolId=${SCHOOLS.scoggins.id}`, { documentType: 'photo', fileName: 'me.jpg', fileType: 'image/jpeg', fileSize: 1 }, asStudent)
    expect(fetch).toHaveBeenCalledWith('https://files.example/put', expect.objectContaining({ method: 'PUT', headers: { 'Content-Type': 'image/jpeg' } }))
    expect(api.apiPost).toHaveBeenNthCalledWith(2, `/academics/students/s1/photo/d1/complete?schoolId=${SCHOOLS.scoggins.id}`, undefined, asStudent)
  })

  it('says a refusal and reads the setting again, so the page closes once it is off', async () => {
    api.apiPost.mockImplementation(async () => {
      state.features = { studentSelfPhotoUpload: false }
      throw Object.assign(new Error('no'), { response: { status: 403, data: { code: 'STUDENT_SELF_PHOTO_NOT_ALLOWED' } } })
    })
    show()
    await pick()
    await waitFor(() => expect(showErrorToast).toHaveBeenCalled())
    expect(await screen.findByText('went to /home')).toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })
})
