/**
 * The Staff profile (design 2.0.2, people/staff/staff-profile) on the Record
 * kit: who this is, what needs this reader, the contact row, then grouped
 * one-line rows that each open one level down (`?state=`). Shaped by who is
 * looking (lib/people/staff-profile.ts); a colleague is never told what is
 * hidden. The page itself saves nothing: Edit details, Record leave and Give
 * a login open the pages and sheets that save, each with its own FR-4 line.
 */
import { useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams, useRouter, useSearch } from '@tanstack/react-router'
import { CalendarDays, ChevronRight, Mail, MessageCircle, Pencil, Phone, Printer, Smartphone, type LucideProps } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { ABACContext, rolesAtSchool } from '@edforge/abac'
import { useFeature } from '@edforge/api-client/features'
import { DAY_NAMES_EN, DAY_NAMES_NE, addIsoDays, formatSchoolTime, localDigits, periodClockLabel, schoolDayOf, useSchoolDate } from '@edforge/date-utils'
import { useDockPlace, useFramePage, type DockMoreItem } from '@edforge/config/dock-place'
import { navigateApp } from '@edforge/config/school-context-channel'
import { rowPhotoPath, useApiImage } from '@edforge/api-client/photos'
import { useTenantContext } from '@edforge/forms'
import {
  ErrorState,
  OfflineLine,
  RecordColumns,
  RecordGroup,
  RecordLoading,
  RecordMore,
  PageSchoolLine,
  RecordPageHead,
  RecordRow,
  StatusWord,
  recordButton,
  useOnlineStatus,
  Row,
} from '@edforge/ui'
import type { DocumentActorRole, LeaveRequestResponseDto } from '@aibrains/shared-types'
import { useActiveSchoolId } from '../../stores/app.store'
import { useStaffProfile } from '../../hooks/useStaffProfile'
import { GiveLoginDialog } from '../../components/staff/GiveLoginDialog'
import { StaffSignIn, type StaffSignInTab } from '../../components/staff/StaffSignIn'
import { useNoDock } from '../../components/staff-papers/useNoDock'
import { useStaffAssignments } from '../../hooks'
import { AskForLeave } from '../../components/leave/ask/AskForLeave'
import { usePrincipalName } from '../../hooks/usePeopleData'
import { StaffCard } from '../../components/staff/StaffCard'
import { StaffPapers } from '../../components/staff-papers/StaffPapers'
import { canGiveLogin } from '../../lib/staff-lifecycle'
import {
  classesTaught,
  hasAskForLeave,
  homeAddress,
  isDirectory,
  isLeft,
  jobName,
  leaveBuckets,
  leaveTypeKey,
  maskedPhone,
  moreItems,
  pageOf,
  paperRunningOut,
  papersInOrder,
  schoolYearLabel,
  schoolYearOf,
  daysFrom,
  staffCode,
  type MoreId,
  type Paper,
  type ProfilePage,
} from '../../lib/people'

/** The drawing's glyph in an iPad's dock, a size up from the dock's usual. */
const LeaveGlyph = (props: LucideProps) => <CalendarDays {...props} className="size-5!" />

const H1 = 'mb-4 mt-0 font-[family-name:var(--font-display)] text-3xl font-[650] leading-9 tracking-[-0.005em] text-text-primary touch:text-2xl touch:leading-7.5 phone:mt-2 phone:text-3xl phone:leading-9'
const ONE_LINE = 'mx-4 mb-6 mt-0 text-sm leading-5 text-text-secondary'
const FOOT = 'mx-4 mb-6 mt-0 text-xs leading-4 text-text-tertiary'

const MORE_ICON = { edit: Pencil, record: CalendarDays, login: Smartphone, card: Printer } as const

