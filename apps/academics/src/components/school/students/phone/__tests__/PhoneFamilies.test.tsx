/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { resetViewport, setPhone } from '../../../../../../../../test-utils/phone'
import { PhoneFamilies } from '../PhoneFamilies'

const useFamilySearch = vi.fn()

vi.mock('@tanstack/react-router', async () => (await import('./router')).routerMock())
vi.mock('../../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../../hooks/useDebounce', () => ({ useDebounce: (v: string) => v }))
vi.mock('../../useStudentsData', () => ({
  useStudentsData: () => {
    throw new Error('the phone must not drain the roster')
  },
}))
vi.mock('../../../../../hooks/useFamily', () => ({
  useCanListFamilies: () => true,
  useFamilies: () => ({
    isLoading: false,
    isError: false,
    data: {
      hasMore: false,
      items: [
        { id: 'f2', name: 'Tamang family', primaryContact: { name: 'Prakash Tamang', phone: '9800000001' } },
        { id: 'f1', name: 'Gurung family', primaryContact: { name: 'Dipa Gurung' } },
      ],
    },
  }),
  useFamilySearch: (_s: string, term: string, o: { enabled: boolean }) => useFamilySearch(term, o),
}))

describe('Families on a phone (S3)', () => {
  beforeEach(() => {
    setPhone()
    useFamilySearch.mockReturnValue({ data: undefined, isLoading: false, isError: false, hasNextPage: false })
  })
  afterEach(() => resetViewport())

  it('lists households by name with their contact, flags a missing phone and pushes a family', () => {
    render(<PhoneFamilies />)
    expect(screen.getByRole('heading', { name: 'Families', level: 1 })).toBeInTheDocument()
    expect(screen.getByText('2 households')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Students' })).toHaveAttribute('href', '/academics/students')
    const list = screen.getByRole('region', { name: 'Families' })
    const rows = within(list).getAllByRole('link')
    expect(rows[0]).toHaveTextContent('Gurung family')
    expect(within(rows[0]).getByText('no phone on file')).toBeInTheDocument()
    expect(rows[1]).toHaveAttribute('href', '/academics/students?tab=families&family=f2')
    expect(screen.queryByText(/can the school reach/i)).not.toBeInTheDocument()
  })

  it('searches households on the server from two characters', async () => {
    useFamilySearch.mockImplementation((term: string) =>
      term === 'ta'
        ? {
            isLoading: false,
            isError: false,
            hasNextPage: false,
            data: {
              pages: [
                {
                  items: [
                    {
                      family: { id: 'f2', name: 'Tamang family', primaryContact: { name: 'Prakash Tamang' } },
                      children: [
                        { studentId: 's1', firstName: 'Bikash', lastName: 'Tamang', gradeLevel: '5', status: 'active' },
                        { studentId: 's2', firstName: 'Sunita', lastName: 'Tamang', gradeLevel: '1', status: 'active' },
                      ],
                      guardians: [],
                      matchedOn: ['family_name'],
                    },
                  ],
                },
              ],
            },
          }
        : { data: undefined, isLoading: false, isError: false, hasNextPage: false },
    )
    const user = userEvent.setup()
    render(<PhoneFamilies />)
    await user.type(screen.getByRole('searchbox'), 'ta')
    const matches = await screen.findByRole('region', { name: 'Matches' })
    expect(within(matches).getByRole('link', { name: /Tamang family/ })).toHaveAttribute('href', '/academics/students?tab=families&family=f2')
    expect(within(matches).getByText('2 children · Grades 1, 5')).toBeInTheDocument()
    expect(useFamilySearch).toHaveBeenLastCalledWith('ta', { enabled: true })
  })
})
