/// <reference types="@testing-library/jest-dom" />
/**
 * Demographics sheet: the server cannot clear a field once it is set (a blank
 * field is left out of the PATCH), so the sheet never offers a clear it cannot
 * make, and never sends a poverty flag that disagrees with a stored scholarship.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { listDescriptorUris, type StudentProfileResponseDto } from '@aibrains/shared-types'

const mutateAsync = vi.hoisted(() => vi.fn(async (_input: unknown) => ({})))
vi.mock('../../../../hooks/useStudents', () => ({ useUpdateStudentDescriptors: () => ({ mutateAsync, isPending: false }) }))

import { DemographicsSheet } from '../DemographicsSheet'

const [sex] = listDescriptorUris('SexDescriptor')
const student = (own: Partial<StudentProfileResponseDto> = {}) => ({ studentId: 'stu-1', fullName: 'Asha Rai', ...own }) as StudentProfileResponseDto
const open = (own?: Partial<StudentProfileResponseDto>) => render(<DemographicsSheet student={student(own)} schoolId="school-1" onClose={() => undefined} />)
const sexSelect = () => screen.getByRole('button', { name: /^Sex/ })
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save' }))

describe('Demographics sheet', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    cleanup()
    mutateAsync.mockClear()
  })

  it('offers "Not set" for a field nobody has set', () => {
    open()
    fireEvent.click(sexSelect())
    expect(screen.getByRole('option', { name: 'Not set' })).toBeInTheDocument()
    expect(screen.queryByText(/can be changed here, but not cleared/)).not.toBeInTheDocument()
  })

  it('does not offer "Not set" once a value is saved, and says a saved choice cannot be cleared', () => {
    open({ sexDescriptor: sex })
    fireEvent.click(sexSelect())
    expect(screen.queryByRole('option', { name: 'Not set' })).not.toBeInTheDocument()
    expect(screen.getByText('A saved choice can be changed here, but not cleared.')).toBeInTheDocument()
  })

  it('keeps below-the-poverty-line on while a scholarship is recorded, so no inconsistent PATCH can be sent', async () => {
    open({ belowPovertyLine: true, scholarshipCategory: 'Dalit' })
    const box = screen.getByRole('checkbox', { name: 'Family below the poverty line' })
    expect(box).toBeChecked()
    expect(box).toBeDisabled()
    expect(screen.getByText(/stays on\.$/)).toBeInTheDocument()
  })

  it('refuses a blank scholarship category over a saved one and sends nothing', async () => {
    open({ belowPovertyLine: true, scholarshipCategory: 'Dalit' })
    const field = screen.getByDisplayValue('Dalit')
    fireEvent.change(field, { target: { value: '   ' } })
    save()
    expect(await screen.findByText('A saved category can be changed here, but not cleared.', { selector: '[role="alert"], p, span' })).toBeInTheDocument()
    expect(mutateAsync).not.toHaveBeenCalled()
  })

  it('changes a saved scholarship category without clearing it', async () => {
    open({ belowPovertyLine: true, scholarshipCategory: 'Dalit' })
    fireEvent.change(screen.getByDisplayValue('Dalit'), { target: { value: 'Janajati' } })
    save()
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
    expect(mutateAsync.mock.calls[0]![0]).toMatchObject({ studentId: 'stu-1', schoolId: 'school-1', data: { belowPovertyLine: true, scholarshipCategory: 'Janajati' } })
  })

  it('lets a family with no scholarship untick below-the-poverty-line, sending false and no category', async () => {
    open({ belowPovertyLine: true })
    const box = screen.getByRole('checkbox', { name: 'Family below the poverty line' })
    expect(box).toBeEnabled()
    fireEvent.click(box)
    save()
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
    const data = (mutateAsync.mock.calls[0]![0] as { data: Record<string, unknown> }).data
    expect(data.belowPovertyLine).toBe(false)
    expect(data).not.toHaveProperty('scholarshipCategory')
  })

  it('does not send a category typed and then hidden by unticking the flag', async () => {
    open()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Family below the poverty line' }))
    fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('Scholarship category'), { target: { value: 'Dalit' } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Family below the poverty line' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Transferred in from another school' }))
    save()
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
    const data = (mutateAsync.mock.calls[0]![0] as { data: Record<string, unknown> }).data
    expect(data).not.toHaveProperty('scholarshipCategory')
    expect(data.belowPovertyLine).toBe(false)
  })
})
