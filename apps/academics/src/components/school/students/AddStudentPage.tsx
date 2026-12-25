/**
 * Add student (/students/new): one page instead of a six-step wizard. Five
 * sections (the child, family, grade and start, documents, health), a live
 * student card and checks beside them, and Admit, which stays disabled until
 * nothing blocks it. `?finish=<id>` finishes the admission of a pending
 * student; `?sibling=<id>` starts with that student's family chosen.
 *
 * Admit is one admission: the student, the year's enrollment and the family
 * are written together or not at all, and a retry of the same admission
 * returns the one already made. A child who studied here before is
 * re-enrolled on their old record instead. Finishing a pending student
 * enrolls the record it already has. With shared guardians on, a child
 * joining a sibling's family can have the carried-over guardians linked with
 * the sibling's as the same people. With student documents on, the photo and
 * certificates chosen here upload once the student is admitted, with their
 * progress on the welcome.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { AlertTriangle, ArrowLeft, Camera, Check, Clock, Droplet, FileText, HeartPulse, Home, Pill, Plus, Search, ShieldCheck, Users } from 'lucide-react'
import { toast } from 'sonner'
import { GuardianContactMarker } from '../../students/profile/GuardianContactMarker'
import { Button, Checkbox, DateInput, InlineAlert, Input, Modal, ModalFooter, RadioGroup, Select, Textarea, bsYearsBefore, cn, Avatar } from '@edforge/ui'
import { useFeeStructures } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { useTenantContext } from '@edforge/forms'
import { useAcadFlag, usePermission } from '@edforge/abac'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { isCode, readApiError } from '@edforge/api-client/errors'
import { IdempotencyKeys } from '@edforge/api-client/idempotency'
import { DISABILITY_DESCRIPTOR_CATALOG, ETHNICITY_DESCRIPTOR_CATALOG, LANGUAGE_DESCRIPTOR_CATALOG, type StudentResponseDto } from '@aibrains/shared-types'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { backendPending } from '../../../lib/backend-pending'
import { studentRefusal } from '../../../lib/student-refusals'
import { contentRefusal } from '../../../lib/content-refusals'
import { documentAccept, documentFileCheck } from '../../../lib/file-checks'
import { useUploadQueue, type UploadOne } from '../../../hooks/useUploadQueue'
import { uploadStudentDocument } from '../../../services/academic-files.service'
import { UploadList } from '../../common/UploadList'
import { useCurrentAcademicYear } from '../../../hooks/useSchool'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { useAdmitStudent, useCheckDuplicate, useCreateEnrollment, useCreateStudent, useLinkSharedContact, useStudent } from '../../../hooks/useStudents'
import { useAddFamilyMember, useCreateFamily, useStudentFamily } from '../../../hooks/useFamily'
import { GRADE_LEVEL_DESCRIPTORS } from '../../../schemas/edfi-descriptors'
import { getStudent, parseApiError, type CreateEnrollmentDto, type CreateStudentDto } from '../../../services/academics.service'
import {
  admissionBody,
  admissionChecks,
  canAdmit,
  canSavePending,
  emptyDraft,
  emptyGuardian,
  enrollmentPayload,
  findFamilies,
  familyContactGuardian,
  guardiansFromSibling,
  parentsFromGuardians,
  openDuplicates,
  sharedGuardianPairs,
  studentPayload,
  usualAges,
  type AdmissionDraft,
  type GuardianDraft,
  type ServerDuplicate,
} from '../../../lib/school/admission'
import { ageOn, statusGroup } from '../../../lib/school/students'
import { gradeName } from '../curriculum/labels'
import { useStudentsData } from './useStudentsData'
import { ScreenNoAccess } from '../../common/ScreenNoAccess'
import { AdmissionWelcome, type AdmittedStudent } from './AdmissionWelcome'
import { ReEnrollDialog } from './ReEnrollDialog'
import type { AdmissionFamily, StudentDocumentType } from '../../../types/wave1'

/** CAL-10: the date-of-birth calendar opens about this many years back (a new pupil is usually a young child). */
const STUDENT_DOB_YEARS_BACK = 10

type Translate = (key: string, values?: Record<string, unknown>) => string

const RELATIONSHIPS = ['father', 'mother', 'grandparent', 'uncle', 'aunt', 'sibling', 'local_guardian', 'guardian', 'other'] as const
const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']

const STRIP = {
  violet: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  teal: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  gold: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  plain: 'bg-[rgb(var(--background-primary))] text-[rgb(var(--text-secondary))]',
} as const

const TILE_CARD = 'bg-[rgb(var(--background-primary))] text-[rgb(var(--text-primary))]'
const TILE_ICON = 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]'

function catalogOptions(catalog: { entries: readonly { uri: string; displayName: Record<string, string | undefined> }[] }, lang: string) {
  return catalog.entries.map((e) => ({ value: e.uri, label: (lang.startsWith('ne') ? e.displayName['ne-NP'] : undefined) ?? e.displayName.en ?? e.uri }))
}

