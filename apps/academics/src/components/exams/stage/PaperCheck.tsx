/**
 * One class's paper sent for checking: how many scores are in, who has none,
 * then approve it or send it back with a note. Each part of the paper is its
 * own sheet on the server, so either step moves them in turn.
 */
import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useMoveScoreSheet } from '@edforge/api-client/hooks'
import { formatSchoolDate, formatSchoolTime, useSchoolSettings } from '@edforge/date-utils'
import { Avatar, Button, Modal, PaperStages, useIsPhone } from '@edforge/ui'
import { Textarea } from '@edforge/ui/forms'
import type { ExamStageRead } from '../../../hooks/useExamStage'
import type { ClassPaper } from '../../../lib/exams/stage'
import { STAGES } from '../../../lib/exams/sheets'
import { useAcademicsI18n } from '../../../lib/i18n'
import { CheckSheet } from './CheckSheet'
import { SECTION_HEADING } from './ExamHead'

export function PaperCheck({ read, examId, paper, off, onDone }: { read: ExamStageRead; examId: string; paper: ClassPaper; off: boolean; onDone: () => void }) {
  const { t, formatNumber } = useAcademicsI18n()
  const phone = useIsPhone()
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
  const day = (at: string) => formatSchoolDate(at, 'monthDay', { timeZone })
  // The server names who sent each part; the published type does not carry the name yet.
  const parts = paper.parts.map((s) => ({ ...s, by: (s as { submittedByName?: string }).submittedByName }))
  const named = parts.flatMap((s) => (s.by ? [k('partBy', { part: s.partLabel ?? k('scores'), name: s.by })] : []))
  const senders = [...new Set(parts.flatMap((s) => (s.by ? [s.by] : [])))]
  const list = new Intl.ListFormat(read.ctx.lang.startsWith('en') ? 'en-GB' : read.ctx.lang)
  const sent = paper.sentAt ? k(named.length ? 'sentOn' : 'sentOnly', { date: `${day(paper.sentAt)}, ${formatSchoolTime(paper.sentAt, { timeZone })}` }) : ''
  const sendBackTo = senders.length ? k('sendBackTo', { name: list.format(senders) }) : k('sendBack')
  return (
    <>
      {/* A phone has no room for the steps; the title and the buttons say where the paper stands. */}
      {phone ? null : (
        <div className="mb-4.5">
          <PaperStages label={k('paperStage')} current={STAGES.indexOf(paper.stage)} steps={STAGES.map((x) => t(`enterScores.stages.${x}`))} />
        </div>
      )}
      {named.length || sent ? <p className="mx-1 mt-0 mb-4.5 text-phone-footnote leading-4.5 text-text-secondary">{[named.join(', '), sent].filter(Boolean).join(' · ')}</p> : null}
      <h2 className={`mx-1 my-0 ${SECTION_HEADING}`}>{k('whoEntered')}</h2>
      <div className="mb-4 rounded-[14px] bg-background-secondary px-4 py-0.5">
        {parts.map((s) => {
          const inOf = k('inOf', { n: formatNumber(s.progress.entered), all: formatNumber(s.progress.students - s.progress.notTaking) })
          const finished = s.by && s.submittedAt ? k('finished', { date: day(s.submittedAt) }) : ''
          return (
            <div key={s.part} className="flex min-h-14 items-center gap-3 border-t-[0.5px] border-[rgb(var(--separator))] py-2 first:border-t-0">
              {s.by ? <Avatar name={s.by} decorative size="md" /> : null}
              <span className="min-w-0 flex-1">
                <b className="block text-phone-footnote leading-4.5">{s.by ?? s.partLabel ?? k('scores')}</b>
                <span className="block text-xs leading-4 text-text-secondary">{[s.by ? s.partLabel : '', inOf, finished].filter(Boolean).join(' · ')}</span>
                {s.progress.missing ? <span className="block text-xs leading-4 text-text-secondary">{k('missing', { count: s.progress.missing })}</span> : null}
              </span>
            </div>
          )
        })}
      </div>
      {failed ? <p role="alert" className="mx-1 text-phone-footnote text-state-danger-fg">{k('moveFailed')}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        {can('check').length ? <Button variant="filled" disabled={off || busy} onClick={() => void run('check')}>{k('approve', { count: scores })}</Button> : null}
        {can('return').length ? <Button variant="plain" disabled={off || busy} onClick={() => setReturning(true)}>{sendBackTo}</Button> : null}
        {can('lock').length ? <Button variant="gray" disabled={off || busy} onClick={() => setLocking(true)}>{k('lock')}</Button> : null}
        <Button variant="plain" onClick={() => void navigate({ to: '/classrooms/$sectionId/marks', params: { sectionId: paper.sectionId }, search: { exam: examId } })}>{k('openSheet')}</Button>
      </div>
      <Modal open={locking} onClose={() => setLocking(false)} title={k('lockTitle')} description={k('lockHelp')} presentation="dialog" size="sm" question showCloseButton={false} closeDisabled={busy}>
        {failed ? <p role="alert" className="text-phone-footnote text-state-danger-fg">{k('moveFailed')}</p> : null}
        <div className="mt-1 flex justify-end gap-2">
          <Button variant="gray" disabled={busy} onClick={() => setLocking(false)}>{k('cancel')}</Button>
          <Button variant="filled" disabled={off || busy} onClick={() => void run('lock')}>{k('lock')}</Button>
        </div>
      </Modal>
      {returning ? <CheckSheet title={sendBackTo} closeLabel={k('closeSheet')} busy={busy} onClose={() => setReturning(false)}>
        <p className="mt-0 text-phone-footnote text-text-secondary">{senders.length === 1 ? k('returnHelpNamed', { name: senders[0]!.split(' ')[0] }) : k('returnHelp')}</p>
        <label className="mb-3 block text-phone-footnote font-semibold">
          {k('noteToTeacher')}
          <Textarea className="mt-1 text-phone-subhead font-normal" rows={4} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        {failed ? <p role="alert" className="text-phone-footnote text-state-danger-fg">{k('moveFailed')}</p> : null}
        <Button variant="filled" className="w-full justify-center" disabled={off || !note.trim() || busy} onClick={() => void run('return')}>{k('sendBack')}</Button>
      </CheckSheet> : null}
    </>
  )
}
