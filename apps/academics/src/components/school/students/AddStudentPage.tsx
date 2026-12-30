/**
 * Admit a student (/students/new), on the Task kit: the family by the parent's
 * mobile, the child, the class and section, services and money, papers, with
 * what admitting creates beside them. `?finish=<id>` finishes the admission of
 * a pending student; `?sibling=<id>` starts with that student's family.
 *
 * Admit is one admission: the student, the year's enrollment and the family
 * are written together or not at all, and a retry of the same admission
 * returns the one already made. The section is added after it.
 */
import { useEffect, useMemo, useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { AlertTriangle, Camera, Printer, UserPlus, CircleAlert } from 'lucide-react'
import {
  Avatar,
  Button,
  PageHead,
  TaskCommit,
  TaskLayout,
  TaskOutcome,
  TaskPage,
  TaskStep,
  TaskStepSkeleton,
  IdCard,
  brandFromSchool,
  useIsPhone,
  useMediaQuery,
  useTaskFrame,
  type TaskCheck,
} from '@edforge/ui'
import { useFeeStructures, useInvoices } from '@edforge/finance-services'
import { useAcadFlag, usePermission, usePersonas } from '@edforge/abac'
import { useDockPlace } from '@edforge/config/dock-place'
import { getSchoolContext, navigateApp } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { useCurrency } from '@edforge/types/use-currency'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { documentFileCheck } from '../../../lib/file-checks'
import { contentRefusal } from '../../../lib/content-refusals'
import { useUploadQueue, type UploadOne } from '../../../hooks/useUploadQueue'
import { uploadStudentDocument } from '../../../services/academic-files.service'
import { UploadList } from '../../common/UploadList'
import { useCurrentAcademicYear, useGradingPeriods, useSchoolProfile } from '../../../hooks/useSchool'
import { useAllSchoolSections } from '../../../hooks/useSections'
import { useAllSchoolCourses } from '../../../hooks/useCourses'
import { admissionChecks, canSavePending, openDuplicates } from '../../../lib/school/admission'
import { ageOn } from '../../../lib/school/students'
import { periodId, pickTerm } from '../../../lib/progress'
import { gradeName } from '../curriculum/labels'
import { ScreenNoAccess } from '../../common/ScreenNoAccess'
import { useStudentsData } from './useStudentsData'
import { ReEnrollDialog } from './ReEnrollDialog'
import { useAdmitDraft } from './admit/useAdmitDraft'
import { FamilyStep } from './admit/FamilyStep'
import { digits } from './admit/usePhoneMatch'
import { ChildStep } from './admit/ChildStep'
import { ClassStep } from './admit/ClassStep'
import { PapersStep, HealthStep, ServicesStep, tooLong } from './admit/ExtraSteps'
import { AdmitPreview, AdmitRow, InvoiceTile, checkLead, idCardFields } from './admit/AdmitPreview'
import { classCode, classTitle, classesWith, classesWithoutRegister, openSeats, registerSections, studentChooses } from './admit/classes'
import type { StudentDocumentType } from '../../../types/wave1'

// A school that has not chosen a colour prints in the paper's own ink (SP-3): any non-colour falls back to it.
const PAPER_INK = ''

const CONTROLS = 'button, a, label, input, select, textarea, [role=radio], [role=button]'

export function AddStudentPage() {
  const schoolId = useActiveSchoolId() || ''
  const canCreate = usePermission('create', 'students', schoolId)
  if (!canCreate) return <ScreenNoAccess screen="admit" />
  return <AdmitTask schoolId={schoolId} />
}

function AdmitTask({ schoolId }: { schoolId: string }) {
  const { t, formatDate, i18n } = useAcademicsI18n()
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as { finish?: string; sibling?: string }
  const data = useStudentsData(schoolId)
  const { data: year, isLoading: yearLoading } = useCurrentAcademicYear(schoolId)
  const periods = useGradingPeriods(schoolId, year?.yearId ?? '', !!year?.yearId)
  const { data: profile } = useSchoolProfile(schoolId)
  const grades: string[] = useSchoolEnabledGradeOptions(schoolId).options.map((o) => o.value)
  const allSections = useAllSchoolSections(schoolId, year?.yearId)
  const courseList = useAllSchoolCourses(schoolId)
  const coursesRead = !courseList.isLoading && !courseList.isError && !courseList.paused
  const phoneLayout = useIsPhone()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const title = t('school.students.admit.title')
  useTaskFrame({ title })
  useDockPlace({ shape: 'task', kind: 'Student' })

  const courseOf = (courseId: string) => (coursesRead ? courseList.courses.find((c) => c.courseId === courseId) : undefined)
  const chosenByStudent = (courseId: string) => {
    const read = courseOf(courseId)
    return !!read && studentChooses(read)
  }

  const form = useAdmitDraft({
    schoolId,
    today: data.today,
    yearId: year?.yearId,
    finishId: search.finish,
    siblingId: search.sibling,
    familiesOn: data.familiesOn,
    classesWithRegister: (registerId) => {
      const register = allSections.sections.find((s) => s.sectionId === registerId)
      if (!register) return []
      // A class whose course isn't read may be one to choose: it is named, not joined.
      return classesWith(allSections.sections, register, chosenByStudent).map((s) => ({ sectionId: s.sectionId, name: s.courseName ?? classTitle(s, t), leftOut: !courseOf(s.courseId ?? '') }))
    },
    t,
  })
  const { draft, phone, linked, admitted } = form
  const { lookup, parents } = form
  const parentsMissing = parents === 'reading' || parents === 'failed'
  const finishMissing = !!search.finish && !form.finishStudent

  // A grade follows from the last grade passed until the office picks another.
  const following = draft.lastGradePassed ? grades[grades.indexOf(draft.lastGradePassed) + 1] : undefined
  const { set } = form
  useEffect(() => {
    if (following && !draft.gradeLevel) set({ gradeLevel: following })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [following])

  const registers = useMemo(() => registerSections(allSections.sections, draft.gradeLevel), [allSections.sections, draft.gradeLevel])
  // With no register section the courses say which classes are a student's to choose, so they are read first.
  const needCourses = !registers.length && allSections.sections.some((s) => s.gradeLevel === draft.gradeLevel && s.status !== 'closed')
  const sections = registers.length || !coursesRead ? registers : classesWithoutRegister(allSections.sections, draft.gradeLevel, chosenByStudent)
  const section = sections.find((s) => s.sectionId === form.sectionId)
  const classesFailed = allSections.isError || (needCourses && (courseList.isError || !!courseList.paused))
  // A grade that is one class has nothing to choose.
  const only = !registers.length && sections.length === 1 ? sections[0].sectionId : null
  const { setSectionId } = form
  useEffect(() => { if (only) setSectionId(only) }, [only, form.sectionId, setSectionId])

  const docsOn = useAcadFlag('acadStudentDocuments')
  // Admit asks no bus or fee choice, so its finished page leads to where each is set.
  const busOn = useAcadFlag('acadBusPages')
  const assignsBus = usePersonas().includes('admin') && busOn
  const seesFees = usePermission('view', 'billing', schoolId)
  const docQueue = useUploadQueue((err: unknown) => contentRefusal(err, t))
  const docs = docsOn ? docQueue.items : []
  const pickDoc = (type: StudentDocumentType, file: File) => {
    for (const d of docQueue.items) if (d.tag === type) docQueue.remove(d.id)
    docQueue.add([file], documentFileCheck(type, t), type)
  }
  const photo = docs.find((d) => d.tag === 'photo')?.file
  const photoUrl = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo])
  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl) }, [photoUrl])
  const upload = (studentId: string): UploadOne => (file, onProgress, tag) => uploadStudentDocument(studentId, schoolId, file, { documentType: tag as StudentDocumentType }, onProgress)
  useEffect(() => {
    if (admitted && docs.length) void docQueue.run(docs, upload(admitted.studentId))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admitted?.studentId])

  const { formatWhole } = useCurrency({ ...SYSTEM_DEFAULTS, ...getSchoolContext().resolvedSettings })
  const { data: feeStructures = [] } = useFeeStructures(schoolId)
  const fees = useMemo(() => {
    if (!draft.gradeLevel || !year) return []
    const joinType = draft.joinedAs === 'new' ? 'new_admission' : 'transfer'
    return feeStructures
      .filter(
        (f) =>
          f.isActive !== false &&
          f.autoApplyOnEnrollment &&
          f.assignmentMode !== 'opt_in' &&
          (!f.academicYearId || f.academicYearId === year.yearId) &&
          (f.gradeLevels.length === 0 || f.gradeLevels.includes(draft.gradeLevel)) &&
          (!f.enrollmentTypes?.length || f.enrollmentTypes.includes(joinType)),
      )
      .map((f) => ({ id: f.id, name: f.name }))
  }, [feeStructures, draft.gradeLevel, draft.joinedAs, year])
  // No amount before admission: only the server's bill knows the tax and discounts.
  const billRead = useInvoices(admitted ? schoolId : '', { studentId: admitted?.studentId })
  const bill = admitted ? billRead.data?.items.find((i) => i.billingPeriod === 'Enrollment' && i.status !== 'cancelled') : undefined
  // The bill is made just after the admission, so look again for a moment.
  const [billTries, setBillTries] = useState(0)
  const { refetch: rereadBill } = billRead
  useEffect(() => {
    if (!admitted || bill || !fees.length || billTries >= 5) return
    const timer = setTimeout(() => { void rereadBill(); setBillTries((n) => n + 1) }, 2000)
    return () => clearTimeout(timer)
  }, [admitted, bill, fees.length, billTries, rereadBill])

  const [opened, setOpened] = useState<number | null>(null)
  const [reEnrolling, setReEnrolling] = useState<{ studentId: string; name: string } | null>(null)

  const hasParent = draft.guardians.some((g) => g.firstName.trim())
  const family = digits(phone).length >= 7 && (lookup.asked || !!search.finish) && (!lookup.match || linked !== null) && hasParent && !parentsMissing && !finishMissing
  const child = draft.firstName.trim().length >= 2 && draft.lastName.trim().length >= 2 && !!draft.dateOfBirth && !!draft.gender
  // Classes that couldn't be read are not "no classes": nobody is admitted past them.
  const placed = !!draft.gradeLevel && !classesFailed && (sections.length === 0 ? !allSections.isLoading && !(needCourses && !coursesRead) : !!section)
  // Everything after it is filled, so the surname was passed over.
  const surnameMissing = !draft.lastName.trim() && !!draft.firstName.trim() && !!draft.dateOfBirth
  // A step never closes under someone typing in it: a name's first letter would otherwise answer the step.
  const [typing, setTyping] = useState<number | null>(null)
  // iOS focuses nothing when a button or radio is tapped, so the blur alone can't tell that tap from one on blank page.
  const pressed = useRef(false)
  useEffect(() => {
    const down = (e: MouseEvent) => { pressed.current = !!(e.target as Element).closest?.(CONTROLS) }
    const up = () => { pressed.current = false }
    document.addEventListener('mousedown', down, true)
    document.addEventListener('mouseup', up, true)
    return () => { document.removeEventListener('mousedown', down, true); document.removeEventListener('mouseup', up, true) }
  }, [])
  const next = !family ? 1 : !child ? 2 : !placed ? 3 : 0
  const current = opened ?? typing ?? next
  // While one is held, the step it hands over to opens below it, so the next field is already there.
  const below = opened === null && typing !== null && next > typing ? next : 0
  const state = (n: number): 'current' | 'done' | 'todo' => (n === current || n === below ? 'current' : current === 0 || n < current ? 'done' : 'todo')

  // One tap answers a step: the family is linked or set apart, a section is chosen.
  useEffect(() => {
    if (linked !== 'linked') return
    setOpened(null)
    setTyping(null)
  }, [linked])
  useEffect(() => {
    if (!form.sectionId || form.sectionId === only) return
    setOpened(null)
    setTyping(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.sectionId])

  const termId = periods.data && pickTerm(periods.data, data.today)
  const term = periods.data?.find((p) => periodId(p) === termId)
  const ageDay = (term?.startDate ?? year?.startDate ?? data.today).slice(0, 10)
  const checks = admissionChecks(draft, { today: data.today, yearStart: year?.startDate, yearEnd: year?.endDate, ageDay, duplicates: form.duplicates, finishing: !!search.finish })
  const open = openDuplicates(form.duplicates, draft)
  const duplicateOpen = !search.finish && open.current.length + open.left.length > 0
  const age = ageOn(draft.dateOfBirth || undefined, ageDay)
  const name = `${draft.firstName} ${draft.lastName}`.trim()
  const first = form.preferredName.trim() || draft.firstName.trim() || t('school.students.admit.theChild')
  const born = draft.dateOfBirth ? formatDate(new Date(`${draft.dateOfBirth.slice(0, 10)}T12:00:00Z`), { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : ''
  const primary = draft.guardians.find((g) => g.isPrimary && g.firstName)
  const lower = (words: string) => words.toLocaleLowerCase(i18n.language)
  const contact = primary ? `${primary.firstName} ${primary.lastName}, ${lower(t(`school.students.relationship.${primary.relationship}`))}` : null
  const newParents = linked !== 'linked' && !form.finishStudent && !!(draft.motherName.trim() || draft.fatherName.trim())
  const collectors = draft.collects.map((r) => (r === 'mother' ? draft.motherName : draft.fatherName).trim()).filter(Boolean)
  const pickup = !newParents ? null : collectors.length ? t('school.students.admit.collectsAnswer', { who: collectors.join(', ') }) : t('school.students.admit.noPickup')
  const phoneShown = !form.withheld(phone) ? phone : primary && !form.withheld(primary.phone) ? primary.phone : ''
  const linkedChild = draft.siblingId && !parentsMissing ? form.siblingData ?? data.students.find((s) => s.studentId === draft.siblingId) : undefined
  const linkedTo = linkedChild ? `${linkedChild.firstName} ${linkedChild.lastName}` : null
  /** The register class of a child already here ("8 B"), when the reader may see classes. */
  const classOfStudent = (studentId: string, grade?: string) => {
    const ids = data.classroomsOf.get(studentId)?.map((c) => c.sectionId) ?? []
    return grade ? registerSections(allSections.sections, grade).find((x) => ids.includes(x.sectionId)) : undefined
  }
  const siblingClass = linkedChild ? classOfStudent(linkedChild.studentId, linkedChild.currentGradeLevel) : undefined
  const linkedTitle = linkedTo
    ? siblingClass
      ? t('school.students.admit.linkedWithClass', { name: linkedTo, section: classCode(siblingClass) })
      : t('school.students.admit.linkedWith', { name: linkedTo })
    : null
  const cameFrom = draft.joinedAs === 'transfer_in'
    ? [
        draft.previousSchool ? t('school.students.admit.fromSchool', { school: draft.previousSchool }) : null,
        draft.lastGradePassed ? t('school.students.admit.gradePassed', { grade: gradeName(draft.lastGradePassed, t) }) : null,
      ].filter(Boolean).join(', ')
    : ''
  const cardBack = [
    { label: t('school.students.admit.card.parent'), value: contact ?? '' },
    { label: t('school.students.admit.card.mobile'), value: family ? phoneShown : '' },
  ]
  const brand = brandFromSchool(profile ?? { name: '' }, PAPER_INK)

  const healthTooLong = [draft.allergies, draft.conditions, draft.medicines].some(tooLong)
  const ready = family && child && placed && !duplicateOpen && !healthTooLong && checks.every((c) => !c.blocking)
  const canSaveLater = canSavePending(draft) && !form.busy && !parentsMissing && !finishMissing
  const blocked = !family
    ? t('school.students.admit.next.family')
    : surnameMissing
      ? <span className="text-[rgb(var(--state-danger-fg))]">{t('school.students.admit.next.familyName')}</span>
      : !child
      ? t('school.students.admit.next.child')
      : !placed
        ? t('school.students.admit.next.section')
        : duplicateOpen
          ? t('school.students.admit.next.duplicate')
          : healthTooLong
            ? <span className="text-[rgb(var(--state-danger-fg))]">{t('school.students.admit.next.health')}</span>
          : !ready
            ? t('school.students.admit.next.check')
            : null

  const sideChecks: TaskCheck[] = []
  if (lookup.match) sideChecks.push({ id: 'family', lead: checkLead(false), title: t('school.students.admit.check.familyFound'), detail: [lookup.match.parent, t('school.students.admit.check.childrenHere', { count: lookup.match.children }), lookup.match.restricted ? t('school.students.report.contactRestricted') : null].filter(Boolean).join(' · ') })
  else sideChecks.push({ id: 'lookup', lead: checkLead(false), title: t('school.students.admit.check.lookup'), detail: t('school.students.admit.check.lookupDetail') })
  if (current !== 1 && form.duplicatesAsked && !duplicateOpen && !data.loading.roster)
    sideChecks.push({ id: 'duplicate', lead: checkLead(false), title: t('school.students.admit.check.noOther', { name, born }), detail: t('school.students.admit.check.against', { count: data.students.length }) })
  if (current !== 1 && surnameMissing) sideChecks.push({ id: 'surname', lead: checkLead(true), title: t('school.students.admit.check.surname'), detail: t('school.students.admit.check.surnameDetail') })
  if (current !== 1 && age !== null && draft.gradeLevel)
  {
    const outlier = checks.find((c) => c.key === 'age')?.label
    sideChecks.push({ id: 'age', lead: checkLead(false), title: t('school.students.admit.check.age', { count: age }), detail: t(`school.students.admit.check.${outlier ?? (cameFrom && draft.lastGradePassed ? 'fitsAfter' : 'fits')}`, { grade: gradeName(draft.gradeLevel, t), passed: gradeName(draft.lastGradePassed, t) }) })
  }

  const seats = openSeats(sections)
  const sub = [term?.name, draft.gradeLevel && seats !== null ? t('school.students.admit.openSeats', { grade: gradeName(draft.gradeLevel, t), count: seats }) : null].filter(Boolean).join(' · ')

  const validity = year?.endDate
    ? t('school.students.admit.card.validUntil', { date: formatDate(new Date(`${year.endDate.slice(0, 10)}T12:00:00Z`), { month: 'short', year: 'numeric', timeZone: 'UTC' }) })
    : undefined
  const feeNames = fees.map((f) => f.name).join(', ')
  const invoice = { title: t(fees.length ? 'school.students.admit.invoiceOnAdmit' : 'school.students.admit.invoiceLater'), detail: feeNames || undefined }
  const back = { label: t('school.students.title'), onPress: () => navigate({ to: '/students', search: {} as never }) }
  const head = !phoneLayout && !touch ? <PageHead title={title} sub={admitted ? undefined : sub || undefined} /> : null

  // The families too: a sibling joins the family already on file, so admit can't start before they're read.
  if (yearLoading || data.loading.families) {
    return (
      <TaskPage>
        {head}
        <TaskStepSkeleton />
        <TaskStepSkeleton />
        <TaskStepSkeleton />
      </TaskPage>
    )
  }

  if (admitted) {
    const made = sections.find((s) => s.sectionId === admitted.sectionId)
    const where = made ? classTitle(made, t) : gradeName(admitted.grade, t)
    const another = () => {
      form.reset()
      docQueue.clear()
      setOpened(null)
      setTyping(null)
      navigate({ to: '/students/new', search: {} as never, replace: true })
    }
    const record = () => navigate({ to: '/students/$studentId', params: { studentId: admitted.studentId }, search: { tab: undefined } })
    const card = { brand, kind: 'student' as const, name: admitted.name, photoUrl, photoInitials: true, fields: idCardFields(t, made, admitted.number, born), back: cardBack, validity, side: 'both' as const }
    // Only the papers the page itself collects can be called missing.
    const recordsOwed = docsOn && draft.joinedAs === 'transfer_in' && !docs.some((d) => d.tag === 'transfer_certificate')
    const rows = [
      made && !admitted.sectionFailed
        ? { id: 'seat', lead: <Avatar personKind="student" name={admitted.name} src={photoUrl ?? undefined} size="md" />, title: t('school.students.admit.done.seatIn', { section: classCode(made) }), detail: [made.primaryTeacherName, made.locationRoomNumber ?? made.roomNumber].filter(Boolean).join(' · ') }
        : null,
      admitted.linkedTo
        ? { id: 'family', lead: <Avatar personKind="student" name={admitted.linkedTo} size="md" />, title: siblingClass ? t('school.students.admit.linkedWithClass', { name: admitted.linkedTo, section: classCode(siblingClass) }) : t('school.students.admit.linkedWith', { name: admitted.linkedTo }), detail: t('school.students.admit.linkedDetail') }
        : null,
      bill
        ? { id: 'invoice', lead: <InvoiceTile />, title: t('school.students.admit.invoice', { amount: formatWhole(bill.grandTotal) }), detail: bill.lineItems.map((l) => l.description).join(', ') }
        : fees.length ? { id: 'invoice', lead: <InvoiceTile />, title: t('school.students.admit.invoiceOnRecord'), detail: feeNames } : null,
      recordsOwed
        ? { id: 'records', lead: <AlertTriangle className="h-5 w-5 text-[rgb(var(--state-warning-fg))]" aria-hidden="true" />, title: t('school.students.admit.done.recordsOwed'), detail: t('school.students.admit.done.recordsOwedDetail') }
        : null,
    ].flatMap((r) => (r ? [r] : []))
    return (
      <TaskPage>
        {head}
        {createPortal(
          <div className="sp-print-only">
            <IdCard {...card} width={324} />
          </div>,
          document.body,
        )}
        <TaskOutcome
          lead={<Avatar personKind="student" name={admitted.name} src={photoUrl ?? undefined} size="xl" />}
          title={t('school.students.admit.done.title', { name: admitted.name, where })}
          detail={[
            admitted.number ? t('school.students.admit.done.number', { number: admitted.number }) : null,
            made && !admitted.sectionFailed ? t('school.students.admit.done.seat', { teacher: made.primaryTeacherName ?? t('school.students.admit.theTeacher'), name: admitted.firstName }) : null,
            admitted.sectionFailed ? t('school.students.admit.done.noSeat', { where }) : null,
            admitted.notJoined.length ? t('school.students.admit.done.notJoined', { classes: admitted.notJoined.join(', ') }) : null,
            // The phone has no list under the actions, so what is still owed is said here.
            phoneLayout && recordsOwed ? t('school.students.admit.done.recordsOwedPhone') : null,
          ]
            .filter(Boolean)
            .join(' ')}
          actions={[
            { label: t('school.students.admit.done.open', { name: admitted.firstName }), filled: true, onPress: record },
            { label: t('school.students.admit.done.another'), icon: UserPlus, gray: true, onPress: another },
            ...(assignsBus ? [{ label: t('school.students.admit.done.bus'), onPress: () => navigateApp('/people/transport') }] : []),
            ...(seesFees ? [{ label: t('school.students.admit.done.fees'), onPress: () => navigateApp(`/finance/accounts/${admitted.studentId}`) }] : []),
          ]}
          wideSide
          side={
            <div className="flex flex-col items-start gap-3">
              <h2 className="m-0 text-phone-footnote leading-4.5 font-semibold text-[rgb(var(--text-secondary))]">{t('school.students.admit.done.card')}</h2>
              <IdCard {...card} width={320} />
              <Button variant="plain" size="sm" onClick={() => window.print()}>
                <Printer className="h-4 w-4" aria-hidden="true" />
                {t('school.students.admit.done.print')}
              </Button>
            </div>
          }
        >
          {!phoneLayout && rows.length > 0 && (
            <ul className="m-0 mt-5 list-none overflow-hidden rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-0 text-left">
              {rows.map(({ id, ...r }) => (
                <li key={id} className="border-t border-[rgb(var(--separator))] first:border-t-0">
                  <AdmitRow {...r} />
                </li>
              ))}
            </ul>
          )}
        </TaskOutcome>
        {docs.length > 0 && <UploadList items={docs} label={title} t={t} waitingText={t('school.students.admit.docWaiting')} onRetry={(d) => void docQueue.run([d], upload(admitted.studentId))} />}
        <TaskCommit finished quiet={{ label: t('school.students.admit.done.done'), onPress: back.onPress }} commit={{ label: t('school.students.admit.done.open', { name: admitted.firstName }), onPress: record }} />
      </TaskPage>
    )
  }

  const classLine = section
    ? [
        `${gradeName(draft.gradeLevel, t)} ${section.sectionNumber ?? ''}`.trim(),
        [
          section.primaryTeacherName ? t('school.students.admit.homeroom', { name: section.primaryTeacherName }) : null,
          section.maxEnrollment ? t('school.students.admit.afterThis', { taken: (section.currentEnrollment ?? 0) + 1, cap: section.maxEnrollment }) : null,
        ]
          .filter(Boolean)
          .join(' · '),
      ]
        .filter(Boolean)
        .join(' · ')
    : draft.gradeLevel
      ? gradeName(draft.gradeLevel, t)
      : ''

  const openStep = (n: number) => {
    setTyping(null)
    setOpened(n === next ? null : n)
  }
  const step = (n: number, key: 'family' | 'child' | 'class' | 'services' | 'papers' | 'health', answer: string, children: React.ReactNode) => (
    <TaskStep
      id={`admit-${key}`}
      n={n}
      title={t(`school.students.admit.steps.${key}`)}
      numbered={{
        state: state(n),
        answer,
        edit: { label: t('school.students.admit.edit'), onPress: () => openStep(n) },
        open: () => openStep(n),
      }}
    >
      <div
        className="contents"
        onFocus={(e) => {
          if (e.target.matches('input:not([type=radio],[type=checkbox],[type=file]), textarea')) setTyping(n)
        }}
        // Focus going to another control keeps the step: closing it then would move that control away from the tap.
        // A tap on blank page is not one (it can land on a focusable wrapper such as main).
        onBlur={(e) => {
          if (!pressed.current && !e.relatedTarget?.matches(CONTROLS)) setTyping(null)
        }}
      >
        {children}
      </div>
    </TaskStep>
  )


  return (
    <TaskPage>
      {head}
      {(phoneLayout || touch) && sub && <p className="mt-0 mb-3 text-sm text-[rgb(var(--text-secondary))]">{sub}</p>}
      <TaskLayout
        side={
          <>
          <AdmitPreview
            schoolId={schoolId}
            brand={brand}
            name={name}
            first={first}
            born={born}
            photoUrl={photoUrl}
            contact={contact}
            section={section}
            linkedTo={linkedTo}
            linkedTitle={linkedTitle}
            phoneShown={family ? phoneShown : ''}
            checks={phoneLayout ? [] : sideChecks}
            invoice={invoice}
            validity={validity}
          />
          {phoneLayout && !search.finish && (
            <div className="mt-2 flex justify-center">
              <Button variant="plain" disabled={!canSaveLater} onClick={() => void form.saveForLater()}>{t('school.students.admit.later')}</Button>
            </div>
          )}
          </>
        }
      >
        {step(1, 'family', [contact, phoneShown, pickup, linkedTo ? t(`school.students.admit.${draft.gender === 'male' ? 'brotherOf' : draft.gender === 'female' ? 'sisterOf' : 'siblingOf'}`, { name: linkedTo }) : null].filter(Boolean).join(' · '), <FamilyStep form={form} match={lookup.match} failed={lookup.failed} classOf={classOfStudent} />)}
        {step(
          2,
          'child',
          [name, draft.gender ? lower(t(`school.students.admit.sex.${draft.gender}`)) : null, age !== null ? t('school.students.admit.age', { count: age }) : null, cameFrom || null].filter(Boolean).join(' · '),
          <>
            {docsOn && (
              <div className="flex items-center gap-4">
                <span className="grid h-16 w-16 flex-none place-items-center overflow-hidden rounded-[var(--radius-lg)] bg-[rgb(var(--background-tertiary))]">
                  {photoUrl ? <img src={photoUrl} alt="" className="h-full w-full object-cover" /> : <Camera className="h-6 w-6 text-[rgb(var(--text-secondary))]" aria-hidden="true" />}
                </span>
                <Button variant="plain" size="sm" onClick={() => document.getElementById('admit-photo')?.click()}>{t(photoUrl ? 'school.students.admit.retake' : 'school.students.admit.takePhoto')}</Button>
                <input id="admit-photo" type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) pickDoc('photo', f); e.target.value = '' }} />
              </div>
            )}
            <ChildStep form={form} surnameMissing={surnameMissing} today={data.today} ageDay={ageDay} grades={grades} onReEnroll={(studentId, n) => setReEnrolling({ studentId, name: n })} />
          </>,
        )}
        {step(3, 'class', classLine, <ClassStep form={form} grades={grades} sections={sections} seatsFailed={classesFailed} onRetrySeats={() => { allSections.retry(); courseList.retry() }} />)}
        {step(4, 'services', [t(draft.stay === 'day' ? 'school.students.admit.day' : 'school.students.admit.boarder'), ...fees.map((f) => f.name)].filter(Boolean).join(' · '), <ServicesStep form={form} lines={fees} />)}
        {docsOn && step(5, 'papers', docs.filter((d) => d.tag !== 'photo').map((d) => t(`school.students.admit.paper.${d.tag}`)).join(', ') || t('school.students.admit.noPapers'), <PapersStep docs={docs} transfer={draft.joinedAs === 'transfer_in'} onPick={pickDoc} />)}
        {step(docsOn ? 6 : 5, 'health', [draft.allergies, draft.conditions, draft.medicines, draft.bloodType].map((v) => v.trim()).filter(Boolean).join(' · ') || t('school.students.admit.noHealth'), <HealthStep form={form} />)}

        {form.finishFailed && (
          <div role="alert" className="mb-3 flex flex-col gap-2 rounded-[var(--radius-lg)] bg-[rgb(var(--state-warning-bg))] p-4 text-sm text-[rgb(var(--state-warning-fg))]">
            <span>{t('school.students.admit.finishFailed')}</span>
            <Button size="sm" variant="gray" className="self-start" onClick={form.readFinishAgain}>{t('school.students.admit.tryAgain')}</Button>
          </div>
        )}
        {form.possible && (
          <div role="alert" className="mb-3 flex flex-col gap-2 rounded-[var(--radius-lg)] bg-[rgb(var(--state-warning-bg))] p-4 text-sm text-[rgb(var(--state-warning-fg))]">
            <b>{t('school.students.add.possibleTitle')}</b>
            <span>{t('school.students.add.possibleBody')}</span>
            <span className="flex flex-wrap gap-2">
              {form.possible.map((m, i) => (
                <Button key={m.studentId} size="sm" variant="plain" onClick={() => navigate({ to: '/students/$studentId', params: { studentId: m.studentId }, search: { tab: undefined } })}>
                  {t('school.students.add.openRecordN', { n: i + 1 })}
                </Button>
              ))}
              <Button size="sm" variant="gray" disabled={form.busy} onClick={() => void form.admit(form.finishStudent, true)}>{t('school.students.add.admitAnyway')}</Button>
            </span>
          </div>
        )}
      </TaskLayout>

      <TaskCommit
        outcome={ready ? [name, section ? classTitle(section, t) : gradeName(draft.gradeLevel, t)].join(' · ') : undefined}
        blocked={blocked ?? undefined}
        failed={form.refusal ? (
          <>
            <CircleAlert className="mr-1.5 inline h-4 w-4 align-text-bottom" aria-hidden="true" />
            <strong>{t('school.students.admit.failed', { name: first })}</strong> {form.refusal}
          </>
        ) : undefined}
        busy={form.busy ? t('school.students.admit.admitting') : undefined}
        wayOut={{ label: t('school.students.admit.cancel'), onPress: back.onPress }}
        quiet={search.finish || phoneLayout ? undefined : { label: t('school.students.admit.later'), shortLabel: t('school.students.admit.laterShort'), enabled: canSaveLater, onPress: () => void form.saveForLater() }}
        commit={{ label: t('school.students.admit.commit', { name: first }), icon: <UserPlus className="h-4 w-4 flex-none" aria-hidden="true" />, onPress: () => void form.admit(form.finishStudent) }}
      />

      {reEnrolling && year && (
        <ReEnrollDialog
            studentId={reEnrolling.studentId}
            name={reEnrolling.name}
            schoolId={schoolId}
            year={year}
            grades={grades}
            grade={draft.gradeLevel}
            startDate={draft.startDate}
            today={data.today}
            calendarSystem={getSchoolContext().resolvedSettings?.calendarSystem ?? 'gregorian'}
            t={t}
            onClose={() => setReEnrolling(null)}
            onDone={(studentId) => {
              setReEnrolling(null)
              navigate({ to: '/students/$studentId', params: { studentId }, search: { tab: undefined } })
            }}
          />
      )}
    </TaskPage>
  )
}
