/**
 * An exam being scored, as those who check it see it (design
 * `academics-exams-check-marks`): what waits on them, then every class's paper
 * and where it stands. A paper sent for checking opens on its own.
 *
 * Not built yet, with what each waits on: the time scores close, a reminder to
 * a teacher, the photo sent with a change, and a paper against earlier tests.
 */
import { useContext, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Check, Lock } from 'lucide-react'
import type { ScoreChangeRequestResponseDto } from '@aibrains/shared-types'
import { useDecideScoreChange, useScoreChanges } from '@edforge/api-client/hooks'
import { useFramePage } from '@edforge/config/dock-place'
import { ABACContext } from '@edforge/abac'
import { formatSchoolDate, formatSchoolTime, schoolDayOf, schoolToday, useSchoolSettings } from '@edforge/date-utils'
import { Avatar, Button, EmptyState, ErrorState, Modal, NoAccess, OfflineBanner, PageHead, SkeletonRows, useIsPhone, useMediaQuery, useOnlineStatus } from '@edforge/ui'
import { Textarea } from '@edforge/ui/forms'
import type { ExamStageRead } from '../../../hooks/useExamStage'
import type { ClassPaper } from '../../../lib/exams/stage'
import { gradeListLabel } from '../../../lib/exams/grades'
import { getSectionRoster } from '../../../services/academics.service'
import { useAcademicsI18n } from '../../../lib/i18n'
import { CloseScoring } from './CloseScoring'
import { ExamDock, Stages, Title, useExamTrail } from './ExamHead'
import { PaperCheck } from './PaperCheck'

