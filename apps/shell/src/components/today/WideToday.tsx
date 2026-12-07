/**
 * Today on a tablet or desktop (P-1, round 4 T band; D3). The phone's Today,
 * widened: one band whose head row names the day, a picture strip of the
 * persona's day, then the same figures as the phone's cards as columns
 * divided by hairlines, each with its button as the go link. Needs you sits
 * below as a panel. No KPI band, no widget grid.
 *
 * Every figure comes from the role's Today hook (useTodayContent), the one
 * the phone reads, so the two widths show the same number from the same read.
 * The head row's "Today" is the page's one visible title (S7-08); the
 * greeting and the date stay in the top bar.
 */
import type { ReactNode } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { GroupedList, GroupedListSkeleton, ListRow, OfflineBanner, OverviewPanel, PulseBand, PulseSection, type PulseTone } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { PhonePersona } from '../../lib/phone-persona'
import { SCHOOL_SETUP_HREF, type DeckCard, type DeckId, type NeedRow } from '../../lib/today-cards'
import { useHomeGreeting } from '../../hooks/useHomeGreeting'
import { useStaffOnStaff } from '../../hooks/useHomeData'
import { useCardView, type CardView, type DeckAbilities } from '../home/phone/TodayDeck'
import { useNeedView, type DayItem } from '../home/phone/TodayLists'
import { useGo, useNum } from '../home/phone/hooks'
import { useAccountantToday, useLeaderToday, useTeacherToday } from './useTodayContent'
import { ClassroomStrip, PaymentStrip, PeriodStrip } from './TodayStrips'

const TONE: Record<CardView['variant'], PulseTone> = {
  brand: 'teal',
  teal: 'teal',
  violet: 'violet',
  gold: 'gold',
  orange: 'orange',
  blue: 'blue',
  red: 'red',
}

/** One of the phone's cards as a band column: its label, its figure, its caption and its button. */
function Column({ view, readOnly = false }: { view: CardView; readOnly?: boolean }) {
  const label = typeof view.eyebrow === 'string' ? view.eyebrow : ''
  return (
    <PulseSection
      tone={TONE[view.variant]}
      label={label}
      value={view.figure?.value ?? view.title}
      unit={view.figure?.unit}
      caption={view.subtitle}
      go={view.action && !readOnly ? { label: view.action.label, href: view.action.href, onClick: view.action.onPress } : undefined}
    />
  )
}

/** The band while a source behind it is on its first read: its shape, no numbers. */
function BandSkeleton() {
  const { t } = useTranslation('dashboard')
  const bar = 'block rounded-md bg-[rgb(var(--track))]'
  return (
    <div role="status" aria-label={t('phoneToday.loading')} className="grid animate-pulse grid-cols-2 gap-4 px-5 py-4 md:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className="flex flex-col gap-2">
          <span className={`${bar} h-3 w-20`} />
          <span className={`${bar} h-7 w-28`} />
          <span className={`${bar} h-3 w-32`} />
        </span>
      ))}
    </div>
  )
}

interface BandProps {
  cards: DeckCard[]
  settled?: boolean
  abilities: DeckAbilities
  /** What the head row adds after the date: "10 classrooms", "272 students". */
  facts?: string[]
  strip?: ReactNode
  /** Columns drawn without their go link. */
  readOnly?: readonly DeckId[]
}

/** The T band: head row, picture strip, figure columns. */
export function TodayBand({ cards, settled = true, abilities, facts = [], strip, readOnly = [] }: BandProps) {
  const { t } = useTranslation('nav')
  const { date } = useHomeGreeting()
  const view = useCardView(abilities)
  const lead = cards[0]
  const waiting = !settled || (lead !== undefined && view(lead) === 'loading')
  const columns = waiting
    ? []
    : cards.flatMap((card) => {
        const v = view(card)
        return v === null || v === 'loading' ? [] : [<Column key={card.id} view={v} readOnly={readOnly.includes(card.id)} />]
      })
  return (
    <PulseBand
      label={t('phoneTabs.today')}
     
      head={
        <>
          <h1 className="m-0 text-phone-footnote font-semibold leading-4.5 text-[rgb(var(--text-primary))]">{t('phoneTabs.today')}</h1>
          {[date, ...facts].map((fact) => (
            <span key={fact}>
              <span aria-hidden="true">· </span>
              {fact}
            </span>
          ))}
        </>
      }
      strip={waiting ? undefined : strip}
    >
      {waiting ? <BandSkeleton /> : columns}
    </PulseBand>
  )
}

/**
 * Needs you as a panel under the band: the phone's rows, one line each; a
 * skeleton until every source has answered. With no rows it says nothing
 * needs the person only when every source answered with data (`complete`);
 * after a failed read it says nothing at all.
 */
