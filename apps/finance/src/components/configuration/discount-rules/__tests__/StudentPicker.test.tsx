import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const h = vi.hoisted(() => ({ search: vi.fn() }))
vi.mock('@edforge/finance-services', () => ({ searchStudents: (...a: unknown[]) => h.search(...a) }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (key: string, o?: Record<string, unknown>) => (o ? `${key} ${JSON.stringify(o)}` : key), i18n: { language: 'en' } }),
}))

import { StudentPicker } from '../StudentPicker'

const ROWS = [
  { studentId: 'stu-1-aaaaaaa', fullName: 'Anita Rai', studentNumber: 'S-001', currentGradeLevel: 'Grade 6' },
  { studentId: 'stu-2-bbbbbbb', fullName: 'Bipin Shah', studentNumber: 'S-002', currentGradeLevel: 'Grade 7' },
]

const renderPicker = (props: Partial<Parameters<typeof StudentPicker>[0]> = {}) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <StudentPicker schoolId="school-1" selected={[]} onChange={vi.fn()} max={500} label="Students" {...props} />
    </QueryClientProvider>,
  )

beforeEach(() => {
  h.search.mockReset()
  h.search.mockResolvedValue(ROWS)
})

afterEach(cleanup)

describe('StudentPicker', () => {
  it('does not search under 2 characters', async () => {
    renderPicker()
    const input = screen.getByRole('searchbox')
    fireEvent.change(input, { target: { value: 'a' } })
    await act(() => new Promise((r) => setTimeout(r, 300)))
    expect(h.search).not.toHaveBeenCalled()
  })

  it('adds a chip when a result is picked', async () => {
    const onChange = vi.fn()
    const { rerender } = renderPicker({ onChange })
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'an' } })
    const option = await screen.findByRole('option', { name: /Anita Rai/ })
    fireEvent.click(option)
    expect(onChange).toHaveBeenCalledWith(['stu-1-aaaaaaa'])
    rerender(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <StudentPicker schoolId="school-1" selected={['stu-1-aaaaaaa']} onChange={vi.fn()} max={500} label="Students" />
      </QueryClientProvider>,
    )
    expect(screen.getByRole('button', { name: 'discountRules.form.remove {"name":"Anita Rai"}' })).toBeTruthy()
  })

  it('removes a chip', async () => {
    const onChange = vi.fn()
    renderPicker({ selected: ['stu-1-aaaaaaa'], onChange, names: { 'stu-1-aaaaaaa': 'Anita Rai' } })
    fireEvent.click(screen.getByRole('button', { name: 'discountRules.form.remove {"name":"Anita Rai"}' }))
    expect(onChange).toHaveBeenCalledWith([])
  })

  it('stops adding at max', async () => {
    const onChange = vi.fn()
    renderPicker({ selected: ['stu-x-ccccccc'], onChange, max: 1 })
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'an' } })
    const option = await screen.findByRole('option', { name: /Anita Rai/ })
    expect((option as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(option)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('shows no matches when a search returns nothing', async () => {
    h.search.mockResolvedValue([])
    renderPicker()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zz' } })
    await waitFor(() => expect(screen.getByText('discountRules.form.noMatches')).toBeTruthy())
  })
})