function Section({ id, n, done, title, body, optional, children }: { id: string; n: number; done: boolean; title: string; body?: string; optional?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
      <header className="flex items-start gap-3 border-b border-[rgb(var(--border-secondary))] px-5 py-4">
        <span className={cn('grid h-7 w-7 flex-none place-items-center rounded-full text-xs font-bold', done ? 'bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]' : 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]')}>
          {done ? <Check className="h-4 w-4" aria-hidden="true" /> : n}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`${id}-h`} className="text-base font-bold text-[rgb(var(--text-primary))]">{title}</h2>
          {body && <p className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">{body}</p>}
        </div>
        {optional && <span className="whitespace-nowrap text-xs text-[rgb(var(--text-tertiary))]">{optional}</span>}
      </header>
      <div className="grid grid-cols-1 gap-4 px-5 pb-5 pt-4 md:grid-cols-2">{children}</div>
    </section>
  )
}

function Field({ label, hint, error, optional, full, children, htmlFor }: { label: string; hint?: ReactNode; error?: string; optional?: string; full?: boolean; children: ReactNode; htmlFor?: string }) {
  return (
    <div className={cn('flex flex-col gap-1.5 text-sm', full && 'md:col-span-2')}>
      <label htmlFor={htmlFor} className="font-semibold text-[rgb(var(--text-primary))]">
        {label} {optional && <span className="font-medium text-[rgb(var(--text-tertiary))]">{optional}</span>}
      </label>
      {children}
      {error && <span role="alert" className="text-xs font-medium text-[rgb(var(--state-danger-fg))]">{error}</span>}
      {hint}
    </div>
  )
}

export function AddStudentPage() {
  const schoolId = useActiveSchoolId() || ''
  const canCreate = usePermission('create', 'students', schoolId)

  if (!canCreate) return <ScreenNoAccess screen="admit" />

  return <AddStudentForm schoolId={schoolId} />
}

function AddStudentForm({ schoolId }: { schoolId: string }) {
  const { t, locale } = useAcademicsI18n()
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as { finish?: string; sibling?: string }
  const archetype = useTenantContext().archetype ?? null
  const calendarSystem = getSchoolContext().resolvedSettings?.calendarSystem ?? 'gregorian'
  const data = useStudentsData(schoolId)
  const { data: year } = useCurrentAcademicYear(schoolId)
  const grades = useSchoolEnabledGradeOptions(schoolId).options.map((o) => o.value)
  const finishing = useStudent({ studentId: search.finish ?? '', schoolId, enabled: !!search.finish })

  const [draft, setDraft] = useState<AdmissionDraft>(() => ({ ...emptyDraft(data.today), siblingId: search.sibling ?? null }))
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const set = (patch: Partial<AdmissionDraft>) => {
    setDraft((d) => ({ ...d, ...patch }))
    setFieldErrors((prev) => {
      if (Object.keys(prev).length === 0) return prev
      const next = { ...prev }
      for (const k of Object.keys(patch)) delete next[k]
      return next
    })
  }
  const [query, setQuery] = useState('')
  const [peek, setPeek] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<{ studentId: string; message: string } | null>(null)
  const [refusal, setRefusal] = useState<string | null>(null)
  const [possible, setPossible] = useState<Array<{ studentId: string; status?: string }> | null>(null)
  const [reEnrolling, setReEnrolling] = useState<{ studentId: string; name: string } | null>(null)
  const [admitted, setAdmitted] = useState<AdmittedStudent | null>(null)
  const [invoicePreviewOpen, setInvoicePreviewOpen] = useState(false)
  const [shareGuardians, setShareGuardians] = useState(false)
  const sharedContacts = useAcadFlag('acadSharedContacts')
  const linkContact = useLinkSharedContact(schoolId)
  const requestIds = useRef(new IdempotencyKeys()).current
  const docsOn = useAcadFlag('acadStudentDocuments')
  const describeDoc = useCallback((err: unknown) => contentRefusal(err, t), [t])
  const docQueue = useUploadQueue(describeDoc)

  // Finishing a pending student: fill the draft from the record once.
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
  }, [finishStudent])

  // Joining a sibling's family: carry over guardians and address from the full record.
  const sibling = useStudent({ studentId: draft.siblingId ?? '', schoolId, enabled: !!draft.siblingId })
  const siblingData = sibling.data
  useEffect(() => {
    if (!siblingData) return
    const parents = parentsFromGuardians(siblingData.guardians ?? [])
    setDraft((d) => ({
      ...d,
      familyMode: 'join',
      guardians: guardiansFromSibling(siblingData.guardians ?? []),
      lastName: d.lastName || siblingData.lastName,
      fatherName: d.fatherName || parents.fatherName,
      motherName: d.motherName || parents.motherName,
    }))
  }, [siblingData])

  // The server duplicate check, after name and birthday settle.
  const check = useCheckDuplicate()
  const [duplicates, setDuplicates] = useState<ServerDuplicate[]>([])
  const { firstName, lastName, dateOfBirth } = draft
  useEffect(() => {
    if (search.finish || firstName.trim().length < 2 || lastName.trim().length < 2 || !dateOfBirth || !schoolId) {
      setDuplicates([])
      return
    }
    const id = setTimeout(() => {
      check.mutate({ firstName: firstName.trim(), lastName: lastName.trim(), dateOfBirth, schoolId }, { onSuccess: (r) => setDuplicates(r.matches ?? []), onError: () => setDuplicates([]) })
    }, 500)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstName, lastName, dateOfBirth, schoolId, search.finish])

  const ctx = { today: data.today, yearStart: year?.startDate, yearEnd: year?.endDate, duplicates, finishing: !!search.finish }
  const checks = admissionChecks(draft, ctx)
  const ready = canAdmit(checks)
  const passing = checks.filter((c) => c.state === 'ok').length
  const dup = openDuplicates(duplicates, draft)
  const age = ageOn(draft.dateOfBirth || undefined, data.today)
  const range = draft.gradeLevel ? usualAges(draft.gradeLevel) : null
  const counts = useMemo(() => {
    const m = new Map<string, number>()
    for (const s of data.students) if (statusGroup(s.status) === 'active') m.set(s.currentGradeLevel, (m.get(s.currentGradeLevel) ?? 0) + 1)
    return m
  }, [data.students])
  const hits = useMemo(() => findFamilies(data.students, data.familyOf, query), [data.students, data.familyOf, query])
  const chosen = draft.siblingId ? data.students.find((s) => s.studentId === draft.siblingId) ?? siblingData ?? null : null
  // Asked of the server for this one child: the school's family list stops at 200.
  const siblingFamily = useStudentFamily(draft.siblingId ?? '', schoolId, { enabled: data.familiesOn && !!draft.siblingId })
  const chosenFamily = siblingFamily.data?.family ? { familyId: siblingFamily.data.family.id, name: siblingFamily.data.family.name } : null
  const familyUnread = draft.familyMode === 'join' && !!draft.siblingId && data.familiesOn && !siblingFamily.data
  // The parents, and any no-contact mark on them, come with these records: nothing is admitted or saved without them.
  const parentsUnread = draft.familyMode === 'join' && !!draft.siblingId && !siblingData
  const finishUnread = !!search.finish && !finishStudent
  const recordUnread = parentsUnread || finishUnread
  const readFailed = (parentsUnread && sibling.isError) || (finishUnread && finishing.isError)
  const familyName = chosenFamily?.name ?? (chosen ? t('school.students.add.familyOf', { name: chosen.lastName }) : null)
  const primary = draft.guardians.find((g) => g.include && g.isPrimary && g.firstName)
  const sectionDone = {
    child: checks[0].state === 'ok' && checks[1].state === 'ok',
    family: checks[3].state === 'ok',
    start: !!draft.gradeLevel && checks[5].state === 'ok',
  }
  const official = archetype === 'PABSON'
  const docs = docsOn ? docQueue.items.filter((d) => d.tag !== 'transfer_certificate' || draft.joinedAs === 'transfer_in') : []
  const chosenDoc = (type: StudentDocumentType) => docs.find((d) => d.tag === type)
  const pickDoc = (type: StudentDocumentType, file: File) => {
    for (const d of docQueue.items) if (d.tag === type) docQueue.remove(d.id)
    docQueue.add([file], documentFileCheck(type, t), type)
  }
  const docUpload = (studentId: string): UploadOne => (file, onProgress, tag) => uploadStudentDocument(studentId, schoolId, file, { documentType: tag as StudentDocumentType }, onProgress)

  const createStudent = useCreateStudent()
  const createEnrollment = useCreateEnrollment()
  const admitStudent = useAdmitStudent()
  const createFamily = useCreateFamily(schoolId)
  const addMember = useAddFamilyMember(schoolId)
  const address = draft.copyAddress ? (siblingData?.contactInfo?.address as Record<string, unknown> | undefined) : undefined
  const gradeDescriptor = GRADE_LEVEL_DESCRIPTORS[draft.gradeLevel]
  const welcome = (studentId: string, number: string | null): AdmittedStudent => ({ studentId, name: `${draft.firstName} ${draft.lastName}`, number, grade: draft.gradeLevel, familyName: draft.familyMode === 'join' ? familyName : null, siblings: chosen ? [chosen.firstName] : [], primary: primary ? `${primary.firstName} ${primary.lastName}` : null, reportingId: draft.reportingId.trim() || null })

  /** The family the admission joins: the sibling's, or a new one made with it. */
  const admissionFamily = (): AdmissionFamily | undefined => {
    if (draft.familyMode !== 'join' || !draft.siblingId || !data.familiesOn) return undefined
    if (chosenFamily) return { familyId: chosenFamily.familyId }
    const p = familyContactGuardian(draft.guardians)
    return { create: { name: t('school.students.add.familyOf', { name: draft.lastName.trim() }), primaryContact: { name: p ? `${p.firstName} ${p.lastName}` : draft.lastName, phone: p?.phone || undefined } } }
  }

  /** Finishing a pending student: its record exists, so the family link is made on its own. */
  const linkFamily = async (studentId: string) => {
    if (draft.familyMode !== 'join' || !draft.siblingId || !data.familiesOn) return
    try {
      let familyId = chosenFamily?.familyId
      if (!familyId) {
        const p = familyContactGuardian(draft.guardians)
        const fam = await createFamily.mutateAsync({ schoolId, name: t('school.students.add.familyOf', { name: draft.lastName.trim() }), primaryContact: { name: p ? `${p.firstName} ${p.lastName}` : draft.lastName, phone: p?.phone || undefined } })
        familyId = fam.id
        await addMember.mutateAsync({ familyId, data: { studentId: draft.siblingId } })
      }
      await addMember.mutateAsync({ familyId, data: { studentId } })
    } catch {
      // The hooks toast the error; the student and enrollment stand.
    }
  }

  /** Behind `acadSharedContacts`: the carried-over guardians become one person with the sibling's, so one edit reaches both. The admission stands if this fails. */
  const shareWithSibling = async (studentId: string) => {
    if (!sharedContacts || !shareGuardians || draft.familyMode !== 'join' || !siblingData) return
    try {
      const child = await getStudent(studentId, schoolId)
      for (const members of sharedGuardianPairs(siblingData, child)) await linkContact.mutateAsync(members)
    } catch (err) {
      toast.error(t('school.students.add.shareFailed'), { description: studentRefusal(err, t).text })
    }
  }

  const { formatWhole } = useCurrency({ ...SYSTEM_DEFAULTS, ...getSchoolContext().resolvedSettings })
  const { data: feeStructures = [], isLoading: feeStructuresLoading } = useFeeStructures(schoolId)
  const autoInvoices = useMemo(() => {
    if (!draft.gradeLevel || !year) return { lines: [] as Array<{ id: string; name: string; amount: number }>, total: 0 }
    const joinType = draft.joinedAs === 'new' ? 'new_admission' : draft.joinedAs === 'transfer_in' ? 'transfer' : 'returning'
    const lines = feeStructures
      .filter((f) => {
        if (f.isActive === false) return false
        if (!f.autoApplyOnEnrollment) return false
        if (f.assignmentMode === 'opt_in') return false
        if (f.academicYearId && f.academicYearId !== year.yearId) return false
        if (!f.academicYearId && f.academicYear && f.academicYear !== year.name) return false
        if (f.gradeLevels.length > 0 && !f.gradeLevels.includes(draft.gradeLevel)) return false
        if (f.enrollmentTypes && f.enrollmentTypes.length > 0 && !f.enrollmentTypes.includes(joinType)) return false
        return true
      })
      .map((f) => ({ id: f.id, name: f.name, amount: f.amount }))
    const total = lines.reduce((sum, l) => sum + l.amount, 0)
    return { lines, total }
  }, [feeStructures, draft.gradeLevel, draft.joinedAs, year])

  const plainFieldError = (raw: string): string => {
    const maxMatch = raw.match(/shorter than or equal to (\d+) characters|max(?:imum)?\s*(?:length|of)\s*(\d+)/i)
    if (maxMatch) return t('school.students.add.errors.maxLength', { count: Number(maxMatch[1] ?? maxMatch[2]) })
    if (/should not be empty|is required|must be a string/i.test(raw)) return t('school.students.add.errors.required')
    return raw
  }

  const normalizeFieldErrors = (err: unknown): Record<string, string> => {
    const out: Record<string, string> = {}
    const mapKey = (raw: string) => {
      const k = raw.replace(/^(student|enrollment)\./, '')
      if (k === 'middleName') return 'otherNames'
      if (k === 'emisStudentId') return 'reportingId'
      if (k === 'enrollmentDate') return 'startDate'
      if (k === 'enrollmentType') return 'joinedAs'
      if (k === 'previousSchoolName') return 'previousSchool'
      return k
    }
    const parsed = parseApiError(err)
    if (parsed.fieldErrors) {
      for (const [k, v] of Object.entries(parsed.fieldErrors)) {
        if (v) out[mapKey(k)] = plainFieldError(v)
      }
    }
    const payload = readApiError(err).payload
    if (Array.isArray(payload.details)) {
      for (const item of payload.details as Array<{ field?: string; path?: string | string[]; message?: string }>) {
        const raw = item.field ?? (Array.isArray(item.path) ? item.path.join('.') : item.path)
        if (raw && item.message && !out[mapKey(raw)]) out[mapKey(raw)] = plainFieldError(item.message)
      }
    }
    return out
  }

  const savePending = async () => {
    if (busy || recordUnread) return
    setBusy(true)
    setFieldErrors({})
    try {
      await createStudent.mutateAsync(studentPayload({ draft, schoolId, address }) as unknown as CreateStudentDto)
      navigate({ to: '/students', search: { tab: 'enrollments', stage: 'pending' } as never })
    } catch (err) {
      const errs = normalizeFieldErrors(err)
      if (Object.keys(errs).length > 0) setFieldErrors(errs)
    } finally {
      setBusy(false)
    }
  }

  const finishAdmission = async (student: StudentResponseDto, yearId: string) => {
    try {
      await createEnrollment.mutateAsync(enrollmentPayload(draft, student.studentId, schoolId, yearId, gradeDescriptor) as unknown as CreateEnrollmentDto)
    } catch (err) {
      setFailure({ studentId: student.studentId, message: parseApiError(err).message })
      return
    }
    await linkFamily(student.studentId)
    setAdmitted(welcome(student.studentId, student.studentNumber ?? null))
    void docQueue.run(docs, docUpload(student.studentId))
  }

  const admit = async (confirmNewStudent = false) => {
    if (busy || !year?.yearId || familyUnread || recordUnread) return
    setBusy(true)
    setFailure(null)
    setRefusal(null)
    setFieldErrors({})
    setPossible(null)
    try {
      if (search.finish && finishStudent) {
        await finishAdmission(finishStudent, year.yearId)
        return
      }
      const family = admissionFamily()
      const body = admissionBody({ draft, schoolId, address, gradeDescriptor, family, confirmNewStudent })
      try {
        const made = await admitStudent.mutateAsync({ schoolId, yearId: year.yearId, body: { ...body, requestId: requestIds.keyFor(body) } })
        requestIds.settle(body)
        if (family && 'create' in family && made.familyId && draft.siblingId) {
          // The new family holds only the new child; the sibling joins it here. A failure is toasted by the hook and the admission stands.
          await addMember.mutateAsync({ familyId: made.familyId, data: { studentId: draft.siblingId } }).catch(() => undefined)
        }
        await shareWithSibling(made.studentId)
        setAdmitted(welcome(made.studentId, made.studentNumber || null))
        void docQueue.run(docs, docUpload(made.studentId))
      } catch (err) {
        requestIds.settle(body, err)
        if (isCode(err, 'ADMISSION_POSSIBLE_DUPLICATE')) {
          const meta = readApiError(err).payload.meta as { matches?: Array<{ studentId: string; status?: string }> } | undefined
          setPossible(meta?.matches ?? [])
        } else {
          const errs = normalizeFieldErrors(err)
          if (Object.keys(errs).length > 0) {
            setFieldErrors(errs)
            const msg = studentRefusal(err, t).text
            setRefusal(/^validation failed$/i.test(msg.trim()) ? null : msg)
          } else {
            setRefusal(studentRefusal(err, t).text)
          }
        }
      }
    } finally {
      setBusy(false)
    }
  }

  const updateGuardian = (i: number, patch: Partial<GuardianDraft>) =>
    setDraft((d) => ({
      ...d,
      guardians: d.guardians.map((g, j) => {
        if (patch.isPrimary) return j === i ? { ...g, ...patch } : { ...g, isPrimary: false }
        return j === i ? { ...g, ...patch } : g
      }),
    }))

  if (admitted) {
    return (
      <AdmissionWelcome
        student={admitted}
        t={t}
        documents={docs}
        onRetryDocument={(d) => void docQueue.run([d], docUpload(admitted.studentId))}
        onAnother={() => { setAdmitted(null); docQueue.clear(); setDraft(emptyDraft(data.today)); setQuery(''); navigate({ to: '/students/new', search: {} as never, replace: true }) }}
        onSibling={() => { const id = admitted.studentId; setAdmitted(null); docQueue.clear(); setDraft({ ...emptyDraft(data.today), siblingId: id }); navigate({ to: '/students/new', search: { sibling: id } as never, replace: true }) }}
      />
    )
  }

  const stripItem = (key: 'child' | 'family' | 'start', hue: keyof typeof STRIP, n: number) => (
    <a href={`#${key}`} className={cn('flex items-center gap-2.5 rounded-xl py-2 pl-2 pr-3.5 no-underline', STRIP[hue])}>
      <span className={cn('grid h-7 w-7 place-items-center rounded-full text-xs font-extrabold', sectionDone[key] ? 'bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]' : 'bg-[rgb(var(--background-secondary))]')}>
        {sectionDone[key] ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : n}
      </span>
      <span className="flex flex-col leading-tight">
        <b className="text-sm font-bold">{t(`school.students.add.strip.${key}`)}</b>
        <small className="text-xs opacity-80">{t(`school.students.add.strip.${key}Sub`)}</small>
      </span>
    </a>
  )

  return (
    <div className="min-h-full bg-[rgb(var(--background-primary))] px-6 py-5">
      <h1 className="sr-only">{t('school.students.add.title')}</h1>
      <Link to="/students" search={{} as never} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[rgb(var(--tint-ink))] hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t('school.students.add.back')}
      </Link>

      <nav aria-label={t('school.students.add.sections')} className="mt-4 flex flex-wrap items-stretch gap-2">
        {stripItem('child', 'violet', 1)}
        {stripItem('family', 'teal', 2)}
        {stripItem('start', 'gold', 3)}
        {(['docs', 'health'] as const).map((k, i) => (
          <a key={k} href={`#${k}`} className={cn('flex items-center gap-2.5 rounded-xl py-2 pl-2 pr-3.5 no-underline', STRIP.plain)}>
            <span className="grid h-7 w-7 place-items-center rounded-full bg-[rgb(var(--background-secondary))] text-xs font-extrabold">{i + 4}</span>
            <span className="flex flex-col leading-tight">
              <b className="text-sm font-bold">{t(`school.students.add.strip.${k}`)}</b>
              <small className="text-xs opacity-80">{t('school.students.add.optional')}</small>
            </span>
          </a>
        ))}
        <span className="ml-auto inline-flex h-7 items-center gap-1.5 self-center rounded-full bg-[rgb(var(--tint-soft))] px-2.5 text-xs font-bold text-[rgb(var(--tint-ink))]">
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          {t('school.students.add.live')}
        </span>
      </nav>

      {refusal && <InlineAlert variant="danger" className="mt-4">{refusal}</InlineAlert>}

      {possible && (
        <InlineAlert variant="warning" className="mt-4" title={t('school.students.add.possibleTitle')}>
          <span className="block">{t('school.students.add.possibleBody')}</span>
          <span className="mt-2 flex flex-wrap items-center gap-3">
            {possible.map((m, i) =>
              statusGroup(m.status ?? 'active') === 'left' ? (
                <Button key={m.studentId} size="sm" variant="outline" onClick={() => setReEnrolling({ studentId: m.studentId, name: t('school.students.add.earlierRecord', { n: i + 1 }) })}>
                  {t('school.students.add.reEnrollRecord', { n: i + 1 })}
                </Button>
              ) : (
                <Link key={m.studentId} to="/students/$studentId" params={{ studentId: m.studentId }} search={{ tab: undefined }} className="font-semibold underline">
                  {t('school.students.add.openRecordN', { n: i + 1 })}
                </Link>
              ),
            )}
            <Button size="sm" onClick={() => admit(true)} disabled={busy}>{t('school.students.add.admitAnyway')}</Button>
          </span>
        </InlineAlert>
      )}

      {failure && (
        <div role="alert" className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-[rgb(var(--state-danger-bg))] px-4 py-3 text-sm text-[rgb(var(--state-danger-fg))]">
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          <span className="min-w-0 flex-1"><b>{t('school.students.add.failedTitle')}</b> {t('school.students.add.failedBody', { message: failure.message })}</span>
          <Link to="/students/new" search={{ finish: failure.studentId } as never} className="font-semibold underline">{t('school.students.enrollments.finish')}</Link>
        </div>
      )}

      <div className="mt-4 flex flex-col gap-5 xl:flex-row xl:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <Section id="child" n={1} done={sectionDone.child} title={t('school.students.add.child')} body={t('school.students.add.childBody')}>
            <Field label={t('school.students.add.firstName')} htmlFor="add-first" error={fieldErrors.firstName}>
              <Input id="add-first" required aria-required="true" value={draft.firstName} onChange={(e) => set({ firstName: e.target.value, duplicateReason: null })} />
            </Field>
            <Field label={t('school.students.add.lastName')} htmlFor="add-last" error={fieldErrors.lastName}>
              <Input id="add-last" required aria-required="true" value={draft.lastName} onChange={(e) => set({ lastName: e.target.value, duplicateReason: null })} />
            </Field>
            <Field label={t('school.students.add.otherNames')} optional={t('school.students.add.optional')} htmlFor="add-other" error={fieldErrors.otherNames}>
              <Input id="add-other" value={draft.otherNames} onChange={(e) => set({ otherNames: e.target.value })} />
            </Field>
            <Field label={t('school.students.add.gender')} error={fieldErrors.gender}>
              <RadioGroup name="add-gender" direction="horizontal" value={draft.gender || undefined} onChange={(v) => set({ gender: v as AdmissionDraft['gender'] })} options={(['female', 'male', 'other'] as const).map((g) => ({ value: g, label: t(`school.students.gender.${g}`) }))} aria-label={t('school.students.add.gender')} />
            </Field>
            <Field label={t('school.students.add.dob')} error={fieldErrors.dateOfBirth} hint={age !== null ? <span className="text-xs font-semibold text-[rgb(var(--tint-ink))]">{t('school.students.ql.age', { count: age })}</span> : undefined}>
              <DateInput value={draft.dateOfBirth} onChange={(v) => set({ dateOfBirth: v, duplicateReason: null })} calendarSystem={calendarSystem} max={data.today} today={data.today} defaultYear={bsYearsBefore(data.today, STUDENT_DOB_YEARS_BACK)} />
            </Field>
            <Field label={t('school.students.ql.reportingId')} optional={t('school.students.add.optional')} htmlFor="add-rid" error={fieldErrors.reportingId} hint={<span id="add-rid-h" className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.students.add.reportingHint')}</span>}>
              <Input id="add-rid" inputMode="numeric" aria-describedby="add-rid-h" value={draft.reportingId} onChange={(e) => set({ reportingId: e.target.value })} />
            </Field>

            {(dup.current.length > 0 || dup.left.length > 0) && (
              <div role="alert" className="flex flex-col gap-2 rounded-xl bg-[rgb(var(--tint-soft))] px-4 py-3 text-sm text-[rgb(var(--tint-ink))] md:col-span-2">
                <b>{t('school.students.add.dupTitle')}</b>
                {[...dup.current, ...dup.left].map((m) => (
                  <span key={m.studentId} className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1">{t(statusGroup(m.status ?? 'active') === 'left' ? 'school.students.add.dupLeft' : 'school.students.add.dupCurrent', { name: `${m.firstName} ${m.lastName}`, grade: m.currentGradeLevel ? gradeName(m.currentGradeLevel, t) : '—' })}</span>
                    {statusGroup(m.status ?? 'active') === 'left' ? (
                      <Button size="sm" variant="outline" onClick={() => setReEnrolling({ studentId: m.studentId, name: `${m.firstName} ${m.lastName}` })}>
                        {t('school.students.add.reEnroll')}
                      </Button>
                    ) : (
                      <Link to="/students/$studentId" params={{ studentId: m.studentId }} search={{ tab: undefined }} className="font-semibold underline">{t('school.students.add.openRecord')}</Link>
                    )}
                  </span>
                ))}
                {!asking ? (
                  <Button size="sm" variant="ghost" className="self-start" onClick={() => setAsking(true)}>{t('school.students.add.different')}</Button>
                ) : (
                  <Field label={t('school.students.add.whyDifferent')}>
                    <RadioGroup name="add-dup-why" direction="horizontal" value={draft.duplicateReason ?? undefined} onChange={(v) => { set({ duplicateReason: v as AdmissionDraft['duplicateReason'] }); setAsking(false) }} options={[{ value: 'twin', label: t('school.students.add.twin') }, { value: 'same_name', label: t('school.students.add.sameName') }]} />
                  </Field>
                )}
              </div>
            )}

            <div className="flex items-center gap-2 border-t border-dashed border-[rgb(var(--border-secondary))] pt-3 text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))] md:col-span-2">
              {t('school.students.add.officialTitle')} <span className="font-medium normal-case tracking-normal">· {t('school.students.add.officialSub')}</span>
            </div>
            <Field label={t('school.students.add.father')} htmlFor="add-father">
              <Input id="add-father" value={draft.fatherName} onChange={(e) => set({ fatherName: e.target.value })} />
            </Field>
            <Field label={t('school.students.add.mother')} htmlFor="add-mother">
              <Input id="add-mother" value={draft.motherName} onChange={(e) => set({ motherName: e.target.value })} />
            </Field>
            {official && (
              <>
                <Field label={t('school.students.add.motherTongue')}>
                  <Select value={draft.motherTongue} onChange={(v) => set({ motherTongue: v ?? '' })} clearable placeholder={t('school.students.add.choose')} aria-label={t('school.students.add.motherTongue')} options={catalogOptions(LANGUAGE_DESCRIPTOR_CATALOG as never, locale)} />
                </Field>
                <Field label={t('school.students.add.ethnicity')}>
                  <Select value={draft.ethnicity} onChange={(v) => set({ ethnicity: v ?? '' })} clearable placeholder={t('school.students.add.choose')} aria-label={t('school.students.add.ethnicity')} options={catalogOptions(ETHNICITY_DESCRIPTOR_CATALOG as never, locale)} />
                </Field>
                <Field label={t('school.students.add.disability')}>
                  <Select value={draft.disability} onChange={(v) => set({ disability: v ?? '' })} clearable placeholder={t('school.students.add.choose')} aria-label={t('school.students.add.disability')} options={catalogOptions(DISABILITY_DESCRIPTOR_CATALOG as never, locale)} />
                </Field>
              </>
            )}
          </Section>

          <Section id="family" n={2} done={sectionDone.family} title={t('school.students.add.family')} body={t('school.students.add.familyBody')}>
            <div className="md:col-span-2">
              <RadioGroup
                name="add-family-mode"
                variant="card"
                direction="horizontal"
                value={draft.familyMode}
                onChange={(v) => set(v === 'new' ? { familyMode: 'new', siblingId: null, guardians: [{ ...emptyGuardian('father'), isPrimary: true }] } : { familyMode: 'join' })}
                options={[{ value: 'join', label: t('school.students.add.join') }, { value: 'new', label: t('school.students.add.firstChild') }]}
                aria-label={t('school.students.add.family')}
              />
            </div>

            {draft.familyMode === 'join' && !draft.siblingId && (
              <div className="flex flex-col gap-2.5 md:col-span-2">
                <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('school.students.add.searchPlaceholder')} aria-label={t('school.students.add.searchLabel')} prefix={<Search className="h-4 w-4" aria-hidden="true" />} />
                <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.students.add.searchHint')}</span>
                <div role="listbox" aria-label={t('school.students.add.results')} className="flex flex-col gap-2">
                  {hits.map((h) => {
                    const lead = h.children[0]
                    return (
                      <div key={h.key} role="option" aria-selected={false} className="flex flex-wrap items-start gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-primary))] px-4 py-3">
                        <span className="grid h-9 w-9 place-items-center rounded-xl bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]" aria-hidden="true"><Home className="h-4 w-4" /></span>
                        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                          <span className="flex flex-wrap items-baseline gap-2"><b className="font-bold text-[rgb(var(--text-primary))]">{h.familyId ? h.name : t('school.students.add.familyOf', { name: h.name })}</b><span className="text-xs font-semibold text-[rgb(var(--tint-ink))]">{t(`school.students.add.why.${h.why}`)}</span></span>
                          <span className="flex flex-wrap gap-2.5">
                            {h.children.map((c) => (
                              <span key={c.studentId} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[rgb(var(--text-primary))]">
                                <Avatar personKind="student" personId={c.studentId} name={`${c.firstName} ${c.lastName}`} size="xs" />
                                {c.firstName} {c.lastName}
                                <span className="inline-flex h-5 items-center rounded-md bg-[rgb(var(--tint-soft))] px-1.5 text-2xs font-semibold text-[rgb(var(--tint-ink))]">{gradeName(c.currentGradeLevel, t)}</span>
                              </span>
                            ))}
                          </span>
                          <span className="text-xs text-[rgb(var(--text-secondary))]">{h.guardians.map((g) => `${g.firstName} ${g.lastName} (${relationship(g.relationship, t)})`).join(' · ') || t('school.students.ql.noGuardian')}</span>
                          {peek === h.key && (
                            <span className="mt-1 flex flex-col gap-1.5 rounded-xl bg-[rgb(var(--background-secondary))] p-3 text-sm" role="region" aria-label={t('school.students.add.quickView')}>
                              {h.children.map((c) => (
                                <span key={c.studentId} className="flex items-center justify-between gap-2">
                                  <span>{c.firstName} {c.lastName} · {c.studentNumber}</span>
                                  <span className="text-xs text-[rgb(var(--text-secondary))]">{gradeName(c.currentGradeLevel, t)} · {t(`school.students.status.${statusGroup(c.status)}`)}</span>
                                </span>
                              ))}
                            </span>
                          )}
                        </span>
                        <span className="flex gap-1.5">
                          <Button size="sm" variant="ghost" aria-expanded={peek === h.key} onClick={() => setPeek(peek === h.key ? null : h.key)}>{peek === h.key ? t('school.students.add.hide') : t('school.students.add.quickView')}</Button>
                          <Button size="sm" variant="outline" onClick={() => { set({ siblingId: lead.studentId }); setPeek(null) }}>{t('school.students.add.joinThis')}</Button>
                        </span>
                      </div>
                    )
                  })}
                  {query.trim().length >= 2 && hits.length === 0 && (
                    <div className="flex flex-wrap items-center gap-3 text-sm">
                      <span className="flex-1 text-[rgb(var(--text-tertiary))]">{t('school.students.add.noMatch', { query })}</span>
                      <Button size="sm" variant="outline" onClick={() => set({ familyMode: 'new' })}>{t('school.students.add.startNew')}</Button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {draft.familyMode === 'join' && draft.siblingId && (
              <div className="flex flex-col gap-3 rounded-2xl bg-[rgb(var(--tint-soft)/0.4)] p-4 md:col-span-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('school.students.add.from', { family: familyName ?? '' })}</span>
                  <span className="flex-1" />
                  <Button size="sm" variant="ghost" onClick={() => set({ siblingId: null, guardians: [{ ...emptyGuardian('father'), isPrimary: true }] })}>{t('school.students.add.chooseAnother')}</Button>
                </div>
                {chosen && <span className="text-sm text-[rgb(var(--text-primary))]">{t('school.students.add.listedWith', { child: draft.firstName || t('school.students.add.theChild'), sibling: `${chosen.firstName} (${gradeName(chosen.currentGradeLevel, t)})` })}</span>}
                <GuardianRows guardians={draft.guardians} t={t} onChange={updateGuardian} carried />
                <div className="rounded-xl bg-[rgb(var(--background-secondary))] px-3 py-2.5 text-sm">
                  <Checkbox checked={draft.copyAddress} onChange={(e) => set({ copyAddress: e.target.checked })} label={t('school.students.add.address')} description={t('school.students.add.addressSub')} />
                </div>
                {sharedContacts && (
                  <div className="rounded-xl bg-[rgb(var(--background-secondary))] px-3 py-2.5 text-sm">
                    <Checkbox checked={shareGuardians} onChange={(e) => setShareGuardians(e.target.checked)} label={t('school.students.add.share', { sibling: chosen?.firstName ?? '' })} description={t('school.students.add.shareSub')} />
                  </div>
                )}
                {data.familiesOn && <span className="text-xs text-[rgb(var(--text-secondary))]">{t('school.students.add.billedTogether', { sibling: chosen?.firstName ?? '' })}</span>}
                <EmergencyStrip t={t} name={primary ? `${primary.firstName} ${primary.lastName}` : null} />
              </div>
            )}

            {draft.familyMode === 'new' && (
              <div className="flex flex-col gap-3 md:col-span-2">
                <GuardianRows guardians={draft.guardians} t={t} onChange={updateGuardian} />
                <Button size="sm" variant="ghost" className="self-start" onClick={() => set({ guardians: [...draft.guardians, emptyGuardian('mother')] })}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {t('school.students.add.addGuardian')}
                </Button>
                <EmergencyStrip t={t} name={primary ? `${primary.firstName} ${primary.lastName}` : null} />
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="list" aria-label={t('school.students.add.rolesLabel')}>
                  {(['primary', 'local', 'legal', 'family'] as const).map((k, i) => (
                    <div key={k} role="listitem" className={cn('rounded-xl px-3 py-2.5 text-sm', [STRIP.teal, STRIP.gold, STRIP.violet, 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]'].at(i))}>
                      <b className="block">{t(`school.students.add.role.${k}`)}</b>
                      {t(`school.students.add.role.${k}Body`)}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Section>

          <Section id="start" n={3} done={sectionDone.start} title={t('school.students.add.start')} body={t('school.students.add.startBody')}>
            <div className="flex flex-col gap-2 md:col-span-2">
              <span id="add-grade-h" className="mb-1.5 text-sm font-semibold text-[rgb(var(--text-primary))]">{t('school.students.csv.grade')}</span>
              <div role="radiogroup" aria-labelledby="add-grade-h" className="flex flex-wrap gap-1.5">
                {grades.map((g) => (
                  <button
                    key={g}
                    type="button"
                    role="radio"
                    aria-checked={draft.gradeLevel === g}
                    aria-label={t('school.students.add.gradeOption', { grade: gradeName(g, t), count: counts.get(g) ?? 0 })}
                    onClick={() => set({ gradeLevel: g })}
                    className={cn('inline-flex min-w-12 flex-col items-center justify-center rounded-xl border px-2.5 py-1.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]', draft.gradeLevel === g ? 'border-[rgb(var(--tint))] bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]' : 'border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-primary))] text-[rgb(var(--text-secondary))]')}
                  >
                    {g}
                    <span className="text-2xs font-medium opacity-80" aria-hidden="true">{counts.get(g) ?? 0}</span>
                  </button>
                ))}
              </div>
              {fieldErrors.gradeLevel && <span role="alert" className="text-xs font-medium text-[rgb(var(--state-danger-fg))]">{fieldErrors.gradeLevel}</span>}
              {range && (
                <span aria-live="polite" className="text-xs text-[rgb(var(--text-secondary))]">
                  {t('school.students.add.usualAge', { grade: gradeName(draft.gradeLevel, t), from: range[0], to: range[1] })}
                  {age !== null && ` · ${t(checks[2].label ? 'school.students.add.ageOff' : 'school.students.add.ageFits', { age })}`}
                </span>
              )}
            </div>
            <Field label={t('school.students.add.startsOn')} error={fieldErrors.startDate}>
              <DateInput value={draft.startDate} onChange={(v) => set({ startDate: v })} calendarSystem={calendarSystem} today={data.today} />
            </Field>
            <Field label={t('school.students.add.joiningAs')} error={fieldErrors.joinedAs}>
              <RadioGroup name="add-joined" direction="horizontal" value={draft.joinedAs} onChange={(v) => set({ joinedAs: v as AdmissionDraft['joinedAs'] })} options={(['new', 'returning', 'transfer_in'] as const).map((j) => ({ value: j, label: t(`school.students.enrollments.joined.${j}`) }))} />
            </Field>
            <Field label={t('school.students.add.stays')} error={fieldErrors.stay}>
              <RadioGroup name="add-stay" direction="horizontal" value={draft.stay} onChange={(v) => set({ stay: v as AdmissionDraft['stay'] })} options={[{ value: 'day', label: t('school.students.add.day') }, { value: 'boarder', label: t('school.students.add.boarder') }]} />
            </Field>
            {draft.joinedAs === 'transfer_in' && (
              <>
                <Field label={t('school.students.add.previousSchool')} htmlFor="add-prev" error={fieldErrors.previousSchool}>
                  <Input id="add-prev" value={draft.previousSchool} onChange={(e) => set({ previousSchool: e.target.value })} placeholder={t('school.students.leave.schoolPlaceholder')} />
                </Field>
                <Field label={t('school.students.add.lastGrade')} error={fieldErrors.lastGradePassed}>
                  <Select value={draft.lastGradePassed} onChange={(v) => set({ lastGradePassed: v ?? '' })} clearable placeholder={t('school.students.add.choose')} aria-label={t('school.students.add.lastGrade')} options={grades.map((g) => ({ value: g, label: gradeName(g, t) }))} />
                </Field>
              </>
            )}
            {draft.joinedAs === 'returning' && (
              <p className="rounded-xl bg-[rgb(var(--tint-soft))] px-4 py-2.5 text-sm text-[rgb(var(--tint-ink))] md:col-span-2" role="note">
                <b>{t('school.students.add.returningTitle')}</b> {t('school.students.add.returningBody')}
              </p>
            )}
          </Section>

          <Section id="docs" n={4} done={false} title={t('school.students.add.docs')} optional={t('school.students.add.anyTime')}>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4 md:col-span-2">
              {docsOn && (
                <>
                  <DocTile icon={<Camera className="h-4 w-4" />} title={t('school.students.add.photo')} sub={chosenDoc('photo')?.file.name ?? t('school.students.add.photoSub')} act={t(chosenDoc('photo') ? 'school.students.add.change' : 'school.students.add.add')} accept={documentAccept('photo')} pickLabel={t('school.students.add.choosePhoto')} onPick={(f) => pickDoc('photo', f)} />
                  <DocTile icon={<FileText className="h-4 w-4" />} title={t('school.students.add.birth')} sub={chosenDoc('birth_certificate')?.file.name ?? t('school.students.add.birthSub')} act={t(chosenDoc('birth_certificate') ? 'school.students.add.change' : 'school.students.add.add')} accept={documentAccept('birth_certificate')} pickLabel={t('school.students.add.chooseBirth')} onPick={(f) => pickDoc('birth_certificate', f)} />
                  <DocTile off={draft.joinedAs !== 'transfer_in'} icon={<ShieldCheck className="h-4 w-4" />} title={t('school.students.add.tc')} sub={draft.joinedAs === 'transfer_in' ? chosenDoc('transfer_certificate')?.file.name ?? t('school.students.add.tcNeeded') : t('school.students.add.tcOnly')} act={draft.joinedAs === 'transfer_in' ? t(chosenDoc('transfer_certificate') ? 'school.students.add.change' : 'school.students.add.add') : t('school.students.add.notNeeded')} accept={documentAccept('transfer_certificate')} pickLabel={t('school.students.add.chooseTc')} onPick={(f) => pickDoc('transfer_certificate', f)} />
                </>
              )}
              <DocTile icon={<Home className="h-4 w-4" />} title={t('school.students.add.address')} sub={draft.familyMode === 'join' && draft.siblingId && draft.copyAddress ? t('school.students.add.fromFamily') : t('school.students.add.onProfile')} act={draft.familyMode === 'join' && draft.siblingId && draft.copyAddress ? t('school.students.add.filled') : '—'} />
            </div>
            {docs.length > 0 && (
              <div className="md:col-span-2">
                <UploadList items={docs} label={t('school.students.add.docsChosen')} t={t} waitingText={t('school.students.add.docOnAdmit')} onRemove={(d) => docQueue.remove(d.id)} />
              </div>
            )}
          </Section>

          <Section id="health" n={5} done={false} title={t('school.students.add.health')} body={t('school.students.add.healthBody')} optional={t('school.students.add.anyTime')}>
            <HealthField icon={<AlertTriangle className="h-4 w-4" />} label={t('school.students.add.allergies')} value={draft.allergies} onChange={(v) => set({ allergies: v })} hint={t('school.students.add.commaHint')} />
            <HealthField icon={<HeartPulse className="h-4 w-4" />} label={t('school.students.add.conditions')} value={draft.conditions} onChange={(v) => set({ conditions: v })} hint={t('school.students.add.commaHint')} />
            <HealthField icon={<Pill className="h-4 w-4" />} label={t('school.students.add.medicines')} value={draft.medicines} onChange={(v) => set({ medicines: v })} hint={t('school.students.add.commaHint')} />
            <div className={cn('flex flex-col gap-2 rounded-xl p-3', TILE_CARD)}>
              <span className="flex items-center gap-2 text-sm font-bold"><span className={cn('grid h-7 w-7 place-items-center rounded-lg', TILE_ICON)} aria-hidden="true"><Droplet className="h-4 w-4" /></span>{t('school.students.add.blood')}</span>
              <Select value={draft.bloodType} onChange={(v) => set({ bloodType: v ?? '' })} clearable placeholder={t('school.students.add.choose')} aria-label={t('school.students.add.blood')} options={BLOOD.map((b) => ({ value: b, label: b }))} />
            </div>
          </Section>
        </div>

        <aside aria-label={t('school.students.add.card')} className="flex flex-col gap-4 xl:sticky xl:top-4 xl:w-96 xl:flex-none">
          <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
            <div className="relative h-16 bg-[rgb(var(--tint-soft))]">
              <span className="absolute -bottom-7 left-5 grid h-16 w-16 place-items-center rounded-full bg-[rgb(var(--tint))] text-xl font-extrabold text-[rgb(var(--on-tint))] ring-4 ring-[rgb(var(--background-secondary))]" aria-hidden="true">
                {draft.firstName || draft.lastName ? `${draft.firstName.trim()[0] ?? ''}${draft.lastName.trim()[0] ?? ''}`.toUpperCase() : <Users className="h-6 w-6" />}
              </span>
              {draft.gradeLevel && <span className="absolute right-4 top-4 inline-flex h-6 items-center rounded-md bg-[rgb(var(--background-secondary))] px-2 text-xs font-semibold text-[rgb(var(--tint-ink))]">{gradeName(draft.gradeLevel, t)}</span>}
            </div>
            <div className="flex flex-col gap-1 px-5 pb-3 pt-9">
              <b className="text-lg font-bold text-[rgb(var(--text-primary))]">{draft.firstName || draft.lastName ? `${draft.firstName} ${draft.lastName}`.trim() : t('school.students.add.newStudent')}</b>
              <span className="text-sm text-[rgb(var(--text-tertiary))]">{search.finish ? finishStudent?.studentNumber ?? '' : t('school.students.add.idOnAdmit')}</span>
            </div>
            <div className="flex flex-col gap-1.5 border-t border-[rgb(var(--border-secondary))] px-5 py-3 text-sm text-[rgb(var(--text-secondary))]">
              {age !== null && <span>{t('school.students.ql.age', { count: age })}</span>}
              <span>{familyName ? t('school.students.add.cardFamily', { family: familyName }) : draft.familyMode === 'new' ? t('school.students.add.newFamily') : t('school.students.add.familyNotChosen')}</span>
              <span>{t(`school.students.enrollments.joined.${draft.joinedAs}`)} · {t(`school.students.add.${draft.stay === 'day' ? 'day' : 'boarder'}`)}</span>
            </div>
            <div id="add-checks" className="flex flex-col gap-2 border-t border-[rgb(var(--border-secondary))] px-5 py-4" role="list" aria-label={t('school.students.add.checks')} aria-live="polite">
              <span className="text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('school.students.add.checks')}</span>
              {checks.map((c) => (
                <span key={c.key} role="listitem" className={cn('flex items-start gap-2.5 text-sm', c.state === 'ok' || c.state === 'warn' ? 'text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-secondary))]')}>
                  <i aria-hidden="true" className={cn('mt-0.5 grid h-4.5 w-4.5 flex-none place-items-center rounded-full text-2xs font-bold not-italic', c.state === 'ok' ? 'bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]' : c.state === 'warn' ? 'bg-[rgb(var(--state-warning-fg))] text-[rgb(var(--text-primary))]' : c.state === 'info' ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]')}>
                    {c.state === 'ok' ? '✓' : c.state === 'warn' ? '!' : c.state === 'info' ? 'i' : '·'}
                  </i>
                  {t(`school.students.add.check.${c.key}.${c.label ?? c.state}`, { age: String(c.values?.age ?? ''), grade: draft.gradeLevel ? gradeName(draft.gradeLevel, t) : '' })}
                </span>
              ))}
            </div>
            <div className="flex flex-col gap-2.5 px-5 pb-5">
              <span className="text-sm text-[rgb(var(--text-secondary))]" aria-live="polite">{ready ? t('school.students.add.ready', { n: passing, total: checks.length }) : t('school.students.add.notReady')}</span>
              <span className="h-2 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]" aria-hidden="true">
                <span className="block h-full rounded-full bg-[rgb(var(--tint))]" style={{ width: `${Math.round((passing / checks.length) * 100)}%` }} />
              </span>
              {familyUnread && siblingFamily.isError && (
                <div role="alert" className="flex flex-col gap-2 text-sm text-[rgb(var(--state-error))]">
                  <span>{t('school.students.add.familyFailed')}</span>
                  <Button variant="outline" size="sm" onClick={() => void siblingFamily.refetch()}>{t('school.students.add.familyRetry')}</Button>
                </div>
              )}
              {readFailed && (
                <div role="alert" className="flex flex-col gap-2 text-sm text-[rgb(var(--state-error))]">
                  <span>{t(finishUnread ? 'school.students.add.finishFailed' : 'school.students.add.parentsFailed')}</span>
                  <Button variant="outline" size="sm" onClick={() => void (finishUnread ? finishing : sibling).refetch()}>{t('school.students.add.familyRetry')}</Button>
                </div>
              )}
              <Button disabled={!ready || busy || !year?.yearId || familyUnread || recordUnread} aria-describedby="add-checks" onClick={() => setInvoicePreviewOpen(true)} className="w-full">
                {t('school.students.add.admit', { name: draft.firstName.trim() || t('school.students.add.student') })}
              </Button>
              {!search.finish && (
                <>
                  <Button variant="tonal" disabled={!canSavePending(draft) || busy || recordUnread} onClick={savePending} aria-describedby="add-pending-h" className="w-full">
                    <Clock className="h-4 w-4" aria-hidden="true" />
                    {t('school.students.add.savePending')}
                  </Button>
                  <span id="add-pending-h" className="text-center text-xs text-[rgb(var(--text-tertiary))]">{t('school.students.add.pendingHint')}</span>
                </>
              )}
            </div>
          </div>
        </aside>
      </div>

      <Modal open={invoicePreviewOpen} onClose={() => setInvoicePreviewOpen(false)} title={t('school.students.add.invoicePreview.title')} size="sm">
        <div className="flex flex-col gap-3">
          {feeStructuresLoading ? (
            <p className="text-sm text-[rgb(var(--text-secondary))]">{t('school.students.add.invoicePreview.loading')}</p>
          ) : autoInvoices.lines.length > 0 ? (
            <>
              <p className="text-sm text-[rgb(var(--text-secondary))]">
                {t('school.students.add.invoicePreview.body', {
                  count: autoInvoices.lines.length,
                  name: draft.firstName.trim() || t('school.students.add.student'),
                  total: formatWhole(autoInvoices.total),
                })}
              </p>
              <ul className="divide-y divide-[rgb(var(--border-primary)/0.35)] rounded-xl border border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))]">
                {autoInvoices.lines.map((line) => (
                  <li key={line.id} className="flex items-center justify-between px-3.5 py-2 text-sm">
                    <span className="font-medium text-[rgb(var(--text-primary))]">{line.name}</span>
                    <span className="tabular-nums text-[rgb(var(--text-secondary))]">{formatWhole(line.amount)}</span>
                  </li>
                ))}
                <li className="flex items-center justify-between px-3.5 py-2.5 text-sm font-semibold text-[rgb(var(--text-primary))]">
                  <span>{t('school.students.add.invoicePreview.total')}</span>
                  <span className="tabular-nums">{formatWhole(autoInvoices.total)}</span>
                </li>
              </ul>
            </>
          ) : (
            <p className="text-sm text-[rgb(var(--text-secondary))]">
              {t('school.students.add.invoicePreview.none', {
                name: draft.firstName.trim() || t('school.students.add.student'),
              })}
            </p>
          )}
        </div>
        <ModalFooter>
          <Button variant="secondary" onClick={() => setInvoicePreviewOpen(false)} disabled={busy}>
            {t('school.students.login.cancel')}
          </Button>
          <Button
            disabled={busy || feeStructuresLoading}
            onClick={() => {
              setInvoicePreviewOpen(false)
              void admit()
            }}
          >
            {t('school.students.add.invoicePreview.confirm')}
          </Button>
        </ModalFooter>
      </Modal>

      {reEnrolling && year?.yearId && (
        <ReEnrollDialog
          studentId={reEnrolling.studentId}
          name={reEnrolling.name}
          schoolId={schoolId}
          year={year}
          grades={grades}
          grade={draft.gradeLevel}
          startDate={draft.startDate}
          today={data.today}
          calendarSystem={calendarSystem}
          t={t}
          onClose={() => setReEnrolling(null)}
          onDone={(studentId) => navigate({ to: '/students/$studentId', params: { studentId }, search: { tab: undefined } as never })}
        />
      )}
    </div>
  )
}

function relationship(r: string, t: Translate): string {
  const label = t(`school.students.relationship.${r}`)
  return label === `school.students.relationship.${r}` ? r : label
}

function GuardianRows({ guardians, t, onChange, carried = false }: { guardians: readonly GuardianDraft[]; t: Translate; onChange: (i: number, patch: Partial<GuardianDraft>) => void; carried?: boolean }) {
  return (
    <div className="flex flex-col gap-2.5">
      {guardians.map((g, i) =>
        carried && g.fromFamily ? (
          <div key={i} className="flex flex-wrap items-center gap-3 rounded-xl bg-[rgb(var(--background-secondary))] px-3 py-2.5">
            <Checkbox checked={g.include} onChange={(e) => onChange(i, { include: e.target.checked })} aria-label={t('school.students.add.useGuardian', { name: `${g.firstName} ${g.lastName}` })} />
            <Avatar decorative personKind="user" name={`${g.firstName} ${g.lastName}`} size="sm" className="text-xs" />
            <span className="flex min-w-0 flex-1 flex-col">
              <b className="text-sm font-semibold text-[rgb(var(--text-primary))]">{g.firstName} {g.lastName}</b>
              <span className="flex flex-wrap items-center gap-1.5 text-xs text-[rgb(var(--text-secondary))]">
                {relationship(g.relationship, t)}{!g.askPhone && !g.contactRestricted && ` · ${g.phone}`}
                {g.contactRestricted && <GuardianContactMarker guardian={{ contactRestricted: true, phone: g.phone }} />}
              </span>
            </span>
            {g.askPhone && g.include && !g.contactRestricted && (
              <Input className="w-44" value={g.phone} inputMode="tel" onChange={(e) => onChange(i, { phone: e.target.value })} placeholder={t('school.students.add.addPhone')} aria-label={t('school.students.add.guardianPhoneFor', { name: `${g.firstName} ${g.lastName}` })} />
            )}
<GuardianToggles g={g} i={i} t={t} onChange={onChange} />
          </div>
        ) : (
          <div key={i} className="flex flex-col gap-2.5 rounded-xl border border-dashed border-[rgb(var(--border-primary)/0.6)] p-3">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
              <Input value={g.firstName} onChange={(e) => onChange(i, { firstName: e.target.value })} placeholder={t('school.students.add.firstName')} aria-label={t('school.students.add.guardianFirst', { n: i + 1 })} />
              <Input value={g.lastName} onChange={(e) => onChange(i, { lastName: e.target.value })} placeholder={t('school.students.add.lastName')} aria-label={t('school.students.add.guardianLast', { n: i + 1 })} />
              {g.contactRestricted ? (
                <GuardianContactMarker guardian={{ contactRestricted: true, phone: g.phone }} className="w-fit self-center" />
              ) : (
                <Input value={g.phone} inputMode="tel" onChange={(e) => onChange(i, { phone: e.target.value })} placeholder="+977" aria-label={t('school.students.add.guardianPhone', { n: i + 1 })} />
              )}
              <Select value={g.relationship} onChange={(v) => v && onChange(i, { relationship: v })} aria-label={t('school.students.add.guardianRel', { n: i + 1 })} options={RELATIONSHIPS.map((r) => ({ value: r, label: relationship(r, t) }))} />
            </div>
            <span className="flex flex-wrap gap-4 text-xs font-semibold text-[rgb(var(--text-secondary))]">
<GuardianToggles g={g} i={i} t={t} onChange={onChange} />
            </span>
          </div>
        ),
      )}
    </div>
  )
}

function GuardianToggles({ g, i, t, onChange }: { g: GuardianDraft; i: number; t: Translate; onChange: (i: number, patch: Partial<GuardianDraft>) => void }) {
  return (
    <span className="flex flex-wrap gap-4 text-xs font-semibold">
      <Checkbox size="sm" checked={g.isPrimary} disabled={g.contactRestricted} onChange={() => onChange(i, { isPrimary: true })} label={t('school.students.add.primary')} />
      <Checkbox size="sm" checked={g.canPickup} onChange={(e) => onChange(i, { canPickup: e.target.checked })} label={t('school.students.ql.pickup')} />
    </span>
  )
}

function EmergencyStrip({ t, name }: { t: Translate; name: string | null }) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl bg-[rgb(var(--state-danger-bg))] px-3 py-2 text-sm text-[rgb(var(--state-danger-fg))]">
      <AlertTriangle className="h-4 w-4 flex-none" aria-hidden="true" />
      <span className="min-w-0 flex-1"><b>{name ? t('school.students.add.emergencyNamed', { name }) : t('school.students.add.emergency')}</b> {t('school.students.add.emergencyAuto')}</span>
      <Button size="sm" variant="ghost" onClick={() => backendPending(t('school.students.add.emergencyOther'), ['Guardian roles · name another emergency contact (edforge#1261)'], { everyClick: true })}>{t('school.students.add.emergencyOther')}</Button>
    </div>
  )
}

function DocTile({ icon, title, sub, act, off, accept, pickLabel, onPick }: { icon: ReactNode; title: string; sub: string; act: string; off?: boolean; accept?: readonly string[]; pickLabel?: string; onPick?: (file: File) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const body = (
    <>
      <span className={cn('grid h-8 w-8 flex-none place-items-center rounded-lg', off ? 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]' : TILE_ICON)} aria-hidden="true">{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col leading-tight"><b className="text-sm">{title}</b><small className="truncate text-xs opacity-85">{sub}</small></span>
      <em className="whitespace-nowrap text-xs font-bold not-italic">{act}</em>
    </>
  )
  const cls = cn('flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left', off ? 'bg-[rgb(var(--background-primary))] text-[rgb(var(--text-tertiary))]' : TILE_CARD)
  if (!onPick || off) return <div className={cls}>{body}</div>
  return (
    <>
      <input
        ref={input}
        type="file"
        hidden
        accept={accept?.join(',')}
        aria-label={pickLabel}
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) onPick(file)
        }}
      />
      <button type="button" className={cls} onClick={() => input.current?.click()}>{body}</button>
    </>
  )
}

function HealthField({ icon, label, value, onChange, hint }: { icon: ReactNode; label: string; value: string; onChange: (v: string) => void; hint: string }) {
  return (
    <div className={cn('flex flex-col gap-2 rounded-xl p-3', TILE_CARD)}>
      <span className="flex items-center gap-2 text-sm font-bold"><span className={cn('grid h-7 w-7 place-items-center rounded-lg', TILE_ICON)} aria-hidden="true">{icon}</span>{label}</span>
      <Textarea value={value} onChange={(e) => onChange(e.target.value)} rows={2} aria-label={label} />
      <span className="text-xs opacity-80">{hint}</span>
    </div>
  )
}
