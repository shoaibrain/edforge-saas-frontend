/// <reference types="@testing-library/jest-dom" />
/** A "no contact" mark on a brother's or sister's record also covers this child's guardian cards. */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, cleanup, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'

vi.mock('../FamilyGroupPanel', () => ({ FamilyGroupPanel: () => null }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('../../../../hooks/usePresenceSummary', () => ({ usePresenceSummary: () => ({ data: undefined }) }))
vi.mock('../../../../hooks/useFamily', () => ({ useStudentFamily: () => ({ data: { siblings: [{ studentId: 's-2' }] } }) }))
const getStudent = vi.hoisted(() => vi.fn())
vi.mock('../../../../services/academics.service', async (original) => ({ ...(await original<object>()), getStudent }))

import { FamilyTab } from '../FamilyTab'

const ram = { firstName: 'Ram', lastName: 'Rai', phone: '+9779800000001' }
const student = {
  studentId: 's-1',
  schoolId: 'school-1',
  firstName: 'Nisha',
  lastName: 'Rai',
  guardians: [{ ...ram, guardianId: 'g-1', relationship: 'father', isPrimary: true, email: 'ram@example.test' }],
  emergencyContacts: [
    { name: 'Ram Rai', relationship: 'father', phone: '9800000001', priority: 1 },
    { name: 'Gita Rai', relationship: 'aunt', phone: '+9779800000009', priority: 2 },
  ],
} as unknown as StudentProfileResponseDto

/** As the server answers: a read that names no school is refused to a school role. */
const sibling = (marked: boolean) => (_id: string, schoolId?: string) =>
  schoolId ? Promise.resolve({ guardians: [{ ...ram, contactRestricted: marked }] }) : Promise.reject(new Error('400'))

const show = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: 3 } } })
  return render(
    <QueryClientProvider client={client}>
      <FamilyTab student={student} schoolId="school-1" canEdit={false} />
    </QueryClientProvider>,
  )
}
const links = (container: HTMLElement) => [...container.querySelectorAll('a[href^="tel:"], a[href^="mailto:"]')].map((a) => a.getAttribute('href'))

afterEach(() => {
  cleanup()
  getStudent.mockReset()
})

describe('FamilyTab and the brothers’ and sisters’ records', () => {
  it('withholds the marked parent on the card and as emergency contact, and keeps the aunt', async () => {
    getStudent.mockImplementation(sibling(true))
    const { container } = show()
    await waitFor(() => expect(links(container)).toEqual(['tel:+9779800000009']))
    expect(screen.getAllByText('guardian.contactRestricted')).toHaveLength(2)
    expect(getStudent).toHaveBeenCalledWith('s-2', 'school-1')
  })

  it('offers everything as before when the sibling’s record carries no mark', async () => {
    getStudent.mockImplementation(sibling(false))
    const { container } = show()
    await waitFor(() => expect(links(container)).toContain('tel:+9779800000001'))
    expect(links(container)).toHaveLength(4)
  })

  it('offers nothing while the sibling’s record is being read', () => {
    getStudent.mockImplementation(() => new Promise(() => {}))
    const { container } = show()
    expect(links(container)).toEqual([])
  })

  it('offers nothing and says to ask the office when the sibling’s record is refused', async () => {
    getStudent.mockRejectedValue(new Error('404'))
    const { container } = show()
    await waitFor(() => expect(screen.getAllByText('guardian.askOffice').length).toBeGreaterThan(0), { timeout: 8000 })
    expect(links(container)).toEqual([])
  }, 12000)
})
