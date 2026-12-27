/**
 * The admit form's state and the one admission it makes: the draft, the sibling
 * whose family the child joins, the server's duplicate check, and Admit or Save
 * for later. The rules and request bodies are `lib/school/admission`.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import type { StudentResponseDto } from '@aibrains/shared-types'
import { isCode, readApiError } from '@edforge/api-client/errors'
import { IdempotencyKeys } from '@edforge/api-client/idempotency'
import { toast } from 'sonner'
import { useAcadFlag } from '@edforge/abac'
import { useAdmitStudent, useCheckDuplicate, useCreateEnrollment, useCreateStudent, useLinkSharedContact, useStudent } from '../../../../hooks/useStudents'
import { useAddFamilyMember, useCreateFamily, useStudentFamily } from '../../../../hooks/useFamily'
import { GRADE_LEVEL_DESCRIPTORS } from '../../../../schemas/edfi-descriptors'
import { enrollStudentInSection, getStudent, parseApiError, type CreateEnrollmentDto, type CreateStudentDto } from '../../../../services/academics.service'
import { studentRefusal } from '../../../../lib/student-refusals'
import { sameNumber, usePhoneMatch } from './usePhoneMatch'
import {
  admissionBody,
  emptyDraft,
  emptyGuardian,
  enrollmentPayload,
  familyContactGuardian, guardiansFromSibling,
  parentsFromGuardians,
  sharedGuardianPairs,
  studentPayload,
  type AdmissionDraft,
  type ServerDuplicate,
} from '../../../../lib/school/admission'
import type { AdmissionFamily } from '../../../../types/wave1'

type Translate = (key: string, values?: Record<string, unknown>) => string

/** Whose number was typed, when the family is new to the school. */
export type PhoneOwner = 'mother' | 'father'

export interface Admitted {
  studentId: string
  name: string
  firstName: string
  number: string | null
  grade: string
  sectionId: string | null
  /** The student is admitted but the class list did not take them. */
  sectionFailed: boolean
  /** The other classes of the section that did not take them, by name. */
  notJoined: string[]
  /** The brother or sister whose family the child really joined; null when none or the link failed. */
  linkedTo: string | null
}

function split(full: string): { firstName: string; lastName: string } {
  const parts = full.trim().split(/\s+/)
  return { firstName: parts.slice(0, -1).join(' ') || parts[0], lastName: parts.length > 1 ? parts[parts.length - 1] : parts[0] }
}

