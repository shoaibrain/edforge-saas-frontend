import { useState, type ReactNode } from 'react'
import { AddProgress, AddResult, Button, ImportNotice, Modal, type AddOutcomeGroup } from '@edforge/ui'
import type { ImportRowResult } from '../../../../types/wave1'
import { downloadCsv } from '../../../../lib/school/classrooms'
import { fixProblem, leftOutCsv, placements, undoSummary, unreachedRows, unsavedRows } from '../../../../lib/school/import'
import type { ImportFlow } from './useImportFlow'
import { k, whyText, type ImportWords } from './words'

const added = (r: ImportRowResult) => r.outcome === 'new' || r.outcome === 'update'

export interface AddView {
  body: ReactNode
  outcome: { title: string; groups: AddOutcomeGroup[] } | null
  /** The job ended: the steps give way to what happened. */
  finished: boolean
}

/** The Add step: progress while the job runs, then what happened, with Undo where the server can undo. */
export function useAddView(flow: ImportFlow, w: ImportWords, onSeeStudents: () => void): AddView | null {
  const { t, n } = w
  const [confirming, setConfirming] = useState(false)
  const [showKept, setShowKept] = useState(false)
  if (flow.stage !== 'add') return null

  if (flow.register || flow.registerJob.data) {
    const job = flow.registerJob.data
    if (!job || job.status === 'queued' || job.status === 'running') {
      const total = job?.totalRows ?? flow.registerRows.length
      const done = job ? job.studentsCreated + job.skipped + job.failed : 0
      return { body: <AddProgress title={t(k('add.adding'), { count: total, n: n(total) })} done={done} total={total} note={done ? t(k('add.addingNote'), { done: n(done), total: n(total) }) : t(k('add.addingSoon'))} />, outcome: null, finished: false }
    }
    const body = [
      job.skipped ? t(k('add.registerSkipped'), { count: job.skipped, n: n(job.skipped) }) : '',
      job.failed ? t(k('add.registerFailed'), { count: job.failed, n: n(job.failed) }) : '',
      job.error ?? '',
    ]
      .filter(Boolean)
      .join(' ')
    return {
      body: <AddResult title={t(k('add.registerTitle'), { count: job.studentsCreated, n: n(job.studentsCreated) })} body={body || t(k('add.doneAll'))} actions={[{ label: t(k('add.seeStudents')), onSelect: onSeeStudents }, { label: t(k('wrong.another')), onSelect: flow.another }]} />,
      outcome: null,
      finished: true,
    }
  }

  const job = flow.job.data
  const sent = flow.jobSent
  const outcomes = job?.rowOutcomes ?? []
  const total = sent.length || job?.totalRows || 0

  if (!job || job.status === 'queued' || job.status === 'running') {
    const done = outcomes.length || (job ? job.studentsCreated + job.skipped + job.failed : 0)
    return {
      body: (
        <>
          <AddProgress title={t(k('add.adding'), { count: total, n: n(total) })} done={done} total={total} note={done ? t(k('add.addingNote'), { done: n(done), total: n(total) }) : t(k('add.addingSoon'))} />
          {flow.job.isError && <ImportNotice tone="warning">{t(k('add.pollFailed'))}</ImportNotice>}
        </>
      ),
      outcome: null,
      finished: false,
    }
  }

  if (job.status === 'failed') {
    const done = outcomes.length
    const rest = sent.length ? unreachedRows(sent, outcomes) : []
    return {
      body: (
        <>
          <AddProgress
            title={t(k('add.stopped'), { done: n(done), total: n(total) })}
            done={done}
            total={total}
            stopped
            note={rest.length ? t(k('add.stoppedNote'), { why: job.error ?? '', row: n(rest[0]) }).trim() : (job.error ?? '')}
            resume={rest.length ? { label: t(k('add.carryOn'), { row: n(rest[0]) }), onSelect: () => void flow.add(rest) } : undefined}
          />
          {flow.startError && <ImportNotice tone="warning">{t(k('add.startFailed'), { message: flow.startError })}</ImportNotice>}
        </>
      ),
      outcome: null,
      finished: false,
    }
  }

  const groupsOf = (places: { grade: string; letter: string; note: string; count?: number; tone?: 'neutral' | 'warning' }[]): AddOutcomeGroup[] => {
    const byGrade = new Map<string, AddOutcomeGroup>()
    for (const p of places) {
      const g = byGrade.get(p.grade) ?? { id: p.grade, label: w.gradeLabel(p.grade), sections: [] }
      byGrade.set(p.grade, { ...g, sections: [...g.sections, { id: p.letter || 'all', label: p.letter || undefined, count: p.count, note: p.note, tone: p.tone }] })
    }
    const order = new Map(w.classes.map((c, i) => [c.grade, i]))
    return [...byGrade.values()].sort((a, b) => (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999))
  }

  const pages = flow.undo.data
  if (pages) {
    const summary = undoSummary(sent, pages.flatMap((p) => p.rows), w.classes)
    const reasons = [...new Set(summary.kept.flatMap((s) => s.reasons.map((r) => r.code)))]
    const reasonKey = reasons.length === 1 && ['has_attendance', 'has_marks', 'has_exam_records', 'has_money'].includes(reasons[0]) ? reasons[0] : 'other'
    const names = summary.kept.map((s) => s.name).filter(Boolean)
    const shownNames = names.length > 2 ? t(k('undo.more'), { names: w.list(names.slice(0, 2)), n: n(names.length - 2) }) : w.list(names)
    const keptCount = summary.kept.length
    return {
      body: (
        <>
          <AddResult
            kind="undone"
            title={t(k('undo.title'), { count: summary.removed, n: n(summary.removed) })}
            body={keptCount ? t(k('undo.kept'), { count: keptCount, n: n(keptCount), why: t(k(`undo.reason.${reasonKey}`)), names: shownNames }) : t(k('undo.none'))}
            actions={[
              ...(keptCount ? [{ label: showKept ? t(k('undo.hide')) : t(k('undo.see'), { count: keptCount, n: n(keptCount) }), onSelect: () => setShowKept((v) => !v) }] : []),
              { label: t(k('wrong.another')), onSelect: flow.another },
            ]}
          />
          {showKept && keptCount > 0 && (
            <section aria-label={t(k('undo.keptList'))} className="rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))]">
              <ul role="list" className="m-0 list-none p-0">
                {summary.kept.map((s) => (
                  <li key={s.studentId} className="flex min-h-11 items-center justify-between gap-3 border-b border-[rgb(var(--separator))] px-4 py-2 last:border-b-0">
                    <span className="text-base text-[rgb(var(--text-primary))]">{s.name || s.studentId}</span>
                    <span className="text-sm text-[rgb(var(--text-secondary))]">{s.reasons[0]?.message}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      ),
      outcome: {
        title: t(k('add.whereWere')),
        groups: groupsOf(summary.places.map((p) => ({ ...p, note: p.kept ? t(k('add.kept')) : t(k('add.removed')), count: p.kept || undefined, tone: p.kept ? ('warning' as const) : undefined }))),
      },
      finished: true,
    }
  }

  const addedCount = outcomes.length ? outcomes.filter(added).length : job.studentsCreated + job.studentsEnrolled
  const skipped = job.skipped
  const unsaved = sent.length ? unsavedRows(sent, outcomes) : []
  const bySent = new Map(sent.map((s, i) => [i + 1, s]))
  const held = outcomes.flatMap((r) => {
    const s = bySent.get(r.row)
    return r.outcome === 'fix' && s ? [{ row: s.row, why: whyText(w, fixProblem(s, r)) }] : []
  })
  const sentRows = new Set(sent.map((s) => s.row))
  const notSent = flow.rows.filter((r) => !sentRows.has(r.row)).map((r) => ({ row: r.row, why: t(k('why.leftOut')) }))
  const leftOut = sent.length ? [...held, ...notSent].sort((a, b) => a.row - b.row) : []
  const download = (rows: { row: number; why: string }[]) => flow.file && downloadCsv(leftOutCsv(flow.file.sheet, rows, t(k('why.header'))), t(k('add.leftOutFile')))
  const canUndo = !!flow.jobId && addedCount > 0

  const places = sent.length ? placements(sent, outcomes, w.classes) : []
  const outcome = places.length
    ? {
        title: t(k('add.whereWent')),
        groups: groupsOf(
          places.map((p) => ({ grade: p.grade, letter: p.letter, count: p.count, note: p.failed ? t(k('add.notSaved'), { n: n(p.failed) }) : t(k('add.added')), tone: p.failed ? ('warning' as const) : undefined })),
        ),
      }
    : null

  const undoDialog = confirming && (
    <Modal
      presentation="auto"
      open
      onClose={() => !flow.undo.isPending && setConfirming(false)}
      title={t(k('undo.confirmTitle'))}
      description={t(k('undo.confirmBody'), { count: addedCount, n: n(addedCount) })}
      size="sm"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirming(false)} disabled={flow.undo.isPending}>
            {t(k('undo.cancel'))}
          </Button>
          <Button
            variant="danger"
            isLoading={flow.undo.isPending}
            onClick={() => flow.jobId && flow.undo.mutate(flow.jobId, { onSuccess: () => setConfirming(false) })}
          >
            {t(k('undo.confirm'))}
          </Button>
        </div>
      }
    >
      {flow.undo.isError ? <ImportNotice tone="warning">{t(k('undo.failed'), { message: flow.undo.error.message })}</ImportNotice> : null}
    </Modal>
  )

  if (unsaved.length) {
    const unsavedWhy = unsaved.map((row) => ({ row, why: t(k('why.server'), { message: outcomes.find((r) => bySent.get(r.row)?.row === row)?.reasons[0]?.message ?? '' }) }))
    return {
      body: (
        <>
          <AddResult
            title={t(k('add.partialTitle'), { added: n(addedCount), n: n(unsaved.length) })}
            body={t(k('add.partialBody'), { rows: w.list(unsaved.map((r) => n(r))) })}
            actions={[
              { label: t(k('add.tryAgain'), { n: n(unsaved.length) }), onSelect: () => void flow.add(unsaved) },
              { label: t(k('add.download')), onSelect: () => download(unsavedWhy) },
            ]}
            canUndo={canUndo}
            onUndo={() => setConfirming(true)}
          />
          {flow.startError && <ImportNotice tone="warning">{t(k('add.startFailed'), { message: flow.startError })}</ImportNotice>}
          {undoDialog}
        </>
      ),
      outcome,
      finished: true,
    }
  }

  const body = [
    skipped ? t(k('add.doneSkipped'), { count: skipped, n: n(skipped) }) : '',
    leftOut.length ? t(k('add.doneLeftOut'), { count: leftOut.length, n: n(leftOut.length) }) : '',
  ]
    .filter(Boolean)
    .join(' ')
  return {
    body: (
      <>
        <AddResult
          title={t(k('add.doneTitle'), { count: addedCount, n: n(addedCount) })}
          body={body || t(k('add.doneAll'))}
          actions={[
            { label: t(k('add.seeStudents')), onSelect: onSeeStudents },
            ...(leftOut.length ? [{ label: t(k('add.downloadLeftOut')), onSelect: () => download(leftOut) }] : []),
          ]}
          canUndo={canUndo}
          onUndo={() => setConfirming(true)}
        />
        {undoDialog}
      </>
    ),
    outcome,
    finished: true,
  }
}
