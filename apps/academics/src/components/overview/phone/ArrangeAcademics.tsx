/**
 * T3b Arrange Academics (`/academics?arrange=1`, #717 plan §4 B5): follow the
 * school year (on by default), Pinned cards on top in the person's order,
 * Shown cards in school-year order with Pin and Hide, and Hidden cards that
 * say when they come back by themselves. Cancel drops the changes; Done keeps
 * them for this person at this school.
 */
import { useState } from 'react'
import { ArrowUp, Minus, Plus } from 'lucide-react'
import { bsMonthName } from '@edforge/date-utils'
import { Button, GroupedList, ListRow, MobilePageFrame, Switch } from '@edforge/ui'
import { DEFAULT_PREFS, PHASE_CARD, YEAR_ORDER, arrangeCards, type ArrangePrefs, type OverviewCard, type Phase } from '../../../lib/overview/phase'
import type { SchoolMonth } from '../../../lib/school/calendar'
import { useAcademicsI18n } from '../../../lib/i18n'

/** The month (index into the year's months) each card's phase usually starts: admissions at the start, closing in the last month. */
const COMES_BACK: Record<OverviewCard, 'first' | 'last' | null> = { admissions: 'first', closing: 'last', attendance: null, marks: null }

const ICON_BUTTON = 'grid h-11 w-11 shrink-0 place-items-center rounded-full'

export interface ArrangeAcademicsProps {
  phase: Phase
  prefs: ArrangePrefs
  months: readonly SchoolMonth[]
  bs: boolean
  language: string
  onDone: (prefs: ArrangePrefs) => void
  onCancel: () => void
}

export function ArrangeAcademics({ phase, prefs: initial, months, bs, language, onDone, onCancel }: ArrangeAcademicsProps) {
  const { t } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`moduleOverview.phone.arrange.${key}`, o)
  const [prefs, setPrefs] = useState<ArrangePrefs>(initial)
  const name = (c: OverviewCard) => t(`moduleOverview.phone.card.${c}`)

  const shown = arrangeCards(phase, { ...prefs, pinned: [] }).filter((c) => !prefs.pinned.includes(c))
  const hidden = YEAR_ORDER.filter((c) => prefs.hidden.includes(c) && !shown.includes(c))
  const monthName = (m: SchoolMonth | undefined) =>
    !m ? '' : bs ? bsMonthName(m.month, language) : new Intl.DateTimeFormat(language, { month: 'long', timeZone: 'UTC' }).format(new Date(`${m.start}T00:00:00Z`))
  const comesBack = (c: OverviewCard) => {
    const when = COMES_BACK[c]
    const m = when === 'first' ? months[0] : when === 'last' ? months[months.length - 1] : undefined
    return m ? k('comesBackIn', { month: monthName(m) }) : k('comesBack')
  }

  const pin = (c: OverviewCard) => setPrefs((p) => ({ ...p, pinned: [...p.pinned, c], hidden: p.hidden.filter((x) => x !== c) }))
  const unpin = (c: OverviewCard) => setPrefs((p) => ({ ...p, pinned: p.pinned.filter((x) => x !== c) }))
  const up = (i: number) => setPrefs((p) => { const next = [...p.pinned]; [next[i - 1], next[i]] = [next[i], next[i - 1]]; return { ...p, pinned: next } })
  const hide = (c: OverviewCard) => setPrefs((p) => ({ ...p, hidden: [...p.hidden, c], pinned: p.pinned.filter((x) => x !== c) }))
  const show = (c: OverviewCard) => setPrefs((p) => ({ ...p, hidden: p.hidden.filter((x) => x !== c) }))

  return (
    <MobilePageFrame
      title={k('title')}
      chrome="pushed"
      hideTabBar
      back={{ label: k('cancel'), onPress: onCancel, chevron: false }}
      trailing={<Button variant="ghost" onClick={() => onDone(prefs)}>{k('done')}</Button>}
    >
      <GroupedList footer={k('followBody')}>
        <ListRow
          title={k('follow')}
          subtitle={k('followSub')}
          accessory="none"
          control={<Switch checked={prefs.follow} onChange={(on) => setPrefs((p) => ({ ...p, follow: on }))} aria-label={k('follow')} />}
        />
      </GroupedList>

      {prefs.pinned.length > 0 && (
        <GroupedList header={k('pinned')}>
          {prefs.pinned.map((c, i) => (
            <ListRow
              key={c}
              leading={
                <button type="button" onClick={() => unpin(c)} aria-label={k('unpin', { card: name(c) })} className={`${ICON_BUTTON} bg-[rgb(var(--text-tertiary))] text-[rgb(var(--text-inverted))]`}>
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>
              }
              title={name(c)}
              accessory="none"
              control={
                i > 0 ? (
                  <button type="button" onClick={() => up(i)} aria-label={k('moveUp', { card: name(c) })} className={`${ICON_BUTTON} text-[rgb(var(--tint))]`}>
                    <ArrowUp className="h-5 w-5" aria-hidden="true" />
                  </button>
                ) : undefined
              }
            />
          ))}
        </GroupedList>
      )}

      {shown.length > 0 && (
        <GroupedList header={prefs.follow ? k('shownYear') : k('shown')}>
          {shown.map((c) => (
            <ListRow
              key={c}
              title={name(c)}
              subtitle={prefs.follow && c === PHASE_CARD[phase] ? k('leadsNow') : undefined}
              accessory="none"
              control={
                <span className="flex items-center gap-1">
                  <Button variant="ghost" onClick={() => hide(c)}>{k('hide')}</Button>
                  <Button variant="ghost" onClick={() => pin(c)}>{k('pin')}</Button>
                </span>
              }
            />
          ))}
        </GroupedList>
      )}

      {hidden.length > 0 && (
        <GroupedList header={k('hidden')}>
          {hidden.map((c) => (
            <ListRow
              key={c}
              leading={
                <button type="button" onClick={() => show(c)} aria-label={k('show', { card: name(c) })} className={`${ICON_BUTTON} bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]`}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              }
              title={name(c)}
              subtitle={comesBack(c)}
              accessory="none"
            />
          ))}
        </GroupedList>
      )}

      <p className="m-0 px-4 text-base text-[rgb(var(--text-secondary))]">{k('yours')}</p>
      <Button variant="secondary" size="lg" onClick={() => setPrefs(DEFAULT_PREFS)}>{k('reset')}</Button>
    </MobilePageFrame>
  )
}
