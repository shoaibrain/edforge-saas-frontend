/**
 * The record's Overview: how the student is doing this term (the Term strip
 * beside each subject's mark against the class), then what is coming up,
 * their class and the school's history of the record.
 */
import { useMemo } from 'react'
import { Award, CircleAlert, History, Presentation, Wallet } from 'lucide-react'
import type { ExamResponseDto, ResultCardResponseDto, StudentProfileResponseDto } from '@aibrains/shared-types'
import { AgainstTheClass, ListRow, TermStrip, Skeleton, cn, type AgainstTheClassRow } from '@edforge/ui'
import { useSchoolDate } from '@edforge/date-utils'
import { appLinkClick } from '@edforge/config/school-context-channel'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { useCurrency } from '@edforge/types/use-currency'
import { useSchoolSettings } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../../lib/i18n'
import { absencesByMonth, monthLabel } from '../../../lib/school/student-term'
import type { RecordSees } from '../../../lib/school/studentRecord'
import type { StudentSchoolAssociation } from '../../../services/academics.service'
import { gradeName } from '../../school/curriculum/labels'
import { Banner, RecordCard, RecordGroup, SECTION_TITLE } from './RecordParts'
import type { RecordClass } from './useRecordClass'
import { useFeesDue } from './useFeesDue'
import type { StudentTerm } from './useStudentTerm'

type CourseScore = ResultCardResponseDto['courseScores'][number] & { classAverage?: number | null; notGraded?: boolean }

export type ReviewReason = 'no_classroom' | 'no_phone'

export interface OverviewPaneProps {
  student: StudentProfileResponseDto
  sees: RecordSees
  term: StudentTerm
  klass: RecordClass
  card: ResultCardResponseDto | null | undefined
  examName: (examId: string) => string
  upcoming: readonly ExamResponseDto[]
  history: readonly StudentSchoolAssociation[]
  published: readonly ResultCardResponseDto[]
  review: readonly ReviewReason[]
  reviewAction?: { label: string; onPress: () => void }
  canBill: boolean
  yearStart?: string
  classHref: string | null
  onOpenClass?: () => void
}


export function OverviewPane(p: OverviewPaneProps) {
  const { t } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`studentRecord.${key}`, o)
  const { format, today } = useSchoolDate()

  return (
    <>
      {p.review.length > 0 && (
        <Banner
          tone="warn"
          icon={<CircleAlert className="h-4 w-4" />}
          action={
            p.reviewAction && (
              <button type="button" onClick={p.reviewAction.onPress} className="min-h-7 flex-none rounded-lg px-2 text-sm font-semibold text-inherit hover:bg-background-primary/40">
                {p.reviewAction.label}
              </button>
            )
          }
        >
          <b className="font-semibold">{k('review.title')}</b>
          {p.review.map((r) => (
            <span key={r} className="block">
              {k(`review.${r}`)}
            </span>
          ))}
        </Banner>
      )}
      <ThisTerm {...p} />
      <div className="grid grid-cols-1 items-start gap-x-6 md:grid-cols-2">
        <div>
          {p.upcoming.length > 0 && (
            <RecordGroup title={k('comingUp.title')}>
              {p.upcoming.map((e) => (
                <ListRow
                  key={e.examId}
                  icon={Award}
                  title={e.examName}
                  subtitle={k('comingUp.starts', { date: format(e.startDate, 'weekday') })}
                />
              ))}
            </RecordGroup>
          )}
          <RecordGroup title={k('classes.title')}>
            <ListRow
              icon={Presentation}
              title={p.klass.sectionId ? p.klass.name : k('classes.none')}
              subtitle={[p.klass.teacher && p.sees.classTeacher ? k('classTeacher', { name: p.klass.teacher }) : '', p.klass.room ? k('classes.room', { room: p.klass.room }) : ''].filter(Boolean).join(' · ') || undefined}
              href={p.classHref ?? undefined}
              onPress={p.classHref ? p.onOpenClass : undefined}
            />
          </RecordGroup>
          {p.canBill && <Fees studentId={p.student.studentId} today={today} />}
        </div>
        {p.sees.history && <Changed history={p.history} published={p.published} examName={p.examName} yearStart={p.yearStart} />}
      </div>
    </>
  )
}

