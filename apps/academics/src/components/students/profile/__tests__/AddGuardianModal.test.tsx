/// <reference types="@testing-library/jest-dom" />
/**
 * AddGuardianModal: adding a guardian appends to the student's guardians and
 * says the guardian was added, not that the student was updated.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within, cleanup, fireEvent, waitFor } from '@testing-library/react'
import type * as EdforgeUi from '@edforge/ui'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'

const mutateAsyncSpy = vi.fn().mockResolvedValue({ studentId: 's-1' })
const toastSuccess = vi.fn()
vi.mock('sonner', () => ({ toast: { success: (...a: unknown[]) => toastSuccess(...a), error: vi.fn() } }))
vi.mock('../../../../hooks', () => ({
  useUpdateStudent: () => ({ mutateAsync: mutateAsyncSpy, isPending: false }),
}))
// The guardians are read again before a save.
const readStudent = vi.fn()
vi.mock('../../../../services/academics.service', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getStudent: (...a: unknown[]) => readStudent(...a),
}))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'sch-1' }))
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
import { initI18n } from '@edforge/i18n'

// The discard question reads the real common strings.
initI18n()

const student = { studentId: 's-1', fullName: 'Test Student', guardians: [] } as unknown as StudentProfileResponseDto

describe('AddGuardianModal', () => {
  beforeEach(() => {
    readStudent.mockReset().mockResolvedValue(student)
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

  it('asks in the app before closing with unsaved changes, never with window.confirm (#470)', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm')
    const onClose = vi.fn()
    const { container } = render(<AddGuardianModal open onClose={onClose} student={student} />)
    fireEvent.change(container.querySelector('input[name="firstName"]')!, { target: { value: 'Bimala' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    const ask = await screen.findByRole('alertdialog', { name: 'Discard your changes?' })
    fireEvent.click(within(ask).getByRole('button', { name: 'Keep editing' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Discard' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(confirmSpy).not.toHaveBeenCalled()
    confirmSpy.mockRestore()
  })

  it('closes at once when nothing changed', () => {
    const onClose = vi.fn()
    render(<AddGuardianModal open onClose={onClose} student={student} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('offers no save when the guardians were left out, so the list is never replaced', () => {
    const omitted = { studentId: 's-1', fullName: 'Test Student', withheldFields: ['guardians'] } as unknown as StudentProfileResponseDto
    const { container } = render(<AddGuardianModal open onClose={() => {}} student={omitted} />)
    expect(container.querySelector('form')).toBeNull()
  })

  it('adds to the guardians as they are now, not as the page opened', async () => {
    const sita = { guardianId: 'g-9', firstName: 'Sita', lastName: 'Thapa' }
    readStudent.mockResolvedValue({ ...student, guardians: [sita] })
    const { container } = render(<AddGuardianModal open onClose={() => {}} student={student} />)
    const field = (name: string) => container.querySelector(`input[name="${name}"]`) as HTMLInputElement
    fireEvent.change(field('firstName'), { target: { value: 'Bimala' } })
    fireEvent.change(field('lastName'), { target: { value: 'Thapa' } })
    fireEvent.change(field('phone'), { target: { value: '9800000001' } })
    fireEvent.submit(container.querySelector('form')!)
    await waitFor(() => expect(mutateAsyncSpy).toHaveBeenCalled())
    expect(mutateAsyncSpy.mock.calls[0][0].data.guardians).toEqual([sita, expect.objectContaining({ firstName: 'Bimala' })])
  })
})