export function NeedsPanel({ rows, complete = false }: { rows: NeedRow[] | null; complete?: boolean }) {
  const { t } = useTranslation('dashboard')
  const go = useGo()
  const view = useNeedView()
  const title = t('phoneToday.needs.title')
  if (rows === null) {
    return (
      <OverviewPanel title={title}>
        <GroupedListSkeleton label={t('phoneToday.needs.loading')} />
      </OverviewPanel>
    )
  }
  const shown = rows.flatMap((row) => {
    const v = view(row)
    return v ? [v] : []
  })
  if (shown.length === 0) {
    if (!complete) return null
    return (
      <OverviewPanel title={title}>
        <GroupedList>
          <ListRow title={t('todayWide.allClear')} icon={CheckCircle2} iconTone="teal" />
        </GroupedList>
      </OverviewPanel>
    )
  }
  return (
    <OverviewPanel title={title}>
      <GroupedList>
        {shown.map((v) => (
          <ListRow key={v.key} title={v.text} icon={v.icon} iconTone={v.tone} href={v.href} onPress={go(v.href)} />
        ))}
      </GroupedList>
    </OverviewPanel>
  )
}

/** A list beside Needs you: the accountant's latest payments, each opening its receipt. */
export function DayPanel({ title, items }: { title: string; items: DayItem[] }) {
  const go = useGo()
  if (items.length === 0) return null
  return (
    <OverviewPanel title={title}>
      <GroupedList>
        {items.map((item) => (
          <ListRow
            key={item.key}
            initials={item.title}
            title={item.title}
            subtitle={[item.sub, item.when].filter(Boolean).join(' · ')}
            value={item.amount && <span className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{item.amount}</span>}
            href={item.href}
            onPress={item.href ? go(item.href) : undefined}
          />
        ))}
      </GroupedList>
    </OverviewPanel>
  )
}

/** The page: the band, then the panels; `side` sits beside Needs you from 1024 px. */
export function TodayFrame({ band, needs, side }: { band: ReactNode; needs: ReactNode; side?: ReactNode }) {
  return (
    <div data-page="today" className="flex flex-col gap-4 p-4 lg:p-5">
      <OfflineBanner />
      {band}
      {side ? (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22.5rem)]">
          {needs}
          {side}
        </div>
      ) : (
        needs
      )}
    </div>
  )
}

function LeaderWide({ persona, schoolId }: { persona: 'admin' | 'principal'; schoolId: string }) {
  const { t } = useTranslation('dashboard')
  const num = useNum()
  const content = useLeaderToday(persona, schoolId, { wide: true })
  const { classrooms, students } = content.facts
  const staff = useStaffOnStaff(schoolId, true)
  const facts = [
    classrooms ? t('todayWide.classrooms', { count: classrooms, n: num(classrooms) }) : null,
    students ? t('todayWide.students', { count: students, n: num(students) }) : null,
    staff ? t('todayWide.staff', { count: staff, n: num(staff) }) : null,
  ].filter((f): f is string => f !== null)
  return (
    <TodayFrame
      band={
        <TodayBand
          cards={content.cards}
          settled={content.settled}
          abilities={content.abilities}
          facts={facts}
          readOnly={content.readOnly}
          strip={content.rooms && <ClassroomStrip rooms={content.rooms} />}
        />
      }
      needs={<NeedsPanel rows={content.needs} complete={content.needsComplete} />}
    />
  )
}

function TeacherWide({ schoolId }: { schoolId: string }) {
  const { t } = useTranslation('dashboard')
  const num = useNum()
  const content = useTeacherToday(schoolId)
  const facts = content.classes ? [t('todayWide.yourClasses', { count: content.classes, n: num(content.classes) })] : []
  return (
    <TodayFrame
      band={
        <TodayBand
          cards={content.cards}
          settled={content.settled}
          abilities={content.abilities}
          facts={facts}
          strip={content.periods && <PeriodStrip periods={content.periods} />}
        />
      }
      needs={<NeedsPanel rows={content.needs} complete={content.needsComplete} />}
    />
  )
}

function AccountantWide({ schoolId }: { schoolId: string }) {
  const content = useAccountantToday(schoolId)
  return (
    <TodayFrame
      band={<TodayBand cards={content.cards} settled={content.settled} abilities={content.abilities} strip={content.payments && <PaymentStrip {...content.payments} />} />}
      needs={<NeedsPanel rows={content.needs} complete={content.needsComplete} />}
      side={content.settled && content.day && content.day.items.length > 0 ? <DayPanel title={content.day.title} items={content.day.items} /> : undefined}
    />
  )
}

const NO_ABILITIES: DeckAbilities = { setUpYear: false, setUpClasses: false }

/**
 * Today for staff with no school yet, at every width (S9-07): the title and
 * the date, and for an admin the setup row whose first step is the school.
 */
export function NoSchoolToday({ persona }: { persona: PhonePersona }) {
  const rows: NeedRow[] = persona === 'admin' ? [{ id: 'setup', done: 0, total: 4, href: SCHOOL_SETUP_HREF }] : []
  return <TodayFrame band={<TodayBand cards={[]} abilities={NO_ABILITIES} />} needs={<NeedsPanel rows={rows} />} />
}

/** Today on a tablet or desktop, for each staff persona. */
export function WideToday({ persona, schoolId }: { persona: PhonePersona; schoolId: string }) {
  switch (persona) {
    case 'teacher':
      return <TeacherWide schoolId={schoolId} />
    case 'accountant':
      return <AccountantWide schoolId={schoolId} />
    case 'admin':
    case 'principal':
      return <LeaderWide persona={persona} schoolId={schoolId} />
  }
}
