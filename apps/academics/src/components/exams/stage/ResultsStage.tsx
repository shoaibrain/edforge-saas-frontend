/**
 * An exam whose scoring has ended (design `academics-exams-results`): each
 * class's report cards as a stack, what each student got as the server graded
 * it, and publishing to families.
 *
 * A publish the server held, and students left out of one, are named from the
 * marks the server puts on their cards.
 *
 * Not built, each waiting on the server: holding one card back, publishing at
 * a set time and taking it back.
 */
import { useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { CircleAlert, Printer } from 'lucide-react'
import { useNavigate } from '@tanstack/react-router'
import type { ResultCardResponseDto } from '@aibrains/shared-types'
import { useFramePage } from '@edforge/config/dock-place'
import { formatSchoolDate, formatSchoolTime, useSchoolSettings } from '@edforge/date-utils'
import { Avatar, Button, EmptyState, ErrorState, InlineAlert, JobChip, NoAccess, OfflineBanner, PageHead, Preview, Sets, SkeletonRows, Spread, Tile, useIsPhone, useMediaQuery, useOnlineStatus } from '@edforge/ui'
import type { ExamStageRead } from '../../../hooks/useExamStage'
import { useCardClasses } from '../../../hooks/useCardClasses'
import { useAllResultCards } from '../../../hooks/useResultCards'
import { usePublishExam, publishRefusal } from '../../../hooks/usePublishExam'
import { useSchoolProfile } from '../../../hooks/useSchool'
import { cardPage } from '../../../lib/exams/card-page'
import { byPosition, cardLines } from '../../../lib/exams/cards'
import { termOf } from '../../../lib/exams/list-view'
import { useAcademicsI18n } from '../../../lib/i18n'
import { ResultCardQuickLook } from '../detail/ResultCardsTab'
import { openReportCardPrint, reportCardPrintOptions } from '../ReportCardPrint'
import { useReportCardLetterhead } from '../../../hooks/useReportCardLetterhead'
import { ExamDock, SECTION_HEADING, Stages, Title, useExamTrail } from './ExamHead'
import { PublishResults, type PublishAsk } from './PublishResults'

const TOUCH = '(hover: none) and (pointer: coarse)'

/** A draft card carries why its last publish failed, or when it was left out. */
type Marked = ResultCardResponseDto & { publishError?: { code: string; courseName?: string; at: string }; leftOutAt?: string }

export function ResultsStage({ read, examId }: { read: ExamStageRead; examId: string }) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examResults.${key}`, o)
  const navigate = useNavigate()
  const phone = useIsPhone()
  const wide = useMediaQuery('(min-width: 1200px)')
  // Phones and tablets in the hand carry Back in the dock (N-8).
  const docked = [useIsPhone(), useMediaQuery(TOUCH)].some(Boolean)
  const desktop = wide && !docked
  const online = useOnlineStatus()
  const timeZone = useSchoolSettings()?.timezone
  useFramePage()

  const { exam, ctx } = read
  const ready = !!exam && exam.resultGenerationStatus === 'generated'
  const cards = useAllResultCards(examId, ctx.schoolId, ready && ctx.perms.viewCards)
  const classes = useCardClasses(ctx.schoolId, exam?.academicYearId, ready && ctx.perms.viewCards)
  const profile = useSchoolProfile(ctx.schoolId, ready && ctx.perms.viewCards)
  const school = profile.data?.name ?? ''
  const letterhead = useReportCardLetterhead(ctx.schoolId, ready && ctx.perms.viewCards)
  const [chosen, setChosen] = useState<string | null>(null)
  const [shown, setShown] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  /** The class whose stack is laid out, or `all`. */
  const [laid, setLaid] = useState<string | null>(null)
  const from = useRef<HTMLElement | null>(null)
  const publishing = usePublishExam(exam)
  const [ask, setAsk] = useState<PublishAsk>(null)

  const all = cards.data?.partial ?? []
  const published = exam?.status === 'published'
  const gradeName = (g: string) => (g ? ctx.gradeLabel(g) : k('noGrade'))
  // A stack for each class, in grade order. A student on no homeroom list stands under their grade.
  const stacks = new Map<string, { id: string; name: string; grade: string; cards: ResultCardResponseDto[] }>()
  for (const c of [...all].sort(byPosition)) {
    const grade = c.studentIdentity?.gradeLevel ?? ''
    const cls = classes.byStudent.get(c.studentId)
    const id = cls?.sectionId ?? `grade-${grade}`
    // Under its grade's heading a class is "6 A", not "Grade 6 A" again.
    const label = gradeName(grade)
    const named = cls?.name && grade && label.endsWith(grade) && cls.name.startsWith(`${label} `) ? cls.name.slice(label.length - grade.length) : cls?.name
    const stack = stacks.get(id) ?? { id, name: named || label, grade, cards: [] }
    stack.cards.push(c)
    stacks.set(id, stack)
  }
  const inOrder = [...stacks.values()].sort((a, b) => ctx.gradeOrder.indexOf(a.grade) - ctx.gradeOrder.indexOf(b.grade) || a.name.localeCompare(b.name, undefined, { numeric: true }))
  const drafts = (cards.data?.complete ? all.filter((c) => c.status === 'draft') : []) as Marked[]
  // The answer to the run just made, else the mark the server left on the card.
  const failureOf = (c: Marked) => {
    if (c.status !== 'draft') return undefined
    if (publishing.held) return publishing.held.find((f) => f.cardId === c.cardId)
    const error = c.publishError
    return error && !(c.leftOutAt && c.leftOutAt > error.at) ? { courseName: error.courseName } : undefined
  }
  const failures = drafts.filter(failureOf)
  const leftOut = !failures.length && all.some((c) => c.status === 'published') ? drafts.filter((c) => c.leftOutAt) : []
  const stopped = failures.length > 0
  const rest = leftOut.length > 0
  // Until a class is chosen, the first with a failed or left-out student stands open.
  const owed = [...failures, ...leftOut]
  const stack = inOrder.find((x) => x.id === chosen) ?? inOrder.find((x) => x.cards.some((c) => owed.includes(c as Marked))) ?? inOrder[0]
  const rows = stack?.cards ?? []
  const subjects = [...new Set(rows.flatMap((c) => c.courseScores.map((s) => s.courseName ?? s.courseId)))]
  const top = rows.find((c) => c.cardId === shown) ?? rows[0]
  /** The class's whole name, "Grade 10 A", where the stacks say "10 A" under their grade. */
  const classTitle = (rows[0] && classes.byStudent.get(rows[0].studentId)?.name) || stack?.name
  const open = all.find((c) => c.cardId === openId)

  // "Fall term results" for a term's own exams; any other exam keeps its name.
  const term = exam ? termOf(exam, ctx.terms) : undefined
  const title = !exam ? k('results') : k('title', { name: exam.examType === 'terminal' && term ? term.name : exam.examName })
  const whole = cards.data?.complete ?? false
  // What families have is counted on the cards: an exam can read as published while cards are not.
  const sentIn = (set: ResultCardResponseDto[]) => set.filter((c) => c.status === 'published').length
  const sentOf = (set: ResultCardResponseDto[]) => k('sentOf', { sent: formatNumber(sentIn(set)), total: formatNumber(set.length) })
  const sentAll = sentIn(all) === all.length
  const inSet = (set: ResultCardResponseDto[], of: ResultCardResponseDto[]) => set.filter((c) => of.some((x) => x.cardId === c.cardId)).length
  const classOf = (c: ResultCardResponseDto) => classes.byStudent.get(c.studentId)?.name ?? gradeName(c.studentIdentity?.gradeLevel ?? '')
  const shortClass = (c: ResultCardResponseDto) => inOrder.find((x) => x.cards.includes(c))?.name ?? classOf(c)
  const day = (at: string) => formatSchoolDate(at, 'monthDayLong', { calendar: ctx.calendar, language: ctx.lang })
  const why = (c: Marked) => {
    const course = failureOf(c)?.courseName
    return stopped ? (course ? k('scoreChanged', { course }) : k('didntSave')) : k('leftOutOn', { date: day(c.leftOutAt!) })
  }
  const people = (staying: Marked[], ids: string[], going: number) => ({
    ids,
    count: going,
    names: staying.map((c) => k('nameIn', { name: c.studentIdentity?.legalName, cls: shortClass(c) })),
  })
  const excluded = [...new Set([...publishing.excluded, ...failures.map((c) => c.studentId)])]
  const without = people(drafts.filter((c) => excluded.includes(c.studentId)), excluded, drafts.filter((c) => !excluded.includes(c.studentId)).length)
  const attempted = drafts.filter((c) => !publishing.excluded.includes(c.studentId)).length
  const levels = [...(exam?.gradeLevels ?? [])].sort((a, b) => ctx.gradeOrder.indexOf(a) - ctx.gradeOrder.indexOf(b))
  const grades = levels.length > 1 ? k('gradesRange', { from: levels[0], to: levels[levels.length - 1] }) : gradeName(levels[0] ?? '')
  const stackLine = (set: ResultCardResponseDto[]) => {
    const failing = inSet(set, failures)
    if (failing) return k('readyOf', { ready: formatNumber(set.length - failing), total: formatNumber(set.length) })
    const sent = sentIn(set)
    if (sent === set.length) return k('sent', { value: formatNumber(sent) })
    return sent || published ? sentOf(set) : k('ready', { value: formatNumber(set.length) })
  }
  /** "17 students · all 85 scores in", counted from what the server graded. */
  const scoresLine = (set: ResultCardResponseDto[]) => {
    const total = set.length * subjects.length
    const in_ = set.reduce((n, c) => n + c.courseScores.length, 0)
    const students = k('students', { count: set.length, value: formatNumber(set.length) })
    return `${students} · ${in_ >= total ? k('allScores', { count: total, value: formatNumber(total) }) : k('someScores', { in: formatNumber(in_), total: formatNumber(total) })}`
  }
  const counted = k('cards', { count: all.length, value: formatNumber(all.length) })
  const withFamilies = rest ? k('withFamiliesOf', { count: all.length, sent: formatNumber(sentIn(all)), total: formatNumber(all.length) }) : sentOf(all)
  const publishedOn = exam?.publishedAt ? k('publishedOn', { date: formatSchoolDate(exam.publishedAt, 'monthDay', { calendar: ctx.calendar, language: ctx.lang }) }) : ''
  const sub = !exam ? '' : !whole ? publishedOn : published
    ? [publishedOn, sentAll ? k('withFamilies', { count: all.length, value: formatNumber(all.length) }) : withFamilies].filter(Boolean).join(' · ')
    : counted
  useExamTrail(examId, exam?.examName, k('results'))
  const toList = () => void navigate({ to: '/exams' })
  const print = (set: ResultCardResponseDto[]) =>
    exam && openReportCardPrint(set, exam, school || undefined, reportCardPrintOptions(t, exam, { printedOn: formatSchoolDate(ctx.today, 'monthDay', { calendar: ctx.calendar, language: ctx.lang }), lang: ctx.lang, letterhead }))
  const named = !!exam && ctx.perms.publishCards && (stopped || rest)
  // A published exam is published again only for the students it still owes a report card.
  const publish = exam && whole && all.length && ctx.perms.publishCards && online && !publishRefusal(exam) && (exam.status !== 'published' || stopped || rest) ? (
    <PublishResults
      exam={exam}
      publish={publishing}
      ask={ask}
      setAsk={setAsk}
      count={all.length}
      grades={grades}
      stopped={stopped}
      without={without}
      rest={rest ? people(leftOut, [], leftOut.length) : null}
    />
  ) : null
  const head = docked ? (
    <>
      {/* A tablet prints from the bottom bar; a phone doesn't print. */}
      <ExamDock back={{ label: k('back'), href: '/academics/exams', onPress: toList }} jobs={!phone && all.length ? { [k('print')]: { onPress: () => print(inOrder.flatMap((x) => x.cards)), icon: Printer, style: 'quiet' } } : undefined} />
      <Title title={title} sub={sub} />
    </>
  ) : (
    <PageHead
      title={title}
      sub={sub}
      actions={
        <div className="flex items-center gap-2">
          {all.length ? <Button variant="plain" onClick={() => print(inOrder.flatMap((x) => x.cards))}><Printer aria-hidden="true" />{k('print')}</Button> : null}
          {publish}
        </div>
      }
    />
  )

  if (read.denied || !ctx.perms.viewCards)
    return (
      <>
        {head}
        <NoAccess title={k('denyTitle')} who={k('denyWho')} back={{ label: k('denyBack'), href: '/home' }} />
      </>
    )
  const failed = read.error || cards.isError || classes.failed || (profile.isError && !profile.data)
  if (failed || read.loading || !exam || (ready && (cards.isLoading || classes.loading)))
    return (
      <>
        {head}
        {failed ? (
          <ErrorState title={k('errorTitle')} description={k('errorBody')} size="card" onRetry={() => { read.reload(); void cards.refetch(); classes.reload(); void profile.refetch() }} />
        ) : (
          <div role="status" aria-label={k('loading')}><SkeletonRows rows={8} className="rounded-xl bg-background-secondary" /></div>
        )}
      </>
    )

  const face = (c: ResultCardResponseDto) => ({ is: 'ready' as const, pages: [{ small: cardPage(c, { school, heading: `${k('reportCard')} · ${exam!.examName}`, signs: [t('examModule.resultCards.print.classTeacher'), t('examModule.resultCards.print.principal')] }) }] })
  return (
    <>
      {head}
      {online ? null : (
        // The page's own offline line, so the shell draws none.
        <div data-page-offline="" className="contents">
          <OfflineBanner offline message={k('offline', { time: formatSchoolTime(new Date(read.readAt).toISOString(), { timeZone }) })} className="mb-4 [&>svg]:size-[18px]" />
        </div>
      )}
      {/* The stages behind are the exam's own subjects and scores. */}
      <Stages at="results" words={k} onSchedule={() => void navigate({ to: '/exams/$examId', params: { examId }, search: { tab: 'subjects' } })} onScoring={() => void navigate({ to: '/exams/$examId', params: { examId }, search: { tab: 'marks' } })} />
      {docked && publish ? <div className="mb-5">{publish}</div> : null}
      {exam.examType === 'final' && !published ? <p className="mx-1 mb-4 text-phone-footnote text-text-secondary">{t('examModule.hero.finalWaits')}</p> : null}
      {named ? (
        <div className="mb-7">
          {stopped ? (
            <InlineAlert variant="warning" role="alert" className="mb-4" icon={<CircleAlert aria-hidden="true" className="size-4" />}>
              {k('held', { count: failures.length, failed: formatNumber(failures.length), total: formatNumber(attempted) })}
            </InlineAlert>
          ) : null}
          <h2 className={`mx-1 mb-2 mt-0 ${SECTION_HEADING}`}>{stopped ? k('couldNot') : k('notWithFamilies')}</h2>
          <div role="region" aria-label={stopped ? k('couldNot') : k('notWithFamilies')} className="overflow-hidden rounded-xl bg-background-secondary">
            {(stopped ? failures : leftOut).map((c) => (
              <PersonRow key={c.cardId} name={c.studentIdentity?.legalName ?? ''} line={`${shortClass(c)} · ${why(c)}`} onOpen={() => setOpenId(c.cardId)}>
                {stopped && failureOf(c)?.courseName ? <JobChip icon={null} onSelect={() => setOpenId(c.cardId)}>{k('checkScore')}</JobChip> : null}
              </PersonRow>
            ))}
          </div>
          {stopped && publish && without.count > 0 ? (
            <Button variant="gray" className="mt-3" disabled={publishing.running} onClick={() => setAsk('without')}>{k('publishWithout')}</Button>
          ) : null}
        </div>
      ) : null}
      {!ready ? (
        <EmptyState title={exam.resultGenerationStatus === 'failed' ? k('failedTitle') : k('buildingTitle')} description={exam.resultGenerationStatus === 'failed' ? k('failedBody') : k('buildingBody')} />
      ) : !all.length ? (
        <EmptyState title={k('emptyTitle')} description={k('emptyBody')} />
      ) : (
        <>
          {whole ? null : <p role="alert" className="mx-1 mb-4 text-phone-footnote text-state-warning-fg">{k('partial', { count: all.length, value: formatNumber(all.length) })}</p>}
          <div className="mb-1 flex items-center justify-between gap-3">
            <h2 className="m-0 text-phone-body leading-6 font-semibold tracking-normal">{k('reportCards')}</h2>
            <Button variant="plain" onClick={(e) => { from.current = e.currentTarget; setLaid('all') }}>{k('openAll', { value: formatNumber(all.length) })}</Button>
          </div>
          {published ? <p className="mb-3 mt-0 text-phone-footnote text-text-secondary">{k('corrected')}</p> : null}
          <div role="group" aria-label={k('byClass')} className="mb-8">
            <Sets
              sets={[...new Set(inOrder.map((x) => x.grade))].map((g) => ({
                id: g,
                name: gradeName(g),
                items: inOrder.filter((x) => x.grade === g).map((x) => (
                  <Tile
                    key={x.id}
                    kind="issued"
                    face={face(x.cards[0]!)}
                    size={{ h: phone ? 104 : 108 }}
                    min={phone ? 96 : 88}
                    count={x.cards.length}
                    status={inSet(x.cards, failures) ? { text: k('failedCount', { value: formatNumber(inSet(x.cards, failures)) }), tone: 'warning' } : inSet(x.cards, leftOut) ? { text: k('leftOutCount', { value: formatNumber(inSet(x.cards, leftOut)) }), tone: 'warning' } : undefined}
                    name={x.name}
                    line={stackLine(x.cards)}
                    current={x === stack}
                    onOpen={() => { setChosen(x.id); setShown(null) }}
                  />
                )),
              }))}
            />
          </div>
          {stack ? (
            <section aria-label={stack.name} className={desktop ? 'grid grid-cols-[minmax(0,1fr)_356px] items-start gap-8' : undefined}>
              <div className="min-w-0">
                <div className="mx-1 mb-2 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="m-0 text-phone-body leading-6 font-semibold tracking-normal">{classTitle}</h2>
                    <p className="m-0 text-phone-footnote leading-4.5 text-text-secondary">{scoresLine(rows)}</p>
                  </div>
                  <Button variant="plain" onClick={(e) => { from.current = e.currentTarget; setLaid(stack.id) }}>{k('openAll', { value: formatNumber(rows.length) })}</Button>
                </div>
                <Ledger rows={rows} subjects={subjects} label={stack.name} words={k} phone={phone} current={desktop ? top : undefined} note={(c) => (failures.includes(c as Marked) || leftOut.includes(c as Marked) ? why(c as Marked) : undefined)} onOpen={(c) => (desktop ? setShown(c.cardId) : setOpenId(c.cardId))} />
              </div>
              {desktop && top ? (
                <div className="sticky top-18">
                  <h2 className="m-0 text-phone-body leading-6 font-semibold tracking-normal">{k('preview')}</h2>
                  <button type="button" className="mt-7" aria-label={k('openFirst', { cls: classTitle, name: top.studentIdentity?.legalName })} onClick={(e) => { from.current = e.currentTarget; setLaid(stack.id) }}>
                    <Preview kind="issued" face={face(top)} size={{ w: 340 }} count={rows.length} />
                  </button>
                </div>
              ) : null}
            </section>
          ) : null}
        </>
      )}
      {laid ? (
        <Spread
          title={laid === 'all' ? title : stack?.name ?? title}
          meta={k('cards', { count: laid === 'all' ? all.length : rows.length, value: formatNumber(laid === 'all' ? all.length : rows.length) })}
          find={k('find')}
          actions={
            phone ? undefined : (
              <>
                {/* The ledger's download, search, filters and totals stay on the exam's own page. */}
                <Button variant="plain" onClick={() => void navigate({ to: '/exams/$examId', params: { examId }, search: { tab: 'cards' } })}>{k('ledger')}</Button>
                <Button variant="plain" onClick={() => print(inOrder.filter((x) => laid === 'all' || x.id === laid).flatMap((x) => x.cards))}><Printer aria-hidden="true" />{k('printSet')}</Button>
              </>
            )
          }
          groups={inOrder
            .filter((x) => laid === 'all' || x.id === laid)
            .map((x) => ({
              name: laid === 'all' ? x.name : undefined,
              items: x.cards.map((c) => ({ id: c.cardId, kind: 'issued', face: face(c), name: c.studentIdentity?.legalName ?? '' })),
            }))}
          from={() => from.current}
          onOpen={(x) => setOpenId(x.id)}
          onClose={() => setLaid(null)}
        />
      ) : null}
      {open ? <ResultCardQuickLook key={open.cardId} ctx={ctx} exam={exam} card={open} canEdit={ctx.perms.editCards && !published && open.status !== 'published'} onClose={() => setOpenId(null)} /> : null}
    </>
  )
}

type Words = (key: string, o?: Record<string, unknown>) => string

const LEDGER = 'grid grid-cols-[minmax(0,2.2fr)_repeat(var(--subjects),minmax(0,1fr))] items-center gap-3 px-4'

/**
 * A class's grades, a student a row, as drawn: the whole row opens the card.
 * The subjects are read with each row, since the columns are not a table's.
 */
function Ledger({ rows, subjects, label, words, phone, current, note, onOpen }: {
  rows: ResultCardResponseDto[]
  subjects: string[]
  label: string
  words: Words
  phone: boolean
  current: ResultCardResponseDto | undefined
  note: (card: ResultCardResponseDto) => string | undefined
  onOpen: (card: ResultCardResponseDto) => void
}) {
  const id = useId()
  const read = (c: ResultCardResponseDto) => cardLines(c).map((l) => `${l.name} ${l.grade}`).join(', ')
  if (phone)
    return (
      <div role="group" aria-label={label} className="overflow-hidden rounded-xl bg-background-secondary">
        {rows.map((c) => {
          const lines = cardLines(c)
          const low = lines.reduce<(typeof lines)[number] | undefined>((a, l) => (!a || l.marks / (l.max || 1) < a.marks / (a.max || 1) ? l : a), undefined)
          const line = note(c) ?? (low ? words('lowest', { course: low.name, grade: low.grade }) : '')
          return <PersonRow key={c.cardId} name={c.studentIdentity?.legalName ?? ''} line={line} onOpen={() => onOpen(c)} />
        })}
      </div>
    )
  return (
    <div role="group" aria-label={label} className="overflow-hidden rounded-2xl bg-background-secondary shadow-[var(--shadow-raised)]" style={{ '--subjects': subjects.length } as CSSProperties}>
      <div aria-hidden="true" className={`${LEDGER} min-h-10 border-b-[0.5px] border-[rgb(var(--separator))] text-phone-footnote leading-4.5 font-semibold text-text-secondary`}>
        <span>{words('student')}</span>
        {subjects.map((s) => <span key={s}>{s}</span>)}
      </div>
      {rows.map((c, i) => (
        <div key={c.cardId} className="border-t-[0.5px] border-[rgb(var(--separator))] first-of-type:border-t-0">
          <button type="button" aria-current={c === current ? 'true' : undefined} aria-describedby={`${id}-${i}`} className={`${LEDGER} min-h-13 w-full text-left aria-[current=true]:bg-background-tertiary`} onClick={() => onOpen(c)}>
            <span className="text-phone-subhead leading-5 font-semibold">{c.studentIdentity?.legalName}</span>
            {subjects.map((s) => {
              const line = cardLines(c).find((l) => l.name === s)
              return <span key={s} className={line?.ng ? 'text-phone-footnote leading-4.5 font-semibold text-state-danger-fg' : 'text-phone-footnote leading-4.5'}>{line?.grade}</span>
            })}
          </button>
          <span id={`${id}-${i}`} hidden>{read(c)}</span>
        </div>
      ))}
    </div>
  )
}

/** A student and one line about them, the whole of it a button, as drawn; a job sits beside it. */
function PersonRow({ name, line, onOpen, children }: { name: string; line: string; onOpen: () => void; children?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-t-[0.5px] border-[rgb(var(--separator))] pr-4 first:border-t-0">
      <button type="button" aria-label={`${name} ${line}`} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 pl-4 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[rgb(var(--tint))]" onClick={onOpen}>
        <Avatar name={name} decorative size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block text-phone-subhead leading-5 font-semibold">{name}</span>
          <span className="block text-phone-footnote leading-4.5 text-text-secondary">{line}</span>
        </span>
      </button>
      {children}
    </div>
  )
}