export function ThisTerm({ term, card, sees, examName }: Pick<OverviewPaneProps, 'term' | 'card' | 'sees' | 'examName'>) {
  const { t, formatNumber, i18n } = useAcademicsI18n()
  const { calendar } = useSchoolDate()
  const k = (key: string, o?: Record<string, unknown>) => t(`studentRecord.${key}`, o)
  const lang = i18n.language
  const showMarks = sees.marks && !!card
  if (!term.canView && !showMarks) return null

  const strip = term.canView ? (
    <RecordCard>
      {term.loading ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <TermStrip
          months={term.strip.map((s) => ({ key: s.month.key, label: monthLabel(s.month, calendar, lang), days: s.days }))}
          figure={term.counts.rate != null ? k('term.figure', { pct: formatNumber(term.counts.rate) }) : undefined}
          caption={term.counts.rate != null ? k('term.caption') : undefined}
          label={
            term.counts.rate != null
              ? k('term.aria', { pct: formatNumber(term.counts.rate), days: formatNumber(term.counts.marked), absent: formatNumber(term.counts.absent), late: formatNumber(term.counts.late) })
              : k('term.ariaNone')
          }
          keyLabels={{ present: k('term.key.present'), absent: k('term.key.absent'), late: k('term.key.late'), holiday: k('term.key.holiday') }}
          note={<TermNote term={term} calendar={calendar} lang={lang} />}
        />
      )}
    </RecordCard>
  ) : null

  return (
    <section aria-labelledby="record-this-term" className="mb-7">
      <h2 id="record-this-term" className={SECTION_TITLE}>
        {k('term.title')}
      </h2>
      <div className={cn('grid grid-cols-1 gap-4', strip && showMarks && 'xl:grid-cols-[1.15fr_1fr]')}>
        {strip}
        {showMarks && card && (
          <RecordCard>
            <Marks card={card} examName={examName(card.examId)} />
          </RecordCard>
        )}
      </div>
    </section>
  )
}

function TermNote({ term, calendar, lang }: { term: StudentTerm; calendar: string; lang: string }) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`studentRecord.${key}`, o)
  if (term.counts.marked === 0) return <>{k('term.none')}</>
  if (term.absences.length === 0) return <>{k('term.clear')}</>
  const months = absencesByMonth(term.absences, term.months)
  const n = term.absences.length
  const lead =
    months.length === 1
      ? k('term.absentOne', { count: n, n: formatNumber(n), month: monthLabel(months[0].month, calendar, lang) })
      : k('term.absentMany', { n: formatNumber(n), months: months.map((m) => k('term.inMonth', { n: formatNumber(m.count), month: monthLabel(m.month, calendar, lang) })).join(', ') })
  const silent = term.absences.filter((a) => !a.note).length
  return <>{silent ? `${lead} ${k('term.noReason', { count: silent, n: formatNumber(silent) })}` : lead}</>
}

function marksRows(card: ResultCardResponseDto, t: (key: string, o?: Record<string, unknown>) => string, formatNumber: (n: number) => string): AgainstTheClassRow[] {
  return (card.courseScores as CourseScore[])
    .filter((c) => !c.notGraded)
    .map((c) => {
      const subject = c.courseName ?? c.courseId
      const avg = c.classAverage ?? null
      return {
        key: c.examCourseId,
        label: subject,
        value: c.rawScore,
        max: c.maxMarks,
        average: avg,
        display: formatNumber(c.rawScore),
        ariaLabel:
          avg != null
            ? t('studentRecord.marks.aria', { subject, value: formatNumber(c.rawScore), max: formatNumber(c.maxMarks), avg: formatNumber(Math.round(avg)) })
            : t('studentRecord.marks.ariaNoAverage', { subject, value: formatNumber(c.rawScore), max: formatNumber(c.maxMarks) }),
      }
    })
}

function Marks({ card, examName }: { card: ResultCardResponseDto; examName: string }) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`studentRecord.${key}`, o)
  const rows = useMemo(() => marksRows(card, t, formatNumber), [card, t, formatNumber])
  const maxes = new Set(rows.map((r) => r.max))
  const caption = maxes.size === 1 ? k('marks.caption', { exam: examName, max: formatNumber([...maxes][0]) }) : examName
  const withAvg = rows.filter((r) => r.average != null)
  let note: string | undefined
  if (withAvg.length) {
    const above = (r: AgainstTheClassRow) => (r.value - (r.average as number)) / r.max
    const lead = [...withAvg].sort((a, b) => above(b) - above(a))[0]
    const below = withAvg.filter((r) => r.value < (r.average as number))
    const diff = Math.round(above(lead) * 100)
    const parts = [
      diff > 0 ? k('marks.strongest', { subject: lead.label, diff: formatNumber(diff) }) : '',
      below.length === 0 ? k('marks.noneBelow') : k('marks.below', { count: below.length, n: formatNumber(below.length), subject: below[0].label }),
    ]
    note = parts.filter(Boolean).join(' ')
  }
  return <AgainstTheClass rows={rows} caption={caption} averageLabel={k('marks.average')} note={note} />
}

