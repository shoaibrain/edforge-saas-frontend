/**
 * Result cards (plan §5.3.6): nothing before closing; a status line while
 * results build (the exam polls); a failure with Try again (a translated
 * waiting-on-EdForge toast every click until B4); then the band, toolbar,
 * table and quick look. Figures and sort need the full set (≤ 500); above it
 * the band shows "—" and the table pages by cursor. Grades shown are the
 * server's, never recomputed. Cards carry no section, so the grade is shown.
 */
import { useEffect, useMemo, useState } from 'react'
import { Download, Loader2 } from 'lucide-react'
import type { ExamResponseDto, ResultCardResponseDto } from '@aibrains/shared-types'
import { Avatar, BandAction, CursorPager, EmptyState, Flag, InlineAlert, Pager, PillSelect, PulseBand, PulseSection, QuickLookBlock, QuickLookLine, QuickLookPanel, SearchPill, StackBar, cn, isVersionConflict, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { Input, Textarea } from '@edforge/ui/forms'
import { csvCell } from '@edforge/ui/csv'
import { formatSchoolDate } from '@edforge/date-utils'
import type { ExamsContext } from '../../../hooks/useExamsContext'
import { useAllResultCards, useResultCards, useUpdateResultCardConduct, useUpdateResultCardRemark } from '../../../hooks/useResultCards'
import { useBackendPending } from '../../../lib/backend-pending'
import { byPosition, cardLines, cardStats, failedSubject, ngReason, ngSubjects } from '../../../lib/exams/cards'
import type { ExamAbilities } from '../../../lib/exams/abilities'
import type { ExamDetailSearch } from '../../../lib/exams/search'
import { getResultCard, parseApiError } from '../../../services/academics.service'
import { downloadCsv } from '../../../lib/school/classrooms'
import { openReportCardPrint } from '../ReportCardPrint'
import { useReportCardLetterhead } from '../../../hooks/useReportCardLetterhead'
import { useAcademicsI18n } from '../../../lib/i18n'

export interface ResultCardsTabProps {
  ctx: ExamsContext
  exam: ExamResponseDto
  abilities: ExamAbilities
  search: ExamDetailSearch
  set: (patch: Partial<ExamDetailSearch>) => void
  schoolName?: string
}

const TH = 'px-3 py-2.5 text-left text-xs font-bold text-[rgb(var(--text-tertiary))]'
const PAGE = 25

export function ResultCardsTab({ ctx, exam, abilities, search, set, schoolName }: ResultCardsTabProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.cards.${key}`, o)
  const pending = useBackendPending()
  const generated = exam.resultGenerationStatus === 'generated' && (exam.status === 'closed' || exam.status === 'published')
  const all = useAllResultCards(exam.examId, exam.schoolId, generated && abilities.viewCards)
  const full = all.data?.items ?? null
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined])
  const paged = useResultCards({ examId: exam.examId, schoolId: exam.schoolId, limit: PAGE, cursor: cursors[cursors.length - 1] }, generated && abilities.viewCards && all.isSuccess && !full)
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const stats = cardStats(full, ctx.scheme)
  const division = ctx.scheme === 'division'
  const multi = (exam.gradeLevels ?? []).length > 1

  const rows = useMemo(() => {
    const base = full ? [...full].sort(byPosition) : (paged.data?.items ?? [])
    const needle = q.trim().toLowerCase()
    return base.filter(
      (c) =>
        (!search.cardsGrade || c.studentIdentity?.gradeLevel === search.cardsGrade) &&
        (!needle || c.studentIdentity?.legalName?.toLowerCase().includes(needle) || c.studentIdentity?.emisStudentId?.toLowerCase().includes(needle)) &&
        (!search.cardsChip || (search.cardsChip === 'ng' ? failedSubject(c, ctx.scheme) : !c.classTeacherRemark?.trim())),
    )
  }, [full, paged.data, q, search.cardsGrade, search.cardsChip, ctx.scheme])
  const shown = full ? rows.slice((page - 1) * PAGE, page * PAGE) : rows
  const open = search.card ? (full ?? paged.data?.items ?? []).find((c) => c.cardId === search.card) : undefined

  if (exam.status !== 'closed' && exam.status !== 'published') return <EmptyState title={k('none.title')} description={k('none.body')} />
  if (!abilities.viewCards) return <InlineAlert variant="info">{k('noAccess')}</InlineAlert>
  if (exam.resultGenerationStatus === 'pending' || !exam.resultGenerationStatus) {
    return (
      <EmptyState
        icon={<Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />}
        title={<span role="status">{k('pending.title')}</span>}
        description={k('pending.body')}
      />
    )
  }
  if (exam.resultGenerationStatus === 'failed') {
    return (
      <InlineAlert variant="danger" role="alert" title={k('failed.title')}>
        <p>{k('failed.body')}</p>
        {abilities.transition && (
          <button
            type="button"
            className="mt-2 inline-flex h-10 items-center rounded-xl bg-[rgb(var(--tint))] px-4 text-sm font-semibold text-[rgb(var(--on-tint))]"
            onClick={() => pending('rebuildResults', ['POST /academics/exams/:id/results/regenerate (B4)'], { everyClick: true })}
          >
            {k('failed.retry')}
          </button>
        )}
      </InlineAlert>
    )
  }

  const ledger = () => {
    if (!full) {
      pending('markLedger', ['GET /academics/exams/:id/summary · cursor + sort on result cards (B17)'])
      return
    }
    const subjects = [...new Set(full.flatMap((c) => c.courseScores.map((s) => s.courseName ?? s.courseId)))]
    const head = [k('csv.student'), k('csv.emis'), k('csv.grade'), ...subjects, k('csv.total'), division ? k('csv.percentage') : k('csv.gpa'), division ? k('csv.division') : k('csv.overall'), k('csv.position')]
    const lines = [head, ...[...full].sort(byPosition).map((c) => [c.studentIdentity?.legalName ?? '', c.studentIdentity?.emisStudentId ?? '', c.studentIdentity?.gradeLevel ?? '', ...subjects.map((s) => { const x = c.courseScores.find((y) => (y.courseName ?? y.courseId) === s); return x ? `${x.rawScore} (${x.grade})` : '' }), `${c.totalScore}/${c.totalMaxMarks}`, division ? (c.percentage ?? '') : c.termGpa, division ? (c.division ?? '') : c.overallGrade, c.classRank ?? ''])]
    downloadCsv(lines.map((l) => l.map(csvCell).join(',')).join('\r\n') + '\r\n', `${exam.examName.replace(/[^\w-]+/g, '-')}-${ctx.today}.csv`)
  }

  return (
    <div className="flex flex-col gap-4">
      {exam.status === 'published' && stats && stats.published < stats.total && <InlineAlert variant="warning">{k('legacyDrafts', { count: stats.total - stats.published })}</InlineAlert>}
      <PulseBand label={k('band')}>
        <PulseSection
          tone="teal"
          label={division ? k('passedAll') : k('gradedAll')}
          value={stats ? `${formatNumber(stats.total ? Math.round((stats.gradedAll / stats.total) * 100) : 0)}%` : '—'}
          unit={stats ? k('ofStudents', { n: formatNumber(stats.gradedAll), total: formatNumber(stats.total) }) : undefined}
          caption={stats ? undefined : k('needsSummary')}
        >
          {stats && <StackBar label={k('gradedBar', { n: stats.gradedAll, total: stats.total })} parts={[{ value: stats.gradedAll, tone: 'done' }, { value: stats.withNg, tone: 'red' }]} />}
        </PulseSection>
        <PulseSection
          tone="violet"
          label={division ? k('avgPct') : k('avgGpa')}
          value={stats ? (division ? (stats.avgPct === null ? '—' : `${stats.avgPct}%`) : (stats.avgGpa ?? '—')) : '—'}
          unit={division ? k('avgPctUnit') : k('avgGpaUnit')}
        />
        <PulseSection tone="red" label={k('toCheck')} caption={exam.status === 'published' ? k('publishedOn', { date: formatSchoolDate(exam.publishedAt ?? exam.updatedAt, 'medium', { calendar: ctx.calendar, language: ctx.lang }) }) : k('publishTogether', { count: stats?.total ?? 0, value: formatNumber(stats?.total ?? 0) })}>
          {stats && (
            <span className="flex flex-wrap gap-2" role="group" aria-label={k('toCheck')}>
              {stats.withNg > 0 && <Flag tone="red" count={stats.withNg} label={division ? k('failedSubject') : k('withNg')} pressed={search.cardsChip === 'ng'} onClick={() => set({ cardsChip: search.cardsChip === 'ng' ? undefined : 'ng' })} />}
              {stats.noRemark > 0 && <Flag tone="gold" count={stats.noRemark} label={k('noRemark')} pressed={search.cardsChip === 'noRemark'} onClick={() => set({ cardsChip: search.cardsChip === 'noRemark' ? undefined : 'noRemark' })} />}
            </span>
          )}
        </PulseSection>
      </PulseBand>

      <div className="flex flex-wrap items-center gap-2">
        <SearchPill className="w-64" value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder={k('search')} label={k('searchLabel')} />
        <PillSelect label={k('grade')} value={search.cardsGrade ?? ''} options={[{ value: '', label: k('allGrades') }, ...(exam.gradeLevels ?? []).map((g) => ({ value: g, label: ctx.gradeLabel(g) }))]} active={!!search.cardsGrade} onChange={(v) => set({ cardsGrade: v || undefined })} />
        <span className="text-xs text-[rgb(var(--text-tertiary))]">{full ? k('sortedRank') : k('sortNeedsAll')}</span>
        <span className="flex-1" />
        <BandAction tone="blue" icon={<Download className="h-4 w-4" />} onClick={ledger}>
          {k('ledger')}
        </BandAction>
      </div>

      <div className={open ? 'grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_25rem]' : ''}>
        <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
          <div className="overflow-x-auto">
            <Table className="w-full text-sm">
              <TableHeader className="bg-[rgb(var(--background-primary))]">
                <TableRow>
                  <TableHead scope="col" className={TH}>{k('student')}</TableHead>
                  <TableHead scope="col" className={TH}>{k('gradeCol')}</TableHead>
                  <TableHead scope="col" className={`${TH} text-right`}>{k('total')}</TableHead>
                  <TableHead scope="col" className={TH}>{division ? k('pctDivision') : k('gpaGrade')}</TableHead>
                  <TableHead scope="col" className={`${TH} text-right`}>{multi ? k('positionAll') : k('position')}</TableHead>
                  <TableHead scope="col" className={TH}>{k('status')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(all.isLoading || paged.isLoading) && (
                  <TableRow><TableCell colSpan={6} role="status" className="px-3 py-6 text-center text-[rgb(var(--text-secondary))]">{k('loading')}</TableCell></TableRow>
                )}
                {shown.map((c) => {
                  const name = c.studentIdentity?.legalName ?? '—'
                  const fail = failedSubject(c, ctx.scheme)
                  return (
                    <TableRow
                      key={c.cardId}
                      tabIndex={0}
                      aria-selected={search.card === c.cardId || undefined}
                      onClick={() => set({ card: search.card === c.cardId ? undefined : c.cardId })}
                      onKeyDown={(e) => { if (e.key === 'Enter') set({ card: c.cardId }) }}
                      className={cn('cursor-pointer border-t border-[rgb(var(--border-secondary))] hover:bg-[rgb(var(--background-primary)/0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--border-focus))]', search.card === c.cardId && 'bg-[rgb(var(--tint-soft)/0.45)]')}
                    >
                      <TableCell className="px-3 py-2.5">
                        <span className="flex items-center gap-2.5">
                          <Avatar decorative name={name} src={personPicture('student', c.studentId)} size="sm" />
                          <span className="min-w-0">
                            <span className="block truncate font-semibold text-[rgb(var(--text-primary))]">{name}</span>
                            {c.studentIdentity?.emisStudentId && <span className="block text-xs text-[rgb(var(--text-secondary))]">{k('emis', { id: c.studentIdentity.emisStudentId })}</span>}
                          </span>
                        </span>
                      </TableCell>
                      <TableCell className="px-3 py-2.5">{c.studentIdentity?.gradeLevel ? ctx.gradeLabel(c.studentIdentity.gradeLevel) : '—'}</TableCell>
                      <TableCell className="px-3 py-2.5 text-right tabular-nums">{formatNumber(c.totalScore)} / {formatNumber(c.totalMaxMarks)}</TableCell>
                      <TableCell className={cn('px-3 py-2.5', fail && 'font-semibold text-[rgb(var(--state-danger-fg))]')}>
                        {division ? `${c.percentage ?? '—'}% · ${c.division ?? (c.result === 'fail' ? k('fail') : '—')}` : `${c.termGpa} · ${c.overallGrade}`}
                        {!division && ngSubjects(c).length > 0 && <span className="ml-1.5 text-xs">{k('ngCount', { count: ngSubjects(c).length })}</span>}
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-right tabular-nums">{c.classRank ?? '—'}</TableCell>
                      <TableCell className="px-3 py-2.5">
                        <span className={cn('inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold', c.status === 'published' ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]')}>
                          {k(`cardStatus.${c.status}`)}
                        </span>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
          {full ? (
            <Pager
              className="border-t border-[rgb(var(--border-secondary))] px-4 py-3"
              page={page}
              pages={Math.max(1, Math.ceil(rows.length / PAGE))}
              from={rows.length ? (page - 1) * PAGE + 1 : 0}
              to={Math.min(rows.length, page * PAGE)}
              total={rows.length}
              size={PAGE}
              onPage={setPage}
              labels={{ range: (from, to, total) => t('examModule.list.footer.range', { from, to, total }), rowsPerPage: t('examModule.list.footer.rowsPerPage'), previous: t('examModule.list.footer.previous'), next: t('examModule.list.footer.next'), page: (n) => t('examModule.list.footer.page', { page: n }), nav: t('examModule.list.footer.nav') }}
            />
          ) : (
            <CursorPager
              className="border-t border-[rgb(var(--border-secondary))] px-4 py-3"
              hasPrev={cursors.length > 1}
              hasNext={!!paged.data?.hasMore}
              onPrev={() => setCursors((c) => c.slice(0, -1))}
              onNext={() => setCursors((c) => [...c, paged.data?.lastEvaluatedKey])}
              labels={{ previous: t('examModule.marks.prev'), next: t('examModule.marks.next'), nav: t('examModule.marks.pages') }}
            />
          )}
        </div>
        {open && <ResultCardQuickLook key={open.cardId} ctx={ctx} exam={exam} card={open} canEdit={abilities.editCards && open.status !== 'published'} schoolName={schoolName} onClose={() => set({ card: undefined })} />}
      </div>
    </div>
  )
}

export function ResultCardQuickLook({ ctx, exam, card, canEdit, schoolName, onClose }: { ctx: ExamsContext; exam: ExamResponseDto; card: ResultCardResponseDto; canEdit: boolean; schoolName?: string; onClose: () => void }) {
  const letterhead = useReportCardLetterhead(exam.schoolId, true)
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.cards.quick.${key}`, o)
  const policyLine = (c: ResultCardResponseDto) => (c.gradingPolicyName ? (typeof c.minimumPassingGrade === 'number' ? k('policyPass', { name: c.gradingPolicyName, min: c.minimumPassingGrade }) : c.gradingPolicyName) : '')
  const [conduct, setConduct] = useState(card.conduct ?? '')
  const [remark, setRemark] = useState(card.classTeacherRemark ?? '')
  const conductM = useUpdateResultCardConduct({ quiet: true })
  const remarkM = useUpdateResultCardRemark({ quiet: true })
  const division = ctx.scheme === 'division'
  // What each field was filled from: something newer on the card is someone else's.
  const [from, setFrom] = useState({ conduct: card.conduct ?? '', remark: card.classTeacherRemark ?? '' })
  const [notes, setNotes] = useState<string[]>([])
  const [checking, setChecking] = useState(false)
  useEffect(() => {
    const now = { conduct: card.conduct ?? '', remark: card.classTeacherRemark ?? '' }
    const follows = (typed: string, had: string, latest: string) => typed === had || typed.trim() === latest
    const next = { ...from }
    if (follows(conduct, from.conduct, now.conduct)) {
      next.conduct = now.conduct
      setConduct(now.conduct)
    }
    if (follows(remark, from.remark, now.remark)) {
      next.remark = now.remark
      setRemark(now.remark)
    }
    setFrom(next)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a change on the card moves the fields
  }, [card.conduct, card.classTeacherRemark])
  const changedConduct = !!conduct.trim() && conduct.trim() !== from.conduct
  const changedRemark = !!remark.trim() && remark.trim() !== from.remark
  const saving = checking || conductM.isPending || remarkM.isPending

  const save = async () => {
    setNotes([])
    setChecking(true)
    try {
      let latest: ResultCardResponseDto
      try {
        latest = await getResultCard(card.cardId, card.enrollmentId, exam.schoolId)
      } catch {
        setNotes([k('unchecked')])
        return
      }
      const theirs = { conduct: latest.conduct ?? '', remark: latest.classTeacherRemark ?? '' }
      const movedConduct = changedConduct && theirs.conduct !== from.conduct && theirs.conduct !== conduct.trim()
      const movedRemark = changedRemark && theirs.remark !== from.remark && theirs.remark !== remark.trim()
      if (movedConduct || movedRemark) {
        // Told once: saving again replaces what they saved.
        setFrom({ conduct: movedConduct ? theirs.conduct : from.conduct, remark: movedRemark ? theirs.remark : from.remark })
        setNotes([...(movedConduct ? [k('movedConduct', { theirs: theirs.conduct })] : []), ...(movedRemark ? [k('movedRemark', { theirs: theirs.remark })] : [])])
        return
      }
      // Only changed, non-empty fields: the backend refuses an empty value (R26).
      let version = latest.version
      const ids = { cardId: card.cardId, enrollmentId: card.enrollmentId, schoolId: exam.schoolId }
      try {
        if (changedConduct) {
          version = (await conductM.mutateAsync({ ...ids, conduct: conduct.trim(), expectedVersion: version })).version
          setFrom((f) => ({ ...f, conduct: conduct.trim() }))
        }
        if (changedRemark) {
          await remarkM.mutateAsync({ ...ids, classTeacherRemark: remark.trim(), expectedVersion: version })
          setFrom((f) => ({ ...f, remark: remark.trim() }))
        }
      } catch (error) {
        // Any other refusal is already in a toast; the typed words stay either way.
        if (isVersionConflict(parseApiError(error).code)) setNotes([k('movedAgain')])
      }
    } finally {
      setChecking(false)
    }
  }

  return (
    <QuickLookPanel
      label={k('label')}
      title={card.studentIdentity?.emisStudentId ? t('examModule.cards.emis', { id: card.studentIdentity.emisStudentId }) : undefined}
      status={<span className="inline-flex h-6 items-center rounded-md bg-[rgb(var(--background-tertiary))] px-2 text-xs font-semibold text-[rgb(var(--text-secondary))]">{t(`examModule.cards.cardStatus.${card.status}`)}</span>}
      onClose={onClose}
      closeLabel={k('close')}
      top={
        <>
          <span className="text-sm text-[rgb(var(--text-secondary))]">
            <b className="font-semibold text-[rgb(var(--text-primary))]">{card.studentIdentity?.legalName}</b>
            {card.studentIdentity?.gradeLevel && ` · ${ctx.gradeLabel(card.studentIdentity.gradeLevel)}`}
          </span>
          <span className="flex flex-wrap items-baseline gap-2">
            <b className="text-3xl font-bold tracking-tight text-[rgb(var(--text-primary))]">{division ? (card.division ?? (card.result === 'fail' ? t('examModule.cards.fail') : '—')) : card.overallGrade}</b>
            <span className="text-sm text-[rgb(var(--text-secondary))]">{division ? `${card.percentage ?? '—'}%` : k('gpa', { gpa: card.termGpa })}</span>
          </span>
        </>
      }
      actions={
        <>
          {canEdit && (
            <button type="button" disabled={saving || (!changedConduct && !changedRemark)} onClick={() => void save()} className="inline-flex h-10 flex-1 items-center justify-center rounded-xl bg-[rgb(var(--tint))] px-3.5 text-sm font-semibold text-[rgb(var(--on-tint))] disabled:opacity-50">
              {k('save')}
            </button>
          )}
          <button type="button" onClick={() => openReportCardPrint(card, exam, schoolName, { letterhead })} className="inline-flex h-10 items-center justify-center rounded-xl border border-[rgb(var(--border-primary))] px-3.5 text-sm font-semibold text-[rgb(var(--text-primary))]">
            {k('print')}
          </button>
        </>
      }
      footer={<span className="text-xs text-[rgb(var(--text-tertiary))]">{[card.status === 'published' ? k('published', { date: card.publishedAt ? formatSchoolDate(card.publishedAt, 'medium', { calendar: ctx.calendar, language: ctx.lang }) : '' }) : k('withExam'), policyLine(card)].filter(Boolean).join(' · ')}</span>}
    >
      {ngSubjects(card).map((c) => {
        const r = ngReason(c)
        return (
          <p key={c.courseId} role="note" className="rounded-xl bg-[rgb(var(--state-danger-bg))] px-3 py-2 text-sm text-[rgb(var(--state-danger-fg))]">
            {r.key === 'absent' ? k('ngAbsent', { subject: c.courseName }) : r.key === 'part' ? k('ngPart', { subject: c.courseName, part: r.part, obtained: r.obtained, pass: r.pass }) : k('ngBelow', { subject: c.courseName })}
          </p>
        )
      })}
      <QuickLookBlock title={k('subjects')}>
        {cardLines(card).map((l) => (
          <QuickLookLine
            key={l.courseId}
            label={l.name}
            sub={l.parts.length ? l.parts.map((p) => `${p.label} ${p.obtained}`).join(' · ') : undefined}
            value={
              <span className="flex items-center gap-2 text-xs">
                <span className="tabular-nums">{formatNumber(l.marks)} / {formatNumber(l.max)}</span>
                <span className={cn('rounded px-1.5 py-0.5 font-semibold', l.ng ? 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]' : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]')}>{l.grade}</span>
              </span>
            }
          />
        ))}
        <span className="my-1 border-t border-[rgb(var(--border-secondary))]" />
        <QuickLookLine label={k('total')} value={`${formatNumber(card.totalScore)} / ${formatNumber(card.totalMaxMarks)}`} strong />
      </QuickLookBlock>
      <QuickLookBlock title={k('notes')}>
        {notes.map((note) => (
          <p key={note} role="alert" className="rounded-xl bg-[rgb(var(--state-danger-bg))] px-3 py-2 text-sm text-[rgb(var(--state-danger-fg))]">
            {note}
          </p>
        ))}
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-[rgb(var(--text-primary))]">{k('conduct')}</span>
          <Input value={conduct} disabled={!canEdit} maxLength={2000} onChange={(e) => setConduct(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-[rgb(var(--text-primary))]">{k('remark')}</span>
          <Textarea rows={3} value={remark} disabled={!canEdit} maxLength={2000} onChange={(e) => setRemark(e.target.value)} />
        </label>
        {!canEdit && <span className="text-xs text-[rgb(var(--text-tertiary))]">{card.status === 'published' ? k('lockedPublished') : k('lockedRole')}</span>}
      </QuickLookBlock>
    </QuickLookPanel>
  )
}
