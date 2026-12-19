/**
 * The overview's one headline card (AC-15): days to the next exam and what
 * stands in the way, the school days from today with the exam's span and
 * the closures, and each blocker pinned to its day with the one action that
 * clears it.
 */
import { FilePlus, PenLine, type LucideIcon } from 'lucide-react'
import { Button, cn } from '@edforge/ui'
import { formatSchoolDate, localDigits, weekdayName } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../lib/i18n'
import { daysBetween, type Blocker, type RoadBand, type RoadDay, type RoadExam } from '../../lib/overview/road'
import { examInSentence, gradesText, schoolDayNumber } from './overview-text'

const k = (key: string) => `moduleOverview.today.${key}`

interface RoadCardProps {
  exam: RoadExam
  today: string
  days: RoadDay[]
  bands: RoadBand[]
  blockers: Blocker[]
  phone: boolean
  /** The blocker's action, when the reader may take it. */
  actionOf: (b: Blocker) => (() => void) | undefined
}

function Strip({ days, bands, blockers, phone, label }: { days: RoadDay[]; bands: RoadBand[]; blockers: Blocker[]; phone: boolean; label: string }) {
  const { i18n } = useAcademicsI18n()
  const lang = i18n.language
  const pins = new Set(blockers.map((b) => b.date))
  const shown = phone ? bands.filter((b) => b.kind === 'exam') : bands
  return (
    <div
      role="img"
      aria-label={label}
      data-road=""
      className="grid items-center gap-x-0.5 gap-y-1.5"
      style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
    >
      {days.map((d) => (
        <span key={`w${d.date}`} aria-hidden="true" className={cn('text-center font-medium text-[rgb(var(--text-tertiary))]', phone ? 'text-[0.625rem] leading-3.5' : 'text-[0.6875rem] leading-3.5')}>
          {lang.startsWith('ne') ? weekdayName(d.weekday, lang, 'narrow') : weekdayName(d.weekday, lang).charAt(0)}
        </span>
      ))}
      {days.map((d, i) => (
        <span
          key={`d${d.date}`}
          aria-hidden="true"
          data-day={d.date}
          data-now={i === 0 ? '' : undefined}
          data-off={d.off ? '' : undefined}
          data-pin={pins.has(d.date) ? '' : undefined}
          className={cn(
            'justify-self-center rounded-full text-center tabular-nums',
            phone ? 'h-6 w-6 text-[0.8125rem] leading-6' : 'h-8 w-8 text-[0.9375rem] leading-8',
            i === 0
              ? 'bg-[rgb(var(--text-primary))] font-semibold text-[rgb(var(--background-secondary))]'
              : d.off
                ? 'font-normal text-[rgb(var(--text-tertiary))]'
                : 'font-semibold text-[rgb(var(--text-primary))]',
            i !== 0 && pins.has(d.date) && 'shadow-[inset_0_0_0_1.5px_rgb(var(--state-warning-fg))]',
          )}
        >
          {localDigits(String(schoolDayNumber(d.date)), lang)}
        </span>
      ))}
      {shown.map((b) => (
        <span
          key={`${b.kind}${b.from}`}
          aria-hidden="true"
          data-band={b.kind}
          title={b.label}
          className={cn(
            'row-start-3 flex h-5.5 items-center whitespace-nowrap rounded-md px-2 text-xs font-semibold leading-none',
            b.kind === 'closed' && b.from === b.to ? 'w-max justify-self-center' : 'overflow-hidden',
            b.kind === 'exam' ? 'bg-[rgb(var(--text-primary))] text-[rgb(var(--background-secondary))]' : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
          )}
          style={{ gridColumn: `${b.from + 1} / ${b.to + 2}` }}
        >
          {b.label}
        </span>
      ))}
    </div>
  )
}

