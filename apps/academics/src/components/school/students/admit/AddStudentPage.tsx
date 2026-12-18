/**
 * Admit a student (/students/new, AC-05): a task screen of five steps in the
 * order the office meets a family (the family by the guardian's mobile, the
 * child, class and section, services and money, papers), with what the
 * admission creates beside it on wide screens and one Admit. The form model
 * is `useAdmission`; this file only draws it.
 */
import { useEffect, useId } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { UserPlus } from 'lucide-react'
import { InlineAlert, NoAccess, StickySaveBar, cn, useIsPhone, useMediaQuery, useTaskDone, useTaskFrame } from '@edforge/ui'
import { usePermission } from '@edforge/abac'
import { useActiveSchoolId } from '../../../../stores/app.store'
import { AcademicsPage } from '../../../common/AcademicsPage'
import { FILLED, PLAIN } from './AdmitParts'
import { AdmitDone } from './AdmitDone'
import { AdmitPreview, type Device } from './AdmitPreview'
import { AdmitSteps } from './AdmitSteps'
import { useAdmission, type Admission } from './useAdmission'
import { useAdmitWords, type AdmitWords } from './words'

function useDevice(): Device {
  const phone = useIsPhone()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  return phone ? 'phone' : touch ? 'ipad' : 'desktop'
}

export function AddStudentPage() {
  const w = useAdmitWords()
  const schoolId = useActiveSchoolId() || ''
  const canAdmit = usePermission('create', 'students', schoolId)
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('edforge:crumb', { detail: { segment: 'new', label: w.t('admit.title') } }))
  }, [w])
  if (!canAdmit) {
    return (
      <AcademicsPage kind="pushed" title={w.t('admit.title')} back={{ label: w.t('admit.back'), href: '/academics/students' }}>
        <NoAccess level={2} title={w.t('admit.deny.title')} who={w.t('admit.deny.body')} back={{ label: w.t('admit.deny.back'), href: '/academics/students' }} />
      </AcademicsPage>
    )
  }
  return <AdmitForm schoolId={schoolId} w={w} />
}

function AdmitForm({ schoolId, w }: { schoolId: string; w: AdmitWords }) {
  const a = useAdmission(schoolId)
  const device = useDevice()

  const grade = a.draft.gradeLevel
  const open = a.sections?.reduce((sum, s) => sum + Math.max(0, s.capacity - s.enrolled), 0) ?? null
  const sub = [a.termName, grade && open !== null && a.sections && a.sections.length > 0 ? w.t('admit.openSeats', { grade: w.grade(grade), count: open, n: w.digits(open) }) : null].filter(Boolean).join(' · ') || undefined

  if (a.phase === 'done' && a.admitted) {
    return <DonePage a={a} w={w} device={device} schoolId={schoolId} />
  }

  return <AdmitTask a={a} w={w} device={device} schoolId={schoolId} sub={sub} />
}

/**
 * The outcome. The task is over (#1402): the shell leaves task mode and, on a
 * phone or a tablet in the hand, draws a pushed screen with "‹ Students", the
 * task's name and no dock. On a phone the shell draws the title, so the page
 * draws no frame of its own.
 */
function DonePage({ a, w, device, schoolId }: { a: Admission; w: AdmitWords; device: Device; schoolId: string }) {
  const navigate = useNavigate()
  const phone = useIsPhone()
  const title = w.t('admit.title')
  const back = { label: w.t('admit.back'), href: '/academics/students', onPress: () => void navigate({ to: '/students' }) }
  useTaskDone(title, back)
  if (phone) {
    return (
      <div className="mx-auto flex w-full flex-col px-4 pb-6">
        <AdmitDone a={a} w={w} device={device} schoolId={schoolId} />
      </div>
    )
  }
  return (
    <AcademicsPage kind="pushed" wide title={title} back={back}>
      <AdmitDone a={a} w={w} device={device} schoolId={schoolId} />
    </AcademicsPage>
  )
}

/** The form while it is being filled: the shell's task bar carries its title and Cancel where it shows. */
function AdmitTask({ a, w, device, schoolId, sub }: { a: Admission; w: AdmitWords; device: Device; schoolId: string; sub: string | undefined }) {
  const navigate = useNavigate()
  const inTaskBar = useTaskFrame({ title: w.t('admit.title'), onCancel: () => void navigate({ to: '/students' }) })
  const body = a.loading ? (
    <div aria-busy="true" className="flex flex-col gap-3">
      <span role="status" className="sr-only">
        {w.t('admit.loading')}
      </span>
      {[220, 64, 64].map((h, i) => (
        <span key={i} aria-hidden="true" className="block animate-pulse rounded-2xl bg-background-secondary" style={{ height: h }} />
      ))}
    </div>
  ) : a.yearMissing ? (
    <InlineAlert variant="warning">{w.t('admit.noYear')}</InlineAlert>
  ) : (
    <FormBody a={a} w={w} device={device} schoolId={schoolId} />
  )

  if (inTaskBar) {
    return (
      <div className={cn('mx-auto flex w-full flex-col pb-6', device === 'phone' ? 'px-4' : 'px-6')}>
        {sub && <p className="m-0 mb-3 mt-1 text-phone-subhead leading-5 text-text-secondary">{sub}</p>}
        {body}
      </div>
    )
  }
  return (
    <AcademicsPage kind="pushed" wide title={w.t('admit.title')} sub={sub} back={{ label: w.t('admit.back'), href: '/academics/students' }}>
      {body}
    </AcademicsPage>
  )
}