export default function StaffProfilePage() {
  const { staffId } = useParams({ from: '/staff/$staffId' })
  const search = useSearch({ strict: false }) as { state?: string }
  const navigate = useNavigate()
  const router = useRouter()
  const schoolId = useActiveSchoolId()
  const { t, i18n } = useTranslation('people')
  const date = useSchoolDate()
  const archetype = useTenantContext().archetype ?? null
  const [givingLogin, setGivingLogin] = useState(false)
  const [sendingLogin, setSendingLogin] = useState(false)
  useNoDock(givingLogin && !sendingLogin)
  const online = useOnlineStatus()
  useFramePage()

  const p = useStaffProfile(staffId, schoolId, date.today, { papers: search.state === 'papers' })
  const { staff, viewer } = p
  const me = useContext(ABACContext)?.user
  const roles = (me?.globalRole === 'TenantAdmin' ? ['TenantAdmin'] : me && schoolId ? rolesAtSchool(me, schoolId) : []) as DocumentActorRole[]
  const photo = useApiImage(rowPhotoPath(staff?.photoUrl))
  const classes = staff ? classesTaught(p.sections, staffId) : []
  const left = !!staff && isLeft(staff)
  const page = staff ? pageOf(search.state, viewer, classes.length > 0 && !left, viewer.login && !left && !isDirectory(staff)) : null
  // Read with the Sign-in page, so the sheet still names the role if the connection drops.
  useStaffAssignments(page === 'sign-in' ? staffId : undefined)
  // One's own papers open from Today too; only from the profile does the trail lead back to it.
  const fromProfile = useRef(false)
  if (staff && !page) fromProfile.current = true
  const alone = page === 'papers' && !!viewer.self && !fromProfile.current
  const name = staff ? [staff.firstName, staff.lastSurname].filter(Boolean).join(' ') : ''
  const first = staff?.firstName ?? ''
  const gender = staff && !isDirectory(staff) ? staff.gender : undefined
  const n = (v: number) => localDigits(v, i18n.language)

  const to = (state?: ProfilePage) => ({ to: '/staff/$staffId', params: { staffId }, search: state ? { state } : {} }) as const
  const open = (target: object) => ({ href: router.buildLocation(target as never).publicHref, onPress: () => void navigate(target as never) })
  const go = (state?: ProfilePage) => open(to(state))

  const more = moreItems(viewer, left, page).filter((id) => id !== 'login' || (staff && !isDirectory(staff) && canGiveLogin(staff)))
  const onMore: Record<MoreId, () => void> = {
    edit: () => void navigate({ to: '/staff/$staffId/edit', params: { staffId } }),
    record: () => void navigate({ to: '/leave', search: { rec: true, who: staffId } }),
    // The sheet opens over the person's Sign-in page (design people/staff/give-login).
    login: () => {
      setGivingLogin(true)
      void navigate(to('sign-in') as never)
    },
    // Inert: staff ID cards wait for design 2.0.3 (ruling 23:16), and no read gives the school's card brand yet.
    card: () => undefined,
  }
  const moreLabel = (id: MoreId) => t(`staffProfile.more.${id}`)
  // Offered only where a request can be sent, as on My leave.
  // The school's switch alone: asking is for any school that has it on.
  const canAsk = useFeature('acadStaffSelfLeave')
  const ask = canAsk && hasAskForLeave(viewer, left, page)
  const principal = usePrincipalName(schoolId) ?? t('leaveBoard.my.principal')
  const [asking, setAsking] = useState(false)
  const askForLeave = () => setAsking(true)

  useDockPlace(
    // The papers page names its own place: its job is Add a paper.
    page === 'papers' ? null : staff
      ? {
          shape: 'record',
          kind: 'Staff',
          self: viewer.self,
          ...(ask && { jobs: { 'Ask for leave': { onPress: askForLeave, icon: LeaveGlyph } } }),
          more: more.map((id): DockMoreItem => ({ label: moreLabel(id), onPress: onMore[id], icon: MORE_ICON[id] })),
          // Sign-in is a page of its own under the directory; the others are one step below the profile.
          back: page && page !== 'sign-in' ? { label: name, onPress: () => void navigate(to() as never) } : { label: t('staffProfile.back'), href: '/people/staff' },
        }
      : p.detail.isPending || p.detail.isError
        ? { shape: 'record', kind: 'Staff', back: { label: t('staffProfile.back'), href: '/people/staff' } }
        : null,
  )

  // The frame's trail names the person, and the page one level down.
  const crumbPage = page ? t(`staffProfile.pages.${page}`) : undefined
  // A profile that didn't load has no name: the trail ends on the word for what this is.
  const unread = !staff && p.detail.isError ? t('staffProfile.error.crumb') : ''
  useEffect(() => {
    if (name) window.dispatchEvent(new CustomEvent('edforge:crumb', { detail: { segment: staffId, label: name, page: crumbPage, record: page !== 'papers', alone } }))
    else if (unread) window.dispatchEvent(new CustomEvent('edforge:crumb', { detail: { segment: staffId, label: unread, record: true } }))
  }, [staffId, name, unread, crumbPage, page, alone])

  if (p.detail.isPending) {
    return <RecordLoading name={name} label={t('staffProfile.loading')} />
  }
  if (!staff) {
    return (
      <ErrorState
        title={t('staffProfile.error.title')}
        description={t('staffProfile.error.description')}
        onRetry={() => void p.detail.refetch()}
      />
    )
  }

  // ── Words ────────────────────────────────────────────────────────────────
  const gregorian = date.calendar !== 'bikram_sambat'
  const md = (day: string) => date.format(day, 'monthDay')
  const weekday = (day: string) => (gregorian ? `${(i18n.language?.startsWith('ne') ? DAY_NAMES_NE : DAY_NAMES_EN)[new Date(`${day.slice(0, 10)}T00:00:00Z`).getUTCDay()]}, ${md(day)}` : date.format(day, 'weekday'))
  const range = (from: string, to: string) => {
    if (from.slice(0, 10) === to.slice(0, 10)) return md(from)
    const end = gregorian && from.slice(0, 7) === to.slice(0, 7) ? n(Number(to.slice(8, 10))) : md(to)
    return t('staffProfile.range', { from: md(from), to: end })
  }
  const when = (l: LeaveRequestResponseDto) => (l.startDate.slice(0, 10) === l.endDate.slice(0, 10) ? weekday(l.startDate) : range(l.startDate, l.endDate))
  const kind = (l: LeaveRequestResponseDto) => t(leaveTypeKey(l.leaveType, archetype))
  const days = (v: number) => t('staffProfile.days', { count: v, n: n(v) })
  const schoolDays = (v: number) => t('staffProfile.schoolDays', { count: v, n: n(v) })
  const asked = (l: LeaveRequestResponseDto) => {
    const day = schoolDayOf(l.createdAt) ?? l.createdAt
    const ago = daysFrom(day, date.today)
    return ago <= 0 ? t('staffProfile.asked.today') : ago === 1 ? t('staffProfile.asked.yesterday') : t('staffProfile.asked.on', { date: md(day) })
  }
  const pronoun = { context: gender, first }

  const full = viewer.full
  const principalName = p.school?.principalName
  const leave = full && p.leave ? leaveBuckets(p.leave, date.today, p.yearStart ?? addIsoDays(date.today, -365)) : null
  const documents: Paper[] = p.documents.map((d) => ({
    // `staff_other` is filed under `other`: a key ending in `_other` reads as a plural form.
    name: d.documentTitle ?? t(`staffProfile.paperKinds.${d.documentType === 'staff_other' ? 'other' : d.documentType}`, { defaultValue: t('staffProfile.paperKinds.other') }),
    expirationDate: d.expiresOn,
  }))
  // Where the school keeps copies they are the papers; the credentials still warn of a date the copy lacks.
  const papers = papersInOrder(documents.length > 0 ? documents : p.credentials)
  const runningOut = full && !left ? paperRunningOut([...p.credentials, ...documents], date.today) : null
  const homerooms = p.homeroom.map((h) => [h.gradeLevel, h.sectionLetter].filter(Boolean).join(' ') || h.sectionName)
  const waiting = !left && (viewer.decide || viewer.self) ? leave?.waiting[0] : undefined
  // Where the school keeps papers at the office there is no page of them to open.
  const toPapers = p.papersKept && !left ? go('papers') : {}
  const startMonth = Number((p.yearStart ?? `${date.today.slice(0, 4)}-08`).slice(5, 7))
  const hired = !isDirectory(staff) ? staff.hireDate?.slice(0, 10) : undefined
  const since = hired ? schoolYearOf(hired, startMonth) : undefined
  const endedOn = !isDirectory(staff) && left ? staff.terminationDate?.slice(0, 10) : undefined
  const yearsLabel = since !== undefined ? schoolYearLabel(since) : undefined
  const leftLabel = since !== undefined && endedOn ? t('staffProfile.range', { from: schoolYearLabel(since), to: schoolYearLabel(schoolYearOf(endedOn, startMonth)) }) : undefined
  const code = !isDirectory(staff) ? staffCode(staff) : undefined
  const phone = !isDirectory(staff) ? staff.phone : undefined
  const home = homeAddress(staff)
  const job = jobName(staff.title) ?? (staff.role ? t(`roles.${staff.role}`, { defaultValue: staff.role }) : '')
  const place = p.buses[0]?.name ?? staff.departmentName
  const students = (c: (typeof classes)[number]) =>
    t(homerooms.includes(c.label) ? 'staffProfile.teaches.homeroomLine' : 'staffProfile.teaches.line', { count: c.students, n: n(c.students), subjects: listWords(c.subjects, t('staffProfile.and')) })
  // "Six weeks from today": a number under ten is written as a word.
  const counted = (v: number) => (v > 0 && v < 10 ? t(`staffProfile.numberWords.${v}`) : n(v))
  const openClass = (sectionId: string) => {
    const path = `/academics/classrooms/${sectionId}`
    return { href: path, onPress: () => navigateApp(path) }
  }

  // Not in staffResponseSchema (0.127.0) though the record carries it; read as ProfileSummary does.
  const emergencyContact = () => (staff as { emergencyContacts?: Array<{ name: string; relationship?: string; phone?: string }> }).emergencyContacts?.[0]

  // ── Pages one level down ─────────────────────────────────────────────────
  const pages: Record<Exclude<ProfilePage, 'papers' | 'sign-in'>, () => ReactNode> = {
    teaches: () => (
      <RecordGroup aria-label={t('staffProfile.pages.teaches')} footer={t('staffProfile.teaches.footer')}>
        {classes.map((c) => (
          <RecordRow key={c.label} title={t('staffProfile.teaches.grade', { cls: localDigits(c.label, i18n.language) })} sub={students(c)} {...openClass(c.sectionId)} />
        ))}
      </RecordGroup>
    ),
    leave: () => {
      if (left) return <p className={ONE_LINE}>{t('staffProfile.leave.left', pronoun)}</p>
      if (p.leaveFailed) return <ErrorState size="inline" onRetry={p.retryLeave} />
      if (!leave) return null
      const nothing = leave.waiting.length === 0 && leave.coming.length === 0
      const decides = principalName ? t('staffProfile.leave.whoDecides', { who: principalName }) : undefined
      const asks = (
        <>
          {leave.waiting.length > 0 && (
            <RecordGroup heading={t('staffProfile.leave.waiting')} footer={viewer.decide ? t('staffProfile.leave.decideFooter') : decides}>
              {leave.waiting.map((l) => (
                <RecordRow
                  key={l.leaveId}
                  title={t('staffProfile.leave.waitingTitle', { kind: kind(l), when: when(l) })}
                  sub={t('staffProfile.leave.waitingSub', { days: schoolDays(l.totalDays ?? 0), on: asked(l) })}
                  {...(viewer.decide ? open({ to: '/leave', search: { sel: l.leaveId } }) : {})}
                />
              ))}
            </RecordGroup>
          )}
          {leave.coming.length > 0 && (
            <RecordGroup heading={t('staffProfile.leave.coming')}>
              {leave.coming.map((l) => (
                <RecordRow key={l.leaveId} title={t('staffProfile.leave.comingTitle', { kind: kind(l) })} sub={t('staffProfile.leave.comingSub', { when: range(l.startDate, l.endDate) })} value={days(l.totalDays ?? 0)} />
              ))}
            </RecordGroup>
          )}
          {nothing && <p className={ONE_LINE}>{t('staffProfile.leave.nothing')}</p>}
        </>
      )
      const taken = leave.taken.length > 0 && (
        <RecordGroup heading={t('staffProfile.leave.taken')} footer={viewer.self && nothing ? t('staffProfile.leave.askFooter') : undefined}>
          {leave.taken.map((l) => (
            <RecordRow key={l.leaveId} title={kind(l)} sub={range(l.startDate, l.endDate)} value={days(l.totalDays ?? 0)} />
          ))}
        </RecordGroup>
      )
      return nothing ? <>{taken}{asks}</> : <RecordColumns start={asks} end={taken} />
    },
    contact: () => {
      if (isDirectory(staff)) return null
      const sos = emergencyContact()
      return (
        <>
          <RecordColumns
            start={
              <RecordGroup heading={t('staffProfile.contact.contact')}>
                <RecordRow title={t('staffProfile.contact.workEmail')} sub={staff.email} />
                {phone && <RecordRow title={t('staffProfile.contact.mobile')} sub={maskedPhone(phone)} />}
                {home && <RecordRow title={t('staffProfile.contact.home')} sub={home} />}
              </RecordGroup>
            }
            end={
              sos && (
                <RecordGroup heading={t('staffProfile.contact.emergency')}>
                  <RecordRow title={sos.name} sub={[capital(sos.relationship), maskedPhone(sos.phone)].filter(Boolean).join(' · ')} />
                </RecordGroup>
              )
            }
          />
          <p className={FOOT}>{t('staffProfile.contact.footer', { first })}</p>
        </>
      )
    },
    details: () => {
      const department = staff.departmentName
      const sos = emergencyContact()
      const work = (
        <RecordGroup heading={t('staffProfile.details.work')}>
          <RecordRow title={t('staffProfile.details.role')} sub={staff.title ?? job} />
          {department && <RecordRow title={t('staffProfile.details.department')} sub={department} />}
          {yearsLabel && since !== undefined && (
            <RecordRow
              title={t('staffProfile.details.since')}
              sub={
                leftLabel && endedOn
                  ? t('staffProfile.details.sinceLeft', { years: leftLabel, date: date.format(endedOn, 'medium') })
                  : t('staffProfile.details.sinceLine', { year: yearsLabel, count: schoolYearOf(date.today, startMonth) - since + 1, n: n(schoolYearOf(date.today, startMonth) - since + 1) })
              }
            />
          )}
          {code && <RecordRow title={t('staffProfile.details.staffNo')} sub={code} />}
        </RecordGroup>
      )
      if (left || !p.school) return work
      // The card is as wide as it prints, so it takes its own width and the rows take the rest.
      return (
        <div className="grid items-start gap-x-6 [grid-template-columns:minmax(0,1fr)_auto] phone:block">
          <div className="min-w-0">{work}</div>
          <StaffCard
            school={p.school}
            name={name}
            photoUrl={photo}
            role={job}
            department={department}
            staffNo={code}
            emergency={sos && [sos.name, maskedPhone(sos.phone)].filter(Boolean).join(' · ')}
            footer={t('staffProfile.card.footer', pronoun)}
          />
        </div>
      )
    },
  }

  // What the running-out paper matters for, in the page's first sentence.
  const because = () => {
    if (left) return undefined
    if (p.buses[0]) return t('staffPapers.lead.drives', { ...pronoun, bus: p.buses[0].name })
    if (classes.length === 0) return undefined
    const counts = t('staffPapers.lead.classes', { count: classes.length, n: counted(classes.length) })
    return homerooms.length > 0 ? t('staffPapers.lead.homeroom', { ...pronoun, classes: counts, cls: listWords(homerooms, t('staffProfile.and')) }) : t('staffPapers.lead.teaches', { ...pronoun, classes: counts })
  }

  // ── The home ─────────────────────────────────────────────────────────────
  const attention: ReactNode[] = []
  if (waiting) {
    attention.push(
      <RecordRow
        key="leave"
        title={viewer.self ? t('staffProfile.attention.mine', { when: range(waiting.startDate, waiting.endDate) }) : t('staffProfile.attention.asked', { first, when: when(waiting) })}
        sub={
          viewer.self
            ? principalName
              ? t('staffProfile.attention.mineSub', { kind: kind(waiting), who: principalName })
              : kind(waiting)
            : t('staffProfile.attention.askedSub', { kind: kind(waiting), days: schoolDays(waiting.totalDays ?? 0), on: asked(waiting) })
        }
        subTone="warn"
        {...(viewer.decide ? open({ to: '/leave', search: { sel: waiting.leaveId } }) : go('leave'))}
      />,
    )
  }
  if (runningOut) {
    const paper = lower(runningOut.name ?? '')
    attention.push(
      <RecordRow
        key="paper"
        {...toPapers}
        title={viewer.self ? t('staffProfile.attention.paperMine', { paper, date: md(runningOut.expirationDate!) }) : t('staffProfile.attention.paper', { ...pronoun, paper, date: md(runningOut.expirationDate!) })}
        sub={
          runningOut.daysLeft <= 14
            ? t('staffProfile.attention.paperDays', { count: runningOut.daysLeft, n: n(runningOut.daysLeft) })
            : t('staffProfile.attention.paperWeeks', { count: Math.round(runningOut.daysLeft / 7), n: counted(Math.round(runningOut.daysLeft / 7)) })
        }
        subTone="warn"
      />,
    )
  }

  const work: ReactNode[] = []
  // Left: where their classes went, as the classes' dated staff records it.
  if (left && p.wentTo) {
    work.push(<RecordRow key="teaches" title={t('staffProfile.work.teaches')} sub={t('staffProfile.work.wentTo', { ...pronoun, who: listWords(p.wentTo.names, t('staffProfile.and')), date: md(p.wentTo.date) })} />)
  }
  if (classes.length > 0 && !left) {
    const counts = t('staffProfile.work.classes', { count: classes.length, n: n(classes.length) })
    const sub = homerooms.length > 0 ? t('staffProfile.work.homeroom', { classes: counts, cls: listWords(homerooms, t('staffProfile.and')) }) : counts
    work.push(<RecordRow key="teaches" title={t('staffProfile.work.teaches')} sub={sub} {...go('teaches')} />)
  }
  // A driver's bus: still, since no page opens a route yet. Its runs ("Morning and afternoon runs") have no read.
  // Office duties (#2393), bus aides (#2403) and the health room's hours (#2384) are not reads yet either.
  for (const b of p.buses) work.push(<RecordRow key={b.id} title={b.name} />)
  if (full && !left && leave) {
    const next = leave.coming[0]
    const taken = days(leave.daysTaken)
    work.push(
      <RecordRow
        key="leave"
        title={t('staffProfile.work.leave')}
        sub={next ? t('staffProfile.work.leaveSub', { taken, next: range(next.startDate, next.endDate) }) : t('staffProfile.work.leaveNone', { taken })}
        {...go('leave')}
      />,
    )
  }

  const reach = full ? (
    (phone || home) && <RecordRow title={t('staffProfile.reach.phoneHome')} sub={[maskedPhone(phone), home].filter(Boolean).join(' · ')} {...(left ? {} : go('contact'))} />
  ) : (
    <RecordRow title={t('staffProfile.contact.workEmail')} sub={staff.email} />
  )

  const record: ReactNode[] = []
  // The papers sit in the papers kit's own row between the record's rows, on the same surface. It opens them, except for someone who left.
  let papersRow: ReactNode
  const signIn: ReactNode[] = []
  const access =
    !isDirectory(staff) && (staff.accessStatus === 'disabled' || (left && !staff.userId))
      ? endedOn
        ? t('staffProfile.record.closed', { date: md(endedOn) })
        : t('staffProfile.record.closedNoDate')
      : !isDirectory(staff) && staff.userId
        ? t('staffProfile.record.hasLogin', { email: staff.email })
        : t('staffProfile.record.noLogin')
  if (full) {
    const sub = left ? leftLabel : yearsLabel && t('staffProfile.record.since', { year: yearsLabel })
    record.push(<RecordRow key="details" title={t('staffProfile.record.details')} sub={[sub, code && t('staffProfile.record.staffNo', { no: code })].filter(Boolean).join(' · ')} {...(left ? {} : go('details'))} />)
    // The papers page is drawn for the school's leaders, teachers and drivers: for them it opens with nothing on file too.
    const opens = p.lead || staff.role === 'teacher' || p.buses.length > 0
    const unread = p.papersKept && !left && p.papersRead !== 'ready' && p.papersRead !== 'loading'
    if (papers.length > 0 || unread || (opens && !left && p.papersRead === 'ready')) {
      const title = t('staffProfile.record.papers')
      const sub = unread
        ? t('staffPapers.error', { first })
        : papers.length === 0
          ? t(viewer.self ? 'staffPapers.empty.mine' : 'staffPapers.empty.title', { first })
          : t('staffProfile.record.papersSub', { count: papers.length - 1, n: n(papers.length - 1), first: papers[0].name })
      // With nothing on file it is an ordinary row of the record, still the way to the first paper.
      if (papers.length > 0 && p.papersKept) {
        papersRow = (
          <div className="relative border-t border-separator pl-4 pr-10 [&_.ed-cap_b]:font-normal! [&_.ed-line:disabled]:cursor-default">
            <Row kind="form" face={{ is: 'ready', pages: [] }} name={title} line={sub} {...(left ? { still: true } : { onOpen: () => void navigate(to('papers')) })} />
            {!left && <ChevronRight aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 size-5 -translate-y-1/2 text-text-tertiary" />}
          </div>
        )
      } else record.push(<RecordRow key="papers" title={title} sub={sub} {...(p.papersKept && !left ? toPapers : { className: '[li+li>&]:border-t [li+li>&]:border-solid [li+li>&]:border-separator' })} />)
    }
  }
  if (viewer.login && !isDirectory(staff)) {
    ;(papersRow ? signIn : record).push(<RecordRow key="signin" title={t('staffProfile.record.signIn')} sub={access} {...(left ? {} : go('sign-in'))} />)
  }

  const checkIn = p.checkIn?.checkIn
  const status = left ? (
    <StatusWord tone="neutral" label={t('staffProfile.head.left')} />
  ) : full && p.checkIn ? (
    // A driver's "Bus 2 reached school at 8:56 AM" needs the trip's arrival in the profile's reads; the badge says when they were marked in.
    <StatusWord tone="success" label={checkIn ? t('staffProfile.head.inToday', { time: periodClockLabel(checkIn, i18n.language) }) : t('staffProfile.head.inTodayNoTime')} />
  ) : undefined

  const contact =
    viewer.self || left
      ? undefined
      : [
          ...(full && phone ? [{ label: t('staffProfile.head.call'), icon: <Phone aria-hidden="true" />, href: `tel:${phone.replace(/[^\d+]/g, '')}` }] : []),
          // Inert: there is no Messages page to open yet.
          { label: t('staffProfile.head.message'), icon: <MessageCircle aria-hidden="true" />, disabled: !online },
          { label: t('staffProfile.head.email'), icon: <Mail aria-hidden="true" />, href: `mailto:${staff.email}` },
        ]

  const signInView = () => {
    if (isDirectory(staff)) return null
    const able = canGiveLogin(staff)
    const noLogin = !staff.userId && staff.accessStatus !== 'disabled'
    const joined = hired && t('staffProfile.signIn.joined', { date: since === schoolYearOf(date.today, startMonth) ? md(hired) : date.format(hired, 'medium') })
    const tab = (id: string, label: string, target?: ProfilePage | 'home'): StaffSignInTab => ({ id, label, ...(target && { onOpen: () => void navigate(to(target === 'home' ? undefined : target) as never) }) })
    return (
      <StaffSignIn
        staffId={staffId}
        name={name}
        photoUrl={photo ?? undefined}
        // The title carries the job and the subject ("Teacher · Science"); without one, the job and the department.
        line={[...(staff.title ? [staff.title] : [job, staff.departmentName]), joined].filter(Boolean).join(' · ')}
        tabs={[
          tab('overview', t('staffProfile.signIn.tabs.overview'), 'home'),
          tab('work', t('staffProfile.signIn.tabs.work'), classes.length > 0 ? 'teaches' : 'details'),
          tab('leave', t('staffProfile.signIn.tabs.leave'), 'leave'),
          tab('records', t('staffProfile.signIn.tabs.records'), p.papersKept ? 'papers' : 'details'),
          tab('sign-in', t('staffProfile.signIn.tabs.signIn')),
        ]}
        title={sendingLogin ? t('staffProfile.signIn.goingTitle', { first }) : noLogin ? t('staffProfile.signIn.cantTitle', { first }) : t('staffProfile.record.signIn')}
        sub={noLogin ? t(classes.length > 0 ? 'staffProfile.signIn.cantSub' : 'staffProfile.signIn.cantSubNoClasses', pronoun) : access}
        {...(able && { action: { label: t('staffProfile.more.login'), onPress: () => setGivingLogin(true), busy: sendingLogin, off: givingLogin && !online } })}
      />
    )
  }

  const body = page === 'sign-in' ? (
    signInView()
  ) : page === 'papers' && schoolId ? (
    <StaffPapers
      schoolId={schoolId}
      staffId={staffId}
      first={first}
      name={name}
      photoUrl={photo ?? undefined}
      context={gender}
      job={[job, place].filter(Boolean).join(', ')}
      because={because()}
      self={viewer.self}
      teacher={staff.role === 'teacher' && archetype !== 'PABSON'}
      license={t(p.buses.length > 0 ? 'staffPapers.licenses.driver' : staff.role === 'teacher' ? 'staffPapers.licenses.teacher' : 'staffProfile.paperKinds.licence')}
      roles={roles}
      myUserId={me?.id}
      nameOf={p.nameOfUser}
      retryNames={p.retryNames}
      back={alone ? { label: t('staffPapers.today'), href: '/home' } : { label: viewer.self ? name : first, onPress: () => void navigate(to() as never) }}
    />
  ) : page ? (
    <>
      <h1 className={H1}>{t(`staffProfile.pages.${page}`)}</h1>
      <PageSchoolLine className="phone:[&>button]:-mt-px phone:[&>button]:mb-3.5" />
      {page !== 'papers' && pages[page]()}
    </>
  ) : (
    <>
      <RecordPageHead
        name={name}
        photoUrl={photo}
        personId={staffId}
        personKind="staff"
        context={[job, place].filter(Boolean).join(' · ')}
        status={status}
        contact={contact}
        contactLabel={t('staffProfile.head.contact', { name })}
        actions={
          (ask || more.length > 0) && (
            <>
              {ask && (
                <button type="button" className={recordButton.filled} onClick={askForLeave}>
                  <CalendarDays aria-hidden="true" />
                  {t('staffProfile.job.ask')}
                </button>
              )}
              {more.length > 0 && <RecordMore label={t('staffProfile.more.label')} items={more.map((id) => ({ label: moreLabel(id), icon: iconOf(id), onSelect: onMore[id] }))} />}
            </>
          )
        }
      />
      {(() => {
        const start = (attention.length > 0 || work.length > 0) && (
          <>
            {attention.length > 0 && (
              <RecordGroup heading={t('staffProfile.groups.attention')} tone="now">
                {attention}
              </RecordGroup>
            )}
            {work.length > 0 && <RecordGroup heading={t('staffProfile.groups.work')}>{work}</RecordGroup>}
          </>
        )
        const end = (
          <>
            {reach && <RecordGroup heading={t('staffProfile.groups.contact')}>{reach}</RecordGroup>}
            {record.length > 0 && (
              <RecordGroup heading={t('staffProfile.groups.record')} tone="quiet" className={papersRow ? 'mb-0 [&>ul]:rounded-b-none' : undefined}>
                {record}
              </RecordGroup>
            )}
            {papersRow && <div className={`ef-group bg-background-secondary ${signIn.length > 0 ? '' : 'mb-6 rounded-b-xl'}`}>{papersRow}</div>}
            {signIn.length > 0 && (
              <RecordGroup aria-label={t('staffProfile.record.signIn')} tone="quiet" className="[&>ul]:rounded-t-none">
                {signIn}
              </RecordGroup>
            )}
          </>
        )
        // Nothing for the first column (a person who left and taught no class) leaves no empty half.
        return start ? <RecordColumns start={start} end={end} /> : end
      })()}
    </>
  )

  return (
    <>
      {/* A record's first page starts 24px down on a phone, where no bar stands over it (kit `.pbar.pt-own`). */}
      {!page && <div aria-hidden="true" className="hidden h-6 phone:block" />}
      {!online && page !== 'papers' && !givingLogin && <OfflineLine offline savesHere={false} note={t('staffProfile.offline')} asOf={formatSchoolTime(new Date(p.detail.dataUpdatedAt), { language: i18n.language })} />}
      {body}
      {givingLogin && !isDirectory(staff) && (
        <GiveLoginDialog
          staff={staff}
          classes={classes.map((c) => c.label)}
          onSending={setSendingLogin}
          onClose={() => {
            setGivingLogin(false)
            setSendingLogin(false)
          }}
        />
      )}
      {ask && schoolId && <AskForLeave open={asking} onClose={() => setAsking(false)} schoolId={schoolId} staffId={staffId} principal={principal} />}
    </>
  )
}

function iconOf(id: MoreId) {
  const Icon = MORE_ICON[id]
  return <Icon aria-hidden="true" />
}

/** "Math", "Math and Science", "Math, Science and Art" */
function listWords(items: readonly string[], and: string): string {
  return items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')}${and}${items[items.length - 1]}`
}

const capital = (s: string | undefined) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)
