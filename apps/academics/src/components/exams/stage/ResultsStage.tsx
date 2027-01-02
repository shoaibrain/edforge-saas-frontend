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
import { useRef, useState } from 'react'
import { CircleAlert, Printer } from 'lucide-react'
import { useNavigate } from '@tanstack/react-router'
import type { ResultCardResponseDto } from '@aibrains/shared-types'
import { useFramePage } from '@edforge/config/dock-place'
import { formatSchoolDate } from '@edforge/date-utils'
import { Button, EmptyState, ErrorState, InlineAlert, JobChip, ListRow, GroupedList, NoAccess, OfflineBanner, PageHead, Preview, Sets, SkeletonRows, Spread, Tile, useIsPhone, useMediaQuery, useOnlineStatus } from '@edforge/ui'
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
import { ExamDock, Stages, Title, useExamTrail } from './ExamHead'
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
  useFramePage()

  const { exam, ctx } = read
  const ready = !!exam && exam.resultGenerationStatus === 'generated'
  const cards = useAllResultCards(examId, ctx.schoolId, ready && ctx.perms.viewCards)
  const classes = useCardClasses(ctx.schoolId, exam?.academicYearId, ready && ctx.perms.viewCards)
  const school = useSchoolProfile(ctx.schoolId, ready && ctx.perms.viewCards).data?.name ?? ''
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
  const counted = k('cards', { count: all.length, value: formatNumber(all.length) })
  const withFamilies = rest ? k('withFamiliesOf', { count: all.length, sent: formatNumber(sentIn(all)), total: formatNumber(all.length) }) : sentOf(all)
  const sub = !exam || !whole ? '' : published
    ? [exam.publishedAt ? k('publishedOn', { date: formatSchoolDate(exam.publishedAt, 'monthDay', { calendar: ctx.calendar, language: ctx.lang }) }) : '', sentAll ? k('withFamilies', { count: all.length, value: formatNumber(all.length) }) : withFamilies].filter(Boolean).join(' · ')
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

  if (read.denied || !ctx.perms.viewCards) return <NoAccess title={k('denyTitle')} who={k('denyWho')} back={{ label: k('back'), href: '/home' }} />
  const failed = read.error || cards.isError || classes.failed
  if (failed || read.loading || !exam || (ready && (cards.isLoading || classes.loading)))
    return (
      <>
        {head}
        {failed ? (
          <ErrorState title={k('errorTitle')} size="card" onRetry={() => { read.reload(); void cards.refetch(); classes.reload() }} />
        ) : (
          <div role="status" aria-label={k('loading')}><SkeletonRows rows={8} className="rounded-xl bg-background-secondary" /></div>
        )}
      </>
    )

  const grading = (c: ResultCardResponseDto) => cardLines(c).map((l) => `${l.name} ${l.grade}`).join(' · ')
  const face = (c: ResultCardResponseDto) => ({ is: 'ready' as const, pages: [{ small: cardPage(c, { school, heading: `${k('reportCard')} · ${exam!.examName}`, signs: [t('examModule.resultCards.print.classTeacher'), t('examModule.resultCards.print.principal')] }) }] })
  return (
    <>
      {head}
      {online ? null : <OfflineBanner offline message={k('offline')} className="mb-3.5" />}
      <Stages at="results" words={k} />
      {docked && publish ? <div className="mb-5">{publish}</div> : null}
      {exam.examType === 'final' && !published ? <p className="mx-1 mb-4 text-phone-footnote text-text-secondary">{t('examModule.hero.finalWaits')}</p> : null}
      {named ? (
        <div className="mb-7">
          {stopped ? (
            <InlineAlert variant="warning" role="alert" className="mb-4" icon={<CircleAlert aria-hidden="true" className="size-4" />}>
              {k('held', { count: failures.length, failed: formatNumber(failures.length), total: formatNumber(attempted) })}
            </InlineAlert>
          ) : null}
          <h2 className="mx-1 mb-2 mt-0 font-[family-name:var(--font-display)] text-lg leading-6.5 font-semibold">{stopped ? k('couldNot') : k('notWithFamilies')}</h2>
          <GroupedList aria-label={stopped ? k('couldNot') : k('notWithFamilies')}>
            {(stopped ? failures : leftOut).map((c) => {
              const job = stopped && !!failureOf(c)?.courseName
              return (
                <ListRow
                  key={c.cardId}
                  initials={c.studentIdentity?.legalName}
                  title={c.studentIdentity?.legalName}
                  subtitle={`${shortClass(c)} · ${why(c)}`}
                  control={job ? <JobChip icon={null} onSelect={() => setOpenId(c.cardId)}>{k('checkScore')}</JobChip> : undefined}
                  onPress={() => setOpenId(c.cardId)}
                />
              )
            })}
          </GroupedList>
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
            <h2 className="m-0 text-phone-body leading-6 font-semibold">{k('reportCards')}</h2>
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
            <section aria-label={stack.name} className={desktop ? 'grid grid-cols-[minmax(0,1fr)_22rem] items-start gap-8' : undefined}>
              <div className="min-w-0">
                <div className="mx-1 mb-2 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="m-0 text-phone-body leading-6 font-semibold">{stack.name}</h3>
                    <p className="m-0 text-phone-footnote text-text-secondary">{k('cards', { count: rows.length, value: formatNumber(rows.length) })}</p>
                  </div>
                  <Button variant="plain" onClick={(e) => { from.current = e.currentTarget; setLaid(stack.id) }}>{k('openAll', { value: formatNumber(rows.length) })}</Button>
                </div>
                {phone ? (
                  <GroupedList aria-label={stack.name}>
                    {rows.map((c) => (
                      <ListRow key={c.cardId} title={c.studentIdentity?.legalName} subtitle={failures.includes(c as Marked) || leftOut.includes(c as Marked) ? why(c as Marked) : grading(c)} onPress={() => setOpenId(c.cardId)} />
                    ))}
                  </GroupedList>
                ) : (
                  <div className="overflow-x-auto rounded-xl bg-background-secondary">
                    <table aria-label={stack.name} className="w-full border-collapse text-left text-phone-footnote leading-4.5">
                      <thead>
                        <tr>
                          <th scope="col" className="px-3 py-2.5 font-semibold text-text-secondary">{k('student')}</th>
                          {subjects.map((s) => (
                            <th key={s} scope="col" className="px-3 py-2.5 font-semibold text-text-secondary">{s}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((c) => (
                          <tr key={c.cardId} aria-current={desktop && c === top ? 'true' : undefined} className="border-t border-border-secondary aria-[current=true]:bg-[rgb(var(--tint)/0.08)]">
                            <th scope="row" className="h-12 px-3 font-semibold">
                              <button type="button" className="min-h-11 text-left font-semibold" onClick={() => (desktop ? setShown(c.cardId) : setOpenId(c.cardId))}>{c.studentIdentity?.legalName}</button>
                            </th>
                            {subjects.map((s) => {
                              const line = cardLines(c).find((l) => l.name === s)
                              return <td key={s} className={line?.ng ? 'px-3 font-semibold text-state-danger-fg' : 'px-3'}>{line?.grade}</td>
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
              {desktop && top ? (
                <div className="sticky top-20">
                  <h3 className="mb-3 mt-0 text-phone-body leading-6 font-semibold">{k('preview')}</h3>
                  <button type="button" aria-label={k('openCard', { name: top.studentIdentity?.legalName })} onClick={() => setOpenId(top.cardId)}>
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
