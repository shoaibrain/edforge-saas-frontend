/** Admit a student: what comes from a sibling's family, and what leaves with it. */
import type { ReactNode } from 'react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { useAdmitDraft, type AdmitForm } from '../admit/useAdmitDraft'
import { FamilyStep } from '../admit/FamilyStep'

const sibling = vi.hoisted(() => ({
  lastName: 'Carter',
  guardians: [
    { firstName: 'Dana', lastName: 'Carter', relationship: 'mother', isPrimary: true, canPickup: true, phone: '5550100200' },
    { firstName: 'Lee', lastName: 'Carter', relationship: 'father', canPickup: false, contactRestricted: true, phone: '5550100300' },
  ],
}))
const idle = vi.hoisted(() => () => ({ mutate: () => {}, mutateAsync: () => Promise.resolve({}) }))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}))
vi.mock('@edforge/abac', () => ({ useAcadFlag: () => false }))
vi.mock('../../../../hooks/useStudents', () => ({
  useStudent: ({ studentId }: { studentId: string }) => ({ data: studentId === 'sib' ? sibling : undefined }),
  useAdmitStudent: idle,
  useCheckDuplicate: idle,
  useCreateEnrollment: idle,
  useCreateStudent: idle,
  useLinkSharedContact: idle,
}))
vi.mock('../../../../hooks/useFamily', () => ({ useAddFamilyMember: idle, useCreateFamily: idle }))

const useForm = () => useAdmitDraft({ schoolId: 's', today: '2026-12-25', yearId: 'y', familiesOn: false, familyIdOf: () => undefined, t: (k) => k })

async function linked() {
  const hook = renderHook(useForm)
  act(() => {
    hook.result.current.setLinked('linked')
    hook.result.current.set({ siblingId: 'sib', familyMode: 'join' })
  })
  await waitFor(() => expect(hook.result.current.draft.fatherName).toBe('Lee Carter'))
  return hook
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

describe('a sibling’s family', () => {
  it('leaves nothing behind when the office says it is a different family', async () => {
    const { result } = await linked()
    act(() => result.current.unlink())
    expect(result.current.draft.fatherName).toBe('')
    expect(result.current.draft.motherName).toBe('')
    expect(result.current.draft.guardians.every((g) => !g.firstName)).toBe(true)
  })

  it('does not add a guardian back by name once they are left out', async () => {
    const { result } = await linked()
    act(() => result.current.setIncluded(1, false))
    expect(result.current.draft.guardians[1]!.include).toBe(false)
    expect(result.current.draft.fatherName).toBe('')
  })

  it('shows who comes with the family, and reads their names from the record', async () => {
    let form!: AdmitForm
    function Step() {
      form = useForm()
      return <FamilyStep form={form} match={null} failed={false} />
    }
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Step />
      </QueryClientProvider>,
    )
    act(() => form.setPhone('5550100200'))
    act(() => {
      form.setLinked('linked')
      form.set({ siblingId: 'sib', familyMode: 'join' })
    })
    expect(await screen.findByText('Contact restricted')).toBeInTheDocument()
    expect(screen.queryByText(/5550100300/)).not.toBeInTheDocument()
    expect(document.getElementById('admit-mother')).toHaveAttribute('readonly')
    fireEvent.change(screen.getByRole('textbox', { name: /mobile/i }), { target: { value: '5550100999' } })
    expect(screen.queryByText('Contact restricted')).not.toBeInTheDocument()
    expect(document.getElementById('admit-mother')).toHaveValue('')
  })
})