const TOUCH = '(hover: none) and (pointer: coarse)'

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

  const open = (p: ClassPaper) => void navigate({ to: '/exams/$examId', params: { examId }, search: { paper: p.examCourseId, section: p.sectionId } })
  const one = paper && section ? papers.find((p) => p.examCourseId === paper && p.sectionId === section) : undefined
  const back = () => void navigate(one ? { to: '/exams/$examId', params: { examId }, search: {} } : { to: '/exams' })

  // Editing, moving back and deleting are on the schedule stage.
  const schedule = () => void navigate({ to: '/exams/$examId', params: { examId }, search: { stage: 'schedule' } })

  const grades = exam?.gradeLevels?.length ? k('grades', { grades: gradeListLabel(exam.gradeLevels, ctx.gradeOrder, ctx.gradeLabel, (from, to) => t('examSchedule.span', { from, to })) }) : ''
  const title = one ? `${one.courseName} · ${one.sectionName}` : k('title')
  const sub = [exam?.examName, one ? '' : grades].filter(Boolean).join(' · ')
  const backWord = one ? k('title') : k('back')
  useExamTrail(examId, exam?.examName, title)
  const head = docked ? (
    <>
      <ExamDock back={{ label: backWord, href: '/academics/exams', onPress: back }} />
      <Title title={title} sub={sub} />
    </>
  ) : (
    <PageHead title={title} sub={sub} />
  )

  if (read.denied) return <NoAccess title={k('denyTitle')} who={k('denyWho')} back={{ label: k('back'), href: '/home' }} />
  if (read.error || changes.state === 'failed')
    return (
      <>
        {head}
        <ErrorState title={k('errorTitle')} size="card" onRetry={() => { read.reload(); changes.refetch() }} />
      </>
    )
  if (read.loading || changes.state === 'loading')
    return (
      <>
        {head}
        <div role="status" aria-label={k('loading')}><SkeletonRows rows={8} className="rounded-xl bg-background-secondary" /></div>
      </>
    )

  if (one) return <>{head}<PaperCheck read={read} examId={examId} paper={one} onDone={back} /></>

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

  const cell = (p: ClassPaper | undefined) => {
    if (!p) return null
    if (p.stage === 'checked' || p.stage === 'locked') {
      const Mark = p.stage === 'locked' ? Lock : Check
      return (
        <Button variant="plain" onClick={() => open(p)} aria-label={k('openPaper', { paper: `${p.courseName} ${p.sectionName}`, state: k(p.stage) })}>
          <Mark aria-hidden="true" className="size-4 text-text-secondary" />
        </Button>
      )
    }
    if (p.stage === 'submitted')
      return (
        <Button variant="plain" className="h-8 rounded-full bg-[rgb(var(--tint-soft))] px-3 text-phone-footnote text-[rgb(var(--tint-ink))]" onClick={() => open(p)} aria-label={k('checkPaper', { paper: `${p.courseName} ${p.sectionName}` })}>
          {k('check')}
        </Button>
      )
    const state = entered(p) === 0 ? k('notStarted') : k('of', { n: formatNumber(entered(p)), all: formatNumber(size(p)) })
    const who = entered(p) === 0 ? p.teachers[0] : p.teachers[0]?.split(' ')[0]
    return (
      <Button variant="plain" onClick={() => open(p)} aria-label={k('openPaper', { paper: `${p.courseName} ${p.sectionName}`, state })}>
        <span className="flex flex-col items-start">
          <span className={entered(p) === 0 ? 'font-semibold text-state-warning-fg' : 'tabular-nums text-text-secondary'}>{state}</span>
          {who ? <span className={entered(p) === 0 ? 'text-xs font-normal text-state-warning-fg' : 'text-xs font-normal text-text-secondary'}>{who}</span> : null}
        </span>
      </Button>
    )
  }

  const register = phone ? (
    <ul className="m-0 list-none rounded-xl bg-background-secondary px-4 py-0">
      {classes.map((name) => {
        const mine = papers.filter((p) => p.sectionName === name)
        const ready = mine.filter((p) => p.stage === 'submitted')
        const waiting = mine.filter((p) => p.stage === 'entering' && entered(p) === 0).length
        return (
          <li key={name} className="flex min-h-16 items-center gap-3 border-b-[0.5px] border-[rgb(var(--separator))] py-2 last:border-0">
            <button type="button" aria-haspopup="dialog" onClick={() => setClassOpen(name)} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left">
              <span className="w-16 flex-none break-words text-phone-headline font-bold">{name}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-phone-subhead leading-5 font-semibold">{k('checkedOf', { n: formatNumber(mine.filter((p) => p.stage === 'checked' || p.stage === 'locked').length), all: formatNumber(mine.length) })}</span>
                <span className={waiting && !ready.length ? 'block text-phone-footnote leading-4.5 text-state-warning-fg' : 'block text-phone-footnote leading-4.5 text-text-secondary'}>
                  {ready.length ? k('ready', { subjects: ready.map((p) => p.courseName).join(', ') }) : waiting ? k('waitingStart', { count: waiting }) : k('nothing')}
                </span>
              </span>
            </button>
            {ready[0] ? (
              <Button variant="gray" className="flex-none" onClick={() => open(ready[0]!)} aria-label={k('checkPaper', { paper: `${ready[0].courseName} ${name}` })}>
                {k('check')}
              </Button>
            ) : null}
          </li>
        )
      })}
    </ul>
  ) : (
    <div className="overflow-x-auto rounded-xl bg-background-secondary">
      <table className="w-full min-w-2xl table-fixed border-collapse text-left text-phone-footnote leading-4.5">
        <thead>
          <tr>
            <th scope="col" className="w-28 px-3 py-2.5 font-semibold text-text-secondary">{k('class')}</th>
            {subjects.map((s) => (
              <th key={s} scope="col" className="px-3 py-2.5 font-semibold text-text-secondary">{s}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {classes.map((name) => (
            <tr key={name} className="border-t-[0.5px] border-[rgb(var(--separator))]">
              <th scope="row" className="h-14 break-words px-3 py-2 text-phone-subhead font-semibold">{name}</th>
              {subjects.map((s) => (
                <td key={s} className="px-3">{cell(at(name, s))}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )

  const all = count('locked') === papers.length
  // Teachers who haven't started a paper, a line for each teacher and subject. The design leaves this to others than the principal.
  const principal = user?.globalRole !== 'TenantAdmin' && user?.assignments?.[ctx.schoolId] === 'Principal'
  const idle = new Map<string, { name: string; course: string; classes: string[] }>()
  for (const p of principal ? [] : papers) {
    const name = p.teachers[0]
    if (!name || p.stage !== 'entering' || p.parts.some((s) => s.progress.entered > 0)) continue
    const key = `${name}|${p.courseName}`
    idle.set(key, { name, course: p.courseName, classes: [...(idle.get(key)?.classes ?? []), p.sectionName] })
  }
  const list = new Intl.ListFormat(ctx.lang.startsWith('en') ? 'en-GB' : ctx.lang)
  return (
    <>
      {head}
      {online ? null : <OfflineBanner offline message={k('offline')} className="mb-3.5" />}
      <Stages at="scoring" words={k} note={all ? undefined : k('note')} onSchedule={schedule} />
      {!papers.length ? (
        <EmptyState title={k('emptyTitle')} description={k('emptyBody')} />
      ) : (
        <>
          {changes.data?.items.length || idle.size ? (
            <section aria-label={k('needs')} className="mb-6">
              <h2 className="ef-display mx-1 mb-2 text-lg leading-6.5 font-semibold">{k('needs')}</h2>
              <ul className="m-0 list-none rounded-[14px] bg-background-secondary px-4 py-1">
                {(changes.data?.items ?? []).map((r) => (
                  <ChangeRow key={r.requestId} request={r} schoolId={ctx.schoolId} papers={papers} words={k} onOpen={() => setAsked(r)} />
                ))}
                {[...idle.values()].map((x) => (
                  <li key={`${x.name}|${x.course}`} className="flex items-center gap-3 border-t-[0.5px] border-[rgb(var(--separator))] py-3 text-phone-subhead leading-5 first:border-t-0">
                    <Avatar name={x.name} decorative size="md" />
                    {k('idle', { name: x.name, course: x.course, classes: list.format(x.classes) })}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <p className="mx-1 mb-4 text-phone-body">
            {[k('wait', { count: toCheck }), k('done', { n: formatNumber(checked), all: formatNumber(papers.length) }), k('rest', { scoring: k('beingScored', { count: scoring }), unstarted: k('unstartedCount', { count: unstarted }) })].join(' ')}
          </p>
          {register}
          {exam ? <div className="mt-5"><CloseScoring exam={exam} ctx={ctx} /></div> : null}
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
      {asked ? <ChangeSheet request={asked} schoolId={ctx.schoolId} examId={examId} papers={papers} words={k} onClose={() => setAsked(null)} /> : null}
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
  return {
    /** Set when the class list didn't load, so the student can't be named. */
    retryName: roster.isError && !roster.data ? () => void roster.refetch() : null,
    student: roster.data?.students.find((s) => s.studentId === request.studentId)?.studentName ?? words('aStudent'),
    who: (request as ScoreChangeRequestResponseDto & { requestedByName?: string }).requestedByName,
    course: paper?.courseName ?? '',
    section: paper?.sectionName ?? '',
    checkedAt: paper?.checkedAt,
    paper: paper ? `${paper.courseName} · ${paper.sectionName}` : '',
    from: score(request.current),
    to: score(request.proposed),
  }
}

function ChangeRow({ onOpen, ...props }: ChangeProps & { onOpen: () => void }) {
  const c = useChange(props)
  const { words, request } = props
  const phone = useIsPhone()
  const timeZone = useSchoolSettings()?.timezone
  const day = (at: string) => formatSchoolDate(at, 'monthDay', { timeZone })
  const when = schoolDayOf(request.requestedAt, timeZone) === schoolToday(timeZone) ? formatSchoolTime(request.requestedAt, { timeZone }) : day(request.requestedAt)
  return (
    <li className="flex flex-wrap items-center gap-3 border-t-[0.5px] border-[rgb(var(--separator))] py-3 first:border-t-0">
      {c.who ? <Avatar name={c.who} decorative size="md" /> : null}
      <span className="min-w-0 flex-1 text-phone-subhead leading-5">
        {c.who && c.course
          ? words('askedBy', { who: c.who, student: c.student, course: c.course, section: c.section, from: c.from, to: c.to, reason: request.reason })
          : words('asked', { student: c.student, paper: c.paper, from: c.from, to: c.to, reason: request.reason })}
        <span className="block text-xs text-text-secondary">
          {[when, c.checkedAt ? words('approvedOn', { course: c.course, section: c.section, date: day(c.checkedAt) }) : ''].filter(Boolean).join(' · ')}
        </span>
      </span>
      {/* A phone gives the words the full width and puts the button under them. */}
      <span className={phone ? 'basis-full pl-12' : undefined}>
        <Button variant="gray" onClick={onOpen}>{words('look')}</Button>
      </span>
    </li>
  )
}

function ChangeSheet({ examId, onClose, ...props }: ChangeProps & { examId: string; onClose: () => void }) {
  const c = useChange(props)
  const { words, request, schoolId } = props
  const decide = useDecideScoreChange(schoolId, examId)
  const [declining, setDeclining] = useState(false)
  const [note, setNote] = useState('')
  const send = (decision: 'approve' | 'reject') =>
    decide.mutate({ requestId: request.requestId, decision, expectedVersion: request.version, ...(decision === 'reject' && { note: note.trim() }) }, { onSuccess: onClose })
  return (
    <Modal open onClose={onClose} title={words('changeTitle')} presentation="panel" closeDisabled={decide.isPending}>
      <p className="mt-0 text-phone-subhead font-semibold">{c.student}</p>
      <p className="text-phone-footnote text-text-secondary">{c.paper}</p>
      {c.retryName ? <ErrorState size="inline" onRetry={c.retryName} /> : null}
      <p className="text-2xl font-semibold tabular-nums"><s className="font-normal text-text-tertiary">{c.from}</s> {c.to}</p>
      <p className="text-phone-subhead">{words('quoted', { reason: request.reason })}</p>
      {declining ? (
        <label className="mb-3 block text-phone-footnote font-semibold">
          {words('noteToTeacher')}
          <Textarea className="mt-1 text-phone-subhead font-normal" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      ) : null}
      {decide.isError ? <p role="alert" className="text-phone-footnote text-state-danger-fg">{words('decideFailed')}</p> : null}
      <div className="flex flex-wrap gap-2">
        {declining ? (
          <Button variant="filled" disabled={!note.trim() || decide.isPending || !!c.retryName} onClick={() => send('reject')}>{words('decline')}</Button>
        ) : (
          <>
            <Button variant="filled" disabled={decide.isPending || !!c.retryName} onClick={() => send('approve')}>{words('approveTo', { to: c.to })}</Button>
            <Button variant="plain" disabled={decide.isPending} onClick={() => setDeclining(true)}>{words('declineNote')}</Button>
          </>
        )}
      </div>
    </Modal>
  )
}
