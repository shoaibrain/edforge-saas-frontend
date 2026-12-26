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
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Camera, UserPlus } from 'lucide-react'
import {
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
import { useFeeStructures } from '@edforge/finance-services'
import { useAcadFlag, usePermission } from '@edforge/abac'
import { useDockPlace } from '@edforge/config/dock-place'
import { getSchoolContext } from '@edforge/config/school-context-channel'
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
import { admissionChecks, canSavePending, openDuplicates } from '../../../lib/school/admission'
import { ageOn } from '../../../lib/school/students'
import { pickTerm } from '../../../lib/progress'
import { gradeName } from '../curriculum/labels'
import { ScreenNoAccess } from '../../common/ScreenNoAccess'
import { useStudentsData } from './useStudentsData'
import { ReEnrollDialog } from './ReEnrollDialog'
import { useAdmitDraft } from './admit/useAdmitDraft'
import { FamilyStep } from './admit/FamilyStep'
import { digits } from './admit/usePhoneMatch'
import { ChildStep } from './admit/ChildStep'
import { ClassStep } from './admit/ClassStep'
import { PapersStep, HealthStep, ServicesStep } from './admit/ExtraSteps'
import { AdmitPreview, checkLead, idCardFields } from './admit/AdmitPreview'
import { classCode, openSeats, registerSections } from './admit/classes'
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
  const { t, formatDate } = useAcademicsI18n()
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as { finish?: string; sibling?: string }
  const data = useStudentsData(schoolId)
  const { data: year, isLoading: yearLoading } = useCurrentAcademicYear(schoolId)
  const periods = useGradingPeriods(schoolId, year?.yearId ?? '', !!year?.yearId)
  const { data: profile } = useSchoolProfile(schoolId)
  const grades: string[] = useSchoolEnabledGradeOptions(schoolId).options.map((o) => o.value)
  const allSections = useAllSchoolSections(schoolId, year?.yearId)
  const phoneLayout = useIsPhone()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const title = t('school.students.admit.title')
  useTaskFrame({ title })
  useDockPlace({ shape: 'task', kind: 'Student' })

  const form = useAdmitDraft({
    schoolId,
    today: data.today,
    yearId: year?.yearId,
    finishId: search.finish,
    siblingId: search.sibling,
    familiesOn: data.familiesOn,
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

  const sections = useMemo(() => registerSections(allSections.sections, draft.gradeLevel), [allSections.sections, draft.gradeLevel])
  const section = sections.find((s) => s.sectionId === form.sectionId)

  const docsOn = useAcadFlag('acadStudentDocuments')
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
      .map((f) => ({ id: f.id, name: f.name, amount: f.amount }))
  }, [feeStructures, draft.gradeLevel, draft.joinedAs, year])
  const feeTotal = fees.reduce((n, f) => n + f.amount, 0)

  const [opened, setOpened] = useState<number | null>(null)
  const [reEnrolling, setReEnrolling] = useState<{ studentId: string; name: string } | null>(null)

  const hasParent = draft.guardians.some((g) => g.firstName.trim())
  const family = digits(phone).length >= 7 && (lookup.asked || !!search.finish) && (!lookup.match || linked !== null) && hasParent && !parentsMissing && !finishMissing
  const child = draft.firstName.trim().length >= 2 && draft.lastName.trim().length >= 2 && !!draft.dateOfBirth && !!draft.gender
  const placed = !!draft.gradeLevel && (sections.length === 0 ? !allSections.isLoading : !!section)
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
    if (!form.sectionId) return
    setOpened(null)
    setTyping(null)
  }, [form.sectionId])

  const checks = admissionChecks(draft, { today: data.today, yearStart: year?.startDate, yearEnd: year?.endDate, duplicates: form.duplicates, finishing: !!search.finish })
  const open = openDuplicates(form.duplicates, draft)
  const duplicateOpen = !search.finish && open.current.length + open.left.length > 0
  const age = ageOn(draft.dateOfBirth || undefined, data.today)
  const name = `${draft.firstName} ${draft.lastName}`.trim()
  const first = form.preferredName.trim() || draft.firstName.trim() || t('school.students.admit.theChild')
  const born = draft.dateOfBirth ? formatDate(new Date(`${draft.dateOfBirth.slice(0, 10)}T12:00:00Z`), { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : ''
  const primary = draft.guardians.find((g) => g.isPrimary && g.firstName)
  const contact = primary ? `${primary.firstName} ${primary.lastName}, ${t(`school.students.relationship.${primary.relationship}`)}` : null
  const phoneShown = !form.withheld(phone) ? phone : primary && !form.withheld(primary.phone) ? primary.phone : ''
  const linkedChild = draft.siblingId && !parentsMissing ? form.siblingData ?? data.students.find((s) => s.studentId === draft.siblingId) : undefined
  const linkedTo = linkedChild ? `${linkedChild.firstName} ${linkedChild.lastName}` : null
  const brand = brandFromSchool(profile ?? { name: '' }, PAPER_INK)

  const ready = family && child && placed && !duplicateOpen && checks.every((c) => !c.blocking)
  const blocked = !family
    ? t('school.students.admit.next.family')
    : !child
      ? t('school.students.admit.next.child')
      : !placed
        ? t('school.students.admit.next.section')
        : duplicateOpen
          ? t('school.students.admit.next.duplicate')
          : !ready
            ? t('school.students.admit.next.check')
            : null

  const sideChecks: TaskCheck[] = []
  if (lookup.match) sideChecks.push({ id: 'family', lead: checkLead(false), title: t('school.students.admit.check.familyFound'), detail: [lookup.match.parent, lookup.match.restricted ? t('school.students.report.contactRestricted') : null].filter(Boolean).join(' · ') })
  else sideChecks.push({ id: 'lookup', lead: checkLead(false), title: t('school.students.admit.check.lookup'), detail: t('school.students.admit.check.lookupDetail') })
  if (current !== 1 && form.duplicatesAsked && !duplicateOpen && !data.loading.roster)
    sideChecks.push({ id: 'duplicate', lead: checkLead(false), title: t('school.students.admit.check.noOther', { name, born }), detail: t('school.students.admit.check.against', { count: data.students.length }) })
  if (current !== 1 && age !== null && draft.gradeLevel)
  {
    const outlier = checks.find((c) => c.key === 'age')?.label
    sideChecks.push({ id: 'age', lead: checkLead(false), title: t('school.students.admit.check.age', { count: age }), detail: t(`school.students.admit.check.${outlier ?? 'fits'}`, { grade: gradeName(draft.gradeLevel, t) }) })
  }

  const term = periods.data && pickTerm(periods.data, data.today)
  const termName = periods.data?.find((p) => (p as { periodId?: string }).periodId === term)?.name
  const seats = openSeats(sections)
  const sub = [termName, draft.gradeLevel && seats !== null ? t('school.students.admit.openSeats', { grade: gradeName(draft.gradeLevel, t), count: seats }) : null].filter(Boolean).join(' · ')

  const back = { label: t('school.students.title'), onPress: () => navigate({ to: '/students', search: {} as never }) }
  const head = !phoneLayout && !touch ? <PageHead back={back} title={title} sub={admitted ? undefined : sub || undefined} /> : null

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
    const where = made ? classCode(made) : gradeName(admitted.grade, t)
    const another = () => {
      form.reset()
      docQueue.clear()
      setOpened(null)
      setTyping(null)
      navigate({ to: '/students/new', search: {} as never, replace: true })
    }
    const record = () => navigate({ to: '/students/$studentId', params: { studentId: admitted.studentId }, search: { tab: undefined } })
    return (
      <TaskPage>
        {head}
        <TaskOutcome
          title={t('school.students.admit.done.title', { name: admitted.name, where })}
          detail={[
            admitted.number ? t('school.students.admit.done.number', { number: admitted.number }) : null,
            made && !admitted.sectionFailed ? t('school.students.admit.done.seat', { teacher: made.primaryTeacherName ?? t('school.students.admit.theTeacher'), name: admitted.firstName }) : null,
            admitted.sectionFailed ? t('school.students.admit.done.noSeat', { where }) : null,
          ]
            .filter(Boolean)
            .join(' ')}
          actions={[
            { label: t('school.students.admit.done.open', { name: admitted.firstName }), filled: true, onPress: record },
            { label: t('school.students.admit.done.another'), icon: UserPlus, onPress: another },
          ]}
          side={
            <IdCard brand={brand} kind="student" name={admitted.name} photoUrl={photoUrl} photoInitials fields={idCardFields(t, made, admitted.number, born)} side="both" width={320} />
          }
        />
        {docs.length > 0 && <UploadList items={docs} label={title} t={t} waitingText={t('school.students.admit.docWaiting')} onRetry={(d) => void docQueue.run([d], upload(admitted.studentId))} />}
        <TaskCommit finished quiet={{ label: t('school.students.admit.done.done'), onPress: back.onPress }} commit={{ label: t('school.students.admit.done.open', { name: admitted.firstName }), onPress: record }} />
      </TaskPage>
    )
  }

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

  const invoice = { title: fees.length ? t('school.students.admit.invoice', { amount: formatWhole(feeTotal) }) : t('school.students.admit.invoiceLater'), detail: fees.length ? fees.map((f) => f.name).join(', ') : undefined }

  return (
    <TaskPage>
      {head}
      {(phoneLayout || touch) && sub && <p className="mt-0 mb-3 text-sm text-[rgb(var(--text-secondary))]">{sub}</p>}
      <TaskLayout
        side={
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
            phoneShown={family ? phoneShown : ''}
            checks={phoneLayout ? [] : sideChecks}
            invoice={invoice}
          />
        }
      >
        {step(1, 'family', [contact, phoneShown, linkedTo ? t('school.students.admit.siblingOf', { name: linkedTo }) : null].filter(Boolean).join(' · '), <FamilyStep form={form} match={lookup.match} failed={lookup.failed} />)}
        {step(
          2,
          'child',
          [name, draft.gender ? t(`school.students.admit.sex.${draft.gender}`) : null, age !== null ? t('school.students.admit.age', { count: age }) : null, draft.previousSchool || null].filter(Boolean).join(' · '),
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
            <ChildStep form={form} today={data.today} grades={grades} onReEnroll={(studentId, n) => setReEnrolling({ studentId, name: n })} />
          </>,
        )}
        {step(3, 'class', section ? [classCode(section), section.primaryTeacherName].filter(Boolean).join(' · ') : draft.gradeLevel ? gradeName(draft.gradeLevel, t) : '', <ClassStep form={form} grades={grades} sections={sections} seatsFailed={allSections.isError} onRetrySeats={allSections.retry} />)}
        {step(4, 'services', [t(draft.stay === 'day' ? 'school.students.admit.day' : 'school.students.admit.boarder'), fees.length ? formatWhole(feeTotal) : null].filter(Boolean).join(' · '), <ServicesStep form={form} lines={fees} money={formatWhole} />)}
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
        outcome={ready ? [name, section ? classCode(section) : gradeName(draft.gradeLevel, t)].join(' · ') : undefined}
        blocked={blocked ?? undefined}
        failed={form.refusal ? t('school.students.admit.failed', { name: first, reason: form.refusal }) : undefined}
        busy={form.busy ? t('school.students.admit.admitting') : undefined}
        wayOut={{ label: t('school.students.admit.cancel'), onPress: back.onPress }}
        quiet={search.finish || phoneLayout ? undefined : { label: t('school.students.admit.later'), shortLabel: t('school.students.admit.laterShort'), enabled: canSavePending(draft) && !form.busy && !parentsMissing && !finishMissing, onPress: () => void form.saveForLater() }}
        commit={{ label: t('school.students.admit.commit', { name: first }), onPress: () => void form.admit(form.finishStudent) }}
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
