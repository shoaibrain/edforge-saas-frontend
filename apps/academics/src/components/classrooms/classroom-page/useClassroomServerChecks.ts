/**
 * The server's checks for the classroom form: the classroom rules on the
 * draft (debounced), the identifier check, busy periods for the chosen staff
 * and room, and, on edit, what already belongs to the classroom (slow, so
 * asked only when needed).
 */
import { useMemo } from 'react'
import { useDebounce } from '../../../hooks/useDebounce'
import {
  useSectionAvailability,
  useSectionCheck,
  useSectionIdentifierAvailability,
  useSectionImpact,
} from '../../../hooks/useSectionRules'
import type { IdentifierCheck, IdentifierLock, ServerSectionRules } from '../../../lib/classroom-checks'
import { DAY_IDS, singlePeriodEveryDay, toSectionMeetings, toSectionStaff, type BusyCell } from '../../../lib/classroom-rules'
import type { ClassroomFormData } from '../../../schemas/classroom.form'
import type {
  CheckSectionRequest,
  SectionImpactResponse,
  SectionRuleIssue,
  SectionWriteFields,
  UpdateSectionBody,
} from '../../../types/wave1'

const SETTLE_MS = 400
const NONE: readonly SectionRuleIssue[] = []
const IDENTIFIER_MAX = 20

/** Meetings, staff with positions, environment, language, and the single period legacy readers show. */
export function sectionWriteFields(
  data: Pick<ClassroomFormData, 'meetings' | 'primaryTeacherId' | 'coTeachers' | 'educationalEnvironment' | 'instructionLanguage'>,
  schoolDays: readonly string[],
): SectionWriteFields & { classPeriodId?: string } {
  const meetings = toSectionMeetings(data.meetings)
  return {
    // A week of one period every day is also stored the old way, so screens that read one period stay right.
    classPeriodId: singlePeriodEveryDay(data.meetings, schoolDays) ?? data.meetings[0]?.periodId,
    meetings,
    staff: data.primaryTeacherId ? toSectionStaff(data.primaryTeacherId, data.coTeachers) : undefined,
    educationalEnvironment: data.educationalEnvironment,
    instructionLanguage: data.instructionLanguage || undefined,
  }
}

const filled = (v: string | undefined) => (v && v.trim() ? v.trim() : undefined)

/**
 * The draft as the dry run reads it, keeping only values the section schema
 * accepts: the check refuses a body with any invalid field, so a half-typed
 * identifier must not stop the clash checks.
 */
export function checkDraft(values: ClassroomFormData, schoolDays: readonly string[]): UpdateSectionBody {
  const capacity = Number(values.maxEnrollment)
  const identifier = filled(values.sectionNumber)
  const { classPeriodId, meetings, ...rest } = sectionWriteFields(
    { ...values, coTeachers: values.coTeachers.filter((c) => !!c.staffId) },
    schoolDays,
  )
  const draft: UpdateSectionBody = {
    sectionNumber: identifier && identifier.length <= IDENTIFIER_MAX ? identifier : undefined,
    sectionName: filled(values.sectionName),
    termId: filled(values.termId),
    primaryTeacherId: filled(values.primaryTeacherId),
    locationId: filled(values.locationId),
    maxEnrollment: Number.isInteger(capacity) && capacity >= 1 && capacity <= 500 ? capacity : undefined,
    classPeriodId,
    meetings: meetings?.length ? meetings : undefined,
    ...rest,
  }
  return Object.fromEntries(Object.entries(draft).filter(([, v]) => v !== undefined)) as UpdateSectionBody
}

export type ImpactState = { status: 'idle' } | { status: 'loading' } | { status: 'failed' } | { status: 'ready'; data: SectionImpactResponse }

export interface ClassroomServerChecks {
  rules: ServerSectionRules
  identifier?: IdentifierCheck
  identifierLock?: IdentifierLock
  /** The school's busy periods for the chosen staff and room; undefined until answered. */
  busy?: BusyCell[]
  impact: ImpactState
}

