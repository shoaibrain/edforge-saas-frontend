/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import { getPageActions, getPhoneChrome } from '@edforge/config/phone-chrome'
import { resetViewport, setLandscapePhone, setPhone } from '../../../../../../test-utils/phone'
import StaffPage from '../../staff'
import { leave, roster, staff } from './phone'

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  roster: vi.fn(),
  search: {} as Record<string, unknown>,
  lead: true,
  admin: true,
  remind: { mutate: vi.fn(), isPending: false, variables: undefined as string | undefined },
  toast: { success: vi.fn(), error: vi.fn() },
}))

vi.mock('@edforge/api-client/photos', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useApiImage: (path: string | null | undefined) => (path ? `blob:${path}` : null),
}))
vi.mock('@tanstack/react-router', async () => (await import('./phone')).routerMock(h.navigate, () => h.search))
vi.mock('@edforge/abac', async () => ({ ...(await vi.importActual<object>('@edforge/abac')), useIsSchoolLead: () => h.lead, useIsTenantAdmin: () => h.admin }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../hooks/useStaffRights', () => ({ useStaffRights: () => ({ canAddStaff: h.admin, canEditStaff: h.admin, canDecideLeave: h.lead, seesConfidential: h.lead }) }))
vi.mock('../../../hooks/usePeopleData', () => ({ usePeopleRoster: () => h.roster() }))
vi.mock('../../../hooks/useStaff', async () => ({ ...(await vi.importActual<object>('../../../hooks/useStaff')), useSendInvitation: () => h.remind }))
vi.mock('../../../components/staff/GiveLoginDialog', () => ({
  GiveLoginDialog: ({ staff: who, onClose }: { staff: { firstName: string; lastSurname: string }; onClose: () => void }) => (
    <div role="dialog" aria-label={`Give login to ${who.firstName} ${who.lastSurname}`}>
      <button type="button" onClick={onClose}>
        Close
      </button>
    </div>
  ),
}))
vi.mock('sonner', () => ({ toast: h.toast }))

const people = [
  staff({ staffId: 'anita', firstName: 'Anita', lastSurname: 'Gurung', title: 'class teacher of 5 A' }),
  staff({ staffId: 'bimala', firstName: 'Bimala', lastSurname: 'Karki', accessStatus: 'invited', phone: '9841 22 33 44' }),
  staff({ staffId: 'dipesh', firstName: 'Dipesh', lastSurname: 'Maharjan', role: 'admin_staff' }),
]

const photoImg = (src: string) => Array.from(document.querySelectorAll('img')).find((img) => img.getAttribute('src') === src)

describe('Staff on a phone (P2)', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  afterEach(() => resetViewport())
  beforeEach(() => {
    vi.clearAllMocks()
    h.search = {}
    h.lead = true
    h.admin = true
    h.remind.isPending = false
    h.remind.variables = undefined
    setPhone()
    h.roster.mockReturnValue(roster(people, [leave({ leaveId: 'l1', staffId: 'anita' })]))
  })

  it('for anyone but a leader, groups rows by job family, one exception badge each, and pushes the person, upright or on its side', () => {
    h.lead = false
    setLandscapePhone()
    render(<StaffPage />)
    expect(getPhoneChrome()).toMatchObject({ chrome: 'root' })
    expect(screen.getByText('3 on staff · 2 working today')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Search staff')).toBeInTheDocument()
    const teachers = screen.getByRole('region', { name: 'Teachers · 2' })
    expect(within(teachers).getByRole('link', { name: /Anita Gurung/ })).toHaveAttribute('href', '/people/staff/anita')
    expect(within(teachers).getByRole('link', { name: /Anita Gurung/ })).toHaveTextContent('On leave')
    // Sign-in is a leader's concern: the badge is not on anyone else's rows.
    expect(within(teachers).getByRole('link', { name: /Bimala Karki/ })).not.toHaveTextContent("Can't sign in")
    expect(teachers.querySelector('[data-initials="AG"]')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByRole('region', { name: 'Office · 1' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Needs you' })).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  })

  it('shows a staff member’s own photo on their row, in its 96px copy (A-1, FS-10)', () => {
    h.roster.mockReturnValue(roster([staff({ staffId: 'anita', firstName: 'Anita', lastSurname: 'Gurung', photoUrl: '/staff/anita/photo?v=2' }), people[1]]))
    render(<StaffPage />)
    expect(photoImg('blob:/staff/anita/photo?v=2&size=96')).toBeTruthy()
  })

  it('filters by Sign-in and Role in one sheet, counting the rows it then shows: OR within, AND across', async () => {
    const user = userEvent.setup()
    render(<StaffPage />)
    await user.click(screen.getByRole('button', { name: 'Filters' }))
    const sheet = await screen.findByRole('dialog', { name: 'Filters' })
    expect(within(within(sheet).getByRole('group', { name: 'Sign-in' })).getAllByRole('checkbox').map((c) => c.textContent)).toEqual(['Can’t sign in yet', 'Signed in'])
    expect(within(within(sheet).getByRole('group', { name: 'Role' })).getAllByRole('checkbox').map((c) => c.textContent)).toEqual(['Teachers', 'Office'])
    expect(within(sheet).getByRole('button', { name: 'Show 3 results' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('checkbox', { name: 'Can’t sign in yet' }))
    expect(within(sheet).getByRole('button', { name: 'Show 1 result' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('checkbox', { name: 'Office' }))
    expect(within(sheet).getByRole('button', { name: 'Show 0 results' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('checkbox', { name: 'Signed in' }))
    expect(within(sheet).getByRole('button', { name: 'Show 1 result' })).toBeInTheDocument()
    expect(h.navigate).not.toHaveBeenCalled()
    await user.click(within(sheet).getByRole('button', { name: 'Show 1 result' }))
    expect(h.navigate).toHaveBeenCalledTimes(1)
    expect(h.navigate.mock.calls[0][0].search(h.search)).toMatchObject({ filters: 'signin:cant,signed;role:office', flag: undefined, login: undefined, job: undefined, chip: undefined })
  })

  it('opens the People overview’s "Invited" link as the Can’t sign in yet chip', async () => {
    h.search = { flag: 'invited' }
    const user = userEvent.setup()
    render(<StaffPage />)
    expect(screen.getByRole('link', { name: /Bimala Karki/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Anita Gurung/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove filter Can’t sign in yet' }))
    expect(h.navigate.mock.calls[0][0].search(h.search)).toMatchObject({ filters: undefined, flag: undefined })
  })

  it('searches from 2 characters, once typing pauses for 300 ms (S13-14)', () => {
    vi.useFakeTimers()
    try {
      render(<StaffPage />)
      const box = screen.getByPlaceholderText('Search staff')
      fireEvent.change(box, { target: { value: 'b' } })
      act(() => void vi.advanceTimersByTime(1000))
      expect(h.navigate).not.toHaveBeenCalled()
      fireEvent.change(box, { target: { value: 'bi' } })
      act(() => void vi.advanceTimersByTime(299))
      fireEvent.change(box, { target: { value: 'bim' } })
      act(() => void vi.advanceTimersByTime(299))
      expect(h.navigate).not.toHaveBeenCalled()
      act(() => void vi.advanceTimersByTime(1))
      expect(h.navigate).toHaveBeenCalledTimes(1)
      expect(h.navigate.mock.calls[0][0].search(h.search)).toMatchObject({ q: 'bim' })
    } finally {
      vi.useRealTimers()
    }
  })

  it('finds people by phone number and says when nobody matches', async () => {
    h.search = { q: '98412233' }
    const { unmount } = render(<StaffPage />)
    expect(screen.getByRole('link', { name: /Bimala Karki/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Anita Gurung/ })).not.toBeInTheDocument()
    unmount()
    h.search = { q: 'zzz' }
    const user = userEvent.setup()
    render(<StaffPage />)
    expect(screen.getByText('No staff match these filters')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(h.navigate.mock.calls[0][0].search(h.search)).toMatchObject({ q: undefined, filters: undefined })
  })
})

describe('Staff upright for a leader (board E2)', () => {
  // Neutral names only: Staff 01 to Staff 06.
  const team = [
    staff({ staffId: 's1', firstName: 'Staff', lastSurname: '01', accessStatus: 'none', userId: undefined }),
    staff({ staffId: 's2', firstName: 'Staff', lastSurname: '02', accessStatus: 'invited', role: 'admin_staff' }),
    staff({ staffId: 's3', firstName: 'Staff', lastSurname: '03', accessStatus: 'disabled' }),
    staff({ staffId: 's4', firstName: 'Staff', lastSurname: '04' }),
    staff({ staffId: 's5', firstName: 'Staff', lastSurname: '05', role: 'admin_staff' }),
    staff({ staffId: 's6', firstName: 'Staff', lastSurname: '06', accessStatus: 'none', userId: undefined, employmentStatus: 'suspended' }),
  ]
  const section = (name: string) => screen.getByRole('region', { name })

  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  afterEach(() => resetViewport())
  beforeEach(() => {
    vi.clearAllMocks()
    h.search = {}
    h.lead = true
    h.admin = true
    h.remind.isPending = false
    h.remind.variables = undefined
    setPhone()
    h.roster.mockReturnValue(roster(team))
  })

  it('puts who can’t sign in yet first, then Signed in with its count; no summary line and no job families', () => {
    render(<StaffPage />)
    expect(section('Can’t sign in yet').compareDocumentPosition(section('Signed in · 2')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const cant = within(section('Can’t sign in yet')).getAllByRole('link')
    expect(cant.map((r) => r.querySelector('[class*="line-clamp-2"]')?.textContent)).toEqual(['Staff 01', 'Staff 02', 'Staff 03', 'Staff 06'])
    expect(cant[0]).toHaveAttribute('href', '/people/staff/s1')
    expect(within(section('Signed in · 2')).getAllByRole('link')).toHaveLength(2)
    expect(screen.queryByText(/on staff ·/)).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /^Teachers/ })).not.toBeInTheDocument()
    expect(screen.queryByText("Can't sign in")).not.toBeInTheDocument()
  })

  it('gives an admin an Invite pill where there is no sign-in and a Remind pill where the invite is waiting, beside the row’s link', () => {
    render(<StaffPage />)
    const cant = section('Can’t sign in yet')
    const invite = within(cant).getByRole('button', { name: 'Invite Staff 01' })
    expect(invite).toHaveTextContent('Invite')
    expect(within(invite).getByText('Invite')).toHaveClass('bg-[rgb(var(--state-info-bg))]')
    expect(invite).toHaveClass('min-h-11', 'min-w-11')
    expect(within(cant).getByRole('link', { name: /Staff 01/ })).not.toContainElement(invite)
    const remind = within(cant).getByRole('button', { name: 'Remind Staff 02' })
    expect(within(remind).getByText('Remind')).toHaveClass('bg-[rgb(var(--state-warning-bg))]')
    // Sign-in turned off, or suspended: nothing to send.
    expect(within(cant).queryByRole('button', { name: /Staff 03|Staff 06/ })).not.toBeInTheDocument()
    expect(within(cant).getByRole('link', { name: /Staff 06/ })).toHaveTextContent('Suspended')
    expect(within(section('Signed in · 2')).queryAllByRole('button')).toHaveLength(0)
  })

  it('opens Give login for Invite and sends the invitation again for Remind, saying how it went', async () => {
    const user = userEvent.setup()
    render(<StaffPage />)
    await user.click(screen.getByRole('button', { name: 'Invite Staff 01' }))
    expect(screen.getByRole('dialog', { name: 'Give login to Staff 01' })).toBeInTheDocument()
    expect(h.navigate).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Remind Staff 02' }))
    expect(h.remind.mutate).toHaveBeenCalledWith('user-s2', expect.any(Object))
    const { onSuccess, onError } = h.remind.mutate.mock.calls[0][1]
    onSuccess()
    expect(h.toast.success).toHaveBeenCalledWith('Invite sent again to Staff 02')
    onError()
    expect(h.toast.error).toHaveBeenCalledWith('The invite could not be sent')
    expect(h.navigate).not.toHaveBeenCalled()
  })

  it('holds the Remind pill while it sends', () => {
    h.remind.isPending = true
    h.remind.variables = 'user-s2'
    render(<StaffPage />)
    expect(screen.getByRole('button', { name: 'Remind Staff 02' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Invite Staff 01' })).toBeEnabled()
  })

  it('shows a leader who is not an admin the sections without pills, and everyone else the job families', () => {
    h.admin = false
    const { unmount } = render(<StaffPage />)
    expect(section('Can’t sign in yet')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^(Invite|Remind) / })).not.toBeInTheDocument()
    unmount()
    h.lead = false
    render(<StaffPage />)
    expect(screen.queryByRole('region', { name: 'Can’t sign in yet' })).not.toBeInTheDocument()
    expect(section('Teachers · 4')).toBeInTheDocument()
    expect(screen.getByText('6 on staff · 5 working today')).toBeInTheDocument()
  })

  it('keeps the job families where no one’s sign-in is known', () => {
    h.roster.mockReturnValue(roster(team.map((p) => ({ ...p, accessStatus: undefined }))))
    render(<StaffPage />)
    expect(screen.queryByRole('region', { name: 'Can’t sign in yet' })).not.toBeInTheDocument()
    expect(section('Teachers · 4')).toBeInTheDocument()
  })

  it('puts Add at the top bar\'s end for whoever may add staff, filled, and leaves it out of the list (kit `.pact`)', () => {
    const { unmount } = render(<StaffPage />)
    const [add] = getPageActions()?.actions ?? []
    expect(add).toMatchObject({ label: 'Add staff', short: 'Add', kind: 'filled' })
    add.onPress?.()
    expect(h.navigate).toHaveBeenCalledWith({ to: '/staff/new' })
    expect(screen.queryByRole('link', { name: 'Add staff' })).not.toBeInTheDocument()
    unmount()
    h.admin = false
    render(<StaffPage />)
    expect(getPageActions()).toBeNull()
  })

  it('narrows to one section with the Sign-in filter', () => {
    h.search = { filters: 'signin:signed' }
    render(<StaffPage />)
    expect(screen.queryByRole('region', { name: 'Can’t sign in yet' })).not.toBeInTheDocument()
    expect(within(section('Signed in · 2')).getAllByRole('link')).toHaveLength(2)
  })

  it('opens the overview’s “left, still signs in” link on the person who left, with a chip that says so', async () => {
    const gone = staff({ staffId: 's7', firstName: 'Staff', lastSurname: '07', employmentStatus: 'terminated', terminationDate: '2026-10-01', accessStatus: 'active' })
    h.roster.mockReturnValue(roster([...team, gone]))
    h.search = { flag: 'leftlogin' }
    const user = userEvent.setup()
    const { unmount } = render(<StaffPage />)
    expect(screen.getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual(['/people/staff/s7'])
    expect(screen.getByRole('link', { name: /Staff 07/ })).toHaveTextContent('Left')
    await user.click(screen.getByRole('button', { name: 'Remove filter Left, but can still sign in' }))
    expect(h.navigate.mock.calls[0][0].search(h.search)).toMatchObject({ filters: undefined, flag: undefined })
    unmount()
    // Without the chip, the list is who is on staff: the person who left is not in it.
    h.search = {}
    render(<StaffPage />)
    expect(screen.queryByRole('link', { name: /Staff 07/ })).not.toBeInTheDocument()
  })

  it('drops an older link’s chip it has no option for from the address, so nothing narrows without a chip', () => {
    h.search = { chip: 'leave' }
    render(<StaffPage />)
    expect(h.navigate).toHaveBeenCalledTimes(1)
    expect(h.navigate.mock.calls[0][0]).toMatchObject({ to: '/staff', replace: true })
    expect(h.navigate.mock.calls[0][0].search(h.search)).toEqual({ chip: undefined })
    expect(within(section('Signed in · 2')).getAllByRole('link')).toHaveLength(2)
  })

  it('heads the sections in Nepali, with Devanagari digits', async () => {
    await initI18n().changeLanguage('ne')
    try {
      render(<StaffPage />)
      expect(section('अझै साइन इन गर्न सक्दैनन्')).toBeInTheDocument()
      expect(section('साइन इन गरेका · २')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Staff 01 लाई निम्तो दिनुहोस्' })).toHaveTextContent('निम्तो')
    } finally {
      await initI18n().changeLanguage('en')
    }
  })

  it('shows 25 rows, then Show 25 more, with the page in the URL (S8-03)', async () => {
    const user = userEvent.setup()
    h.lead = false
    setLandscapePhone()
    const crowd = Array.from({ length: 30 }, (_, i) => staff({ staffId: `t${String(i).padStart(2, '0')}`, firstName: `T${String(i).padStart(2, '0')}` }))
    h.roster.mockReturnValue(roster(crowd))
    const { unmount } = render(<StaffPage />)
    expect(screen.getAllByRole('link', { name: /^T\d\d Rai/ })).toHaveLength(25)
    expect(screen.getByRole('region', { name: 'Teachers · 30' })).toBeInTheDocument()
    expect(screen.getByText('25 of 30')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show 5 more' }))
    expect(h.navigate.mock.calls.at(-1)![0].search({})).toMatchObject({ page: 2 })
    unmount()
    h.search = { page: 2 }
    render(<StaffPage />)
    expect(screen.getAllByRole('link', { name: /^T\d\d Rai/ })).toHaveLength(30)
    expect(screen.queryByRole('button', { name: /more/ })).not.toBeInTheDocument()
  })
})
