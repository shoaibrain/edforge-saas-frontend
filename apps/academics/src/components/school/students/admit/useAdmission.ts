/**
 * The Admit form's model (AC-05): the draft and the step on show, the reads
 * the steps lean on (the family behind the guardian's mobile, the duplicate
 * check, the grade's classes with their seats, the fees that bill on
 * admission), and the two writes (Admit, Save for later). The view only draws
 * what this returns.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useFeeStructures } from '@edforge/finance-services'
import { useFeature } from '@edforge/api-client/features'
import { isCode, readApiError, readDomainCode } from '@edforge/api-client/errors'
import { IdempotencyKeys } from '@edforge/api-client/idempotency'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { useSchoolDate } from '@edforge/date-utils'
import { useAddFamilyMember } from '../../../../hooks/useFamily'
import { useCurrentAcademicYear, useGradingPeriods } from '../../../../hooks/useSchool'
import { useAllSchoolSections, useSectionRoster } from '../../../../hooks/useSections'
import { useAdmitStudent, useSaveStudentForLater, useStudent } from '../../../../hooks/useStudents'
import { useDebounce } from '../../../../hooks/useDebounce'
import { useUploadQueue, type QueuedUpload } from '../../../../hooks/useUploadQueue'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { studentRefusal } from '../../../../lib/student-refusals'
import { contentRefusal } from '../../../../lib/content-refusals'
import { documentFileCheck } from '../../../../lib/file-checks'
import { pickTerm, sortPeriods, type ProgressPeriod } from '../../../../lib/progress'
import { checkDuplicateStudents, parseApiError, searchFamilies } from '../../../../services/academics.service'
import { uploadStudentDocument } from '../../../../services/academic-files.service'
import { GRADE_LEVEL_DESCRIPTORS } from '../../../../schemas/edfi-descriptors'
import type { StudentDocumentType } from '../../../../types/wave1'
import {
  STEPS,
  admissionBody,
  canSaveForLater,
  emptyDraft,
  familyByPhone,
  firstOpenStep,
  nextGrade,
  phoneDigits,
  phoneSearchable,
  stepDone,
  stepNeeds,
  studentBody,
  type AdmissionDraft,
  type ServerDuplicate,
  type StepContext,
  type StepKey,
} from '../../../../lib/school/admission'

export type PaperKind = Extract<StudentDocumentType, 'photo' | 'birth_certificate' | 'transfer_certificate'>

export interface SectionChoice {
  sectionId: string
  letter: string
  teacherId: string | null
  teacherName: string | null
  room: string | null
  enrolled: number
  capacity: number
  full: boolean
}

export interface Admitted {
  studentId: string
  studentNumber: string
  name: string
  firstName: string
  section: SectionChoice | null
  gradeLevel: string
  siblingName: string | null
  siblingGrade: string | null
  tcOwed: boolean
}

export type AdmitPhase = 'form' | 'saving' | 'done'

const SEARCH_DELAY = 400

export function useAdmission(schoolId: string) {
  const { t } = useAcademicsI18n()
  const { today } = useSchoolDate()
  const [draft, setDraft] = useState<AdmissionDraft>(emptyDraft)
  const [current, setCurrent] = useState<StepKey | null>('family')
  const [visited, setVisited] = useState<ReadonlySet<StepKey>>(new Set(['family']))
  const [tried, setTried] = useState<ReadonlySet<StepKey>>(new Set())
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [refusal, setRefusal] = useState<string | null>(null)
  const [possible, setPossible] = useState<ServerDuplicate[] | null>(null)
  const [phase, setPhase] = useState<AdmitPhase>('form')
  const [admitted, setAdmitted] = useState<Admitted | null>(null)
  const [papers, setPapers] = useState<Partial<Record<PaperKind, File>>>({})
  const requestIds = useRef(new IdempotencyKeys()).current

  const set = (patch: Partial<AdmissionDraft>) => {
    setDraft((d) => ({ ...d, ...patch }))
    setFieldErrors((prev) => {
      const keys = Object.keys(patch).filter((k) => k in prev)
      if (keys.length === 0) return prev
      const next = { ...prev }
      for (const k of keys) delete next[k]
      return next
    })
  }

  const year = useCurrentAcademicYear(schoolId)
  const yearId = year.data?.yearId
  const grades = useSchoolEnabledGradeOptions(schoolId).options.map((o) => o.value)
  const periods = useGradingPeriods(schoolId, yearId ?? '', !!yearId)
  const termName = useMemo(() => {
    const list = sortPeriods((periods.data ?? []) as ProgressPeriod[])
    const id = pickTerm(list, today)
    return list.find((p) => (p.termId || p.periodId) === id)?.name ?? null
  }, [periods.data, today])

  // The family behind the guardian's mobile: a match on the phone only.
  const phone = useDebounce(phoneDigits(draft.guardianPhone), SEARCH_DELAY)
  const searchable = phoneSearchable(phone) && phone === phoneDigits(draft.guardianPhone)
  const families = useQuery({
    queryKey: ['academics', 'admit', 'family-by-phone', schoolId, phone],
    queryFn: () => searchFamilies(schoolId, { q: phone, limit: 10 }),
    enabled: !!schoolId && phoneSearchable(phone),
    staleTime: 60_000,
    retry: false,
  })
  const match = useMemo(() => (families.data ? familyByPhone(families.data.items, phone) : null), [families.data, phone])
  const lookup: StepContext['lookup'] = !phoneSearchable(draft.guardianPhone) ? 'idle' : !searchable || families.isFetching ? 'looking' : families.isError ? 'failed' : 'done'
  const linked = !!match && draft.familyAnswer === 'link'

  useEffect(() => {
    setDraft((d) => (d.familyAnswer ? { ...d, familyAnswer: null } : d))
  }, [match?.sibling.studentId])

  // Father's and mother's names fill from the linked sibling's record.
  const sibling = useStudent({ studentId: match?.sibling.studentId ?? '', enabled: linked })
  useEffect(() => {
    const s = sibling.data
    if (!s || !linked) return
    const named = (rel: string) => {
      const g = (s.guardians ?? []).find((x) => x.relationship === rel)
      return g ? `${g.firstName} ${g.lastName}`.trim() : ''
    }
    setDraft((d) => ({
      ...d,
      fatherName: d.fatherName || s.fatherName || named('father'),
      motherName: d.motherName || s.motherName || named('mother'),
      lastName: d.lastName || s.lastName,
    }))
  }, [sibling.data, linked])

  // The server's duplicate check once the name and birthday settle; the guardian's mobile corroborates.
  const who = useDebounce(`${draft.firstName.trim()}|${draft.lastName.trim()}|${draft.dateOfBirth}`, SEARCH_DELAY)
  const [dupFirst, dupLast, dupBorn] = who.split('|')
  const dupReady = dupFirst.length >= 2 && dupLast.length >= 2 && !!dupBorn
  const dup = useQuery({
    queryKey: ['academics', 'admit', 'duplicates', schoolId, who, phone],
    queryFn: () => checkDuplicateStudents({ firstName: dupFirst, lastName: dupLast, dateOfBirth: dupBorn, schoolId, ...(phoneSearchable(phone) && { guardianPhones: [phone] }) }),
    enabled: !!schoolId && dupReady,
    staleTime: 60_000,
    retry: false,
  })
  const duplicates: ServerDuplicate[] = dup.data?.matches ?? []

  // The grade's register classes, with their teacher, room and seats.
  const all = useAllSchoolSections(schoolId, yearId)
  const sections = useMemo<SectionChoice[] | null>(() => {
    if (!draft.gradeLevel || all.isLoading || all.isError) return null
    return all.sections
      .filter((s) => s.gradeLevel === draft.gradeLevel && s.keepsDailyRegister !== false && s.status !== 'closed')
      .map((s) => ({
        sectionId: s.sectionId,
        letter: s.sectionName || s.sectionNumber,
        teacherId: s.primaryTeacherId ?? null,
        teacherName: s.primaryTeacherName ?? null,
        room: s.locationRoomNumber ?? s.roomNumber ?? null,
        enrolled: s.currentEnrollment,
        capacity: s.maxEnrollment,
        full: s.maxEnrollment > 0 && s.currentEnrollment >= s.maxEnrollment,
      }))
      .sort((a, b) => a.letter.localeCompare(b.letter, undefined, { numeric: true }))
  }, [draft.gradeLevel, all.sections, all.isLoading, all.isError])
  const section = sections?.find((s) => s.sectionId === draft.sectionId) ?? null
  const roster = useSectionRoster({ sectionId: section?.sectionId ?? '', schoolId, enabled: !!section })

  // The fees that bill on admission for this grade and joining, as the school's fee catalogue states them.
  const fees = useFeeStructures(schoolId)
  const admissionFees = useMemo(() => {
    const year_ = year.data
    if (!draft.gradeLevel || !year_ || !fees.data) return null
    const joinType = draft.joining === 'transfer_in' ? 'transfer' : 'new_admission'
    const lines = fees.data
      .filter(
        (f) =>
          f.isActive !== false &&
          f.autoApplyOnEnrollment &&
          f.assignmentMode !== 'opt_in' &&
          (f.academicYearId ? f.academicYearId === year_.yearId : !f.academicYear || f.academicYear === year_.name) &&
          (f.gradeLevels.length === 0 || f.gradeLevels.includes(draft.gradeLevel)) &&
          (!f.enrollmentTypes?.length || f.enrollmentTypes.includes(joinType)),
      )
      .map((f) => ({ id: f.id, name: f.name, amount: f.amount }))
    return { lines, total: lines.reduce((sum, l) => sum + l.amount, 0) }
  }, [fees.data, draft.gradeLevel, draft.joining, year.data])

  const ctx: StepContext = {
    match,
    lookup,
    duplicates,
    sections: sections?.map((s) => ({ sectionId: s.sectionId, full: s.full })) ?? null,
    sectionsFailed: all.isError,
  }
  const blocker = firstOpenStep(draft, ctx)
  const papersOn = useFeature('acadStudentDocuments')

  const stepState = (step: StepKey): 'current' | 'done' | 'todo' => {
    if (phase !== 'form') return 'done'
    if (step === current) return 'current'
    const at = STEPS.indexOf(step)
    const cur = current ? STEPS.indexOf(current) : STEPS.length
    return at < cur || (stepDone(step, draft, ctx) && visited.has(step)) ? 'done' : 'todo'
  }
  const goTo = (step: StepKey) => {
    setCurrent(step)
    setVisited((v) => new Set(v).add(step))
  }

  /** Leave the step on show: on to the next one still open, or the commit row once all are done. */
  const next = (from: StepKey) => {
    if (!stepDone(from, draft, ctx)) {
      setTried((s) => new Set(s).add(from))
      return
    }
    if (from === 'child' && draft.joining === 'transfer_in' && draft.lastGradePassed && !draft.gradeLevel) {
      const g = nextGrade(draft.lastGradePassed, grades)
      if (g) set({ gradeLevel: g, sectionId: null })
    }
    const after = STEPS.slice(STEPS.indexOf(from) + 1).find((s) => !visited.has(s) || !stepDone(s, draft, ctx))
    if (after) goTo(after)
    else setCurrent(null)
  }

  const answerFamily = (answer: 'link' | 'different') => {
    const g = match?.guardian
    const name = g ? `${g.firstName} ${g.lastName}`.trim() : ''
    set({
      familyAnswer: answer,
      ...(answer === 'link' && g?.relationship === 'father' && !draft.fatherName && { fatherName: name }),
      ...(answer === 'link' && g?.relationship === 'mother' && !draft.motherName && { motherName: name }),
    })
  }

  const describe = (err: unknown) => contentRefusal(err, t)
  const uploads = useUploadQueue(describe)
  const choosePaper = (kind: PaperKind, file: File | null) => setPapers((p) => ({ ...p, [kind]: file ?? undefined }))
  const paperProblem = (kind: PaperKind, file: File) => documentFileCheck(kind, t)(file)

  const admit = useAdmitStudent()
  const create = useSaveStudentForLater()
  const addMember = useAddFamilyMember(schoolId)

  const familyName = t('admit.familyOf', { name: (linked ? match!.sibling.lastName : draft.lastName).trim() })

  const fieldKey = (raw: string) => {
    const k = raw.replace(/^(student|enrollment)\./, '')
    if (k === 'emisStudentId') return 'emis'
    if (k === 'previousSchoolName') return 'previousSchool'
    if (k === 'enrollmentType') return 'joining'
    if (k === 'currentGradeLevel') return 'gradeLevel'
    return k
  }
  const readFieldErrors = (err: unknown): Record<string, string> => {
    const out: Record<string, string> = {}
    const parsed = parseApiError(err)
    for (const [k, v] of Object.entries(parsed.fieldErrors ?? {})) if (v) out[fieldKey(k)] = v
    const details = readApiError(err).payload.details
    if (Array.isArray(details)) {
      for (const item of details as Array<{ field?: string; path?: string | string[]; message?: string }>) {
        const raw = item.field ?? (Array.isArray(item.path) ? item.path.join('.') : item.path)
        if (raw && item.message && !out[fieldKey(raw)]) out[fieldKey(raw)] = item.message
      }
    }
    return out
  }

  const submit = async (confirmNewStudent = false) => {
    if (phase !== 'form' || !yearId || blocker) return
    setRefusal(null)
    setPossible(null)
    setFieldErrors({})
    setPhase('saving')
    const body = admissionBody({ draft, schoolId, today, match, gradeDescriptor: GRADE_LEVEL_DESCRIPTORS[draft.gradeLevel], confirmNewStudent }, familyName)
    try {
      const made = await admit.mutateAsync({ schoolId, yearId, body: { ...body, requestId: requestIds.keyFor(body) } })
      requestIds.settle(body)
      if (linked && match && !match.familyId && made.familyId) {
        await addMember.mutateAsync({ familyId: made.familyId, data: { studentId: match.sibling.studentId } }).catch(() => undefined)
      }
      const queued = papersOn ? (Object.entries(papers) as Array<[PaperKind, File]>).flatMap(([kind, file]) => uploads.add([file], documentFileCheck(kind, t), kind)) : []
      void uploads.run(queued.filter((q) => q.status === 'waiting'), (file, onProgress, tag) => uploadStudentDocument(made.studentId, schoolId, file, { documentType: tag as PaperKind }, onProgress))
      setAdmitted({
        studentId: made.studentId,
        studentNumber: made.studentNumber,
        name: `${draft.firstName.trim()} ${draft.lastName.trim()}`,
        firstName: draft.firstName.trim(),
        section,
        gradeLevel: draft.gradeLevel,
        siblingName: linked && match ? `${match.sibling.firstName} ${match.sibling.lastName}` : null,
        siblingGrade: linked && match ? match.sibling.gradeLevel : null,
        tcOwed: papersOn && draft.joining === 'transfer_in' && !papers.transfer_certificate,
      })
      setPhase('done')
    } catch (err) {
      requestIds.settle(body, err)
      setPhase('form')
      if (isCode(err, 'ADMISSION_POSSIBLE_DUPLICATE')) {
        const meta = readApiError(err).payload.meta as { matches?: ServerDuplicate[] } | undefined
        setPossible(meta?.matches ?? [])
        return
      }
      showRefusal(err)
    }
  }

  // A plain schema refusal is said by its fields; a refusal with its own code, or with no field to point at, is said in the alert.
  const showRefusal = (err: unknown) => {
    const errs = readFieldErrors(err)
    setFieldErrors(errs)
    const code = readDomainCode(err)
    const plain = code === null || SCHEMA_CODES.has(code)
    setRefusal(Object.keys(errs).length > 0 && plain ? null : studentRefusal(err, t).text)
    const step = STEPS.find((s) => stepNeedsFields(s).some((f) => f in errs))
    if (step) goTo(step)
  }

  const saveForLater = async (): Promise<string | null> => {
    if (!canSaveForLater(draft) || phase !== 'form') return null
    setRefusal(null)
    setFieldErrors({})
    const body = studentBody({ draft, schoolId, match })
    try {
      const made = await create.mutateAsync({ body, requestId: requestIds.keyFor(body) })
      requestIds.settle(body)
      return made.studentId
    } catch (err) {
      requestIds.settle(body, err)
      showRefusal(err)
      return null
    }
  }

  const reset = () => {
    setDraft(emptyDraft())
    setCurrent('family')
    setVisited(new Set(['family']))
    setTried(new Set())
    setPapers({})
    uploads.clear()
    setAdmitted(null)
    setPhase('form')
  }

  return {
    draft,
    set,
    phase,
    admitted,
    current,
    stepState,
    goTo,
    next,
    needs: (step: StepKey) => stepNeeds(step, draft, ctx),
    shown: (step: StepKey) => tried.has(step),
    blocker,
    fieldErrors,
    refusal,
    possible,
    match,
    linked,
    lookup,
    answerFamily,
    duplicates,
    sections,
    sectionsFailed: all.isError,
    retrySections: all.retry,
    section,
    roster: roster.data?.students ?? null,
    rosterTotal: roster.data?.totalCount ?? null,
    grades,
    termName,
    admissionFees,
    papersOn,
    papers,
    choosePaper,
    paperProblem,
    uploads: uploads.items as readonly QueuedUpload[],
    retryUpload: (item: QueuedUpload) => void uploads.run([item], (file, onProgress, tag) => uploadStudentDocument(admitted!.studentId, schoolId, file, { documentType: tag as PaperKind }, onProgress)),
    loading: year.isLoading,
    yearMissing: !year.isLoading && !yearId,
    today,
    canSaveForLater: canSaveForLater(draft),
    savingForLater: create.isPending,
    submit,
    saveForLater,
    reset,
  }
}

const SCHEMA_CODES = new Set(['VALIDATION_ERROR', 'VALIDATION_FAILED'])

function stepNeedsFields(step: StepKey): string[] {
  switch (step) {
    case 'family':
      return ['guardians', 'guardianName', 'fatherName', 'motherName']
    case 'child':
      return ['firstName', 'lastName', 'gender', 'dateOfBirth', 'emis', 'joining', 'previousSchool', 'lastGradePassed']
    case 'class':
      return ['gradeLevel', 'sectionId']
    case 'services':
      return ['residency']
    case 'papers':
      return []
  }
}

export type Admission = ReturnType<typeof useAdmission>
