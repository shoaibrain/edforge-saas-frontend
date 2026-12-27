/** Admit a student: what comes from a sibling's family, and what leaves with it. */
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { useAdmitDraft, type AdmitForm } from '../admit/useAdmitDraft'
import { FamilyStep } from '../admit/FamilyStep'
import { usePhoneMatch } from '../admit/usePhoneMatch'

const sibling = vi.hoisted(() => ({
  lastName: 'Carter',
  guardians: [
    { firstName: 'Dana', lastName: 'Carter', relationship: 'mother', isPrimary: true, canPickup: true, phone: '5550100200' },
    { firstName: 'Lee', lastName: 'Carter', relationship: 'father', canPickup: false, contactRestricted: true, phone: '5550100300' },
  ],
}))
const read = vi.hoisted(() => ({ data: undefined as unknown, isError: false, refetch: vi.fn(), asked: [] as unknown[] }))
const family = vi.hoisted(() => ({ data: undefined as unknown, isError: false, refetch: vi.fn(), asked: [] as unknown[] }))
const search = vi.hoisted(() => vi.fn())
const admitted = vi.hoisted(() => vi.fn())
const createFamily = vi.hoisted(() => vi.fn())
const addMember = vi.hoisted(() => vi.fn())
const idle = vi.hoisted(() => () => ({ mutate: () => {}, mutateAsync: () => Promise.resolve({}) }))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}))
vi.mock('@edforge/abac', () => ({ useAcadFlag: () => false }))
vi.mock('../../../../hooks/useStudents', () => ({
  useStudent: (asked: { studentId: string }) => {
    if (asked.studentId !== 'sib') return { data: undefined }
    read.asked.push(asked)
    return { data: read.data, isError: read.isError, refetch: read.refetch }
  },
  useAdmitStudent: () => ({ mutateAsync: admitted }),
  useCheckDuplicate: idle,
  useCreateEnrollment: idle,
  useCreateStudent: idle,
  useLinkSharedContact: idle,
}))
vi.mock('../../../../services/academics.service', () => ({ searchFamilies: search, getStudent: vi.fn(), enrollStudentInSection: vi.fn(), parseApiError: () => ({}) }))
vi.mock('../../../../hooks/useFamily', () => ({
  useAddFamilyMember: () => ({ mutateAsync: addMember }),
  useCreateFamily: () => ({ mutateAsync: createFamily }),
  useStudentFamily: (studentId: string, schoolId: string, options: { enabled?: boolean }) => {
    if (options.enabled) family.asked.push({ studentId, schoolId })
    return options.enabled ? family : { data: undefined, isError: false, refetch: family.refetch }
  },
}))

const useForm = () => useAdmitDraft({ schoolId: 's', today: '2026-12-25', yearId: 'y', familiesOn: false, classesWithRegister: () => [], t: (k) => k })
const useFamiliesForm = () => useAdmitDraft({ schoolId: 's', today: '2026-12-25', yearId: 'y', familiesOn: true, classesWithRegister: () => [], t: (k) => k })

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>

beforeEach(() => {
  read.data = sibling
  read.isError = false
  read.asked.length = 0
  search.mockReset().mockResolvedValue({ items: [] })
  admitted.mockReset()
})