export function useAdmitDraft({
  schoolId,
  today,
  yearId,
  finishId,
  siblingId,
  familiesOn,
  classesWithRegister,
  t,
}: {
  schoolId: string
  today: string
  yearId: string | undefined
  finishId?: string
  siblingId?: string
  familiesOn: boolean
  /** The classes that go with the register class; a `leftOut` one is only named as not added. */
  classesWithRegister: (sectionId: string) => ReadonlyArray<{ sectionId: string; name: string; leftOut?: boolean }>
  t: Translate
}) {
  const navigate = useNavigate()
  const [draft, setDraft] = useState<AdmissionDraft>(() => ({ ...emptyDraft(today), familyMode: siblingId ? 'join' : 'new', siblingId: siblingId ?? null }))
  const [preferredName, setPreferredName] = useState('')
  const [phone, setPhone] = useState('')
  const [owner, setOwner] = useState<PhoneOwner>('mother')
  /** The office's answer to "is this a brother or sister?"; null until asked and answered. */
  const [linked, setLinked] = useState<'linked' | 'different' | null>(siblingId ? 'linked' : null)
  const [sectionId, setSectionId] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)
  const [possible, setPossible] = useState<Array<{ studentId: string; status?: string }> | null>(null)
  const [admitted, setAdmitted] = useState<Admitted | null>(null)
  const requestIds = useRef(new IdempotencyKeys()).current

  const set = (patch: Partial<AdmissionDraft>) => {
    setDraft((d) => ({ ...d, ...patch }))
    setFieldErrors((prev) => {
      if (Object.keys(prev).length === 0) return prev
      const next = { ...prev }
      for (const k of Object.keys(patch)) delete next[k]
      return next
    })
  }

  /** The number changed, or this is a different family: nothing carried from the other family may stay. */
  const unlink = () => {
    if (!draft.siblingId) return
    set({ siblingId: null, familyMode: 'new', guardians: emptyDraft(today).guardians, fatherName: '', motherName: '' })
  }

  /** The page was opened from this brother's or sister's record: typing a number does not undo that. */
  const openedWithSibling = !!siblingId && draft.siblingId === siblingId
  const typeNumber = (value: string) => {
    setPhone(value)
    if (openedWithSibling) return
    setLinked(null)
    unlink()
  }

  /** A carried guardian left out takes their name field with them, so they are not added back by name. */
  const setIncluded = (index: number, include: boolean) => {
    const g = draft.guardians[index]
    if (!g) return
    const name = `${g.firstName} ${g.lastName}`.trim()
    const field = g.relationship === 'father' ? 'fatherName' : g.relationship === 'mother' ? 'motherName' : null
    set({
      guardians: draft.guardians.map((x, i) => (i === index ? { ...x, include } : x)),
      ...(field && { [field]: include ? name : '' }),
    })
  }

  const finishing = useStudent({ studentId: finishId ?? '', schoolId, enabled: !!finishId })
  const finishStudent = finishing.data
  useEffect(() => {
    if (!finishStudent) return
    setDraft((d) => ({
      ...d,
      firstName: finishStudent.firstName,
      lastName: finishStudent.lastName,
      gender: (finishStudent.gender === 'prefer_not_to_say' ? '' : finishStudent.gender) as AdmissionDraft['gender'],
      dateOfBirth: finishStudent.dateOfBirth,
      gradeLevel: finishStudent.currentGradeLevel,
      familyMode: 'new',
      guardians: guardiansFromSibling(finishStudent.guardians ?? []).map((g) => ({ ...g, fromFamily: false })),
    }))
    // A guardian marked no contact never fills the Mobile box, the family search or the card.
    setPhone(familyContactGuardian(guardiansFromSibling(finishStudent.guardians ?? []).filter((g) => g.phone))?.phone ?? '')
    setLinked('different')
  }, [finishStudent])

  const sibling = useStudent({ studentId: draft.siblingId ?? '', schoolId, enabled: !!draft.siblingId })
  // A record with no guardian list (the child has left this school) was not read.
  const siblingData = sibling.data && Array.isArray(sibling.data.guardians) && sibling.data.guardians.length > 0 ? sibling.data : undefined
  // Asked of the server for this one child: the school's family list stops at 200.
  const siblingFamily = useStudentFamily(draft.siblingId ?? '', schoolId, { enabled: familiesOn && !!draft.siblingId })
  const siblingFamilyId = siblingFamily.data?.family?.id
  const familyUnread = familiesOn && !siblingFamily.data
  /** The parents and family behind the linked brother or sister. Nothing is admitted or saved without them. */
  const parents: 'none' | 'reading' | 'failed' | 'read' = !draft.siblingId
    ? 'none'
    : siblingData && !familyUnread
      ? 'read'
      : sibling.isError || (!!sibling.data && !siblingData) || (familiesOn && siblingFamily.isError)
        ? 'failed'
        : 'reading'
  useEffect(() => {
    if (!siblingData) return
    const parents = parentsFromGuardians(siblingData.guardians ?? [])
    setDraft((d) => ({
      ...d,
      familyMode: 'join',
      guardians: guardiansFromSibling(siblingData.guardians ?? []),
      lastName: d.lastName || siblingData.lastName,
      fatherName: parents.fatherName || d.fatherName,
      motherName: parents.motherName || d.motherName,
    }))
  }, [siblingData])

  const lookup = usePhoneMatch(schoolId, phone)
  /** A number that belongs to a parent marked no contact: never shown, printed or given to another guardian. */
  const withheld = (number: string) => (lookup.restricted && sameNumber(number, phone)) || draft.guardians.some((g) => g.contactRestricted && sameNumber(g.phone, number))
  const mobile = withheld(phone) ? '' : phone

  /** A new family's contact is the parent whose number was typed; the other parent is kept by name. */
  const guardians = (() => {
    if (draft.familyMode === 'join' && draft.siblingId) {
      return draft.guardians.map((g) => (g.isPrimary && !g.phone ? { ...g, phone: mobile } : g))
    }
    if (finishStudent && draft.guardians.some((g) => g.phone)) return draft.guardians
    const named: PhoneOwner | null = draft.motherName.trim() && draft.fatherName.trim() ? owner : draft.motherName.trim() ? 'mother' : draft.fatherName.trim() ? 'father' : null
    if (!named) return [{ ...emptyGuardian('mother'), isPrimary: true, phone: mobile }]
    return [{ ...emptyGuardian(named), ...split(named === 'mother' ? draft.motherName : draft.fatherName), phone: mobile, isPrimary: true, canPickup: draft.collects.includes(named) }]
  })()
  const full: AdmissionDraft = { ...draft, guardians }

  const check = useCheckDuplicate()
  const [duplicates, setDuplicates] = useState<ServerDuplicate[]>([])
  const [duplicatesAsked, setDuplicatesAsked] = useState(false)
  const { firstName, lastName, dateOfBirth } = draft
  useEffect(() => {
    setDuplicatesAsked(false)
    if (finishId || firstName.trim().length < 2 || lastName.trim().length < 2 || !dateOfBirth || !schoolId) {
      setDuplicates([])
      return
    }
    const id = setTimeout(() => {
      check.mutate(
        { firstName: firstName.trim(), lastName: lastName.trim(), dateOfBirth, schoolId },
        { onSuccess: (r) => { setDuplicates(r.matches ?? []); setDuplicatesAsked(true) }, onError: () => setDuplicates([]) },
      )
    }, 500)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstName, lastName, dateOfBirth, schoolId, finishId])

  const sharedContacts = useAcadFlag('acadSharedContacts')
  const linkContact = useLinkSharedContact(schoolId)
  /** Behind `acadSharedContacts`: linking as a sibling makes the carried-over guardians one person, so one edit reaches both. The admission stands if this fails. */
  const shareWithSibling = async (studentId: string) => {
    if (!sharedContacts || draft.familyMode !== 'join' || !siblingData) return
    try {
      const child = await getStudent(studentId, schoolId)
      for (const members of sharedGuardianPairs(siblingData, child)) await linkContact.mutateAsync(members)
    } catch (err) {
      toast.error(t('school.students.add.shareFailed'), { description: studentRefusal(err, t).text })
    }
  }

  const createStudent = useCreateStudent()
  const createEnrollment = useCreateEnrollment()
  const admitStudent = useAdmitStudent()
  const createFamily = useCreateFamily(schoolId)
  const addMember = useAddFamilyMember(schoolId)
  const address = draft.copyAddress ? (siblingData?.contactInfo?.address as Record<string, unknown> | undefined) : undefined

  const payload = () => {
    const body = studentPayload({ draft: full, schoolId, address })
    if (preferredName.trim()) body.preferredName = preferredName.trim()
    return body
  }

  const familyName = () => t('school.students.admit.familyOf', { name: draft.lastName.trim() })

  const admissionFamily = (): AdmissionFamily | undefined => {
    if (draft.familyMode !== 'join' || !draft.siblingId || !familiesOn) return undefined
    if (siblingFamilyId) return { familyId: siblingFamilyId }
    const p = familyContactGuardian(guardians)
    return { create: { name: familyName(), primaryContact: { name: p ? `${p.firstName} ${p.lastName}` : draft.lastName, phone: p?.phone || undefined } } }
  }

  const siblingName = () => (siblingData ? `${siblingData.firstName} ${siblingData.lastName}` : null)

  const linkFamily = async (studentId: string): Promise<string | null> => {
    if (draft.familyMode !== 'join' || !draft.siblingId || !familiesOn) return null
    try {
      let familyId = siblingFamilyId
      if (!familyId) {
        const p = familyContactGuardian(guardians)
        const made = await createFamily.mutateAsync({ schoolId, name: familyName(), primaryContact: { name: p ? `${p.firstName} ${p.lastName}` : draft.lastName, phone: p?.phone || undefined } })
        familyId = made.id
        await addMember.mutateAsync({ familyId, data: { studentId: draft.siblingId } })
      }
      await addMember.mutateAsync({ familyId, data: { studentId } })
      return siblingName()
    } catch {
      // The hooks toast the error; the student and enrollment stand.
      return null
    }
  }

  const join = (id: string, studentId: string) => enrollStudentInSection(id, schoolId, studentId).then(() => true, () => false)

  const place = async (studentId: string): Promise<{ sectionFailed: boolean; notJoined: string[] }> => {
    if (!sectionId) return { sectionFailed: false, notJoined: [] }
    if (!(await join(sectionId, studentId))) return { sectionFailed: true, notJoined: [] }
    const others = await Promise.all(classesWithRegister(sectionId).map(async (c) => (!c.leftOut && (await join(c.sectionId, studentId)) ? null : c.name)))
    return { sectionFailed: false, notJoined: others.flatMap((name) => (name ? [name] : [])) }
  }

  const done = async (studentId: string, number: string | null, linkedTo: string | null) => {
    const placed = await place(studentId)
    setAdmitted({
      studentId,
      name: `${draft.firstName} ${draft.lastName}`,
      firstName: preferredName.trim() || draft.firstName,
      number,
      grade: draft.gradeLevel,
      sectionId,
      ...placed,
      linkedTo,
    })
  }

  const fail = (err: unknown) => {
    const errs: Record<string, string> = {}
    const parsed = parseApiError(err)
    for (const [k, v] of Object.entries(parsed.fieldErrors ?? {})) {
      const key = k.replace(/^(student|enrollment)\./, '')
      if (v) errs[key === 'emisStudentId' ? 'reportingId' : key] = v
    }
    setFieldErrors(errs)
    setRefusal(studentRefusal(err, t).text)
  }

  const admit = async (finishStudentRecord: StudentResponseDto | undefined, confirmNewStudent = false) => {
    if (busy || !yearId || parents === 'reading' || parents === 'failed' || (finishId && !finishStudentRecord)) return
    setBusy(true)
    setRefusal(null)
    setFieldErrors({})
    setPossible(null)
    const gradeDescriptor = GRADE_LEVEL_DESCRIPTORS[draft.gradeLevel]
    try {
      if (finishId && finishStudentRecord) {
        try {
          await createEnrollment.mutateAsync(enrollmentPayload(full, finishStudentRecord.studentId, schoolId, yearId, gradeDescriptor) as unknown as CreateEnrollmentDto)
        } catch (err) {
          fail(err)
          return
        }
        const linkedTo = await linkFamily(finishStudentRecord.studentId)
        await done(finishStudentRecord.studentId, finishStudentRecord.studentNumber ?? null, linkedTo)
        return
      }
      const family = admissionFamily()
      const body = admissionBody({ draft: full, schoolId, address, gradeDescriptor, family, confirmNewStudent })
      if (preferredName.trim()) body.student = { ...body.student, preferredName: preferredName.trim() } as typeof body.student
      try {
        const made = await admitStudent.mutateAsync({ schoolId, yearId, body: { ...body, requestId: requestIds.keyFor(body) } })
        requestIds.settle(body)
        let linkedTo = family ? siblingName() : null
        if (family && 'create' in family && made.familyId && draft.siblingId) {
          linkedTo = await addMember.mutateAsync({ familyId: made.familyId, data: { studentId: draft.siblingId } }).then(siblingName, () => null)
        }
        await shareWithSibling(made.studentId)
        await done(made.studentId, made.studentNumber || null, linkedTo)
      } catch (err) {
        requestIds.settle(body, err)
        if (isCode(err, 'ADMISSION_POSSIBLE_DUPLICATE')) {
          const meta = readApiError(err).payload.meta as { matches?: Array<{ studentId: string; status?: string }> } | undefined
          setPossible(meta?.matches ?? [])
        } else fail(err)
      }
    } finally {
      setBusy(false)
    }
  }

  const saveForLater = async () => {
    if (busy || parents === 'reading' || parents === 'failed') return
    setBusy(true)
    setRefusal(null)
    try {
      await createStudent.mutateAsync(payload() as unknown as CreateStudentDto)
      navigate({ to: '/students', search: { tab: 'enrollments', stage: 'pending' } as never })
    } catch (err) {
      fail(err)
    } finally {
      setBusy(false)
    }
  }

  const reset = () => {
    setDraft({ ...emptyDraft(today), familyMode: 'new' })
    setPreferredName('')
    setPhone('')
    setLinked(null)
    setSectionId(null)
    setAdmitted(null)
    setRefusal(null)
    setPossible(null)
  }

  return {
    draft: full,
    set,
    unlink,
    setIncluded,
    preferredName,
    setPreferredName,
    phone,
    setPhone,
    typeNumber,
    openedWithSibling,
    owner,
    setOwner,
    linked,
    setLinked,
    sectionId,
    setSectionId,
    duplicates,
    duplicatesAsked,
    finishStudent,
    siblingData,
    parents,
    readParentsAgain: () => {
      void sibling.refetch()
      if (familiesOn) void siblingFamily.refetch()
    },
    lookup,
    withheld,
    finishFailed: !!finishId && finishing.isError,
    readFinishAgain: () => void finishing.refetch(),
    fieldErrors,
    busy,
    refusal,
    possible,
    admitted,
    admit,
    saveForLater,
    reset,
  }
}

export type AdmitForm = ReturnType<typeof useAdmitDraft>
