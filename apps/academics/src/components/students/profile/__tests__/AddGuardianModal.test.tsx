/// <reference types="@testing-library/jest-dom" />
/**
 * AddGuardianModal: adding a guardian appends to the student's guardians and
 * says the guardian was added, not that the student was updated.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, cleanup, fireEvent, waitFor } from '@testing-library/react'
import type * as EdforgeUi from '@edforge/ui'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'

const mutateAsyncSpy = vi.fn().mockResolvedValue({ studentId: 's-1' })
const toastSuccess = vi.fn()
vi.mock('sonner', () => ({ toast: { success: (...a: unknown[]) => toastSuccess(...a), error: vi.fn() } }))
vi.mock('../../../../hooks', () => ({
  useUpdateStudent: () => ({ mutateAsync: mutateAsyncSpy, isPending: false }),
}))
vi.mock('@edforge/forms', () => ({
  useTenantContext: () => ({ archetype: 'PABSON', country: 'NPL' }),
}))
vi.mock('@edforge/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof EdforgeUi>()),
  Modal: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  ModalFooter: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Button: ({ children, ...rest }: React.ComponentProps<'button'>) => <button {...rest}>{children}</button>,
}))

import { AddGuardianModal } from '../AddGuardianModal'

const student = { studentId: 's-1', fullName: 'Test Student', guardians: [] } as unknown as StudentProfileResponseDto

describe('AddGuardianModal', () => {
  beforeEach(() => {
    cleanup()
    mutateAsyncSpy.mockClear()
    toastSuccess.mockClear()
  })

  it('appends the guardian and says the guardian was added', async () => {
    const onClose = vi.fn()
    const { container } = render(<AddGuardianModal open onClose={onClose} student={student} />)
    const field = (name: string) => container.querySelector(`input[name="${name}"]`) as HTMLInputElement
    fireEvent.change(field('firstName'), { target: { value: 'Bimala' } })
    fireEvent.change(field('lastName'), { target: { value: 'Thapa' } })
    fireEvent.change(field('phone'), { target: { value: '9800000001' } })
    fireEvent.submit(container.querySelector('form')!)

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Guardian added'))
    const call = mutateAsyncSpy.mock.calls[0][0]
    expect(call).toMatchObject({ studentId: 's-1', silent: true })
    expect(call.data.guardians).toEqual([expect.objectContaining({ firstName: 'Bimala', lastName: 'Thapa', phone: '9800000001' })])
    expect(onClose).toHaveBeenCalled()
  })
})