function FormBody({ a, w, device, schoolId }: { a: Admission; w: AdmitWords; device: Device; schoolId: string }) {
  const navigate = useNavigate()
  const outcomeId = useId()
  const phone = device === 'phone'
  const saving = a.phase === 'saving'
  const blocked = !!a.blocker
  const bad = !!a.blocker && a.shown(a.blocker.step)
  const first = a.draft.firstName.trim()
  const single = (a.sections?.length ?? 0) === 1
  const outcome = a.blocker
    ? bad
      ? w.t(`admit.fix.${a.blocker.need}`)
      : a.blocker.step === 'class' && a.blocker.need === 'section'
        ? w.t('admit.next.section')
        : w.t(`admit.next.${a.blocker.step}`)
    : [`${a.draft.firstName.trim()} ${a.draft.lastName.trim()}`, a.section ? w.className(a.draft.gradeLevel, a.section.letter, single) : w.grade(a.draft.gradeLevel)].join(' · ')
  const admitLabel = saving ? w.t('admit.admitting') : first ? w.t('admit.admitName', { name: first }) : w.t('admit.admit')
  const later = async () => {
    const id = await a.saveForLater()
    if (id) void navigate({ to: '/students/$studentId', params: { studentId: id } })
  }
  const laterButton = (
    <button type="button" className={PLAIN} disabled={!a.canSaveForLater || saving || a.savingForLater} onClick={() => void later()}>
      {w.t('admit.later')}
    </button>
  )

  const alerts = (
    <>
      {a.refusal && (
        <InlineAlert variant="danger" role="alert">
          {a.refusal}
        </InlineAlert>
      )}
      {a.possible && (
        <InlineAlert variant="warning" role="alert" title={w.t('admit.possible.title')}>
          <ul className="m-0 list-none p-0">
            {a.possible.map((m) => (
              <li key={m.studentId}>
                <Link to="/students/$studentId" params={{ studentId: m.studentId }} className="font-semibold text-tint-ink hover:underline">
                  {`${m.firstName ?? ''} ${m.lastName ?? ''}`.trim() || w.t('admit.possible.record')}
                </Link>
              </li>
            ))}
          </ul>
          <button type="button" className={cn(PLAIN, 'mt-2 px-0')} onClick={() => void a.submit(true)}>
            {w.t('admit.possible.anyway')}
          </button>
        </InlineAlert>
      )}
    </>
  )

  const admitButton = (
    <button type="button" className={FILLED} disabled={blocked || saving} aria-busy={saving || undefined} aria-describedby={outcomeId} onClick={() => void a.submit()}>
      {saving ? <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <UserPlus className="h-4 w-4" aria-hidden="true" />}
      {admitLabel}
    </button>
  )

  if (phone) {
    return (
      <div className="flex flex-col gap-3">
        {alerts}
        <AdmitSteps a={a} phone />
        <div className="mt-2">
          <AdmitPreview a={a} w={w} device={device} schoolId={schoolId} />
        </div>
        <div className="mb-6 text-center">{laterButton}</div>
        <StickySaveBar
          layout="inline"
          summary={
            <span id={outcomeId} className={cn('font-normal', bad ? 'text-state-danger-fg' : 'text-text-secondary')}>
              {outcome}
            </span>
          }
          primary={{ label: admitLabel, busyLabel: admitLabel, onPress: () => void a.submit(), disabled: blocked || saving, busy: saving }}
        />
      </div>
    )
  }
  return (
    <div className={cn('grid items-start', device === 'ipad' ? 'grid-cols-[3fr_2fr] gap-6' : 'grid-cols-[7fr_5fr] gap-8')}>
      <div className="flex min-w-0 flex-col gap-3">
        {alerts}
        <AdmitSteps a={a} phone={false} />
        <div className="sticky bottom-0 z-10 mt-2 flex flex-wrap items-center gap-3 bg-background-primary py-3">
          <span id={outcomeId} role="status" className={cn('min-w-0 flex-1 text-phone-subhead leading-5', bad ? 'text-state-danger-fg' : 'text-text-secondary')}>
            {outcome}
          </span>
          {laterButton}
          {admitButton}
        </div>
      </div>
      <aside className="sticky top-18 min-w-0">
        <AdmitPreview a={a} w={w} device={device} schoolId={schoolId} />
      </aside>
    </div>
  )
}
