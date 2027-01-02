/**
 * People › Add staff as drawn (people/staff/add-staff): four steps beside the
 * ID card they make, and one button that names the result.
 *
 * A person is made once. When the record is saved and the login or a class is
 * not, the page says which part was saved and sends only the rest again.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound, Mail, Presentation, TriangleAlert, Users } from 'lucide-react'
import { toast as warn } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { useTenantContext } from '@edforge/forms'
import { formatSchoolTime, useSchoolDate } from '@edforge/date-utils'
import { useDockPlace } from '@edforge/config/dock-place'
import { isUnansweredWrite, readApiError } from '@edforge/api-client/errors'
import { useIsTenantAdmin, usePermission } from '@edforge/abac'
import { isPlaceholderEmail } from '@edforge/types'
import {
  DateInput,
  IdCard,
  InlineAlert,
  OfflineLine,
  PAPER,
  PageHead,
  RecordGroup,
  RecordRow,
  Segmented,
  TaskCommit,
  TaskLayout,
  TaskPage,
  TaskStep,
  brandFromSchool,
  useHigToast,
  useIsPhone,
  useMediaQuery,
  useOnlineStatus,
  useTaskFrame,
  type SchoolBrandSource,
} from '@edforge/ui'
import { ChoiceChips, Field, Input, NativeSelect } from '@edforge/ui/forms'
import type { StaffResponseDto, UserResponseDto } from '@aibrains/shared-types'
import { apiGet } from '../../lib/api'
import { useActiveSchoolId } from '../../stores/app.store'
import { staffService } from '../../services/staff.service'
import { parseApiError } from '../../services/people.service'
import { invalidatePeople } from '../../hooks/useStaff'
import { useDepartments } from '../../hooks/useDepartments'
import { usePeopleRoster } from '../../hooks/usePeopleData'
import { useSchools } from '../../hooks/useSchools'
import { useStaffRights } from '../../hooks/useStaffRights'
import {
  addStaffErrors,
  emptyAddStaffForm,
  jobKey,
  pronounsOf,
  sameName,
  staffCode,
  staffIdFor,
  suggestedSignInRole,
  toCreateStaff,
  type AddStaffField,
  type AddStaffForm,
  type Gender,
} from '../../lib/people'
import { useConfirm } from '../people-ui/confirm'
import { EmploymentStatusDialog } from '../staff'
import { ClassesField } from './ClassesField'
import { StepWaits } from './StepWaits'
import { JOB_CHIPS, classNames, classesFor, splitName, type JobChipKey } from './drawn-job'
import { createOnce, findMade, isNumberTaken, madeFrom, makeLogin, moveClasses, type Made } from './add-staff-save'

const TOUCH = '(hover: none) and (pointer: coarse)'
/** How long the confirmation stays on this page before the new profile opens. */
const DONE_MS = 4000
const newDigits = () => String(Math.floor(1000 + Math.random() * 9000))
/** Email refusals are said under the email box. */
const EMAIL_REFUSALS = ['EMAIL_IN_USE', 'EMAIL_IS_STUDENT_LOGIN', 'EMAIL_NOT_DELIVERABLE']
const note = 'text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]'

/** What is saved, and what of the rest still has to be. */
interface Saved {
  staffId: string
  loginLeft: boolean
  classesLeft: string[]
}

