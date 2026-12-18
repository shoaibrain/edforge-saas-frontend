/**
 * Today, built from the person's jobs at the active school (Round 4, C-01),
 * at every width. A principal who also teaches sees the school's picture and
 * their own classes; an accountant sees the money; a leader with billing
 * access sees the fees in the school's figures, not twice.
 *
 * - Header: "Today" and the date (the top bar keeps identity and wayfinding).
 * - Figures: every job's cards, each once (a band from 768 px, the card row on a phone).
 * - Needs you: every job's rows, each once, none repeating a figure.
 * - Below, one section per job: attendance by grade and the students to
 *   follow up, read only when asked for (lead), your classes
 *   today (teach), the latest payments (money, when there is no lead job).
 *
 * Each job's reads run in their own component, so a job the person does not
 * have costs no request. The figures come from the per-role Today hooks
 * (useTodayContent), the one source for every width.
 */
import type { ReactNode } from 'react'
import { isSchoolLead, useAcadFlag, usePermissionCheck } from '@edforge/abac'
import { GroupedList, ListRow, MobilePageFrame, OfflineBanner, OverviewPanel, useBreakpoint } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { UserIdentity } from '@edforge/types'
import { useAuthStore } from '../../stores/auth.store'
import { phonePersona } from '../../lib/phone-persona'
import { mayTeach, todayJobs, type TodayJob } from '../../lib/today-jobs'
import { attendanceByGrade, mergeToday, type GradeToday, type JobContent, type MergedToday } from '../../lib/today-merge'
import { useHomeGreeting } from '../../hooks/useHomeGreeting'
import { useHomeAcademicYear, useStaffOnStaff, useTodayAttendanceDetail, useTodayByGrade } from '../../hooks/useHomeData'
import { useMySections } from '../../hooks/useMySections'
import type { DeckId } from '../../lib/today-cards'
import { DayList, NeedsYou, type DayItem } from '../home/phone/TodayLists'
import { TodayDeck } from '../home/phone/TodayDeck'
import { useNum } from '../home/phone/hooks'
import { useAccountantToday, useLeaderToday, useTeacherToday, type AccountantContent, type LeaderContent, type TeacherContent } from './useTodayContent'
import { DayPanel, NeedsPanel, TodayBand, TodayFrame } from './WideToday'
import { PaymentStrip, PeriodStrip } from './TodayStrips'
import { FollowUpSection } from './FollowUp'
import { RemindersSection } from './Reminders'
import { RoutinesSection } from './Routines'
import { LeaderDay, LeaderDayLoading } from './leader/LeaderDay'

type Own = Parameters<typeof useTeacherToday>[1]

// ---------------------------------------------------------------------------
// Each job's reads, only when the person has the job
// ---------------------------------------------------------------------------

function WithLead({ on, persona, schoolId, wide, children }: { on: boolean; persona: 'admin' | 'principal'; schoolId: string; wide: boolean; children: (c: LeaderContent | null) => ReactNode }) {
  return on ? <LeadReads persona={persona} schoolId={schoolId} wide={wide}>{children}</LeadReads> : <>{children(null)}</>
}
function LeadReads({ persona, schoolId, wide, children }: { persona: 'admin' | 'principal'; schoolId: string; wide: boolean; children: (c: LeaderContent) => ReactNode }) {
  return <>{children(useLeaderToday(persona, schoolId, { wide }))}</>
}

function WithTeach({ on, schoolId, own, children }: { on: boolean; schoolId: string; own: Own; children: (c: TeacherContent | null) => ReactNode }) {
  return on ? <TeachReads schoolId={schoolId} own={own}>{children}</TeachReads> : <>{children(null)}</>
}
function TeachReads({ schoolId, own, children }: { schoolId: string; own: Own; children: (c: TeacherContent) => ReactNode }) {
  return <>{children(useTeacherToday(schoolId, own))}</>
}

function WithMoney({ on, schoolId, children }: { on: boolean; schoolId: string; children: (c: AccountantContent | null) => ReactNode }) {
  return on ? <MoneyReads schoolId={schoolId}>{children}</MoneyReads> : <>{children(null)}</>
}
function MoneyReads({ schoolId, children }: { schoolId: string; children: (c: AccountantContent) => ReactNode }) {
  return <>{children(useAccountantToday(schoolId))}</>
}

// ---------------------------------------------------------------------------
// Attendance by grade
// ---------------------------------------------------------------------------

const GRADE_NAMES = new Set(['ECD', 'PPC', 'PG', 'NUR', 'LKG', 'UKG', 'PK', 'K', 'KG'])

function useGradeLabel() {
  const { t } = useTranslation('dashboard')
  const num = useNum()
  return (code: string) => {
    const key = code.trim().toUpperCase()
    if (/^\d+$/.test(key)) return t('todayPage.byGrade.grade', { n: num(Number(key)) })
    return GRADE_NAMES.has(key) ? t(`todayPage.byGrade.names.${key}`) : code
  }
}

