import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RemindTeachers } from '../RemindTeachers'

const mutate = vi.fn()
const toast = vi.fn()
let data: { results: { status: string }[] } | undefined

vi.mock('@edforge/api-client/hooks', () => ({ useRemindAttendance: () => ({ mutate, data, isPending: false }) }))
vi.mock('@edforge/ui', () => ({ useHigToast: () => toast }))
vi.mock('../../../../lib/shell-context', () => ({ useShell: () => ({ activeSchoolId: 's1' }) }))

describe('reminding teachers about a register', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    data = undefined
  })

  it('sends the day and the classes, and says when none could be told', async () => {
    mutate.mockImplementation((_input, { onSuccess }) => onSuccess({ results: [{ status: 'skipped' }] }))
    render(<RemindTeachers date="2027-02-10" sectionIds={['a', 'b']} />)
    await userEvent.click(screen.getByRole('button', { name: 'Remind the teachers' }))
    expect(mutate).toHaveBeenCalledWith({ date: '2027-02-10', sectionIds: ['a', 'b'] }, expect.anything())
    expect(toast).toHaveBeenCalledWith({ message: 'Couldn’t send the reminder.' })
  })

  it('says it is done once sent, or already sent today', () => {
    data = { results: [{ status: 'duplicate' }] }
    render(<RemindTeachers date="2027-02-10" sectionIds={['a']} />)
    expect(screen.getByRole('button', { name: 'Reminded' })).toBeDisabled()
  })
})