function Fees({ studentId, today }: { studentId: string; today: string }) {
  const settings = useSchoolSettings()
  return settings ? <FeesRow studentId={studentId} today={today} settings={settings} /> : null
}

function FeesRow({ studentId, today, settings }: { studentId: string; today: string; settings: ResolvedSettings }) {
  const { t, formatNumber, i18n } = useAcademicsI18n()
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const fees = useFeesDue(studentId, today)
  const s = (key: string, o?: Record<string, unknown>) => t(`studentsModule.phone.student.${key}`, o)
  if (fees.loading) return null
  const href = `/finance/accounts/${studentId}`
  const sub =
    fees.owed > 0 ? [s('owed', { amount: formatWhole(fees.owed) }), fees.late ? s('late', { count: fees.late.days, value: formatNumber(fees.late.days) }) : ''].filter(Boolean).join(' · ') : s(fees.hasAccount ? 'nothingOwed' : 'noAccount')
  return (
    <RecordGroup title={t('studentRecord.also.title')}>
      <li className="flex items-center">
        <a href={href} onClick={appLinkClick(href)} className="flex min-h-15 w-full items-center gap-3 px-4 py-2 text-text-primary no-underline">
          <span aria-hidden="true" className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-area-finance-soft text-area-finance-ink">
            <Wallet className="h-4.5 w-4.5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base leading-snug">{t('studentRecord.also.fees')}</span>
            <span className={cn('block truncate text-sm', fees.owed > 0 ? 'text-state-warning-fg' : 'text-text-secondary')}>{sub}</span>
          </span>
        </a>
      </li>
    </RecordGroup>
  )
}

const EXIT: Record<string, string> = { graduated: 'graduated', transferredtootherschool: 'transferred', transferred: 'transferred', droppedout: 'droppedOut', other: 'other', 'no show': 'noShow', 'end of school year': 'yearEnd' }
const code = (v: string) => v.slice(v.lastIndexOf('#') + 1).trim()

function Changed({ history, published, examName, yearStart }: { history: readonly StudentSchoolAssociation[]; published: readonly ResultCardResponseDto[]; examName: (id: string) => string; yearStart?: string }) {
  const { t } = useAcademicsI18n()
  const { format } = useSchoolDate()
  const k = (key: string, o?: Record<string, unknown>) => t(`studentRecord.${key}`, o)
  const when = (d: string) => format(d, yearStart && d.slice(0, 10) >= yearStart.slice(0, 10) ? 'monthDay' : 'medium')
  const items = [
    ...published.filter((c) => c.publishedAt).map((c) => ({ id: `card-${c.cardId}`, date: c.publishedAt as string, text: k('changed.published', { exam: examName(c.examId) }) })),
    ...history.flatMap((a, i) => {
      const grade = a.entryGradeLevelDescriptor ? gradeName(code(a.entryGradeLevelDescriptor), t) : ''
      const first = i === history.length - 1
      const out = [{ id: `in-${a.studentSchoolAssociationId}`, date: a.entryDate, text: grade ? k(first ? 'changed.admitted' : 'changed.joined', { grade }) : '' }]
      if (a.exitWithdrawDate && i === 0) {
        const key = EXIT[code(a.exitWithdrawTypeDescriptor ?? 'other').toLowerCase()] ?? 'other'
        out.push({ id: `out-${a.studentSchoolAssociationId}`, date: a.exitWithdrawDate, text: k('changed.left', { reason: t(`school.students.history.exit.${key}`) }) })
      }
      return out.filter((x) => x.text)
    }),
  ].sort((a, b) => b.date.localeCompare(a.date))
  if (items.length === 0) return null
  return (
    <RecordGroup title={k('changed.title')}>
      {items.slice(0, 6).map((x) => (
        <ListRow key={x.id} icon={History} title={x.text} subtitle={when(x.date)} />
      ))}
    </RecordGroup>
  )
}
