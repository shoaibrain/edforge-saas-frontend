/// <reference types="@testing-library/jest-dom" />
/**
 * EditGuardianModal — component tests
 *
 * The defect (shoaibrain/edforge-saas-frontend#373 F2) was that nothing
 * consumed `editGuardianId`, so Edit Guardian was inert. These tests pin the
 * two behaviours that make the replacement modal correct rather than merely
 * present: it hydrates from the guardian matched by `guardianId`, and it
 * submits the WHOLE guardians array with only that entry replaced — spreading
 * the stored guardian so `guardianId`, `hasPortalAccess` and fields the form
 * does not expose survive the write.
 *
 * Only Modal/ModalFooter/Button are stubbed; the form controls are the real
 * @edforge/ui primitives, matching the EditDemographicsModal test pattern.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within, cleanup, fireEvent, waitFor } from '@testing-library/react'
import type * as EdforgeUi from '@edforge/ui'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'

const mutateAsyncSpy = vi.fn().mockResolvedValue({ studentId: 's-1' })
const toastSuccess = vi.fn()
const toastInfo = vi.fn()
vi.mock('sonner', () => ({ toast: { success: (...a: unknown[]) => toastSuccess(...a), error: vi.fn(), info: (...a: unknown[]) => toastInfo(...a) } }))
vi.mock('../../../../hooks', () => ({
  useUpdateStudent: () => ({
    mutateAsync: mutateAsyncSpy,
    isPending: false,
  }),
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

import { EditGuardianModal } from '../EditGuardianModal'
import { initI18n } from '@edforge/i18n'

// The discard question reads the real common strings.
initI18n()

const GUARDIAN_A = {
  guardianId: 'g-1',
  firstName: 'Bimala',
  lastName: 'Thapa',
  relationship: 'mother' as const,
  email: 'bimala@example.com',
  phone: '9800000001',
  isPrimary: true,
  canPickup: true,
  hasPortalAccess: true,
  occupation: 'Teacher',
  alternatePhone: '9800000009',
}

const GUARDIAN_B = {
  guardianId: 'g-2',
  firstName: 'Ramesh',
  lastName: 'Thapa',
  relationship: 'uncle' as const,
  email: 'ramesh@example.com',
  phone: '9800000002',
  isPrimary: false,
  canPickup: false,
  hasPortalAccess: false,
}

function makeStudent(overrides: Record<string, unknown> = {}): StudentProfileResponseDto {
  return {
    studentId: 's-1',
    fullName: 'Test Student',
    guardians: [GUARDIAN_A, GUARDIAN_B],
    ...overrides,
  } as StudentProfileResponseDto
}

describe('EditGuardianModal', () => {
  beforeEach(() => {
    readStudent.mockReset().mockResolvedValue(makeStudent())
    cleanup()
    mutateAsyncSpy.mockClear()
    toastSuccess.mockClear()
    toastInfo.mockClear()
  })

  it('hydrates the form from the guardian matched by guardianId', () => {
    render(
      <EditGuardianModal open onClose={() => {}} student={makeStudent()} guardianId="g-2" />,
    )

    expect(screen.getByDisplayValue('Ramesh')).toBeInTheDocument()
    expect(screen.getByDisplayValue('ramesh@example.com')).toBeInTheDocument()
    expect(screen.getByDisplayValue('9800000002')).toBeInTheDocument()
    // The other guardian's values must not leak into the form.
    expect(screen.queryByDisplayValue('Bimala')).toBeNull()
  })

  it('renders nothing when guardianId matches no guardian', () => {
    const { container } = render(
      <EditGuardianModal open onClose={() => {}} student={makeStudent()} guardianId="g-missing" />,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('replaces only the edited guardian and preserves its unexposed fields', async () => {
    const onClose = vi.fn()
    const { container } = render(
      <EditGuardianModal open onClose={onClose} student={makeStudent()} guardianId="g-1" />,
    )

    fireEvent.change(screen.getByDisplayValue('9800000001'), {
      target: { value: '9812345678' },
    })

    fireEvent.submit(container.querySelector('form')!)

    await waitFor(() => expect(mutateAsyncSpy).toHaveBeenCalledTimes(1))
    const { studentId, data } = mutateAsyncSpy.mock.calls[0][0]

    expect(studentId).toBe('s-1')
    // The whole array is submitted, not just the edited entry.
    expect(data.guardians).toHaveLength(2)

    const edited = data.guardians[0]
    expect(edited.phone).toBe('9812345678')
    expect(edited.guardianId).toBe('g-1')
    // Spread-first is what keeps these alive through the write.
    expect(edited.hasPortalAccess).toBe(true)
    expect(edited.occupation).toBe('Teacher')
    expect(edited.alternatePhone).toBe('9800000009')

    // The untouched guardian is passed through byte-identical.
    expect(data.guardians[1]).toEqual(GUARDIAN_B)

    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  it('says the guardian was saved, not the student', async () => {
    const { container } = render(
      <EditGuardianModal open onClose={() => {}} student={makeStudent()} guardianId="g-1" />,
    )
    fireEvent.submit(container.querySelector('form')!)
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Guardian saved'))
    expect(mutateAsyncSpy.mock.calls[0][0]).toMatchObject({ silent: true })
  })

  it('does not add "saved" when the reply lists fields left out', async () => {
    mutateAsyncSpy.mockResolvedValueOnce({ studentId: 's-1', notSavedFields: ['notes'] })
    const onClose = vi.fn()
    const { container } = render(
      <EditGuardianModal open onClose={onClose} student={makeStudent()} guardianId="g-1" />,
    )
    fireEvent.submit(container.querySelector('form')!)
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(toastSuccess).not.toHaveBeenCalled()
  })

  it('accepts a relationship outside the add-form subset', () => {
    // GUARDIAN_B is an 'uncle' — a value the enrolment form can produce but
    // AddGuardianModal's five-value enum cannot. It must still hydrate.
    render(
      <EditGuardianModal open onClose={() => {}} student={makeStudent()} guardianId="g-2" />,
    )
    expect(screen.getByRole('combobox', { name: /relationship/i })).toHaveDisplayValue('Uncle')
  })

  it('asks in the app before closing with unsaved changes, never with window.confirm (#470)', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm')
    const onClose = vi.fn()
    render(<EditGuardianModal open onClose={onClose} student={makeStudent()} guardianId="g-1" />)
    fireEvent.change(screen.getByDisplayValue('9800000001'), { target: { value: '9812345678' } })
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
    render(<EditGuardianModal open onClose={onClose} student={makeStudent()} guardianId="g-1" />)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('keeps what someone else changed meanwhile: the list and the fields not edited here', async () => {
    const added = { ...GUARDIAN_B, guardianId: 'g-3', firstName: 'Sita' }
    readStudent.mockResolvedValue(makeStudent({ guardians: [{ ...GUARDIAN_A, canPickup: false }, added] }))
    const { container } = render(<EditGuardianModal open onClose={() => {}} student={makeStudent()} guardianId="g-1" />)
    fireEvent.change(screen.getByDisplayValue('9800000001'), { target: { value: '9812345678' } })
    fireEvent.submit(container.querySelector('form')!)

    await waitFor(() => expect(mutateAsyncSpy).toHaveBeenCalledTimes(1))
    expect(mutateAsyncSpy.mock.calls[0][0].data.guardians).toEqual([{ ...GUARDIAN_A, canPickup: false, phone: '9812345678' }, added])
  })

  it('saves nothing for a guardian someone else has removed', async () => {
    readStudent.mockResolvedValue(makeStudent({ guardians: [GUARDIAN_B] }))
    const onClose = vi.fn()
    const { container } = render(<EditGuardianModal open onClose={onClose} student={makeStudent()} guardianId="g-1" />)
    fireEvent.submit(container.querySelector('form')!)
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(mutateAsyncSpy).not.toHaveBeenCalled()
  })

  it('names the version it read just before saving', async () => {
    readStudent.mockResolvedValue({ ...makeStudent(), version: 7 })
    const { container } = render(<EditGuardianModal open onClose={() => {}} student={makeStudent()} guardianId="g-1" />)
    fireEvent.change(screen.getByDisplayValue('9800000001'), { target: { value: '9812345678' } })
    fireEvent.submit(container.querySelector('form')!)
    await waitFor(() => expect(mutateAsyncSpy).toHaveBeenCalledTimes(1))
    expect(mutateAsyncSpy.mock.calls[0][0].data.expectedVersion).toBe(7)
  })

  it('does not write over a field someone else changed until Save is pressed again', async () => {
    readStudent.mockResolvedValue(makeStudent({ guardians: [{ ...GUARDIAN_A, phone: '9855555555' }, GUARDIAN_B] }))
    const onClose = vi.fn()
    const { container } = render(<EditGuardianModal open onClose={onClose} student={makeStudent()} guardianId="g-1" />)
    fireEvent.change(screen.getByDisplayValue('9800000001'), { target: { value: '9812345678' } })
    fireEvent.submit(container.querySelector('form')!)
    await waitFor(() => expect(toastInfo).toHaveBeenCalledTimes(1))
    expect(mutateAsyncSpy).not.toHaveBeenCalled()
    expect(screen.getByDisplayValue('9812345678')).toBeInTheDocument()

    fireEvent.submit(container.querySelector('form')!)
    await waitFor(() => expect(mutateAsyncSpy).toHaveBeenCalledTimes(1))
    expect(mutateAsyncSpy.mock.calls[0][0].data.guardians[0].phone).toBe('9812345678')
  })
})