/** One row per grade, Nursery → Grade 10: who is present of the grade, or that it is not marked yet. */
function ByGrade({ grades, phone }: { grades: GradeToday[]; phone: boolean }) {
  const { t } = useTranslation('dashboard')
  const num = useNum()
  const label = useGradeLabel()
  const title = t('todayPage.byGrade.title')
  const list = (part: GradeToday[]) => (
    <GroupedList>
      {part.map((g) => {
        const marked = g.marked ?? g.present + g.absent
        return (
          <ListRow
            key={g.grade}
            title={label(g.grade)}
            subtitle={marked > 0 ? t('todayPage.byGrade.absent', { count: g.absent, n: num(g.absent) }) : t('todayPage.byGrade.notMarked')}
            value={
              <span className="tabular-nums text-[rgb(var(--text-primary))]">
                {marked > 0 ? t('todayPage.byGrade.present', { present: num(g.present), total: num(g.total) }) : '—'}
              </span>
            }
          />
        )
      })}
    </GroupedList>
  )
  const rows = list(grades)
  if (phone) {
    return (
      <section aria-label={title} className="mt-6 flex flex-col">
        <h2 className="mb-1.5 px-8 text-phone-footnote font-semibold uppercase text-[rgb(var(--text-secondary))]">{title}</h2>
        <div className="px-4">{rows}</div>
      </section>
    )
  }
  // Two lists, Nursery down the first: side by side from 1024 px, so 13 grades fit one screen.
  const half = Math.ceil(grades.length / 2)
  return (
    <OverviewPanel title={title}>
      <div className="grid gap-4 lg:grid-cols-2">
        {list(grades.slice(0, half))}
        {grades.length > half && list(grades.slice(half))}
      </div>
    </OverviewPanel>
  )
}

// ---------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------

interface Parts {
  jobs: TodayJob[]
  lead: LeaderContent | null
  teach: TeacherContent | null
  money: AccountantContent | null
}

function useFacts({ lead, teach }: Parts, schoolId: string, wide: boolean): string[] {
  const { t } = useTranslation('dashboard')
  const num = useNum()
  const staff = useStaffOnStaff(schoolId, wide && lead !== null)
  const facts: Array<string | null> = []
  if (lead) {
    const { classrooms, students } = lead.facts
    facts.push(
      classrooms ? t('todayWide.classrooms', { count: classrooms, n: num(classrooms) }) : null,
      students ? t('todayWide.students', { count: students, n: num(students) }) : null,
      staff ? t('todayWide.staff', { count: staff, n: num(staff) }) : null,
    )
  }
  if (teach?.classes) facts.push(t('todayWide.yourClasses', { count: teach.classes, n: num(teach.classes) }))
  return facts.filter((f): f is string => f !== null)
}

