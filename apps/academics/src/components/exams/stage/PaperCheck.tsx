/**
 * One class's paper sent for checking: how many scores are in, who has none,
 * then approve it or send it back with a note. Each part of the paper is its
 * own sheet on the server, so either step moves them in turn.
 */
import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useMoveScoreSheet } from '@edforge/api-client/hooks'
import { formatSchoolDate, useSchoolSettings } from '@edforge/date-utils'
import { Button, Modal, PaperStages } from '@edforge/ui'
import { Textarea } from '@edforge/ui/forms'
import type { ExamStageRead } from '../../../hooks/useExamStage'
import type { ClassPaper } from '../../../lib/exams/stage'
import { STAGES } from '../../../lib/exams/sheets'
import { useAcademicsI18n } from '../../../lib/i18n'

export function PaperCheck({ read, examId, paper, onDone }: { read: ExamStageRead; examId: string; paper: ClassPaper; onDone: () => void }) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examCheck.${key}`, o)
  const navigate = useNavigate()
  const timeZone = useSchoolSettings()?.timezone
  const move = useMoveScoreSheet(read.ctx.schoolId, examId)
  const [returning, setReturning] = useState(false)
  const [locking, setLocking] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const can = (action: 'check' | 'return' | 'lock') => paper.parts.filter((s) => s.allowed.includes(action))
  const run = async (action: 'check' | 'return' | 'lock') => {
    setBusy(true)
    setFailed(false)
    try {
      for (const s of can(action)) await move.mutateAsync({ action, examCourseId: s.examCourseId, sectionId: s.sectionId, part: s.part, expectedVersion: s.version, ...(action === 'return' && { note: note.trim() }) })
      setReturning(false)
      setLocking(false)
      onDone()
    } catch {
      setFailed(true)
      read.reload()
    } finally {
      setBusy(false)
    }
  }

  const scores = Math.max(...paper.parts.map((s) => s.progress.entered))
  return (
    <>
      <div className="mb-4">
        <PaperStages label={k('paperStage')} current={STAGES.indexOf(paper.stage)} steps={STAGES.map((x) => t(`enterScores.stages.${x}`))} />
      </div>
      {paper.sentAt ? <p className="mx-1 text-phone-footnote text-text-secondary">{k('sentOn', { date: formatSchoolDate(paper.sentAt, 'monthDay', { timeZone }) })}</p> : null}
      <ul className="m-0 mb-4 list-none rounded-xl bg-background-secondary px-4 py-0">
        {paper.parts.map((s) => (
          <li key={s.part} className="border-b border-border-secondary py-3 last:border-0">
            <span className="block text-phone-subhead font-semibold">{s.partLabel ?? k('scores')}</span>
            <span className={s.progress.missing ? 'block text-phone-footnote text-state-warning-fg' : 'block text-phone-footnote text-text-secondary'}>
              {[k('inOf', { n: formatNumber(s.progress.entered), all: formatNumber(s.progress.students - s.progress.notTaking) }), s.progress.missing ? k('missing', { count: s.progress.missing }) : ''].filter(Boolean).join(' · ')}
            </span>
          </li>
        ))}
      </ul>
      {failed ? <p role="alert" className="mx-1 text-phone-footnote text-state-danger-fg">{k('moveFailed')}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        {can('check').length ? <Button variant="filled" disabled={busy} onClick={() => void run('check')}>{k('approve', { count: scores })}</Button> : null}
        {can('return').length ? <Button variant="gray" disabled={busy} onClick={() => setReturning(true)}>{k('sendBack')}</Button> : null}
        {can('lock').length ? <Button variant="gray" disabled={busy} onClick={() => setLocking(true)}>{k('lock')}</Button> : null}
        <Button variant="plain" onClick={() => void navigate({ to: '/classrooms/$sectionId/marks', params: { sectionId: paper.sectionId }, search: { exam: examId } })}>{k('openSheet')}</Button>
      </div>
      <Modal open={locking} onClose={() => setLocking(false)} title={k('lockTitle')} description={k('lockHelp')} presentation="dialog" size="sm" question showCloseButton={false} closeDisabled={busy}>
        {failed ? <p role="alert" className="text-phone-footnote text-state-danger-fg">{k('moveFailed')}</p> : null}
        <div className="mt-1 flex justify-end gap-2">
          <Button variant="gray" disabled={busy} onClick={() => setLocking(false)}>{k('cancel')}</Button>
          <Button variant="filled" disabled={busy} onClick={() => void run('lock')}>{k('lock')}</Button>
        </div>
      </Modal>
      <Modal open={returning} onClose={() => setReturning(false)} title={k('sendBack')} presentation="panel" closeDisabled={busy}>
        <p className="mt-0 text-phone-footnote text-text-secondary">{k('returnHelp')}</p>
        <label className="mb-3 block text-phone-footnote font-semibold">
          {k('noteToTeacher')}
          <Textarea className="mt-1 text-phone-subhead font-normal" rows={4} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        {failed ? <p role="alert" className="text-phone-footnote text-state-danger-fg">{k('moveFailed')}</p> : null}
        <Button variant="filled" disabled={!note.trim() || busy} onClick={() => void run('return')}>{k('sendBack')}</Button>
      </Modal>
    </>
  )
}
