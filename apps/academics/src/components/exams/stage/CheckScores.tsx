/**
 * An exam being scored, as those who check it see it (design
 * `academics-exams-check-marks`): what waits on them, then every class's paper
 * and where it stands. A paper sent for checking opens on its own.
 *
 * Not built yet, with what each waits on: the time scores close, the photo sent
 * with a change, and a paper against earlier tests.
 */
import { useContext, useEffect, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Bell, Check, Lock } from 'lucide-react'
import type { ScoreChangeRequestResponseDto } from '@aibrains/shared-types'
import { useDecideScoreChange, useRemindScoresDue, useScoreChanges } from '@edforge/api-client/hooks'
import { useFeature } from '@edforge/api-client/features'
import { useFramePage } from '@edforge/config/dock-place'
import { ABACContext } from '@edforge/abac'
import { formatSchoolDate, formatSchoolTime, schoolDayOf, schoolToday, useSchoolSettings } from '@edforge/date-utils'
import { Avatar, Button, EmptyState, ErrorState, Modal, NoAccess, OfflineBanner, PageHead, SkeletonRows, useIsPhone, useMediaQuery, useOnlineStatus } from '@edforge/ui'
import { Textarea } from '@edforge/ui/forms'
import type { ExamStageRead } from '../../../hooks/useExamStage'
import type { ClassPaper } from '../../../lib/exams/stage'
import { gradeListLabel } from '../../../lib/exams/grades'
import { getSectionRoster } from '../../../services/academics.service'
import { publishTrail } from '../../../lib/classroom-title'
import { useAcademicsI18n } from '../../../lib/i18n'
import { CheckSheet } from './CheckSheet'
import { CloseScoring } from './CloseScoring'
import { ExamDock, SECTION_HEADING, Stages, Title, useExamTrail } from './ExamHead'
import { PaperCheck } from './PaperCheck'

const TOUCH = '(hover: none) and (pointer: coarse)'
/** A cell or row that opens its paper: the button lies over the words, which keep their own look. */
const COVER = 'absolute inset-0 h-full w-full cursor-pointer rounded-md focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[rgb(var(--tint))]'
const CARD = 'rounded-[14px] bg-background-secondary px-4 py-1'
const ROW = 'border-t-[0.5px] border-[rgb(var(--separator))] py-3 first:border-t-0'