function TodayBody({ parts, schoolId, phone }: { parts: Parts; schoolId: string; phone: boolean }) {
  const { t } = useTranslation('dashboard')
  const { date } = useHomeGreeting()
  const year = useHomeAcademicYear(schoolId)
  const byGrade = attendanceByGrade(useTodayByGrade(parts.lead ? schoolId : null, year.data?.yearId))
  const facts = useFacts(parts, schoolId, !phone)
  const { lead, teach, money } = parts
  const remindersOn = useAcadFlag('acadStaffReminders') && !!teach
  const routinesOn = useAcadFlag('acadDayRoutines')
  // Students to follow up (R4B-3): once some of the day is marked; the list itself is read on request.
  const detail = useTodayAttendanceDetail(lead ? schoolId : null, year.data?.yearId)
  const followUp = lead && detail.status === 'ready' && (detail.students?.marked ?? 0) > 0 ? { absent: detail.students?.absent ?? null } : null

  const content: Array<readonly [TodayJob, JobContent]> = []
  if (lead) content.push(['lead', lead])
  if (teach) content.push(['teach', teach])
  if (money) content.push(['money', money])
  const merged: MergedToday = mergeToday(content, { tiles: phone ? 'keep' : 'drop' })
  const readOnly: readonly DeckId[] = lead?.readOnly ?? []

  const yourDay = teach?.day && teach.day.items.length > 0 ? teach.day.items : null
  const payments: DayItem[] | null = money?.settled && money.day && money.day.items.length > 0 ? money.day.items : null

  if (phone) {
    return (
      <MobilePageFrame chrome="root" title={t('todayPage.title')}>
        <div data-page="today" className="-mx-4 -mt-3 flex flex-col">
          <p className="mx-4 mb-3 text-phone-footnote text-[rgb(var(--text-secondary))]">{date}</p>
          <OfflineBanner className="mx-4 mb-3 rounded-xl" />
          <TodayDeck cards={merged.cards} settled={merged.settled} abilities={merged.abilities} />
          <NeedsYou rows={merged.needs} />
          {lead && byGrade.length > 0 && <ByGrade grades={byGrade} phone />}
          {followUp && <FollowUpSection schoolId={schoolId} absent={followUp.absent} phone />}
          {remindersOn && <RemindersSection schoolId={schoolId} phone />}
          {routinesOn && <RoutinesSection schoolId={schoolId} phone />}
          {yourDay && <DayList title={t('todayPage.yourClasses')} items={yourDay} />}
          {payments && money?.day && <DayList title={money.day.title} items={payments} />}
        </div>
      </MobilePageFrame>
    )
  }

  // The band's picture strip: the one job's own, when Today has only that job.
  const only = parts.jobs.filter((j) => j !== 'staff')
  const strip =
    only.length === 1 && teach?.periods ? <PeriodStrip periods={teach.periods} /> : only.length === 1 && money?.payments ? <PaymentStrip {...money.payments} /> : undefined

  const sections = [
    lead && byGrade.length > 0 ? <ByGrade key="grades" grades={byGrade} phone={false} /> : null,
    followUp ? <FollowUpSection key="follow-up" schoolId={schoolId} absent={followUp.absent} phone={false} /> : null,
    remindersOn ? <RemindersSection key="reminders" schoolId={schoolId} phone={false} /> : null,
    routinesOn ? <RoutinesSection key="routines" schoolId={schoolId} phone={false} /> : null,
    yourDay ? <DayPanel key="classes" title={t('todayPage.yourClasses')} items={yourDay} /> : null,
    payments && money?.day ? <DayPanel key="payments" title={money.day.title} items={payments} /> : null,
  ].filter(Boolean)

  return (
    <TodayFrame
      band={<TodayBand cards={merged.cards} settled={merged.settled} abilities={merged.abilities} facts={facts} readOnly={readOnly} strip={strip} />}
      needs={
        <>
          <NeedsPanel rows={merged.needs} complete={merged.needsComplete} />
          {/* Each job's section: one takes the width; two sit side by side from 1024 px. */}
          {sections.length === 1 && sections}
          {sections.length > 1 && <div className="grid items-start gap-4 lg:grid-cols-2">{sections}</div>}
        </>
      }
    />
  )
}

const PERSONA_JOB: Record<NonNullable<ReturnType<typeof phonePersona>>, TodayJob> = {
  admin: 'lead',
  principal: 'lead',
  vp: 'lead',
  staff: 'lead',
  teacher: 'teach',
  accountant: 'money',
}

/** Today for a staff member at the active school. */
export function TodayPage({ schoolId }: { schoolId: string }) {
  const user = useAuthStore((s) => s.user)
  const layout = useBreakpoint()
  const phone = layout === 'phone'
  const check = usePermissionCheck()
  const lead = !!user && isSchoolLead(user as UserIdentity, schoolId)
  // A leader who also holds Teacher: which classrooms are theirs. A plain teacher's timetable is theirs.
  const teachesHere = mayTeach(user, schoolId)
  const mine = useMySections(schoolId, { enabled: lead || teachesHere })
  const persona = phonePersona(user, schoolId)
  const teaches = lead ? mine.state === 'ready' && mine.sections.length > 0 : teachesHere
  const found = todayJobs(user, schoolId, {
    can: (action, resource) => check({ action, resource, schoolId }),
    teaches,
  })
  // A role with none of Today's jobs (office staff, a counsellor) keeps its persona's Today.
  const jobs: TodayJob[] = found.some((j) => j !== 'staff') ? found : [...(persona ? [PERSONA_JOB[persona]] : []), ...found]
  const own = teachesHere
    ? { ...(lead ? { sections: mine.sections, isLoading: mine.state === 'loading' } : {}), timetable: mine.timetable }
    : undefined
  const leadPersona = persona === 'admin' ? 'admin' : 'principal'
  const page = (
    <WithLead on={jobs.includes('lead')} persona={leadPersona} schoolId={schoolId} wide={!phone}>
      {(leadContent) => (
        <WithTeach on={jobs.includes('teach')} schoolId={schoolId} own={own}>
          {(teach) => (
            // The leader's figures already carry the fees: money's own reads only without a lead job.
            <WithMoney on={jobs.includes('money') && !jobs.includes('lead')} schoolId={schoolId}>
              {(money) => <TodayBody parts={{ jobs, lead: leadContent, teach, money }} schoolId={schoolId} phone={phone} />}
            </WithMoney>
          )}
        </WithTeach>
      )}
    </WithLead>
  )
  // A leader who does not teach here: the school day, bell by bell (Shell Today, P-0). A school with no year or no
  // classes yet keeps the page above until the new-school Today is built.
  if (!found.includes('lead') || jobs.includes('teach')) return page
  // Whether the leader also teaches decides the page: wait for it rather than read the day twice.
  if (lead && mine.state === 'loading') return <LeaderDayLoading />
  return <LeaderDay persona={leadPersona} schoolId={schoolId} fallback={page} />
}
