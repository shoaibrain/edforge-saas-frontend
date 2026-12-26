/** Typing in the discount rule's student picker over a slow connection. */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const students = vi.fn()
vi.mock('@edforge/finance-services', async (original) => ({ ...(await original<object>()), searchStudents: (...a: unknown[]) => students(...a) }))

import { StudentPicker } from '../StudentPicker'

afterEach(() => cleanup())

it('asks once per pause and keeps the matches while the next words load', async () => {
  students.mockImplementation((_s, q: string) => new Promise((resolve) => setTimeout(() => resolve([{ studentId: q, fullName: `Match ${q}` }]), 600)))
  const user = userEvent.setup({ delay: 40 })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <StudentPicker schoolId="s1" selected={[]} onChange={() => {}} max={5} label="Students" />
    </QueryClientProvider>,
  )
  const box = screen.getByRole('searchbox')
  await user.type(box, 'sita')
  expect(await screen.findByText('Match sita', undefined, { timeout: 3000 })).toBeInTheDocument()
  expect(students).toHaveBeenCalledTimes(1)
  await user.type(box, ' rai')
  await waitFor(() => expect(students).toHaveBeenCalledTimes(2), { timeout: 2000 })
  expect(screen.getByText('Match sita')).toBeInTheDocument()
  expect(box).toHaveFocus()
  expect(box).toHaveValue('sita rai')
})
