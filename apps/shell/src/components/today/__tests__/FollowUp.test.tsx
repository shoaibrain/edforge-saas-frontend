/**
 * Students to follow up (R4B-3): read only when asked for, each student once
 * with the guardian to call.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'

const getFollowUps = vi.hoisted(() => vi.fn())
vi.mock('@edforge/finance-services', () => ({ useChildReach: (_school: string, id: string) => () => reach.value[id] ?? 'allowed' }))
const reach = vi.hoisted(() => ({ value: {} as Record<string, string> }))
vi.mock('../../../services/home.service', () => ({ FOLLOW_UPS_PAGE: 100, getFollowUps }))
vi.mock('../../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'Asia/Kathmandu', locale: 'en-US' }) }))

import { FollowUpSection } from '../FollowUp'

const rec = (studentId: string, studentName: string, status: string, extra: Record<string, unknown> = {}) => ({
  attendanceId: studentId, studentId, studentName, status, schoolId: 's1', date: '2026-12-07', attendanceType: 'daily', parentNotified: false, locationVerified: false, createdAt: '', updatedAt: '', ...extra,
})

function show(phone = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <FollowUpSection schoolId="s1" absent={2} phone={phone} />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  getFollowUps.mockReset()
  reach.value = {}
})

describe('Students to follow up', () => {
  it('reads nothing until asked, then lists each student with the guardian to call', async () => {
    getFollowUps.mockResolvedValue({
      items: [
        rec('b', 'Bina Thapa', 'late', { classroomName: 'Grade 4 B', guardianContact: { name: 'Ram Thapa', relationship: 'Father', phone: null, source: 'guardian' } }),
        rec('a', 'Asha Rai', 'absent', { classroomName: 'Grade 5 A', guardianContact: { name: 'Gita Rai', relationship: 'Mother', phone: '+977 980-1234567', source: 'contact' } }),
        rec('c', 'Chandra KC', 'absent', { guardianContact: null }),
      ],
      hasMore: false,
    })
    show()
    const region = screen.getByRole('region', { name: 'Students to follow up' })
    expect(within(region).getByText('2 absent')).toBeInTheDocument()
    expect(getFollowUps).not.toHaveBeenCalled()
    fireEvent.click(within(region).getByRole('button', { name: 'Show who' }))
    const list = await within(region).findByRole('list')
    expect(getFollowUps).toHaveBeenCalledWith('s1', expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), expect.anything())
    const rows = within(list).getAllByRole('listitem')
    expect(rows.map((r) => within(r).getAllByText(/./)[0]!.textContent)).toEqual(['Asha Rai', 'Chandra KC', 'Bina Thapa'])
    expect(within(rows[0]!).getByText('Grade 5 A · Absent')).toBeInTheDocument()
    expect(within(rows[0]!).getByRole('link', { name: 'Call Gita Rai about Asha Rai' })).toHaveAttribute('href', 'tel:+9779801234567')
    expect(within(rows[1]!).getByText('No guardian on file')).toBeInTheDocument()
    expect(within(rows[2]!).getByText('Ram Thapa (Father)')).toBeInTheDocument()
    expect(within(rows[2]!).getByText('No phone number')).toBeInTheDocument()
  })

  it('offers no number where a brother or sister is marked, or can\'t be checked', async () => {
    reach.value = { a: 'restricted', b: 'unchecked' }
    const contact = { name: 'Gita Rai', relationship: 'Mother', phone: '+977 980-1234567', source: 'contact' }
    getFollowUps.mockResolvedValue({ items: [rec('a', 'Asha Rai', 'absent', { guardianContact: contact }), rec('b', 'Bina Rai', 'absent', { guardianContact: contact })], hasMore: false })
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Show who' }))
    expect(await screen.findByText('Do not contact')).toBeInTheDocument()
    expect(screen.getByText('Ask the office before calling')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Call/ })).toBeNull()
    expect(screen.queryByText('+977 980-1234567')).toBeNull()
  })

  it('says when there are more than the first page', async () => {
    getFollowUps.mockResolvedValue({ items: [rec('a', 'Asha Rai', 'absent')], hasMore: true })
    show(true)
    fireEvent.click(screen.getByRole('button', { name: 'Show who' }))
    expect(await screen.findByText('The first 100 students. See the rest in Classrooms.')).toBeInTheDocument()
  })

  it('offers to try again when the list does not load', async () => {
    getFollowUps.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce({ items: [], hasMore: false })
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Show who' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('No one is absent or late today.')).toBeInTheDocument()
  })
})
