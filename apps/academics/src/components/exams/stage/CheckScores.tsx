/**
 * An exam being scored, as those who check it see it (design
 * `academics-exams-check-marks`): what waits on them, then every class's paper
 * and where it stands. A paper sent for checking opens on its own.
 *
 * Not built yet, with what each waits on: who is scoring each paper and who
 * asked for a change, by name (the sheets and requests carry ids), the time
 * scores close, a reminder to a teacher, and a paper against earlier tests.
 */
import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Check, FileText, Lock } from 'lucide-react'
import type { ScoreChangeRequestResponseDto } from '@aibrains/shared-types'
import { useDecideScoreChange, useScoreChanges } from '@edforge/api-client/hooks'
import { useFramePage } from '@edforge/config/dock-place'
import { Button, EmptyState, ErrorState, Modal, MoreMenu, NoAccess, OfflineBanner, PageHead, SkeletonRows, useIsPhone, useMediaQuery, useOnlineStatus } from '@edforge/ui'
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
  const changes = useScoreChanges(ctx.schoolId, examId, { status: 'pending', canRead: ctx.perms.view })
  const [asked, setAsked] = useState<ScoreChangeRequestResponseDto | null>(null)

  const open = (p: ClassPaper) => void navigate({ to: '/exams/$examId', params: { examId }, search: { paper: p.examCourseId, section: p.sectionId } })
  const one = paper && section ? papers.find((p) => p.examCourseId === paper && p.sectionId === section) : undefined
  const back = () => void navigate(one ? { to: '/exams/$examId', params: { examId }, search: {} } : { to: '/exams' })

  // Edit, move back, delete and subjects stay on the exam's own page.
  const details = () => void navigate({ to: '/exams/$examId', params: { examId }, search: { tab: 'overview' } })

  const grades = exam?.gradeLevels?.length ? k('grades', { grades: gradeListLabel(exam.gradeLevels, ctx.gradeOrder, ctx.gradeLabel) }) : ''
  const title = one ? `${one.courseName} · ${one.sectionName}` : k('title')
  const sub = [exam?.examName, one ? '' : grades].filter(Boolean).join(' · ')
  const backWord = one ? k('title') : k('back')
  useExamTrail(examId, exam?.examName, one ? title : undefined)
  const head = docked ? (
    <>
      <ExamDock back={{ label: backWord, href: '/academics/exams', onPress: back }} more={[{ label: k('details'), icon: FileText, onPress: details }]} />
      <Title title={title} sub={sub} />
    </>
  ) : (
    <PageHead title={title} sub={sub} actions={<MoreMenu label={k('more')} items={[{ label: k('details'), onSelect: details }]} />} />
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
  const subjects = [...new Set(papers.map((p) => p.courseName))].sort((a, b) => a.localeCompare(b))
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
        <Button variant="gray" onClick={() => open(p)} aria-label={k('checkPaper', { paper: `${p.courseName} ${p.sectionName}` })}>
          {k('check')}
        </Button>
      )
    const state = entered(p) === 0 ? k('notStarted') : k('of', { n: formatNumber(entered(p)), all: formatNumber(size(p)) })
    return (
      <Button variant="plain" onClick={() => open(p)} aria-label={k('openPaper', { paper: `${p.courseName} ${p.sectionName}`, state })}>
        <span className={entered(p) === 0 ? 'font-semibold text-state-warning-fg' : 'tabular-nums text-text-secondary'}>{state}</span>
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
          <li key={name} className="flex min-h-16 items-center gap-3 border-b border-border-secondary py-2 last:border-0">
            <span className="w-13 flex-none text-phone-headline font-bold">{name}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-phone-subhead font-semibold">{k('checkedOf', { n: formatNumber(mine.filter((p) => p.stage === 'checked' || p.stage === 'locked').length), all: formatNumber(mine.length) })}</span>
              <span className={waiting && !ready.length ? 'block text-phone-footnote text-state-warning-fg' : 'block text-phone-footnote text-text-secondary'}>
                {ready.length ? k('ready', { subjects: ready.map((p) => p.courseName).join(', ') }) : waiting ? k('waitingStart', { count: waiting }) : k('nothing')}
              </span>
            </span>
            <span className="flex flex-none flex-col items-end">
              {(ready.length ? ready.slice(0, 1) : []).map((p) => <span key={p.key}>{cell(p)}</span>)}
              <MoreMenu label={k('papersOf', { name })} items={mine.map((p) => ({ label: p.courseName, onSelect: () => open(p) }))} />
            </span>
          </li>
        )
      })}
    </ul>
  ) : (
    <div className="overflow-x-auto rounded-xl bg-background-secondary">
      <table className="w-full border-collapse text-left text-phone-footnote">
        <thead>
          <tr>
            <th scope="col" className="px-3 py-2.5 font-semibold text-text-secondary">{k('class')}</th>
            {subjects.map((s) => (
              <th key={s} scope="col" className="px-3 py-2.5 font-semibold text-text-secondary">{s}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {classes.map((name) => (
            <tr key={name} className="border-t border-border-secondary">
              <th scope="row" className="h-14 whitespace-nowrap px-3 text-phone-subhead font-semibold">{name}</th>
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
  return (
    <>
      {head}
      {online ? null : <OfflineBanner offline message={k('offline')} className="mb-3.5" />}
      <Stages at="scoring" words={k} note={all ? undefined : k('note')} />
      {!papers.length ? (
        <EmptyState title={k('emptyTitle')} description={k('emptyBody')} />
      ) : (
        <>
          {changes.data?.items.length ? (
            <section aria-label={k('needs')} className="mb-6">
              <h2 className="mx-1 mb-2 text-phone-subhead font-bold">{k('needs')}</h2>
              <ul className="m-0 list-none rounded-xl bg-background-secondary px-4 py-0">
                {changes.data.items.map((r) => (
                  <ChangeRow key={r.requestId} request={r} schoolId={ctx.schoolId} papers={papers} words={k} onOpen={() => setAsked(r)} />
                ))}
              </ul>
            </section>
          ) : null}
          <p className="mx-1 mb-4 text-phone-body">
            {[k('wait', { count: toCheck }), k('done', { n: formatNumber(checked), all: formatNumber(papers.length) }), k('rest', { scoring: formatNumber(scoring), unstarted: formatNumber(unstarted) })].join(' ')}
          </p>
          {register}
          {exam ? <div className="mt-5"><CloseScoring exam={exam} ctx={ctx} /></div> : null}
        </>
      )}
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
    student: roster.data?.students.find((s) => s.studentId === request.studentId)?.studentName ?? words('aStudent'),
    paper: paper ? `${paper.courseName} · ${paper.sectionName}` : '',
    from: score(request.current),
    to: score(request.proposed),
  }
}

function ChangeRow({ onOpen, ...props }: ChangeProps & { onOpen: () => void }) {
  const c = useChange(props)
  const { words, request } = props
  return (
    <li className="flex flex-wrap items-center gap-3 border-b border-border-secondary py-3 last:border-0">
      <span className="min-w-0 flex-1 text-phone-subhead">
        {words('asked', { student: c.student, paper: c.paper, from: c.from, to: c.to, reason: request.reason })}
      </span>
      <Button variant="gray" onClick={onOpen}>{words('look')}</Button>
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
          <Button variant="filled" disabled={!note.trim() || decide.isPending} onClick={() => send('reject')}>{words('decline')}</Button>
        ) : (
          <>
            <Button variant="filled" disabled={decide.isPending} onClick={() => send('approve')}>{words('approveTo', { to: c.to })}</Button>
            <Button variant="plain" disabled={decide.isPending} onClick={() => setDeclining(true)}>{words('declineNote')}</Button>
          </>
        )}
      </div>
    </Modal>
  )
}