export function CheckScores({ read, examId, paper, section }: { read: ExamStageRead; examId: string; paper?: string; section?: string }) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examCheck.${key}`, o)
  const navigate = useNavigate()
  const phone = useIsPhone()
  // Phones and tablets in the hand carry Back in the dock (N-8).
  const docked = [useIsPhone(), useMediaQuery(TOUCH)].some(Boolean)
  const online = useOnlineStatus()
  useFramePage()

  const { exam, papers, ctx } = read
  const user = useContext(ABACContext)?.user
  const changes = useScoreChanges(ctx.schoolId, examId, { status: 'pending', canRead: ctx.perms.view })
  const [asked, setAsked] = useState<ScoreChangeRequestResponseDto | null>(null)
  /** The class whose papers are listed, on a phone. */
  const [classOpen, setClassOpen] = useState<string | null>(null)
  const timeZone = useSchoolSettings()?.timezone
  const remindOn = useFeature('acadApprovalsInbox')
  /** The Results stage was pressed with every paper locked: the same question as "Draw the results". */
  const [drawing, setDrawing] = useState(false)

  const open = (p: ClassPaper) => void navigate({ to: '/exams/$examId', params: { examId }, search: { paper: p.examCourseId, section: p.sectionId } })
  const one = paper && section ? papers.find((p) => p.examCourseId === paper && p.sectionId === section) : undefined
  // Editing, moving back and deleting are on the schedule stage.
  const schedule = () => void navigate({ to: '/exams/$examId', params: { examId }, search: { stage: 'schedule' } })
  // Back from a paper is the register; from the register, the exam's own page.
  const back = () => {
    if (one) void navigate({ to: '/exams/$examId', params: { examId }, search: {} })
    else if (exam) schedule()
    else void navigate({ to: '/exams' })
  }

  const grades = exam?.gradeLevels?.length ? k('grades', { grades: gradeListLabel(exam.gradeLevels, ctx.gradeOrder, ctx.gradeLabel, (from, to) => t('examSchedule.span', { from, to })) }) : ''
  const title = one ? `${one.courseName} · ${one.sectionName}` : k('title')
  const sub = [exam?.examName, one ? '' : grades].filter(Boolean).join(' · ')
  const backWord = one ? k('title') : (exam?.examName ?? k('back'))
  useExamTrail(examId, read.denied ? undefined : exam?.examName, title, one ? k('title') : undefined)
  // A page the reader can't open draws no trail: one of the page alone is none.
  useEffect(() => (read.denied ? publishTrail(`/exams/${examId}`, [{ label: title }]) : undefined), [read.denied, examId, title])
  const head = docked ? (
    <>
      <ExamDock back={{ label: backWord, href: '/academics/exams', onPress: back }} />
      <Title compact title={title} sub={sub} />
    </>
  ) : (
    <PageHead title={title} sub={sub} />
  )

  if (read.denied)
    return (
      <>
        {head}
        <NoAccess title={k('denyTitle')} who={k('denyWho')} back={{ label: k('denyBack'), href: '/home' }} />
      </>
    )
  if (read.error || changes.state === 'failed')
    return (
      <>
        {head}
        <ErrorState title={k('errorTitle')} description={k('errorBody')} size="card" onRetry={() => { read.reload(); changes.refetch() }} />
      </>
    )
  if (read.loading || changes.state === 'loading')
    return (
      <>
        {head}
        <div role="status" aria-label={k('loading')}><SkeletonRows rows={8} className="rounded-xl bg-background-secondary" /></div>
      </>
    )

  // The page's own offline line, so the shell draws none.
  const offline = online ? null : (
    <div data-page-offline="" className="contents">
      <OfflineBanner offline message={k('offline', { time: formatSchoolTime(new Date(read.readAt).toISOString(), { timeZone }) })} className="mb-4 [&>svg]:size-[18px]" />
    </div>
  )
  if (one) return <>{head}{offline}<PaperCheck read={read} examId={examId} paper={one} off={!online} onDone={back} /></>

  const count = (stage: ClassPaper['stage']) => papers.filter((p) => p.stage === stage).length
  const entered = (p: ClassPaper) => Math.min(...p.parts.map((s) => s.progress.entered))
  const size = (p: ClassPaper) => Math.max(...p.parts.map((s) => s.progress.students - s.progress.notTaking))
  const toCheck = count('submitted')
  const checked = count('checked') + count('locked')
  const unstarted = papers.filter((p) => p.stage === 'entering' && p.parts.every((s) => s.progress.entered === 0)).length
  const scoring = count('entering') - unstarted

  const classes = [...new Set(papers.map((p) => p.sectionName))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  // In the order the exam lists its papers, as the server sends the sheets.
  const rank = new Map<string, number>()
  for (const s of read.sheetOrder) if (!rank.has(s)) rank.set(s, rank.size)
  const subjects = [...new Set(papers.map((p) => p.courseName))].sort((a, b) => (rank.get(a) ?? 0) - (rank.get(b) ?? 0))
  const at = (sectionName: string, courseName: string) => papers.find((p) => p.sectionName === sectionName && p.courseName === courseName)

  const done = (p: ClassPaper) => p.stage === 'checked' || p.stage === 'locked'
  const cell = (p: ClassPaper | undefined) => {
    if (!p) return null
    const name = `${p.courseName} ${p.sectionName}`
    if (p.stage === 'submitted')
      return (
        <button type="button" className="h-8 cursor-pointer rounded-full border-0 bg-[rgb(var(--tint-soft))] px-3 text-phone-footnote leading-[normal] font-semibold text-[rgb(var(--tint-ink))] focus-visible:outline-2 focus-visible:outline-[rgb(var(--tint))]" onClick={() => open(p)} aria-label={k('checkPaper', { paper: name })}>
          {k('check')}
        </button>
      )
    const state = done(p) ? k(p.stage) : entered(p) === 0 ? k('notStarted') : k('of', { n: formatNumber(entered(p)), all: formatNumber(size(p)) })
    const Mark = p.stage === 'locked' ? Lock : Check
    return (
      <>
        {done(p) ? (
          <span className="inline-flex items-center text-text-tertiary">
            <Mark aria-hidden="true" className="size-[18px]" strokeWidth={1.75} />
            <span className="sr-only">{state}</span>
          </span>
        ) : entered(p) === 0 ? (
          <span className="font-semibold text-state-warning-fg">
            {state}
            <span className="block text-xs leading-4 font-normal">{p.teachers[0]}</span>
          </span>
        ) : (
          <span className="tabular-nums text-text-secondary">
            {state}
            <span className="block text-xs leading-4 text-text-tertiary">{p.teachers[0]?.split(' ')[0]}</span>
          </span>
        )}
        <button type="button" className={COVER} onClick={() => open(p)} aria-label={k('openPaper', { paper: name, state })} />
      </>
    )
  }

  const register = phone ? (
    <div className="rounded-xl bg-background-secondary">
      {classes.map((name) => {
        const mine = papers.filter((p) => p.sectionName === name)
        const ready = mine.filter((p) => p.stage === 'submitted')
        const waiting = mine.filter((p) => p.stage === 'entering' && entered(p) === 0).length
        const checkedOf = k('checkedOf', { n: formatNumber(mine.filter(done).length), all: formatNumber(mine.length) })
        const line = ready.length ? k('ready', { subjects: ready.map((p) => p.courseName).join(', ') }) : waiting ? k('waitingStart', { count: waiting }) : k('nothing')
        return (
          <div key={name} className="relative flex min-h-16 items-center gap-3 border-t-[0.5px] border-[rgb(var(--separator))] px-4 py-2 first:border-t-0">
            <span className="w-13 flex-none break-words text-lg leading-5.5 font-bold tracking-[-0.01em]">{name}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-phone-subhead leading-5 font-semibold">{checkedOf}</span>
              <span id={`ready-${name}`} className={waiting ? 'block text-phone-footnote leading-4.5 text-state-warning-fg' : 'block text-phone-footnote leading-4.5 text-text-secondary'}>{line}</span>
            </span>
            {/* The row itself: a row of school data, as a table row is. */}
            <button type="button" data-item aria-haspopup="dialog" aria-label={`${name}, ${checkedOf}, ${line}`} className={COVER} onClick={() => setClassOpen(name)} />
            {ready[0] ? (
              <button type="button" className="relative inline-flex h-9 flex-none items-center whitespace-nowrap rounded-full border-0 bg-background-tertiary pl-3 pr-3.5 text-sm leading-5.5 font-medium text-text-primary after:absolute after:inset-x-0 after:-inset-y-1 hover:bg-[rgb(var(--tint-soft))] hover:text-[rgb(var(--tint-ink))]" onClick={() => open(ready[0]!)} aria-describedby={`ready-${name}`}>
                {k('check')}
              </button>
            ) : null}
          </div>
        )
      })}
    </div>
  ) : (
    <div className="overflow-x-auto">
      <table className="w-full min-w-2xl border-separate border-spacing-0 overflow-hidden rounded-[14px] bg-background-secondary text-left text-sm leading-5">
        <thead>
          <tr>
            <th scope="col" className="w-16 border-b-[0.5px] border-[rgb(var(--separator))] px-3 py-2.5 text-phone-footnote leading-4.5 font-semibold text-text-secondary">{k('class')}</th>
            {subjects.map((s) => (
              <th key={s} scope="col" className="border-b-[0.5px] border-[rgb(var(--separator))] px-3 py-2.5 text-phone-footnote leading-4.5 font-semibold text-text-secondary">{s}</th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr:last-child>td]:border-b-0">
          {classes.map((name) => (
            <tr key={name}>
              <td role="rowheader" className="h-14 w-16 whitespace-nowrap border-b-[0.5px] border-[rgb(var(--separator))] px-3 py-2 text-base leading-5.5 font-semibold">{name}</td>
              {subjects.map((s) => (
                <td key={s} className="relative h-14 border-b-[0.5px] border-[rgb(var(--separator))] px-3 py-2 align-middle">{cell(at(name, s))}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )

  const all = papers.length > 0 && count('locked') === papers.length && !changes.data?.items.length
  // Teachers who haven't started a paper, a line for each teacher and subject. The design leaves this to others than the principal.
  const principal = user?.globalRole !== 'TenantAdmin' && user?.assignments?.[ctx.schoolId] === 'Principal'
  const idle = new Map<string, { name: string; course: string; classes: string[]; sectionIds: string[] }>()
  for (const p of principal ? [] : papers) {
    const name = p.teachers[0]
    if (!name || p.stage !== 'entering' || p.parts.some((s) => s.progress.entered > 0)) continue
    const key = `${name}|${p.courseName}`
    idle.set(key, { name, course: p.courseName, classes: [...(idle.get(key)?.classes ?? []), p.sectionName], sectionIds: [...(idle.get(key)?.sectionIds ?? []), p.sectionId] })
  }
  const list = new Intl.ListFormat(ctx.lang.startsWith('en') ? 'en-GB' : ctx.lang)
  return (
    <>
      {head}
      {offline}
      <Stages compact at="scoring" words={k} note={all ? undefined : k('note')} onSchedule={schedule} onResults={all && exam && online ? () => setDrawing(true) : undefined} />
      {!papers.length ? (
        <EmptyState title={k('emptyTitle')} description={k('emptyBody')} />
      ) : all ? (
        <EmptyState icon={<Lock />} title={k('allLockedTitle')} description={k('allLockedBody', { exam: exam?.examName ?? '' })} action={exam ? <CloseScoring exam={exam} ctx={ctx} label={k('draw')} variant="filled" className="touch:text-base" asked={drawing} off={!online} onDone={() => setDrawing(false)} /> : undefined} />
      ) : (
        <>
          {changes.data?.items.length || idle.size ? (
            <section aria-label={k('needs')} className="mb-6">
              <h2 className={`mx-1 my-0 ${SECTION_HEADING}`}>{k('needs')}</h2>
              <div className={CARD}>
                {(changes.data?.items ?? []).map((r) => (
                  <ChangeRow key={r.requestId} request={r} schoolId={ctx.schoolId} papers={papers} words={k} onOpen={() => setAsked(r)} />
                ))}
                {[...idle.values()].map((x) => (
                  <div key={`${x.name}|${x.course}`} className={`flex flex-wrap items-center gap-3 ${ROW}`}>
                    {/* guardrail-allow style/row-icon-tile: drawn so; it sets the teacher to remind apart from the change request, which has a face */}
                    <span aria-hidden="true" className="grid size-8 flex-none place-items-center rounded-lg bg-background-tertiary text-text-secondary">
                      <Bell className="size-[18px]" strokeWidth={1.75} />
                    </span>
                    <span className={phone ? 'min-w-0 basis-[calc(100%-44px)] text-phone-subhead leading-5' : 'min-w-0 flex-1 text-phone-subhead leading-5'}>{k('idle', { name: x.name, course: x.course, classes: list.format(x.classes) })}</span>
                    {remindOn && exam ? <Remind off={!online} schoolId={ctx.schoolId} examId={examId} academicYearId={exam.academicYearId} sectionIds={x.sectionIds} name={x.name} words={k} /> : null}
                  </div>
                ))}
              </div>
            </section>
          ) : null}
          <p className="mx-1 mt-0 mb-4 text-phone-body leading-6 text-text-primary">
            {[k('wait', { count: toCheck }), k('done', { n: formatNumber(checked), all: formatNumber(papers.length) }), k('rest', { scoring: k('beingScored', { count: scoring }), unstarted: k('unstartedCount', { count: unstarted }) })].join(' ')}
          </p>
          {register}
          {/* The drawing offers no early close while a paper waits to be checked; once none does, a paper nobody will score can't hold the exam open. */}
          {exam && !toCheck ? <div className="mt-5"><CloseScoring exam={exam} ctx={ctx} off={!online} /></div> : null}
        </>
      )}
      {classOpen && phone ? (
        <Modal open onClose={() => setClassOpen(null)} title={k('papersOf', { name: classOpen })} presentation="auto">
          <ul className="m-0 list-none p-0">
            {subjects.map((s) => at(classOpen, s)).map((p) => (p ? (
              <li key={p.key} className="border-b-[0.5px] border-[rgb(var(--separator))] last:border-0">
                <button type="button" className="flex min-h-11 w-full items-center justify-between gap-3 py-2 text-left text-phone-body" onClick={() => { setClassOpen(null); open(p) }}>
                  <span>{p.courseName}</span>
                  <span className="text-phone-footnote text-text-secondary">
                    {p.stage === 'checked' || p.stage === 'locked' ? k(p.stage) : p.stage === 'submitted' ? k('check') : entered(p) === 0 ? k('notStarted') : k('of', { n: formatNumber(entered(p)), all: formatNumber(size(p)) })}
                  </span>
                </button>
              </li>
            ) : null))}
          </ul>
        </Modal>
      ) : null}
      {asked ? <ChangeSheet request={asked} schoolId={ctx.schoolId} examId={examId} papers={papers} words={k} off={!online} onClose={() => setAsked(null)} /> : null}
    </>
  )
}

type Words = (key: string, o?: Record<string, unknown>) => string
interface ChangeProps {
  request: ScoreChangeRequestResponseDto
  schoolId: string
  papers: ClassPaper[]
  words: Words
}

/** Who a change is about: the request carries ids, the name comes from the class's list. */
function useChange({ request, schoolId, papers, words }: ChangeProps) {
  const sectionId = request.sectionIds[0] ?? ''
  const roster = useQuery({ queryKey: ['exam-change-roster', schoolId, sectionId], queryFn: () => getSectionRoster(sectionId, schoolId), enabled: !!sectionId && sectionId !== 'unassigned', staleTime: 300_000 })
  const paper = papers.find((p) => p.examCourseId === request.examCourseId && p.sectionId === sectionId)
  const score = (m: ScoreChangeRequestResponseDto['current'] | ScoreChangeRequestResponseDto['proposed']) => (!m ? words('noScore') : m.notTaking ? words('notTaking') : String(m.rawScore ?? ''))
  const found = roster.data?.students.find((s) => s.studentId === request.studentId)
  return {
    retryName: roster.isError && !roster.data ? () => void roster.refetch() : null,
    student: found?.studentName ?? words('aStudent'),
    number: found?.studentNumber,
    who: (request as ScoreChangeRequestResponseDto & { requestedByName?: string }).requestedByName,
    course: paper?.courseName ?? '',
    section: paper?.sectionName ?? '',
    checkedAt: paper?.checkedAt,
    paper: paper ? `${paper.courseName} · ${paper.sectionName}` : '',
    from: score(request.current),
    to: score(request.proposed),
  }
}

function Remind({ off, schoolId, examId, academicYearId, sectionIds, name, words }: { off: boolean; schoolId: string; examId: string; academicYearId: string; sectionIds: string[]; name: string; words: Words }) {
  const remind = useRemindScoresDue(schoolId)
  const phone = useIsPhone()
  const results = remind.data?.results
  // "duplicate" is a reminder that already went today.
  const sent = !!results?.length && results.every((r) => r.status === 'queued' || r.status === 'duplicate')
  return (
    <span className={phone ? 'basis-full pl-11' : undefined}>
      <Button variant="plain" disabled={off || sent} isLoading={remind.isPending} onClick={() => remind.mutate({ examId, academicYearId, sectionIds: sectionIds.slice(0, 50) })}>
        {sent ? words('reminded') : words('remind', { name: name.split(' ')[0] })}
      </Button>
      {remind.isError || (results && !sent) ? <span role="alert" className="block text-phone-footnote text-state-danger-fg">{words(remind.isError ? 'remindFailed' : 'remindNotAll')}</span> : null}
    </span>
  )
}

function ChangeRow({ onOpen, ...props }: ChangeProps & { onOpen: () => void }) {
  const c = useChange(props)
  const { words, request } = props
  const phone = useIsPhone()
  const timeZone = useSchoolSettings()?.timezone
  const day = (at: string) => formatSchoolDate(at, 'monthDay', { timeZone })
  const when = schoolDayOf(request.requestedAt, timeZone) === schoolToday(timeZone) ? formatSchoolTime(request.requestedAt, { timeZone }) : day(request.requestedAt)
  return (
    <div className={`flex flex-wrap items-center gap-3 ${ROW}`}>
      {c.who ? <Avatar name={c.who} decorative size="md" /> : null}
      <span className={phone ? 'min-w-0 basis-[calc(100%-52px)] text-phone-subhead leading-5' : 'min-w-0 flex-1 text-phone-subhead leading-5'}>
        {c.who && c.course
          ? words('askedBy', { who: c.who, student: c.student, course: c.course, section: c.section, from: c.from, to: c.to, reason: request.reason })
          : words('asked', { student: c.student, paper: c.paper, from: c.from, to: c.to, reason: request.reason })}
        <span className="block text-xs leading-4 text-text-tertiary">
          {[when, c.checkedAt ? words('approvedOn', { course: c.course, section: c.section, date: day(c.checkedAt) }) : ''].filter(Boolean).join(' · ')}
        </span>
      </span>
      {/* A phone gives the words the full width and puts the button under them. */}
      <span className={phone ? 'basis-full pl-13' : undefined}>
        <Button variant="gray" onClick={onOpen}>{words('look')}</Button>
      </span>
    </div>
  )
}

function ChangeSheet({ examId, off, onClose, ...props }: ChangeProps & { examId: string; off: boolean; onClose: () => void }) {
  const c = useChange(props)
  const { words, request, schoolId } = props
  const timeZone = useSchoolSettings()?.timezone
  const decide = useDecideScoreChange(schoolId, examId)
  const [declining, setDeclining] = useState(false)
  const [note, setNote] = useState('')
  const send = (decision: 'approve' | 'reject') =>
    decide.mutate({ requestId: request.requestId, decision, expectedVersion: request.version, ...(decision === 'reject' && { note: note.trim() }) }, { onSuccess: onClose })
  return (
    <CheckSheet title={words('changeTitle')} closeLabel={words('closeSheet')} busy={decide.isPending} onClose={onClose}>
      <div className="my-3 flex items-center gap-3">
        <Avatar name={c.student} decorative size="md" />
        <span className="min-w-0 flex-1">
          <b className="block text-sm leading-[1.55] font-bold">{c.student}</b>
          <span className="block text-phone-footnote leading-4.5 text-text-secondary">{[c.course, c.section, c.number].filter(Boolean).join(' · ')}</span>
        </span>
        <span className="text-phone-title3 leading-[normal] font-semibold tabular-nums"><s className="font-normal text-text-tertiary">{c.from}</s> {c.to}</span>
      </div>
      {c.retryName ? <ErrorState size="inline" onRetry={c.retryName} /> : null}
      <p className="text-phone-footnote leading-[1.4] text-text-primary">{[words('quoted', { reason: request.reason }), [c.who, formatSchoolTime(request.requestedAt, { timeZone })].filter(Boolean).join(', ')].join(' · ')}</p>
      {declining ? (
        <label className="mb-3 block text-phone-footnote font-semibold">
          {words('noteToTeacher')}
          <Textarea className="mt-1 text-phone-subhead font-normal" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      ) : null}
      {decide.isError ? <p role="alert" className="text-phone-footnote text-state-danger-fg">{words('decideFailed')}</p> : null}
      <div className="flex flex-wrap gap-2">
        {declining ? (
          <Button variant="filled" disabled={off || !note.trim() || decide.isPending || !!c.retryName} onClick={() => send('reject')}>{words('decline')}</Button>
        ) : (
          <>
            <Button variant="filled" disabled={off || decide.isPending || !!c.retryName} onClick={() => send('approve')}>{words('approveTo', { to: c.to })}</Button>
            <Button variant="plain" disabled={off || decide.isPending || !!c.retryName} onClick={() => setDeclining(true)}>{words('declineNote')}</Button>
          </>
        )}
      </div>
    </CheckSheet>
  )
}