function BlockerRow({ b, today, phone, action }: { b: Blocker; today: string; phone: boolean; action?: () => void }) {
  const { t, i18n, formatNumber } = useAcademicsI18n()
  const lang = i18n.language
  const num = (n: number) => localDigits(formatNumber(n), lang)
  const digits = (s: string) => localDigits(s, lang)
  const grades = gradesText(b.exam.gradeLevels, t, digits, lang)
  const when = b.date === today ? t(k('road.today')) : weekdayName(new Date(`${b.date}T00:00:00Z`).getUTCDay(), lang)
  const copy: { title: string; sub: string; go: string; icon: LucideIcon } =
    b.kind === 'marks'
      ? {
          title: t(k('blocker.marks'), { count: b.left, n: num(b.left), exam: b.exam.examName }),
          sub: [t(k('blocker.marksSub'), { marked: num(b.marked), total: num(b.total) }), grades].filter(Boolean).join(' · '),
          go: t(k('blocker.marksGo'), { count: b.left, n: num(b.left) }),
          icon: PenLine,
        }
      : {
          title: t(k('blocker.noPapers'), { exam: examInSentence(b.exam.examName, lang) }),
          sub: [t(k('blocker.noPapersSub')), grades].filter(Boolean).join(' · '),
          go: t(k('blocker.noPapersGo')),
          icon: FilePlus,
        }
  const Icon = copy.icon
  return (
    <li data-blocker={b.kind} className={cn('flex items-start gap-3 border-t-[0.5px] border-[rgb(var(--separator))] py-3.5 first:border-t-0', phone ? 'flex-wrap gap-y-2.5' : 'px-4')}>
      <span className="flex w-14 flex-none flex-col leading-tight">
        <b className="text-[1.0625rem] font-bold leading-5 tabular-nums text-[rgb(var(--text-primary))]">{localDigits(String(schoolDayNumber(b.date)), lang)}</b>
        <span className="text-xs text-[rgb(var(--text-secondary))]">{when}</span>
      </span>
      <span className={cn('min-w-0 flex-1', phone && 'basis-[calc(100%-5rem)]')}>
        <span className="block text-[0.9375rem] font-semibold leading-5 text-[rgb(var(--text-primary))]">{copy.title}</span>
        <span className="mt-0.5 block text-[0.8125rem] leading-4.5 text-[rgb(var(--text-secondary))]">{copy.sub}</span>
      </span>
      {action && (
        <Button variant="secondary" className={cn('h-9 flex-none gap-2 rounded-full pe-3.5 ps-3 text-sm font-medium shadow-none', phone && 'ms-17')} onClick={action}>
          <Icon aria-hidden="true" className="h-5 w-5" />
          {copy.go}
        </Button>
      )}
    </li>
  )
}

export function RoadCard({ exam, today, days, bands, blockers, phone, actionOf }: RoadCardProps) {
  const { t, i18n, formatNumber } = useAcademicsI18n()
  const lang = i18n.language
  const num = (n: number) => localDigits(formatNumber(n), lang)
  const name = examInSentence(exam.examName, lang)
  const until = daysBetween(today, exam.startDate ?? today)
  const head = until <= 0 ? t(k('road.startsToday'), { exam: name }) : t(k('road.daysTo'), { count: until, n: num(until), exam: name })
  const second = blockers.length === 0 ? t(k('road.clear')) : t(k('road.inWay'), { count: blockers.length, n: num(blockers.length) })
  const date = (d: string) => formatSchoolDate(d, 'monthDay', { language: lang })
  const examBand = bands.find((b) => b.kind === 'exam')
  const label = [
    t(k('road.strip'), { from: date(days[0]!.date), to: date(days[days.length - 1]!.date), today: date(today) }),
    examBand ? t(k('road.stripExam'), { start: date(exam.startDate ?? today), end: date(exam.endDate ?? exam.startDate ?? today) }) : '',
    ...bands.filter((b) => b.kind === 'closed').map((b) => t(k('road.stripClosed'), { days: date(days[b.from]!.date), name: b.label })),
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <section aria-label={t(k('road.label'), { exam: name })} data-road-card="" className={cn('rounded-2xl bg-[rgb(var(--background-secondary))] shadow-raised', phone ? 'px-4 py-4.5' : 'p-6')}>
      <h2 className={cn('ef-ltitle m-0 mb-1.5', phone ? 'text-2xl leading-7.5 tracking-[-0.02em]' : 'text-[1.875rem] leading-9 tracking-[-0.01em]')}>
        {head}
        <br />
        <span className="text-[rgb(var(--text-secondary))]">{second}</span>
      </h2>
      <div className="my-5.5">
        <Strip days={days} bands={bands} blockers={blockers} phone={phone} label={label} />
      </div>
      {blockers.length > 0 && (
        <ul aria-label={t(k('road.blockers'))} className="m-0 list-none p-0">
          {blockers.map((b) => (
            <BlockerRow key={b.id} b={b} today={today} phone={phone} action={actionOf(b)} />
          ))}
        </ul>
      )}
    </section>
  )
}