export function AddStaffPage() {
  const { t, i18n } = useTranslation('people')
  const { ask, sheet: confirmSheet } = useConfirm()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const confirmation = useHigToast()
  const online = useOnlineStatus()
  const phoneLayout = useIsPhone()
  const touch = useMediaQuery(TOUCH)
  const schoolId = useActiveSchoolId()
  const { canAddStaff } = useStaffRights(schoolId)
  // Sign-ins are the organization admin's: nobody else is offered one, and no save of theirs makes or links one.
  const givesLogins = useIsTenantAdmin()
  const canMoveClasses = usePermission('edit', 'scheduling', schoolId ?? undefined)
  const isPabson = useTenantContext().archetype === 'PABSON'
  const { today, calendar, format } = useSchoolDate()
  const { schoolMap } = useSchools()
  const schoolName = schoolId ? schoolMap.get(schoolId) : undefined
  const roster = usePeopleRoster(schoolId, { classrooms: true })
  const { data: departments = [] } = useDepartments(schoolId ?? undefined)
  // The card wears the school's own colour, crest and motto once they are set.
  const school = useQuery({ queryKey: ['schools', 'brand', schoolId], queryFn: () => apiGet<SchoolBrandSource>(`/schools/${schoolId}`), enabled: !!schoolId, staleTime: 5 * 60 * 1000 })

  const [fullName, setFullName] = useState('')
  const [chipKey, setChipKey] = useState<JobChipKey>()
  const [subject, setSubject] = useState('')
  const [form, setForm] = useState<AddStaffForm>(() => ({ ...emptyAddStaffForm(today), sendLogin: true }))
  const [picked, setPicked] = useState<string[]>([])
  const [movedOn, setMovedOn] = useState(false)
  const [whoOpen, setWhoOpen] = useState(false)
  const [tried, setTried] = useState(false)
  const [nameLeft, setNameLeft] = useState(false)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState<Saved | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [emailRefusal, setEmailRefusal] = useState<string | null>(null)
  const [digits, setDigits] = useState(newDigits)
  /** An email send whose answer never came: looked for before anything is sent again. */
  const unanswered = useRef<{ email: string; staffUniqueId: string } | null>(null)
  const sending_ = useRef(false)

  // The same-person checks.
  const [emailTaken, setEmailTaken] = useState<StaffResponseDto | null>(null)
  /** The workspace login that already signs in with the email typed and backs no staff record. */
  const [foundLogin, setFoundLogin] = useState<UserResponseDto | null>(null)
  const [linkLogin, setLinkLogin] = useState(true)
  /** One lookup per email typed, so Save can wait for the one the blur started. */
  const lookup = useRef<{ email: string; found: Promise<{ staff: StaffResponseDto | null; login: UserResponseDto | null }> } | null>(null)
  const [notThem, setNotThem] = useState<string | null>(null)
  const [rehire, setRehire] = useState<StaffResponseDto | null>(null)

  const chip = JOB_CHIPS.find((c) => c.key === chipKey)
  const isTeacher = chip?.key === 'teacher'
  const chipLabel = (c: (typeof JOB_CHIPS)[number]) => (c.drawn ? t(`addStaff.drawn.chips.${c.key}`) : t(jobKey(c.role)))
  const chipWord = chip ? chipLabel(chip) : ''
  const record: AddStaffForm = {
    ...form,
    ...splitName(fullName),
    job: chip?.role,
    title: isTeacher ? subject.trim() : chip?.titled ? chipWord : '',
  }
  const name = fullName.trim().replace(/\s+/g, ' ')
  const first = record.firstName
  const named = !!record.firstName && !!record.lastSurname
  // The server needs both names: one word is said at the field once the person leaves it.
  const nameError = named ? undefined : name && (nameLeft || tried) ? t('addStaff.drawn.who.needBoth') : tried ? t('addStaff.error.required') : undefined
  const errors = addStaffErrors(record, { isPabson })
  const show = (field: AddStaffField) => (tried && errors[field] ? t(`addStaff.error.${errors[field]}`) : undefined)
  const set = (patch: Partial<AddStaffForm>) => setForm((prev) => ({ ...prev, ...patch }))
  const email = form.email.trim()
  const linking = givesLogins && !!foundLogin && linkLogin
  const placeholderEmail = isPlaceholderEmail(form.email)
  const sendsLogin = givesLogins && !foundLogin && form.sendLogin && !placeholderEmail
  const loginName = foundLogin ? [foundLogin.firstName, foundLogin.lastName].filter(Boolean).join(' ') || foundLogin.email : ''
  const signIn = chip ? suggestedSignInRole(chip.role) : undefined

  // Identity stage A: the server's "is this the same person?" answer takes the place of this name match.
  const match = saved ? undefined : roster.rows.find((r) => sameName(record, r.staff) && r.id !== notThem)

  const sections = roster.sections ?? []
  // The server refuses a teacher change dated ahead, so a class can be given only from the first day on.
  const started = !!form.hireDate && form.hireDate <= today
  const offersClasses = isTeacher && canMoveClasses && started && sections.length > 0
  const moving = offersClasses ? sections.filter((s) => picked.includes(s.sectionId)) : []
  const movingLabels = classNames(classesFor(sections, subject))
  const classList = (ids: readonly string[]) => ids.map((id) => movingLabels.get(id) ?? id).join(t('addStaff.drawn.classes.and'))
  const movingText = classList(moving.map((s) => s.sectionId))

  const teacherName = (id: string) => roster.rows.find((r) => r.id === id)?.name
  const areaCode = isPabson ? undefined : school.data?.branding?.phone?.match(/^\D*(\d{3})\D/)?.[1]

  const done = !!saved && !saved.loginLeft && saved.classesLeft.length === 0
  const partial = !!saved && !done
  const dirty = !saved && (!!name || !!chip || !!email || !!form.phone.trim() || picked.length > 0)

  useEffect(() => {
    // The drawing writes this last crumb at the weight of the rest.
    window.dispatchEvent(new CustomEvent('edforge:crumb', { detail: { segment: 'new', label: t('addStaff.title'), record: true } }))
  }, [t])

  // The browser warns on reload or close; Cancel asks first.
  useEffect(() => {
    if (!dirty) return
    const warnLeave = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warnLeave)
    return () => window.removeEventListener('beforeunload', warnLeave)
  }, [dirty])

  const openProfile = (staffId: string) => void navigate({ to: '/staff/$staffId', params: { staffId } })
  // The confirmation is read here, then the new profile opens.
  const doneId = done ? saved.staffId : undefined
  useEffect(() => {
    if (!doneId) return
    const timer = setTimeout(() => openProfile(doneId), DONE_MS)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doneId])

  /** Leave the page; asks first when there are unsaved changes. */
  const leave = (go: () => void) => async () => {
    if (dirty && !(await ask({ title: t('common.phone.discardTitle'), body: t('common.phone.discardBody'), confirmLabel: t('common.phone.discard'), cancelLabel: t('common.phone.keepEditing'), tone: 'danger' }))) return
    go()
  }
  const cancel = saved ? () => openProfile(saved.staffId) : leave(() => void navigate({ to: '/staff' }))

  const lookUp = (wanted: string) => {
    if (lookup.current?.email !== wanted) {
      const holder = staffService.getStaffByEmail(wanted).then((s) => s || null, () => null)
      const user = !givesLogins ? Promise.resolve(undefined) : staffService.findLoginByEmail(wanted).catch(() => undefined)
      lookup.current = { email: wanted, found: Promise.all([holder, user]).then(([s, u]) => ({ staff: s, login: !s && u && !u.staffId ? u : null })) }
    }
    return lookup.current.found
  }

  /** Who already holds the email: a staff record (a warning), or a login nobody is linked to yet (an offer). */
  const checkEmail = async () => {
    const wanted = email.toLowerCase()
    if (saved || !wanted || errors.email) {
      if (!saved) {
        setEmailTaken(null)
        setFoundLogin(null)
      }
      return null
    }
    const found = await lookUp(wanted)
    if (lookup.current?.email !== wanted) return null
    setEmailTaken(found.staff)
    setFoundLogin(found.login)
    return found
  }

  /** After the record exists (or on Try again): the login, then each class. */
  const finish = async (made: Made, classes: typeof moving, retrying: boolean) => {
    const loginLeft = !made.loginMade && (!retrying || !(await makeLogin(made.staffId)))
    const classesLeft = schoolId && classes.length ? await moveClasses(classes, made.staffId, schoolId) : []
    invalidatePeople(qc)
    if (classes.length) void qc.invalidateQueries({ queryKey: ['people', 'sections'] })
    setSaved({ staffId: made.staffId, loginLeft, classesLeft })
    return !loginLeft && classesLeft.length === 0
  }

  const confirmAdded = (sent: boolean) => {
    if (linking && foundLogin?.accountStatus === 'disabled') warn.warning(t('addStaff.done.linked', { name }), { description: t('giveLogin.done.linkedDisabled') })
    else confirmation({ message: linking ? t('addStaff.done.linked', { name }) : sent ? t('addStaff.drawn.invited', { name }) : t('addStaff.done.plain', { name }) })
  }

  const refused = (err: unknown) => {
    if (isUnansweredWrite(err)) {
      invalidatePeople(qc)
      setFailed(t('common:unanswered'))
      return
    }
    const { code } = readApiError(err)
    if (code === 'USER_ALREADY_LINKED' || code === 'USER_NOT_FOUND') {
      lookup.current = null
      setFoundLogin(null)
      setFailed(t('addStaff.link.gone'))
      return
    }
    if (code && EMAIL_REFUSALS.includes(code)) {
      setEmailRefusal(code === 'EMAIL_NOT_DELIVERABLE' ? t('refusal.notDeliverable', { name: first }) : parseApiError(err).message)
      window.setTimeout(() => document.getElementById('add-email')?.scrollIntoView?.({ block: 'center' }), 0)
      return
    }
    setFailed(parseApiError(err).message)
  }

  const add = async () => {
    setTried(true)
    setFailed(null)
    setEmailRefusal(null)
    if (!schoolId || Object.keys(errors).length > 0) {
      window.setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0)
      return
    }
    // An earlier send that was never answered may have made the record.
    if (unanswered.current) {
      let found: StaffResponseDto | null
      try {
        found = await findMade(unanswered.current)
      } catch {
        // Whether they were made isn't known yet, so nothing is sent.
        setFailed(t('common:unanswered'))
        return
      }
      if (found) {
        if (await finish(madeFrom(found, sendsLogin), moving, false)) confirmAdded(sendsLogin)
        return
      }
    }
    // Save can be pressed before the blur's lookup answers. An offer that only now shows (or goes) is read first.
    const offer = (await checkEmail())?.login ?? null
    if (offer?.userId !== foundLogin?.userId) {
      window.setTimeout(() => document.getElementById('add-login')?.scrollIntoView?.({ block: 'center' }), 0)
      return
    }
    const send = (number: string) => {
      const dto = toCreateStaff({ ...record, sendLogin: sendsLogin, staffUniqueId: staffIdFor(record.firstName, record.lastSurname, number) }, schoolId, { isPabson })
      unanswered.current = { email: dto.email, staffUniqueId: dto.staffUniqueId }
      return createOnce(linking && offer ? { ...dto, userId: offer.userId } : dto, sendsLogin)
    }
    try {
      let made: Made
      try {
        made = await send(digits)
      } catch (err) {
        if (!isNumberTaken(err)) throw err
        const again = newDigits()
        setDigits(again)
        made = await send(again)
      }
      unanswered.current = null
      if (await finish(made, moving, false)) confirmAdded(sendsLogin)
    } catch (err) {
      // A refusal is an answer: nothing was made, so there is nothing to look for next time.
      if (!isUnansweredWrite(err)) unanswered.current = null
      refused(err)
    }
  }

  const retry = async () => {
    if (!saved) return
    const classes = sections.filter((s) => saved.classesLeft.includes(s.sectionId))
    const fresh = await roster.refetchSections()
    const current = classes.map((s) => fresh?.find((f) => f.sectionId === s.sectionId) ?? s)
    if (await finish({ staffId: saved.staffId, loginMade: !saved.loginLeft }, current, true)) confirmAdded(sendsLogin)
  }

  const submit = async () => {
    if (done) return openProfile(saved.staffId)
    // One send at a time: a second press while the first is out would make a second person.
    if (sending_.current) return
    sending_.current = true
    setBusy(true)
    try {
      await (saved ? retry() : add())
    } finally {
      sending_.current = false
      setBusy(false)
    }
  }

  // The shell's task bar carries the title on a phone and a tablet in the hand (FS-8);
  // the page's foot carries Cancel (DK-16).
  const title = t('addStaff.title')
  useTaskFrame({ title })
  useDockPlace({ shape: 'task', kind: 'Staff', titleBar: 'glass' })

  if (!canAddStaff) {
    return (
      <div className="p-6">
        <InlineAlert variant="info">{t('addStaff.adminOnly')}</InlineAlert>
      </div>
    )
  }

  const onJob = () => {
    if (named) setMovedOn(true)
  }
  // Folded once the person has moved on, unless it was opened again, something in it needs fixing
  // or the same-name warning is still unanswered.
  const folded = movedOn && !whoOpen && !!chip && named && !!form.hireDate && !match
  const joinsOn = form.hireDate ? format(form.hireDate, 'monthDay') : ''
  // The number is shown once the record that holds it exists.
  const staffNo = saved ? staffIdFor(record.firstName, record.lastSurname, digits) : ''
  const brand = brandFromSchool(school.data ?? { name: schoolName ?? '' }, PAPER.inkSoft)
  const departmentName = departments.find((d) => d.id === form.departmentId)?.name ?? ''

  const joining = name && (
    <>
      <b>{name}</b> {moving.length ? t('addStaff.drawn.foot.joinsTeaches', { date: joinsOn, classes: movingText }) : t('addStaff.drawn.foot.joins', { date: joinsOn })}
    </>
  )
  // The drawing's footer line is 18px high.
  const footLine = (words: ReactNode) => <span className="leading-4.5">{words}</span>
  const summary = joining ? footLine(joining) : undefined
  const waitingOn = !name
    ? t('addStaff.drawn.foot.needName')
    : !named
      ? t('addStaff.drawn.foot.needFullName')
      : !chip
        ? t('addStaff.error.pickJob')
        : !online
          ? <>{joining}{'. '}<b>{t('addStaff.drawn.foot.offline')}</b></>
          : undefined
  const blocked = waitingOn ? footLine(waitingOn) : undefined
  const commitLabel = first && chip ? t('addStaff.saveAs', { name: first, job: t(`addStaff.drawn.chipAs.${chip.key}`) }) : t('addStaff.drawn.add')
  const savedLine = saved && partial
    ? [
        t('addStaff.drawn.partial.saved', { name }),
        saved.loginLeft ? t('addStaff.drawn.partial.login') : '',
        saved.classesLeft.length ? t('addStaff.drawn.partial.classes', { classes: classList(saved.classesLeft) }) : '',
      ].filter(Boolean).join(' ')
    : null
  const wayOut = partial ? { label: t('addStaff.drawn.partial.open'), onPress: () => openProfile(saved.staffId) } : { label: t('addStaff.cancel'), onPress: () => void cancel() }

  const side = (
    <div>
      <h2 className="m-0 mr-4 mb-1.5 ml-1 text-phone-footnote leading-4.5 font-semibold text-[rgb(var(--text-secondary))]">{t('addStaff.rail.label')}</h2>
      <IdCard
        brand={brand}
        kind="staff"
        width={phoneLayout ? 330 : touch ? 300 : 360}
        side={phoneLayout ? 'front' : 'both'}
        name={name}
        fields={[
          { label: t('addStaff.card.role'), value: chipWord },
          { label: t('addStaff.job.department'), value: departmentName },
          { label: t('addStaff.card.staffNo'), value: staffNo },
        ]}
        back={[{ label: t('addStaff.card.emergency'), value: '' }]}
      />
      <p className="mt-1.5 mb-0 ml-1 mr-4 text-xs leading-4 text-[rgb(var(--text-tertiary))]">
        {[t('addStaff.drawn.card.colors', { school: schoolName ?? '' }), phoneLayout ? t('addStaff.drawn.card.back') : '', t('addStaff.drawn.card.printed')].filter(Boolean).join(' ')}
      </p>
      {chip && (moving.length > 0 || sendsLogin) ? (
        <RecordGroup variant="list" aria-label={t('addStaff.drawn.next')} className="mt-4 mb-0">
          {moving.length > 0 ? <RecordRow key="classes" lead={<Tile icon={<Presentation />} />} title={movingText} sub={t('addStaff.drawn.classes.timetable')} /> : null}
          {sendsLogin ? <RecordRow key="invite" lead={<Tile icon={<Mail />} />} title={t('addStaff.drawn.signIn.inviteTo', { email: email || t('addStaff.rail.theirEmail') })} sub={t('addStaff.drawn.signIn.ownPassword')} /> : null}
        </RecordGroup>
      ) : null}
    </div>
  )

  return (
    <TaskPage variant={phoneLayout || touch ? 'bring-in' : 'task'} className={phoneLayout || touch ? 'pt-3' : undefined}>
      {!phoneLayout && !touch ? <PageHead title={title} sub={t('addStaff.sub')} /> : null}
      {/* The card stays beside the steps as they scroll, as drawn. */}
      <TaskLayout side={side} className="md:[&>[data-task-side]]:sticky md:[&>[data-task-side]]:top-18">
        {!online ? (
          <OfflineLine
            offline
            savesHere={false}
            note={t('addStaff.drawn.foot.offlineNote')}
            className="mb-3"
            asOf={formatSchoolTime(new Date(school.dataUpdatedAt || Date.now()), { language: i18n.language })}
          />
        ) : null}
        <div className="flex flex-col gap-3" inert={partial || undefined}>
          <TaskStep
            id="add-who"
            n={1}
            roomy
            // A step that ends on a field keeps the drawn space below it.
            className={folded ? 'mb-0' : 'mb-0 pb-9'}
            title={t('addStaff.who.title')}
            onEnter={() => setMovedOn(false)}
            folded={folded ? { answer: t('addStaff.drawn.who.folded', { name, date: joinsOn }), change: t('addStaff.drawn.who.change'), changeLabel: t('addStaff.drawn.who.changeLabel'), onChange: () => { setWhoOpen(true); setMovedOn(false) } } : undefined}
          >
            <div className="grid grid-cols-1 gap-x-4 gap-y-4 md:grid-cols-2">
              <Field label={t('addStaff.drawn.who.full')} optionalText={null} error={nameError} controlId="add-name">
                <Input id="add-name" autoFocus value={fullName} placeholder={t('addStaff.drawn.who.fullPh')} onChange={(e) => { setFullName(e.target.value); setNameLeft(false) }} onBlur={() => setNameLeft(true)} autoComplete="name" />
              </Field>
            </div>
            <Field className="mt-4" label={t('addStaff.drawn.who.joins')} optionalText={null} error={show('hireDate')} helperText={form.hireDate === today ? t('addStaff.drawn.who.joinsHelp') : undefined} controlId="add-starts">
              <DateInput id="add-starts" value={form.hireDate} onChange={(d) => set({ hireDate: d })} calendarSystem={calendar} today={today} />
            </Field>
            {match ? (
              <div role="note" className="mt-4 flex items-start gap-3 rounded-[var(--radius-md)] bg-[rgb(var(--background-tertiary))] px-4 py-3 text-sm leading-5 text-[rgb(var(--text-secondary))]">
                <Users className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  <b className="font-semibold">{t('addStaff.dup.left', { name: match.name })}</b>{' '}
                  {match.today.kind === 'left'
                    ? t(`addStaff.dup.${match.today.on ? 'leftMore' : 'leftMoreUndated'}.${pronounsOf(match.staff.gender as Gender | undefined)}`, { name: match.name, date: match.today.on ? format(match.today.on, 'medium') : '', what: [t(jobKey(match.staff.role), { defaultValue: match.staff.role }), match.staff.title, staffCode(match.staff)].filter(Boolean).join(' · ') })
                    : t('addStaff.dup.onStaff', { name: match.name, what: [t(jobKey(match.staff.role), { defaultValue: match.staff.role }), staffCode(match.staff)].filter(Boolean).join(' · ') })}{' '}
                  {match.today.kind === 'left' && !match.staff.archivedAt ? (
                    <button type="button" className="font-semibold underline" onClick={() => setRehire(match.staff)}>{t('addStaff.dup.rehire')}</button>
                  ) : (
                    <button type="button" className="font-semibold underline" onClick={() => openProfile(match.id)}>{t('addStaff.dup.open')}</button>
                  )}
                  {' · '}
                  <button type="button" className="underline" onClick={() => setNotThem(match.id)}>{t('addStaff.dup.someoneElse')}</button>
                </span>
              </div>
            ) : null}
          </TaskStep>

          <TaskStep id="add-job" n={2} roomy className="mb-0 pb-9" title={t('addStaff.job.title')} onEnter={onJob}>
            <div className="flex flex-col gap-1.5">
              <span id="add-job-label" className="ef-fld-label">{t('addStaff.job.label')}</span>
              <ChoiceChips
                aria-labelledby="add-job-label"
                value={chipKey}
                options={JOB_CHIPS.map((c) => ({ value: c.key, label: chipLabel(c) }))}
                onChange={(v) => { setChipKey(v as JobChipKey); onJob() }}
              />
              {show('job') ? <p className="ef-ferr" role="alert"><TriangleAlert aria-hidden="true" />{show('job')}</p> : null}
            </div>
            {chip ? (
              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                {isTeacher ? (
                  <Field label={t('addStaff.drawn.subject')} optionalText={null} controlId="add-subject">
                    <Input id="add-subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
                  </Field>
                ) : null}
                {departments.length > 0 ? (
                  <NativeSelect
                    label={t('addStaff.job.department')}
                    optionalText=""
                    controlId="add-department"
                    placeholder={t('addStaff.job.pickDepartment')}
                    value={form.departmentId || null}
                    options={departments.map((d) => ({ value: d.id, label: d.name }))}
                    onChange={(v) => set({ departmentId: v ?? '' })}
                  />
                ) : null}
              </div>
            ) : null}
            {offersClasses ? <ClassesField sections={sections} subject={subject} picked={picked} onChange={setPicked} teacherName={teacherName} name={first} /> : null}
          </TaskStep>

          <TaskStep id="add-contact" n={3} roomy className={chip ? 'mb-0 pb-9' : 'mb-0'} title={t('addStaff.contact.title')}>
            {!chip ? (
              <StepWaits>{t('addStaff.drawn.contact.later')}</StepWaits>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Field label={t('addStaff.contact.mobile')} optionalText={null} error={show('phone')} helperText={first ? t('addStaff.drawn.contact.mobileHelp', { name: first }) : t('addStaff.drawn.contact.mobileHelpNoName')} controlId="add-phone">
                    <span className="flex items-stretch">
                      {isPabson && <span className="grid place-items-center rounded-l-[var(--radius-sm)] border border-r-0 border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-3 text-sm text-[rgb(var(--text-secondary))]">+977</span>}
                      <Input id="add-phone" type="tel" inputMode="tel" value={form.phone} placeholder={areaCode ? `(${areaCode}) •••-••••` : undefined} onChange={(e) => set({ phone: e.target.value })} autoComplete="tel" />
                    </span>
                  </Field>
                  <Field label={t('addStaff.drawn.contact.workEmail')} optionalText={null} error={show('email') ?? emailRefusal ?? undefined} controlId="add-email">
                    <Input
                      id="add-email"
                      type="email"
                      value={form.email}
                      onChange={(e) => {
                        set({ email: e.target.value })
                        setFoundLogin(null)
                        setEmailTaken(null)
                        setEmailRefusal(null)
                      }}
                      onBlur={() => void checkEmail()}
                      autoComplete="email"
                    />
                  </Field>
                </div>
                {emailTaken && !saved ? (
                  <InlineAlert variant="warning" className="mt-4">
                    <span className="flex flex-wrap items-center gap-2">
                      {t('addStaff.contact.duplicate', { name: `${emailTaken.firstName} ${emailTaken.lastSurname}` })}
                      <button type="button" className="font-semibold underline" onClick={() => void leave(() => openProfile(emailTaken.staffId))()}>{t('addStaff.contact.openThem')}</button>
                    </span>
                  </InlineAlert>
                ) : null}
                {foundLogin && !saved ? (
                  <InlineAlert variant="info" title={t('addStaff.link.found', { name: loginName })} className="mt-4">
                    {t('addStaff.link.foundMore')}
                  </InlineAlert>
                ) : null}
              </>
            )}
          </TaskStep>

          {givesLogins ? (
            <TaskStep id="add-login" n={4} roomy className="mb-0" title={t('addStaff.login.title')}>
              {!chip ? (
                <StepWaits>{t('addStaff.drawn.signIn.later')}</StepWaits>
              ) : foundLogin && !saved ? (
                <div className="flex flex-col items-start gap-2">
                  <span className="ef-fld-label">{t('addStaff.link.label')}</span>
                  <Segmented
                    aria-label={t('addStaff.link.label')}
                    value={linkLogin ? 'link' : 'later'}
                    options={[{ value: 'link', label: t('addStaff.link.now') }, { value: 'later', label: t('addStaff.login.later') }]}
                    onChange={(v) => setLinkLogin(v === 'link')}
                  />
                  <p className={note}>
                    {linkLogin ? t('addStaff.link.goes', { name: loginName, email: foundLogin.email }) : t('addStaff.link.notNow')}
                    {linkLogin && signIn && <> {t('addStaff.link.adds', { role: t(`lifecycle.schoolRole.${signIn}`) })}</>}
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex items-start gap-3">
                    <Tile icon={<KeyRound />} />
                    <div className="min-w-0 flex-1">
                      <b className="block text-sm leading-5.5 font-semibold text-[rgb(var(--text-primary))]">{first ? t('addStaff.drawn.signIn.give', { name: first }) : t('addStaff.drawn.signIn.giveNoName')}</b>
                      <p className={`mt-0.5 mb-0 ${note}`}>
                        {!form.sendLogin
                          ? t('addStaff.login.notNow.they')
                          : isTeacher
                            ? t('addStaff.drawn.signIn.asTeacher', { email: email || t('addStaff.drawn.signIn.theirEmail') })
                            : t('addStaff.drawn.signIn.as', { role: t(`addStaff.drawn.signInAs.${signIn}`), email: email || t('addStaff.drawn.signIn.theirEmail') })}
                      </p>
                    </div>
                    <Segmented
                      aria-label={t('addStaff.drawn.signIn.group')}
                      value={form.sendLogin ? 'yes' : 'later'}
                      options={[{ value: 'yes', label: t('addStaff.drawn.signIn.yes') }, { value: 'later', label: t('addStaff.drawn.signIn.no') }]}
                      onChange={(v) => set({ sendLogin: v === 'yes' })}
                    />
                  </div>
                  {form.sendLogin && placeholderEmail ? <InlineAlert variant="warning" className="mt-3">{t('addStaff.login.placeholder')}</InlineAlert> : null}
                </>
              )}
            </TaskStep>
          ) : null}
        </div>
      </TaskLayout>

      <TaskCommit
        outcome={summary}
        blocked={partial || done ? undefined : blocked}
        failed={savedLine ?? failed ?? undefined}
        busy={busy ? t('addStaff.drawn.adding') : undefined}
        wayOut={wayOut}
        quiet={phoneLayout || touch ? undefined : wayOut}
        commit={{ label: commitLabel, onPress: () => void submit() }}
      />

      {rehire && <EmploymentStatusDialog staff={rehire} initialStatus="active" onClose={() => setRehire(null)} />}
      {confirmSheet}
    </TaskPage>
  )
}

/** The grey tile a row of the drawing leads with. */
function Tile({ icon }: { icon: ReactNode }) {
  return (
    <span aria-hidden="true" className="grid h-8 w-8 flex-none place-items-center rounded-[var(--radius-sm)] bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))] [&_svg]:h-5 [&_svg]:w-5 [&_svg]:stroke-[1.75]">
      {icon}
    </span>
  )
}
