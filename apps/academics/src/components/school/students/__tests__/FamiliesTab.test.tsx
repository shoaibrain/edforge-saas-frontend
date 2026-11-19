/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { FamiliesTab } from '../FamiliesTab'

const createFamily = vi.fn()
const addMember = vi.fn()
const pending = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params, search: s, ...rest }: { children: ReactNode; to: string; params?: { studentId?: string }; search?: Record<string, string> }) => (
    <a href={`${to.replace('$studentId', params?.studentId ?? '')}${s ? `?${new URLSearchParams(s)}` : ''}`} {...rest}>{children}</a>
  ),
}))
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => ({ edit: true }) }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../common/UserAvatar', () => ({ UserAvatar: () => <span /> }))
vi.mock('../../../../lib/backend-pending', () => ({ backendPending: (...a: unknown[]) => pending(...a) }))
vi.mock('../../../../hooks/useFamily', () => ({
  useCreateFamily: () => ({ mutateAsync: createFamily }),
  useAddFamilyMember: () => ({ mutateAsync: addMember }),
}))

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
  for (const m of [createFamily, addMember, pending]) m.mockReset()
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
    render(<FamiliesTab />)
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
    render(<FamiliesTab />)
    const sug = screen.getByRole('region', { name: 'May be the same family' })
    expect(sug).toHaveTextContent('Abdul Ansari (Grade 2) and Ramesh Ansari (Grade 4) list the same guardian, Ojir Ansari.')
    expect(createFamily).not.toHaveBeenCalled()
    await user.click(within(sug).getByRole('button', { name: 'Review' }))
    await user.click(within(sug).getByRole('button', { name: 'Link as one family' }))
    expect(createFamily).toHaveBeenCalledWith({ schoolId: 'school-1', name: 'Ansari family', primaryContact: { name: 'Ojir Ansari', phone: undefined } })
    await waitFor(() => expect(addMember).toHaveBeenCalledTimes(2))
    expect(addMember).toHaveBeenCalledWith({ familyId: 'fam-new', data: { studentId: 'c' } })
    expect(addMember).toHaveBeenCalledWith({ familyId: 'fam-new', data: { studentId: 'd' } })
  })

  it('remembers Not a family for the session and says it is not saved yet', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<FamiliesTab />)
    await user.click(within(screen.getByRole('region', { name: 'May be the same family' })).getByRole('button', { name: 'Not a family' }))
    expect(screen.queryByRole('region', { name: 'May be the same family' })).not.toBeInTheDocument()
    expect(pending).toHaveBeenCalledWith('Not a family', ['Guardian roles, shared guardians, family search (edforge#1261)'])
    unmount()
    render(<FamiliesTab />)
    expect(screen.queryByRole('region', { name: 'May be the same family' })).not.toBeInTheDocument()
  })

  it('filters by size and search, and lists students with no guardian from the hero', async () => {
    const user = userEvent.setup()
    render(<FamiliesTab />)
    await user.click(screen.getByRole('button', { name: 'One child' }))
    expect(screen.getByText('No family matches.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'All families' }))
    await user.type(screen.getByLabelText('Search families'), 'aman')
    expect(screen.getByText('Gupta family')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /student with no guardian/ }))
    const list = screen.getByRole('heading', { name: 'student with no guardian' }).closest('section') as HTMLElement
    expect(list).toHaveTextContent('Ram Thapa')
    expect(within(list).getByRole('link', { name: 'Add a guardian' })).toHaveAttribute('href', '/students/e?tab=family')
  })

  it('with families off, shows a notice instead of cards and still suggests siblings without a link button', async () => {
    data = { ...data, familiesOn: false, families: [], familyOf: new Map() }
    const user = userEvent.setup()
    render(<FamiliesTab />)
    expect(screen.getByRole('note')).toHaveTextContent('Families are off for this school.')
    const sug = screen.getByRole('region', { name: 'May be the same family' })
    await user.click(within(sug).getAllByRole('button', { name: 'Review' })[0])
    expect(within(sug).queryByRole('button', { name: 'Link as one family' })).not.toBeInTheDocument()
    expect(sug).toHaveTextContent("Families are off for this school, so they can't be linked here.")
  })
})
