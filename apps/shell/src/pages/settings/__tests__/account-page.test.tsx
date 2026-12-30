/**
 * Your profile (SS3, C-02): read-first groups with a panel editor each; the address follows the archetype, Nepal's address fields (R4B-6) and
 * the photo are left out until R4B-6 (no developer note), only changed fields
 * are sent, the
 * account ID is copied rather than shown, and two-step comes from Cognito.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { i18n, initI18n } from '@edforge/i18n'
import type { UserIdentity } from '@edforge/types'
import { PERSONAS, SCHOOLS, schoolRow } from '@/test/personas'
import type { UserResponseDto } from '@/services/users.service'

const state = vi.hoisted(() => ({
  user: null as UserIdentity | null,
  profile: null as UserResponseDto | null,
  archetype: 'PABSON' as string,
  mfaOn: false,
}))
const updateUser = vi.hoisted(() => vi.fn())
const photo = vi.hoisted(() => ({ start: vi.fn(), complete: vi.fn(), remove: vi.fn() }))
const staffPhoto = vi.hoisted(() => ({ start: vi.fn(), complete: vi.fn(), remove: vi.fn() }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
const STUDENT_ID = vi.hoisted(() => '5c4b3a29-7777-4888-9999-aaaabbbbcccc')
const student = vi.hoisted(() => ({ dateOfBirth: '2011-03-02', features: undefined as Record<string, boolean> | undefined }))
const getSchoolConfiguration = vi.hoisted(() => vi.fn())

vi.mock('sonner', () => ({ toast }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}))
vi.mock('@/stores/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) => select({ user: state.user }),
}))
vi.mock('@/hooks/useCurrentUserAvatar', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useCurrentUserProfile: () => ({ data: state.profile, isLoading: false, isError: false, refetch: vi.fn() }),
}))
vi.mock('@/hooks/useMfa', () => ({
  useMfaPreference: () => ({ isSuccess: true, data: { enabled: state.mfaOn ? ['TOTP'] : [] } }),
  isTotpOn: (p: { enabled: string[] }) => p.enabled.includes('TOTP'),
}))
vi.mock('@/lib/shell-context', () => ({
  useShell: () => ({ availableSchools: [schoolRow('scoggins'), schoolRow('goldenGate')] }),
  useTenant: () => ({ archetype: state.archetype }),
}))
vi.mock('@/services/users.service', () => ({
  usersService: { updateUser, startPhotoUpload: photo.start, completePhotoUpload: photo.complete, removePhoto: photo.remove },
}))
vi.mock('@/services/staff-photo.service', () => ({ staffPhotoService: staffPhoto }))
const imageRead = vi.hoisted(() => vi.fn((_path: string | null | undefined) => null as string | null))
const stripImageMetadata = vi.hoisted(() => vi.fn(async (file: File, _opts?: unknown) => file))
vi.mock('@edforge/api-client/photos', async (importOriginal) => ({ ...(await importOriginal<object>()), useApiImage: (path: string | null | undefined) => imageRead(path) }))
vi.mock('@edforge/ui/photo', async (importOriginal) => ({ ...(await importOriginal<object>()), stripImageMetadata: (file: File, opts?: unknown) => stripImageMetadata(file, opts) }))
vi.mock('@/hooks/useStudentIdentity', () => ({
  useStudentIdentity: () => ({ studentId: STUDENT_ID, studentProfile: { studentId: STUDENT_ID, dateOfBirth: student.dateOfBirth } }),
}))
vi.mock('@/services/tenant.service', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  tenantService: { getSchoolConfiguration },
}))
vi.mock('@edforge/date-utils', async (importOriginal) => ({ ...(await importOriginal<object>()), useSchoolToday: () => '2026-12-18' }))

import AccountPage from '../account'
import { useAppStore } from '@/stores/app.store'

function profileOf(user: UserIdentity, overrides: Partial<UserResponseDto> = {}): UserResponseDto {
  const [firstName, lastName] = user.name.split(' ')
  return {
    userId: user.id,
    email: user.email,
    firstName,
    lastName,
    displayName: '',
    phone: '+977 98 0000 0000',
    globalRole: user.globalRole,
    status: 'active',
    address: { street: 'Lazimpat', street2: 'Flat 2', city: 'Kathmandu Metropolitan City', state: 'Bagmati', postalCode: '', country: 'NP' },
    lastLoginAt: '2026-11-22T09:23:00.000Z',
    createdAt: '2026-05-07T00:00:00.000Z',
    updatedAt: '2026-11-22T09:23:00.000Z',
    ...overrides,
  }
}

function renderPage(user: UserIdentity, profile = profileOf(user), qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })) {
  state.user = user
  state.profile = profile
  return render(
    <QueryClientProvider client={qc}>
      <AccountPage />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(async () => {
  vi.clearAllMocks()
  imageRead.mockImplementation(() => null)
  vi.spyOn(console, 'info').mockImplementation(() => undefined)
  await i18n.changeLanguage('en')
  state.archetype = 'PABSON'
  state.mfaOn = false
  updateUser.mockResolvedValue({})
  student.dateOfBirth = '2011-03-02'
  student.features = undefined
  getSchoolConfiguration.mockImplementation(async (schoolId: string) => ({ schoolId, features: student.features }))
  useAppStore.setState({ activeSchoolId: SCHOOLS.scoggins.id })
})

async function openPanel(name: string) {
  fireEvent.click(screen.getByRole('button', { name }))
  return screen.findByRole('dialog')
}
const saveIn = (dialog: HTMLElement) => fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))

describe('Your profile', () => {
  it('says admins can see it too, never "only you"', () => {
    renderPage(PERSONAS.teacher)
    expect(screen.getByText(/You and your organization's admins can see this/)).toBeInTheDocument()
    expect(screen.queryByText(/only you/i)).not.toBeInTheDocument()
  })

  it('reads first: name, contact, address, roles and account as groups, with no form on the page', () => {
    renderPage(PERSONAS.orgAdmin)
    for (const name of ['Name', 'Contact', 'Address', 'Your roles', 'Your account']) expect(screen.getByRole('heading', { name })).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.getByText('Lazimpat, Kathmandu Metropolitan City, Bagmati Province')).toBeInTheDocument()
    expect(screen.getByText('+977 98 0000 0000')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Unsaved changes' })).not.toBeInTheDocument()
  })

  it('says Not added for a missing mobile or address, never a made-up value', () => {
    renderPage(PERSONAS.teacher, profileOf(PERSONAS.teacher, { phone: '', address: undefined }))
    expect(screen.getAllByText('Not added')).toHaveLength(2)
  })

  it("PABSON: Nepal's address, started from what was saved before its fields existed (R4B-6)", async () => {
    renderPage(PERSONAS.orgAdmin)
    const panel = await openPanel('Edit address')
    expect(within(panel).getByLabelText('Province')).toHaveTextContent('Bagmati Province')
    expect(within(panel).getByLabelText('Municipality')).toHaveValue('Kathmandu Metropolitan City')
    expect(within(panel).getByLabelText('Street or tole')).toHaveValue('Lazimpat')
    expect(within(panel).getByLabelText('District')).toHaveValue('')
    expect(within(panel).getByLabelText('Ward')).toHaveValue('')
    expect(within(panel).getByLabelText('Landmark')).toHaveValue('')
    expect(screen.queryByText(/backend/i)).not.toBeInTheDocument()
    expect(within(panel).queryByLabelText(/Postal code/)).not.toBeInTheDocument()
  })

  it("PABSON: sends Nepal's fields, mirrors province and municipality into state and city, and packs nothing into street2", async () => {
    const user = userEvent.setup()
    renderPage(PERSONAS.orgAdmin)
    const panel = await openPanel('Edit address')
    await user.clear(within(panel).getByLabelText('Street or tole'))
    await user.type(within(panel).getByLabelText('Street or tole'), 'Baluwatar')
    await user.click(within(panel).getByLabelText('Province'))
    await user.click(screen.getByRole('option', { name: 'Gandaki Province' }))
    await user.type(within(panel).getByLabelText('District'), 'Kaski')
    await user.type(within(panel).getByLabelText('Ward'), '4')
    await user.type(within(panel).getByLabelText('Landmark'), 'Near the old bus park')
    saveIn(panel)
    await waitFor(() => expect(updateUser).toHaveBeenCalledTimes(1))
    expect(updateUser).toHaveBeenCalledWith(PERSONAS.orgAdmin.id, {
      address: {
        street: 'Baluwatar',
        street2: 'Flat 2',
        city: 'Kathmandu Metropolitan City',
        state: 'Gandaki',
        postalCode: '',
        country: 'NP',
        province: 'Gandaki',
        district: 'Kaski',
        municipality: 'Kathmandu Metropolitan City',
        wardNumber: '4',
        landmark: 'Near the old bus park',
      },
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('GENERIC: street, city, state, postal code and country; no ward or district', async () => {
    state.archetype = 'GENERIC'
    renderPage(PERSONAS.genericOrgAdmin, profileOf(PERSONAS.genericOrgAdmin, { address: { street: '12 Elm St', city: 'Springfield', state: 'IL', postalCode: '62701', country: 'US' } }))
    expect(screen.getByText('12 Elm St, Springfield, IL, 62701, United States')).toBeInTheDocument()
    const panel = await openPanel('Edit address')
    expect(within(panel).getByLabelText('Street')).toHaveValue('12 Elm St')
    expect(within(panel).getByLabelText('State or region')).toHaveValue('IL')
    expect(within(panel).getByLabelText('Postal Code')).toHaveValue('62701')
    expect(within(panel).getByLabelText('Country')).toHaveTextContent('United States')
    expect(within(panel).queryByLabelText('Ward')).not.toBeInTheDocument()
    expect(within(panel).queryByLabelText('District')).not.toBeInTheDocument()
  })

  it('when the archetype can’t be read, uses labels true for both layouts on the same fields', async () => {
    state.archetype = undefined as unknown as string
    const user = userEvent.setup()
    renderPage(PERSONAS.principal)
    const panel = await openPanel('Edit address')
    expect(within(panel).getByLabelText('Street')).toHaveValue('Lazimpat')
    expect(within(panel).getByLabelText('City or municipality')).toHaveValue('Kathmandu Metropolitan City')
    expect(within(panel).getByLabelText('State or province')).toHaveValue('Bagmati')
    expect(within(panel).queryByLabelText('Postal Code')).not.toBeInTheDocument()
    expect(within(panel).queryByLabelText('Ward')).not.toBeInTheDocument()
    await user.clear(within(panel).getByLabelText('Street'))
    await user.type(within(panel).getByLabelText('Street'), 'Baluwatar')
    saveIn(panel)
    await waitFor(() =>
      expect(updateUser).toHaveBeenCalledWith(PERSONAS.principal.id, {
        address: { street: 'Baluwatar', street2: 'Flat 2', city: 'Kathmandu Metropolitan City', state: 'Bagmati', postalCode: '', country: 'NP', province: '', district: '', municipality: '', wardNumber: '', landmark: '' },
      }),
    )
  })

  it('PABSON: an address needs a street, or a ward and a municipality (R4B-6)', async () => {
    const user = userEvent.setup()
    renderPage(PERSONAS.orgAdmin)
    const panel = await openPanel('Edit address')
    await user.clear(within(panel).getByLabelText('Street or tole'))
    await user.clear(within(panel).getByLabelText('Municipality'))
    saveIn(panel)
    expect(await within(panel).findByText('Add a street, or a ward and a municipality.')).toBeInTheDocument()
    expect(updateUser).not.toHaveBeenCalled()
    await user.type(within(panel).getByLabelText('Municipality'), 'Pokhara Metropolitan City')
    await user.type(within(panel).getByLabelText('Ward'), '9')
    saveIn(panel)
    await waitFor(() => expect(updateUser).toHaveBeenCalledTimes(1))
  })

  it('PABSON: reads the address with its ward, district and landmark', () => {
    renderPage(
      PERSONAS.orgAdmin,
      profileOf(PERSONAS.orgAdmin, {
        address: { street: 'Lakeside', city: '', state: '', postalCode: '', country: 'NP', province: 'Gandaki', district: 'Kaski', municipality: 'Pokhara Metropolitan City', wardNumber: '6', landmark: 'Near Barahi temple' },
      }),
    )
    expect(screen.getByText('Lakeside, Near Barahi temple, Pokhara Metropolitan City Ward 6, Kaski, Gandaki Province')).toBeInTheDocument()
  })

  it('saves a mobile number for a name written in Nepali', async () => {
    const user = userEvent.setup()
    renderPage(PERSONAS.teacher, profileOf(PERSONAS.teacher, { firstName: 'सीता', lastName: 'गुरुङ' }))
    const panel = await openPanel('Edit contact')
    await user.clear(within(panel).getByLabelText('Mobile'))
    await user.type(within(panel).getByLabelText('Mobile'), '+977 98 1111 2222')
    saveIn(panel)
    await waitFor(() => expect(updateUser).toHaveBeenCalledWith(PERSONAS.teacher.id, { phone: '+977 98 1111 2222' }))
  })

  it('sends only what changed, and says how everyone will see you', async () => {
    const user = userEvent.setup()
    renderPage(PERSONAS.teacher)
    const panel = await openPanel('Edit name')
    await user.type(within(panel).getByLabelText('Display Name'), 'Bikash R.')
    expect(within(panel).getByText('Everyone will see you as Bikash R..')).toBeInTheDocument()
    saveIn(panel)
    await waitFor(() => expect(updateUser).toHaveBeenCalledWith(PERSONAS.teacher.id, { displayName: 'Bikash R.' }))
  })

  it('closes without a request when nothing changed', async () => {
    renderPage(PERSONAS.teacher)
    const panel = await openPanel('Edit name')
    saveIn(panel)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(updateUser).not.toHaveBeenCalled()
  })

  it('email is read-only; a standard user is told an admin changes it', async () => {
    renderPage(PERSONAS.teacher)
    const panel = await openPanel('Edit contact')
    expect(within(panel).getByLabelText('Email')).toHaveAttribute('readonly')
    expect(within(panel).getByText('How you sign in. Ask an organization admin if it needs to change.')).toBeInTheDocument()
  })

  it('adds a photo through a signed upload, and refuses a file the server would (R4B-6)', async () => {
    const put = vi.fn().mockResolvedValue({ ok: true, status: 200 })
    vi.stubGlobal('fetch', put)
    photo.start.mockResolvedValue({ uploadUrl: 'https://uploads.test/p?sig=1', key: 'photos/u/1.png', headers: { 'x-amz-meta-user': 'u' }, expiresIn: 300 })
    photo.complete.mockResolvedValue({ photoVersion: '2', photoUrl: '/users/u/photo?v=2' })
    renderPage(PERSONAS.teacher)
    expect(screen.queryByRole('button', { name: 'Remove photo' })).not.toBeInTheDocument()
    const input = screen.getByLabelText('Add photo', { selector: 'input' })
    fireEvent.change(input, { target: { files: [new File(['x'], 'me.gif', { type: 'image/gif' })] } })
    expect(toast.error).toHaveBeenCalledWith('Choose a JPEG, PNG or WebP picture.')
    const png = new File(['x'], 'me.png', { type: 'image/png' })
    fireEvent.change(input, { target: { files: [png] } })
    await waitFor(() => expect(photo.complete).toHaveBeenCalledWith(PERSONAS.teacher.id, 'photos/u/1.png'))
    expect(photo.start).toHaveBeenCalledWith(PERSONAS.teacher.id, { contentType: 'image/png', size: 1 })
    expect(put).toHaveBeenCalledWith('https://uploads.test/p?sig=1', { method: 'PUT', body: png, headers: { 'Content-Type': 'image/png', 'x-amz-meta-user': 'u' } })
    expect(toast.success).toHaveBeenCalledWith('Your photo is saved.')
    expect(document.querySelector('[data-pending-backend]')).toBeNull()
    vi.unstubAllGlobals()
  })

  it('offers to change or remove a photo the person has and refreshes the users list', async () => {
    photo.remove.mockResolvedValue(undefined)
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
    const invalidate = vi.spyOn(qc, 'invalidateQueries')
    renderPage(PERSONAS.teacher, profileOf(PERSONAS.teacher, { photoUrl: '/users/u/photo?v=1', photoVersion: '1' }), qc)
    expect(screen.getByRole('button', { name: 'Change photo' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }))
    await waitFor(() => expect(photo.remove).toHaveBeenCalledWith(PERSONAS.teacher.id))
    expect(staffPhoto.remove).not.toHaveBeenCalled()
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['user', PERSONAS.teacher.id] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['users'] })
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['staff'] })
  })

  describe('someone on the staff: the staff list, their page and messages read the staff record', () => {
    const png = new File(['x'], 'me.png', { type: 'image/png' })
    const onStaff = () => profileOf(PERSONAS.teacher, { staffId: 'staff-1', photoUrl: '/users/u/photo?v=1', photoVersion: '1' })

    beforeEach(() => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200 }))
      for (const [record, key] of [[photo, 'photos/u/2.png'], [staffPhoto, 'photos/s/2.png']] as const) {
        record.start.mockResolvedValue({ uploadUrl: `https://uploads.test/${key}`, key, headers: {}, expiresIn: 300 })
        record.complete.mockResolvedValue({ photoVersion: '2', photoUrl: '/p?v=2' })
        record.remove.mockResolvedValue(undefined)
      }
    })
    afterEach(() => vi.unstubAllGlobals())

    it('saves the photo to both records before it says so, preparing it only once', async () => {
      vi.stubGlobal('createImageBitmap', vi.fn())
      renderPage(PERSONAS.teacher, onStaff())
      fireEvent.change(screen.getByLabelText('Change photo', { selector: 'input' }), { target: { files: [png] } })
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Your photo is saved.'))
      expect(stripImageMetadata).toHaveBeenCalledTimes(1)
      expect(staffPhoto.start).toHaveBeenCalledWith('staff-1', { contentType: 'image/png', size: 1 })
      expect(staffPhoto.complete).toHaveBeenCalledWith('staff-1', 'photos/s/2.png')
      expect(photo.complete).toHaveBeenCalledWith(PERSONAS.teacher.id, 'photos/u/2.png')
    })

    it('reports failure and refreshes both records when staff save succeeds but sign-in save fails', async () => {
      photo.complete.mockRejectedValue(new Error('sign-in save failed'))
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
      const invalidate = vi.spyOn(qc, 'invalidateQueries')
      renderPage(PERSONAS.teacher, onStaff(), qc)
      fireEvent.change(screen.getByLabelText('Change photo', { selector: 'input' }), { target: { files: [png] } })
      await waitFor(() => expect(toast.error).toHaveBeenCalled())
      expect(toast.success).not.toHaveBeenCalled()
      expect(staffPhoto.complete).toHaveBeenCalledWith('staff-1', 'photos/s/2.png')
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['user', PERSONAS.teacher.id] })
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['users'] })
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['staff'] })
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['people'] })
    })

    it('does not say it is saved when others would not see it', async () => {
      staffPhoto.complete.mockRejectedValue(new Error('refused'))
      renderPage(PERSONAS.teacher, onStaff())
      fireEvent.change(screen.getByLabelText('Change photo', { selector: 'input' }), { target: { files: [png] } })
      await waitFor(() => expect(toast.error).toHaveBeenCalled())
      expect(toast.success).not.toHaveBeenCalled()
      expect(photo.start).not.toHaveBeenCalled()
    })

    it('removes the photo from both records', async () => {
      renderPage(PERSONAS.teacher, onStaff())
      fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }))
      await waitFor(() => expect(photo.remove).toHaveBeenCalledWith(PERSONAS.teacher.id))
      expect(staffPhoto.remove).toHaveBeenCalledWith('staff-1')
    })
  })

  it('shows a student their picture with no photo control while the school keeps self-photos off (A-1)', async () => {
    renderPage(PERSONAS.student)
    await waitFor(() => expect(getSchoolConfiguration).toHaveBeenCalledWith(SCHOOLS.scoggins.id))
    await act(() => new Promise((r) => setTimeout(r, 20)))
    expect(screen.queryByRole('button', { name: /photo/i })).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/photo/i, { selector: 'input' })).not.toBeInTheDocument()
    expect(screen.queryByText(/not allowed|can't|cannot|turned off|ask your school/i)).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Name' })).toBeInTheDocument()
  })

  it('shows a student without a photo their initials, as others see them (I-7)', () => {
    const { container } = renderPage(PERSONAS.student)
    const avatar = container.querySelector('[data-avatar]')
    expect(avatar).toHaveAttribute('data-avatar', 'initials')
    expect(avatar?.querySelector('img')).toBeNull()
    expect(container.querySelector('[data-initials]')).not.toBeNull()
  })

  it('reads the 96px copy of a photo the person has (FS-10)', () => {
    imageRead.mockImplementation((path) => (path ? `blob:${path}` : null))
    const { container } = renderPage(PERSONAS.teacher, profileOf(PERSONAS.teacher, { photoUrl: '/users/u/photo?v=1', photoVersion: '1' }))
    expect(imageRead).toHaveBeenCalledWith('/users/u/photo?v=1&size=96')
    expect(container.querySelector('[data-avatar]')).toHaveAttribute('data-avatar', 'photo')
  })

  it('lets a student aged 13 to 18 add a photo once the school allows it', async () => {
    student.features = { studentSelfPhotoUpload: true }
    renderPage(PERSONAS.student)
    expect(await screen.findByRole('button', { name: 'Add photo' })).toBeInTheDocument()
    expect(screen.getByLabelText('Add photo', { selector: 'input' })).toBeInTheDocument()
  })

  it('never offers a student under 13 a photo upload, even where the school allows it', async () => {
    student.features = { studentSelfPhotoUpload: true }
    student.dateOfBirth = '2015-04-10'
    renderPage(PERSONAS.student)
    await waitFor(() => expect(getSchoolConfiguration).toHaveBeenCalled())
    await act(() => new Promise((r) => setTimeout(r, 20)))
    expect(screen.queryByRole('button', { name: 'Add photo' })).not.toBeInTheDocument()
  })

  it('still lets a student remove a photo they have when uploads are off', async () => {
    photo.remove.mockResolvedValue(undefined)
    renderPage(PERSONAS.student, profileOf(PERSONAS.student, { photoUrl: '/users/u/photo?v=1', photoVersion: '1' }))
    await waitFor(() => expect(getSchoolConfiguration).toHaveBeenCalled())
    expect(screen.queryByRole('button', { name: 'Change photo' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }))
    await waitFor(() => expect(photo.remove).toHaveBeenCalledWith(PERSONAS.student.id))
  })

  it('leaves staff and guardians free to add a photo whatever the school setting', () => {
    for (const persona of [PERSONAS.teacher, PERSONAS.parent, PERSONAS.orgAdmin]) {
      const view = renderPage(persona)
      expect(screen.getByRole('button', { name: 'Add photo' })).toBeInTheDocument()
      view.unmount()
    }
    expect(getSchoolConfiguration).not.toHaveBeenCalled()
  })

  it('never shows the account ID, and copies it for support', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    renderPage(PERSONAS.teacher)
    expect(screen.queryByText(PERSONAS.teacher.id)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Copy account ID for support' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(PERSONAS.teacher.id))
  })

  it('reads two-step from Cognito and links to turn it on', () => {
    renderPage(PERSONAS.teacher, profileOf(PERSONAS.teacher, { mfaEnabled: true }))
    expect(screen.getByRole('link', { name: /Two-step sign-in/ })).toHaveAttribute('href', '/settings/security')
    expect(screen.getByText('Off · Turn on')).toBeInTheDocument()
  })

  it('lists roles in words with their schools', () => {
    renderPage(PERSONAS.teacherAndParent)
    const roles = screen.getByRole('region', { name: 'Your roles' })
    expect(within(roles).getByText('Teacher')).toBeInTheDocument()
    expect(within(roles).getByText(SCHOOLS.scoggins.name)).toBeInTheDocument()
    expect(within(roles).getByText('Parent')).toBeInTheDocument()
  })
})