export function useClassroomServerChecks({
  mode,
  schoolId,
  sectionId,
  storedIdentifier,
  values,
  schoolDays,
  effectiveDate,
  wantImpact,
}: {
  mode: 'create' | 'edit'
  schoolId: string
  sectionId?: string
  storedIdentifier?: string
  values: ClassroomFormData
  schoolDays: readonly string[]
  /** Edit, when a staff or timetable change is dated. */
  effectiveDate?: string
  /** Edit: the person asked what is recorded. */
  wantImpact: boolean
}): ClassroomServerChecks {
  const isEdit = mode === 'edit'
  const draftKey = JSON.stringify({ draft: checkDraft(values, schoolDays), courseId: values.courseId, yearId: values.academicYearId, effectiveDate })
  const settledKey = useDebounce(draftKey, SETTLE_MS)
  const body = useMemo<CheckSectionRequest | null>(() => {
    const { draft, courseId, yearId, effectiveDate: date } = JSON.parse(settledKey) as {
      draft: UpdateSectionBody
      courseId?: string
      yearId?: string
      effectiveDate?: string
    }
    if (!schoolId) return null
    if (isEdit) return sectionId ? { mode: 'update', schoolId, sectionId, section: { ...draft, ...(date && { effectiveDate: date }) } } : null
    // Nothing to check until a course is chosen.
    if (!courseId) return null
    return {
      mode: 'create',
      section: { ...draft, schoolId, courseId, ...(yearId && { academicYearId: yearId }) },
    }
  }, [settledKey, schoolId, isEdit, sectionId])
  const check = useSectionCheck(body)
  const answer = body && !check.isError ? check.data : undefined
  const rules: ServerSectionRules = {
    status: !body
      ? 'idle'
      : check.isError
        ? 'failed'
        : answer && !check.isFetching && draftKey === settledKey
          ? 'done'
          : 'checking',
    errors: answer?.errors ?? NONE,
    warnings: answer?.warnings ?? NONE,
  }

  const identifier = values.sectionNumber?.trim() ?? ''
  const identifierChanged = isEdit && identifier !== (storedIdentifier ?? '').trim()
  const settledIdentifier = useDebounce(identifier, SETTLE_MS)
  const askIdentifier =
    !!schoolId && !!values.courseId && !!values.academicYearId && !!settledIdentifier && settledIdentifier.length <= IDENTIFIER_MAX && (!isEdit || identifierChanged)
  const identifierQuery = useSectionIdentifierAvailability(
    askIdentifier
      ? { schoolId, courseId: values.courseId, academicYearId: values.academicYearId, identifier: settledIdentifier, excludeSectionId: sectionId }
      : null,
  )
  const identifierCheck: IdentifierCheck | undefined = !askIdentifier
    ? undefined
    : identifier !== settledIdentifier || identifierQuery.isFetching
      ? { state: 'checking' }
      : identifierQuery.isError
        ? { state: 'failed' }
        : identifierQuery.data?.available === false
          ? { state: 'taken', suggestion: identifierQuery.data.nextIdentifier }
          : { state: 'free' }

  const staffIds = [values.primaryTeacherId, ...values.coTeachers.map((c) => c.staffId)].filter(Boolean)
  const locationId = filled(values.locationId)
  const availability = useSectionAvailability(
    schoolId && values.academicYearId && (staffIds.length > 0 || locationId)
      ? {
          schoolId,
          academicYearId: values.academicYearId,
          termId: filled(values.termId),
          staffIds: [...new Set(staffIds)].slice(0, 10),
          locationId,
          excludeSectionId: sectionId,
        }
      : null,
  )
  const busy = useMemo<BusyCell[] | undefined>(
    () =>
      availability.data && !availability.isPlaceholderData
        ? availability.data.busy
            .filter((b) => DAY_IDS[b.dayOfWeek] !== undefined)
            .map((b) => ({ dayId: DAY_IDS[b.dayOfWeek], periodId: b.classPeriodId, reason: b.reason, label: b.label, sectionId: b.sectionId, staffId: b.staffId }))
        : undefined,
    [availability.data, availability.isPlaceholderData],
  )

  const impactQuery = useSectionImpact(sectionId ?? '', schoolId, isEdit && (wantImpact || identifierChanged))
  const impact: ImpactState = impactQuery.data
    ? { status: 'ready', data: impactQuery.data }
    : impactQuery.isError
      ? { status: 'failed' }
      : impactQuery.isFetching
        ? { status: 'loading' }
        : { status: 'idle' }
  const identifierLock: IdentifierLock | undefined = !identifierChanged
    ? undefined
    : impact.status === 'ready'
      ? impact.data.identifierLocked
        ? 'locked'
        : 'free'
      : impact.status === 'failed'
        ? 'failed'
        : 'checking'

  return { rules, identifier: identifierCheck, identifierLock, busy, impact }
}
