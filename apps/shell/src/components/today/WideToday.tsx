/**
 * Today's parts on a tablet or desktop (P-1, round 4 T band; C-01): the page
 * head ("Today" and the day, the page's one visible title), the band (a
 * picture strip, then the phone's cards as columns divided by hairlines, each
 * with its button as the go link), Needs you as a panel, and the lists beside
 * it. TodayPage composes them from the person's jobs.
 */
import type { ReactNode } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { GroupedList, GroupedListSkeleton, ListRow, OfflineBanner, OverviewPanel, PageHero, PulseBand, PulseSection, type PulseTone } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { PhonePersona } from '../../lib/phone-persona'
import { SCHOOL_SETUP_HREF, type DeckCard, type DeckId, type NeedRow } from '../../lib/today-cards'
import { useHomeGreeting } from '../../hooks/useHomeGreeting'
import { useCardView, type CardView, type DeckAbilities } from '../home/phone/TodayDeck'
import { useNeedView, type DayItem } from '../home/phone/TodayLists'
import { useGo } from '../home/phone/hooks'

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
  /** The head row: "10 classrooms", "272 students"; none, no head row. */
  facts?: string[]
  strip?: ReactNode
  /** Columns drawn without their go link. */
  readOnly?: readonly DeckId[]
}

/** The T band: head row, picture strip, figure columns. */
export function TodayBand({ cards, settled = true, abilities, facts = [], strip, readOnly = [] }: BandProps) {
  const { t } = useTranslation('nav')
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
        facts.length > 0 ? (
          <>
            {facts.map((fact, i) => (
              <span key={fact}>
                {i > 0 && <span aria-hidden="true">· </span>}
                {fact}
              </span>
            ))}
          </>
        ) : undefined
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
          <ListRow key={v.key} title={v.text} icon={v.icon} iconTone={v.tone} {...(v.retry ? { onPress: v.retry } : { href: v.href, onPress: go(v.href) })} />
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

/** The page: its title and the day, the band, then the panels; `side` sits beside Needs you from 1024 px. */
export function TodayFrame({ band, needs, side }: { band: ReactNode; needs: ReactNode; side?: ReactNode }) {
  const { t } = useTranslation('dashboard')
  const { date } = useHomeGreeting()
  return (
    <div data-page="today" className="flex flex-col gap-4 p-4 lg:p-5">
      <PageHero variant="page" title={t('todayPage.title')} description={date} />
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

/**
 * Today for staff with no school yet, at every width (S9-07): the title and
 * the date, and for an admin the setup row whose first step is the school.
 */
export function NoSchoolToday({ persona }: { persona: PhonePersona }) {
  const rows: NeedRow[] = persona === 'admin' ? [{ id: 'setup', done: 0, total: 4, href: SCHOOL_SETUP_HREF }] : []
  return <TodayFrame band={null} needs={<NeedsPanel rows={rows} />} />
}
