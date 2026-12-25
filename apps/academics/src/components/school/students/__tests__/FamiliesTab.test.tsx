/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, type AxiosResponse } from 'axios'
import { toast } from 'sonner'
import type { ReactNode } from 'react'
import { FamiliesTab } from '../FamiliesTab'

const createFamily = vi.fn()
const addMember = vi.fn()
const apiGet = vi.fn()
const apiPost = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params, search: s, ...rest }: { children: ReactNode; to: string; params?: { studentId?: string }; search?: Record<string, string> }) => (
    <a href={`${to.replace('$studentId', params?.studentId ?? '')}${s ? `?${new URLSearchParams(s)}` : ''}`} {...rest}>{children}</a>
  ),
}))
vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return { useResourcePermissions: () => ({ edit: true }), ABACContext: createContext({ user: { globalRole: 'TenantAdmin' } }) }
})
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
vi.mock('../../../../lib/api', () => ({ api: {}, apiGet: (...a: unknown[]) => apiGet(...a), apiPost: (...a: unknown[]) => apiPost(...a), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('../../../../hooks/useFamily', async () => ({
  ...(await vi.importActual<object>('../../../../hooks/useFamily')),
  useCreateFamily: () => ({ mutateAsync: createFamily }),
  useAddFamilyMember: () => ({ mutateAsync: addMember }),
}))

const envelope = (status: number, data: Record<string, unknown>) =>
  new AxiosError('Refused', 'ERR_BAD_REQUEST', undefined, undefined, { status, data: { statusCode: status, timestamp: '2026-11-24T00:00:00Z', path: '/academics/schools/school-1', ...data } } as AxiosResponse)

let dismissals: Array<{ key: string; studentIds: string[]; dismissedBy: string; dismissedAt: string }> = []
let searchPages: Record<string, unknown> = {}

function tab() {
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <FamiliesTab />
    </QueryClientProvider>
  )
}

const father = (last: string) => [{ firstName: 'Anil', lastName: last, relationship: 'father' }]
const students = [
  { studentId: 'a', firstName: 'Aastha', lastName: 'Gupta', currentGradeLevel: '7', status: 'active', studentNumber: 'S-1', guardians: father('Gupta') },
  { studentId: 'b', firstName: 'Aman', lastName: 'Gupta', currentGradeLevel: '5', status: 'active', studentNumber: 'S-2', guardians: father('Gupta') },
  { studentId: 'c', firstName: 'Abdul', lastName: 'Ansari', currentGradeLevel: '2', status: 'active', studentNumber: 'S-3', guardians: [{ firstName: 'Ojir', lastName: 'Ansari', relationship: 'father' }] },
  { studentId: 'd', firstName: 'Ramesh', lastName: 'Ansari', currentGradeLevel: '4', status: 'active', studentNumber: 'S-4', guardians: [{ firstName: 'Ojir', lastName: 'Ansari', relationship: 'father' }] },
  { studentId: 'e', firstName: 'Ram', lastName: 'Thapa', currentGradeLevel: '3', status: 'active', studentNumber: 'S-5', guardians: [] },
]
let data: Record<string, unknown>
vi.mock('../useStudentsData', () => ({ useStudentsData: () => data }))

beforeEach(() => {
  sessionStorage.clear()
  dismissals = []
  searchPages = {}
  for (const m of [createFamily, addMember, apiGet, apiPost]) m.mockReset()
  vi.mocked(toast.success).mockReset()
  vi.mocked(toast.error).mockReset()
  apiGet.mockImplementation(async (url: string, params?: { cursor?: string }) => {
    if (url === '/academics/schools/school-1/sibling-dismissals') return { items: dismissals, total: dismissals.length }
    if (url === '/academics/schools/school-1/families/search') {
      const page = searchPages[params?.cursor ?? 'first']
      if (page instanceof Error) throw page
      return page
    }
    throw new Error(`unexpected GET ${url}`)
  })
  apiPost.mockImplementation(async (_url: string, body: { studentIds: string[] }) => {
    const d = { key: [...body.studentIds].sort().join(','), studentIds: body.studentIds, dismissedBy: 'u', dismissedAt: '2026-11-24T00:00:00Z' }
    dismissals = [d, ...dismissals]
    return d
  })
  createFamily.mockResolvedValue({ id: 'fam-new' })
  addMember.mockResolvedValue(undefined)
  data = {
    students,
    duplicates: new Map(),
    familiesOn: true,
    families: [{ familyId: 'f1', name: 'Gupta family', contact: { name: 'Anil Gupta', phone: '9841000001' }, studentIds: ['a', 'b'] }],
    familyOf: new Map([['a', { familyId: 'f1', name: 'Gupta family' }], ['b', { familyId: 'f1', name: 'Gupta family' }]]),
    loading: { roster: false, families: false },
  }
})

describe('FamiliesTab', () => {
  it('shows households, leaves reach unknown, and lists each family with its contact and children', () => {
    render(tab())
    const hero = screen.getByRole('region', { name: 'Families at a glance' })
    expect(hero).toHaveTextContent('1household with 2 students')
    expect(hero).toHaveTextContent('1 has more than one child here')
    expect(hero).toHaveTextContent('—of students have a guardian with a phone')
    const card = within(screen.getByRole('list', { name: 'Families' })).getAllByRole('listitem')[0]
    expect(card).toHaveTextContent('Gupta family2 children · billed together')
    expect(within(card).getByRole('link', { name: /9841000001/ })).toHaveAttribute('href', 'tel:9841000001')
    expect(within(card).getAllByRole('link').map((l) => l.textContent)).toEqual(['9841000001', 'Aman Gupta', 'Aastha Gupta'])
  })

  it('suggests siblings who share a guardian and links them only when someone chooses to', async () => {
    const user = userEvent.setup()
    render(tab())
    const sug = await screen.findByRole('region', { name: 'May be the same family' })
    expect(sug).toHaveTextContent('Abdul Ansari (Grade 2) and Ramesh Ansari (Grade 4) have the same parents, Ojir Ansari.')
    expect(createFamily).not.toHaveBeenCalled()
    await user.click(within(sug).getByRole('button', { name: 'Review' }))
    await user.click(within(sug).getByRole('button', { name: 'Link as one family' }))
    expect(createFamily).toHaveBeenCalledWith({ schoolId: 'school-1', name: 'Ansari family', primaryContact: { name: 'Ojir Ansari', phone: undefined } })
    await waitFor(() => expect(addMember).toHaveBeenCalledTimes(2))
    expect(addMember).toHaveBeenCalledWith({ familyId: 'fam-new', data: { studentId: 'c' } })
    expect(addMember).toHaveBeenCalledWith({ familyId: 'fam-new', data: { studentId: 'd' } })
  })

  it('stores Not a family on the server for the school, not in the browser, and does not suggest it again', async () => {
    const user = userEvent.setup()
    const { unmount } = render(tab())
    await user.click(within(await screen.findByRole('region', { name: 'May be the same family' })).getByRole('button', { name: 'Not a family' }))
    expect(apiPost).toHaveBeenCalledWith('/academics/schools/school-1/sibling-dismissals', { studentIds: ['c', 'd'] })
    await waitFor(() => expect(screen.queryByRole('region', { name: 'May be the same family' })).not.toBeInTheDocument())
    expect(toast.success).toHaveBeenCalledWith("Marked as not a family. It won't be suggested again.")
    expect(sessionStorage.length).toBe(0)
    expect(localStorage.length).toBe(0)
    unmount()
    render(tab())
    await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/academics/schools/school-1/sibling-dismissals'))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'May be the same family' })).not.toBeInTheDocument())
  })

  it('keeps the suggestion and says why when the server refuses Not a family', async () => {
    apiPost.mockRejectedValue(envelope(404, { code: 'STUDENT_NOT_FOUND', message: 'Every student must be at this school', meta: { studentIds: ['d'] } }))
    const user = userEvent.setup()
    render(tab())
    await user.click(within(await screen.findByRole('region', { name: 'May be the same family' })).getByRole('button', { name: 'Not a family' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('One of these students is no longer at this school. Reload the page.'))
    expect(screen.getByRole('region', { name: 'May be the same family' })).toBeInTheDocument()
  })

  it('searches households on the server, shows a child in no family and hides a masked phone, and pages on', async () => {
    searchPages = {
      first: {
        items: [{ family: null, children: [{ studentId: 'e', firstName: 'Ram', lastName: 'Thapa', gradeLevel: '3', status: 'active' }], guardians: [{ key: 'k', firstName: 'Hari', lastName: 'Thapa', phone: '*******567', contactMasked: true, linkStatus: 'missing', students: [] }], matchedOn: ['guardian_phone'] }],
        hasMore: true,
        lastEvaluatedKey: 'c2',
        total: 2,
      },
      c2: {
        items: [{ family: { id: 'f1', schoolId: 'school-1', name: 'Gupta family', primaryContact: { name: 'Anil Gupta', phone: '9841000001' }, createdBy: 'u', createdAt: '', updatedAt: '' }, children: [{ studentId: 'a', firstName: 'Aastha', lastName: 'Gupta', gradeLevel: '7', status: 'active' }], guardians: [], matchedOn: ['guardian_phone'] }],
        hasMore: false,
        total: 2,
      },
    }
    const user = userEvent.setup()
    render(tab())
    await user.type(screen.getByLabelText('Search families'), '9801567')
    const card = await screen.findByText('Ram Thapa', { selector: 'b' })
    expect(apiGet).toHaveBeenCalledWith('/academics/schools/school-1/families/search', { q: '9801567', limit: 20 })
    const item = card.closest('li') as HTMLElement
    expect(item).toHaveTextContent('Not in a family yet')
    expect(item).toHaveTextContent('Matches guardian phone')
    expect(within(item).getByText('guardian.contactHidden')).toBeInTheDocument()
    expect(within(item).queryByText('*******567')).not.toBeInTheDocument()
    expect(screen.getByText(/Showing 1 of 2 households/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show more' }))
    expect(await screen.findByText('Gupta family', { selector: 'b' })).toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledWith('/academics/schools/school-1/families/search', { q: '9801567', limit: 20, cursor: 'c2' })
  })

  it('keeps the box and the households while a search typed letter by letter loads', async () => {
    const user = userEvent.setup()
    render(tab())
    const box = screen.getByRole('searchbox')
    expect(screen.getAllByText('Gupta family').length).toBeGreaterThan(0)
    let answer: (page: unknown) => void = () => {}
    apiGet.mockImplementation(async (url: string) =>
      url.endsWith('/families/search') ? new Promise((resolve) => (answer = resolve)) : { items: [], total: 0 },
    )
    await user.type(box, 'zz')
    await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/academics/schools/school-1/families/search', { q: 'zz', limit: 20 }))
    expect(box).toHaveFocus()
    expect(box).toHaveValue('zz')
    expect(screen.getAllByText('Gupta family').length).toBeGreaterThan(0)
    expect(screen.queryByText(/^Searching/)).not.toBeInTheDocument()
    answer({ items: [], hasMore: false, total: 0 })
    expect(await screen.findByText('No family matches.')).toBeInTheDocument()
  })

  it('gives a restricted guardian found by search no number', async () => {
    searchPages = {
      first: {
        items: [{ family: null, children: [{ studentId: 'e', firstName: 'Ram', lastName: 'Thapa', gradeLevel: '3', status: 'active' }], guardians: [{ key: 'k', firstName: 'Hari', lastName: 'Thapa', phone: '9841000009', contactMasked: false, contactRestricted: true, linkStatus: 'missing', students: [] }], matchedOn: ['child_name'] }],
        hasMore: false,
        total: 1,
      },
    }
    const user = userEvent.setup()
    render(tab())
    await user.type(screen.getByLabelText('Search families'), 'thapa')
    const item = (await screen.findByText('Ram Thapa', { selector: 'b' })).closest('li') as HTMLElement
    expect(item).toHaveTextContent('Hari Thapa')
    expect(within(item).getByText('guardian.contactRestricted')).toBeInTheDocument()
    expect(item).not.toHaveTextContent('9841000009')
    expect(item.querySelector('a[href^="tel:"]')).toBeNull()
  })

  it('says when the search is refused', async () => {
    searchPages = { first: envelope(403, { code: 'FAMILY_SEARCH_STAFF_ONLY', message: 'Family search is for school staff' }) }
    const user = userEvent.setup()
    render(tab())
    await user.type(screen.getByLabelText('Search families'), 'gupta')
    expect(await screen.findByText("The search didn't work: Families are visible to school staff only.")).toBeInTheDocument()
  })

  it('filters by size, and lists students with no guardian from the hero', async () => {
    const user = userEvent.setup()
    render(tab())
    await user.click(screen.getByRole('button', { name: 'One child' }))
    expect(screen.getByText('No family of this size.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'All families' }))
    expect(screen.getByText('Gupta family')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /student with no guardian/ }))
    const list = screen.getByRole('heading', { name: 'student with no guardian' }).closest('section') as HTMLElement
    expect(list).toHaveTextContent('Ram Thapa')
    expect(within(list).getByRole('link', { name: 'Add a guardian' })).toHaveAttribute('href', '/students/e?tab=family')
  })

  it('with families off, shows a notice instead of cards and still suggests siblings without a link button', async () => {
    data = { ...data, familiesOn: false, families: [], familyOf: new Map() }
    const user = userEvent.setup()
    render(tab())
    expect(screen.getByRole('note')).toHaveTextContent('Families are off for this school.')
    const sug = await screen.findByRole('region', { name: 'May be the same family' })
    await user.click(within(sug).getAllByRole('button', { name: 'Review' })[0])
    expect(within(sug).queryByRole('button', { name: 'Link as one family' })).not.toBeInTheDocument()
    expect(sug).toHaveTextContent("Families are off for this school, so they can't be linked here.")
    expect(within(sug).queryByRole('button', { name: 'Not a family' })).not.toBeInTheDocument()
  })
})