async function linked() {
  const hook = renderHook(useForm, { wrapper })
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

/** A number on two families: the second one's parent is marked no contact. */
const twoFamilies = {
  items: [
    { matchedOn: ['guardian_phone'], children: [{ studentId: 'a', firstName: 'Ava', lastName: 'Reed', status: 'active' }], guardians: [{ firstName: 'Kim', lastName: 'Reed', phone: '5550100300', students: [] }] },
    { matchedOn: ['guardian_phone'], children: [{ studentId: 'sib', firstName: 'Ethan', lastName: 'Carter', status: 'active' }], guardians: [{ firstName: 'Lee', lastName: 'Carter', phone: '+1 555 010 0300', contactRestricted: true, students: [] }] },
  ],
}

function link(form: () => AdmitForm) {
  act(() => {
    form().setLinked('linked')
    form().set({ siblingId: 'sib', familyMode: 'join' })
  })
}

describe('a page opened from a sibling’s record', () => {
  it('keeps the link, the parents and the no-contact mark while the mobile is typed', async () => {
    let form!: AdmitForm
    function Step() {
      form = useAdmitDraft({ schoolId: 's', today: '2026-12-25', yearId: 'y', familiesOn: false, classesWithRegister: () => [], t: (k) => k, siblingId: 'sib' })
      return <FamilyStep form={form} match={{ parent: 'Kim Reed', relationship: 'mother', restricted: false, children: 1, child: { studentId: 'a', firstName: 'Ava', lastName: 'Reed' } }} failed={false} />
    }
    render(<Step />, { wrapper })
    await waitFor(() => expect(form.parents).toBe('read'))
    fireEvent.change(screen.getByRole('textbox', { name: /mobile/i }), { target: { value: '5550100999' } })
    expect(form.draft.siblingId).toBe('sib')
    expect(form.draft.familyMode).toBe('join')
    expect(form.draft.motherName).toBe('Dana Carter')
    expect(form.draft.guardians.some((g) => g.contactRestricted)).toBe(true)
    expect(screen.getByText('Contact restricted')).toBeInTheDocument()
    // Another family's child on that number is not offered as the one already linked.
    expect(screen.queryByText(/Ava/)).not.toBeInTheDocument()
  })
})

describe('the parents of a linked brother or sister', () => {
  it('are read with the school named, which a school-scoped reader needs', async () => {
    await linked()
    expect(read.asked.at(-1)).toMatchObject({ studentId: 'sib', schoolId: 's' })
  })

  it.each([
    ['the read fails', undefined, true],
    ['the record carries no parents', { lastName: 'Carter' }, false],
  ])('are never called linked, and nothing is admitted, when %s', async (_why, data, isError) => {
    read.data = data
    read.isError = isError
    let form!: AdmitForm
    function Step() {
      form = useForm()
      return <FamilyStep form={form} match={{ parent: 'Dana Carter', relationship: 'mother', restricted: false, children: 1, child: { studentId: 'sib', firstName: 'Ethan', lastName: 'Carter' } }} failed={false} />
    }
    render(<Step />, { wrapper })
    link(() => form)
    expect(form.parents).toBe('failed')
    expect(screen.getByRole('alert')).toHaveTextContent("couldn't be read")
    expect(screen.queryByText(/Linked as/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(read.refetch).toHaveBeenCalled()
    await act(() => form.admit(undefined))
    await act(() => form.saveForLater())
    expect(admitted).not.toHaveBeenCalled()
  })

  it('are being read until they arrive', () => {
    read.data = undefined
    const hook = renderHook(useForm, { wrapper })
    link(() => hook.result.current)
    expect(hook.result.current.parents).toBe('reading')
  })
})

describe('a number that belongs to a parent marked no contact', () => {
  it('is found on any family that holds it, not only the one offered', async () => {
    search.mockResolvedValue(twoFamilies)
    const hook = renderHook(() => usePhoneMatch('s', '5550100300'), { wrapper })
    await waitFor(() => expect(hook.result.current.asked).toBe(true))
    expect(hook.result.current.restricted).toBe(true)
    expect(hook.result.current.match?.parent).toBe('Kim Reed')
  })

  it('is marked on the parent it names', async () => {
    search.mockResolvedValue({ items: [twoFamilies.items[1]] })
    const hook = renderHook(() => usePhoneMatch('s', '5550100300'), { wrapper })
    await waitFor(() => expect(hook.result.current.match?.restricted).toBe(true))
    let form!: AdmitForm
    function Step() {
      form = useForm()
      return <FamilyStep form={form} match={hook.result.current.match} failed={false} />
    }
    render(<Step />, { wrapper })
    expect(screen.getByText('Contact restricted')).toBeInTheDocument()
  })

  it('is given to no other parent once the family is linked', async () => {
    const own = { ...sibling, guardians: [{ firstName: 'Dana', lastName: 'Carter', relationship: 'mother', isPrimary: true, canPickup: true }, sibling.guardians[1]] }
    read.data = own
    const { result } = renderHook(useForm, { wrapper })
    act(() => result.current.setPhone('5550100300'))
    link(() => result.current)
    await waitFor(() => expect(result.current.draft.fatherName).toBe('Lee Carter'))
    expect(result.current.withheld(result.current.phone)).toBe(true)
    expect(result.current.draft.guardians.find((g) => g.isPrimary)).toMatchObject({ firstName: 'Dana', phone: '' })
  })

  it('is not used for a new family either', async () => {
    search.mockResolvedValue({ items: [twoFamilies.items[1]] })
    const { result } = renderHook(useForm, { wrapper })
    act(() => {
      result.current.setPhone('5550100300')
      result.current.set({ motherName: 'Nora Lane' })
      result.current.setLinked('different')
    })
    await waitFor(() => expect(result.current.lookup.asked).toBe(true))
    expect(result.current.draft.guardians.map((g) => g.phone)).toEqual([''])
  })
})

describe('the family a brother or sister already has', () => {
  beforeEach(() => {
    family.data = { family: { id: 'fam-250' }, siblings: [] }
    family.isError = false
    family.asked.length = 0
    createFamily.mockReset()
    addMember.mockReset()
    admitted.mockResolvedValue({ studentId: 'new-1', studentNumber: 'S-1' })
  })

  async function admitSibling() {
    const hook = renderHook(useFamiliesForm, { wrapper })
    act(() => hook.result.current.set({ firstName: 'Ava', lastName: 'Carter', gradeLevel: '4' }))
    link(() => hook.result.current)
    await waitFor(() => expect(hook.result.current.draft.fatherName).toBe('Lee Carter'))
    await act(() => hook.result.current.admit(undefined))
    return hook
  }

  it('is joined, whatever the school’s family list holds, and no second family is made', async () => {
    await admitSibling()
    expect(family.asked.at(-1)).toEqual({ studentId: 'sib', schoolId: 's' })
    expect(admitted.mock.calls[0]![0].body.family).toEqual({ familyId: 'fam-250' })
    expect(createFamily).not.toHaveBeenCalled()
  })

  it('is made only when the child has none', async () => {
    family.data = { family: null, siblings: [] }
    await admitSibling()
    expect(admitted.mock.calls[0]![0].body.family).toHaveProperty('create')
  })

  it('has to be known before the admission goes on', async () => {
    family.data = undefined
    family.isError = true
    const hook = renderHook(useFamiliesForm, { wrapper })
    link(() => hook.result.current)
    expect(hook.result.current.parents).toBe('failed')
    await act(() => hook.result.current.admit(undefined))
    expect(admitted).not.toHaveBeenCalled()
    act(() => hook.result.current.readParentsAgain())
    expect(family.refetch).toHaveBeenCalled()
  })
})
