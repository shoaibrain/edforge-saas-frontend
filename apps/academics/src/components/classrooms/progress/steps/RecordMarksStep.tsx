/**
 * Record marks — a Progress page step (?mode=marks&assessment=). One
 * assessment, every student. The assessment is a classwork item (linked: same
 * id, its name and points fixed), one of this term's assessments, or a new
 * one. Each student is Marked, Blank (left out, fill in later), Missing
 * (counts zero) or Excused (left out). Paste from a spreadsheet previews
 * before it fills anything.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowLeft, ClipboardPaste, Search } from 'lucide-react'
import { Button, DateInput, Field, Input, RadioGroup, Select, Textarea, cn, ConfirmSheet } from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { UserAvatar } from '../../../common/UserAvatar'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { classroomTitle } from '../../../../lib/classroom-title'
import { markSavedLine, type MarksAverage } from '../../../exams/detail/marks/saved-line'
import { gradeKeys } from '../../../../hooks/useGrades'
import { recordBulkGrades } from '../../../../services/academics.service'
import { gradeRefusal } from '../../../../lib/grade-refusals'
import type { MarkCell, MarkRow, ProgressColumn } from '../../../../lib/progress'
import { longDate } from '../../../../lib/school-date'
import {
  bulkLines,
  draftError,
  draftFromCell,
  draftPoints,
  marksStats,
  parsePaste,
  typeMark,
  type MarkDraft,
  type MarkStatus,
  type PastePreview,
  type RollStudent,
} from '../../../../lib/progress-steps'
import type { GradableItem, PolicyCategory } from '../useProgressData'
import { letterFor, type PolicyLike } from '../../../../lib/school/policy'

type Translate = (key: string, values?: Record<string, unknown>) => string
type Purpose = 'formative' | 'summative' | 'none'

export interface RecordMarksStepProps {
  section: SectionResponseDto
  schoolId: string
  termId: string
  yearId: string
  termName: string | null
  assessment: string | undefined
  columns: ProgressColumn[]
  markRows: MarkRow[]
  gradable: GradableItem[]
  categories: PolicyCategory[]
  policy: PolicyLike | null
  passMark: number | null
  /** A pre-primary classroom while pre-primary is not judged: no letter. */
  unjudged?: boolean
  today: string
  calendar: string
  onAssessment: (id: string) => void
  onDone: () => void
  t: Translate
}

interface Choice {
  key: string
  assignmentId?: string
  name: string
  possible: number
  categoryId: string
  purpose: Purpose
  date: string
  linked: boolean
  existing: boolean
}

export function RecordMarksStep(props: RecordMarksStepProps) {
  const { section, schoolId, termId, yearId, termName, assessment, columns, markRows, gradable, categories, policy, passMark, unjudged = false, today, calendar, onAssessment, onDone, t } = props
  const queryClient = useQueryClient()
  const columnIds = useMemo(() => new Set(columns.map((c) => c.id)), [columns])
  const freshItems = gradable.filter((g) => !columnIds.has(g.itemId))
  const defaultCategory = categories[0]?.id ?? ''
  const purposeOf = (categoryId: string): Purpose => categories.find((c) => c.id === categoryId)?.purpose ?? 'none'

  const choice = useMemo<Choice>(() => {
    const col = columns.find((c) => c.id === assessment)
    if (col) {
      return { key: col.id, assignmentId: col.id, name: col.name, possible: col.possible, categoryId: col.categoryId ?? '', purpose: 'none', date: col.date, linked: col.linked, existing: true }
    }
    const item = assessment?.startsWith('cw:') ? gradable.find((g) => `cw:${g.itemId}` === assessment) : undefined
    if (item) {
      const categoryId = item.categoryId ?? defaultCategory
      return { key: assessment!, assignmentId: item.itemId, name: item.title, possible: item.possible, categoryId, purpose: item.purpose ?? purposeOf(categoryId), date: item.dueDate ?? today, linked: true, existing: false }
    }
    return { key: 'new', name: '', possible: 0, categoryId: defaultCategory, purpose: purposeOf(defaultCategory), date: today, linked: false, existing: false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assessment, columns, gradable, defaultCategory, today])

  const students = useMemo<RollStudent[]>(() => markRows.filter((r) => !r.left).map((r) => ({ studentId: r.studentId, name: r.name, number: r.number })), [markRows])
  const original = useMemo(() => {
    const out: Record<string, MarkCell | undefined> = {}
    for (const r of markRows) out[r.studentId] = choice.existing ? r.cells[choice.key] : undefined
    return out
  }, [markRows, choice])
  const finalIds = useMemo(() => new Set(markRows.filter((r) => r.isFinal).map((r) => r.studentId)), [markRows])

  const [name, setName] = useState(choice.name)
  const [possible, setPossible] = useState(choice.possible ? String(choice.possible) : '')
  const [categoryId, setCategoryId] = useState(choice.categoryId)
  const [purpose, setPurpose] = useState<Purpose>(choice.purpose)
  const [date, setDate] = useState(choice.date)
  const [drafts, setDrafts] = useState<Record<string, MarkDraft>>({})
  const [query, setQuery] = useState('')
  const [pasteOpen, setPasteOpen] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const [saving, setSaving] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [tried, setTried] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setName(choice.name)
    setPossible(choice.possible ? String(choice.possible) : '')
    setCategoryId(choice.categoryId)
    setPurpose(choice.purpose)
    setDate(choice.date)
    const next: Record<string, MarkDraft> = {}
    for (const s of students) next[s.studentId] = draftFromCell(original[s.studentId])
    setDrafts(next)
    setTried(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choice.key])

  const max = Number(possible) || 0
  const fixedMeta = choice.linked || choice.existing
  const lines = useMemo(() => bulkLines(students, drafts, original, !choice.existing), [students, drafts, original, choice.existing])
  const changed = students.filter((s) => lines.some((l) => l.studentId === s.studentId) && (choice.existing || drafts[s.studentId]?.status !== 'blank')).length
  const dirty = changed > 0 || (!choice.existing && name.trim() !== choice.name)
  const errors = students.filter((s) => draftError(drafts[s.studentId] ?? { value: '', status: 'blank' }, max))
  const stats = marksStats(students.map((s) => drafts[s.studentId] ?? { value: '', status: 'blank' as MarkStatus }), max, passMark)
  const counts = useMemo(() => {
    const c = { marked: 0, blank: 0, missing: 0, excused: 0 }
    for (const s of students) {
      const d = drafts[s.studentId]
      if (!d) continue
      if (d.status === 'marked' && d.value.trim() !== '') c.marked += 1
      else if (d.status === 'missing') c.missing += 1
      else if (d.status === 'excused') c.excused += 1
      else c.blank += 1
    }
    return c
  }, [students, drafts])
  const nameError = !fixedMeta && tried && !name.trim() ? t('classrooms.progress.marksStep.nameRequired') : null
  const maxError = !fixedMeta && tried && max <= 0 ? t('classrooms.progress.marksStep.pointsRequired') : null

  const q = query.trim().toLowerCase()
  const shown = students.filter((s) => !q || s.name.toLowerCase().includes(q) || s.number.toLowerCase().includes(q))
  const preview: PastePreview | null = pasteText.trim() ? parsePaste(pasteText, students, max) : null

  // Saved (S11-06): the time and the class average stay on screen with Done; any new edit clears it.
  const [savedState, setSavedState] = useState<{ at: number; average: MarksAverage | null } | null>(null)
  const { formatNumber, i18n } = useAcademicsI18n()
  const setDraft = (id: string, d: MarkDraft) => {
    setSavedState(null)
    setDrafts((prev) => ({ ...prev, [id]: d }))
  }

  const focusInput = (id: string) =>
    requestAnimationFrame(() => listRef.current?.querySelector<HTMLInputElement>(`[data-mark-input="${id}"]`)?.focus())

  const save = async () => {
    setTried(true)
    if (!fixedMeta && (!name.trim() || max <= 0)) return
    if (errors.length > 0) {
      setQuery('')
      focusInput(errors[0].studentId)
      return
    }
    const send = lines.filter((l) => !finalIds.has(l.studentId))
    if (send.length === 0) {
      onDone()
      return
    }
    if (!section.courseId || !section.primaryTeacherId) return
    setSaving(true)
    try {
      const result = await recordBulkGrades({
        courseId: section.courseId,
        courseName: section.courseName,
        sectionId: section.sectionId,
        schoolId,
        termId,
        academicYearId: yearId,
        teacherId: section.primaryTeacherId,
        assignment: {
          assignmentId: choice.assignmentId,
          assignmentName: name.trim(),
          assignmentType: 'assignment',
          categoryId,
          assessmentCategory: purpose === 'none' ? undefined : purpose,
          possiblePoints: max,
          dueDate: date || undefined,
        },
        grades: send,
      })
      await queryClient.invalidateQueries({ queryKey: gradeKeys.sectionGrades() })
      if (result.errors?.length) {
        const names = result.errors.map((e) => students.find((s) => s.studentId === e.studentId)?.name ?? e.studentId).join(', ')
        toast.warning(t('classrooms.progress.marksStep.savedSome', { count: result.recorded, names }))
      } else {
        toast.success(t('classrooms.progress.marksStep.saved', { count: result.recorded, name: name.trim() }))
        setSavedState({ at: Date.now(), average: stats.average !== null ? { value: stats.average, of: stats.counted } : null })
      }
    } catch (err) {
      const nameOf = (id: string) => students.find((s) => s.studentId === id)?.name ?? id
      toast.error(t('classrooms.progress.marksStep.saveFailed', { reason: gradeRefusal(err, t, nameOf).text }))
    } finally {
      setSaving(false)
    }
  }

  const fillFromPaste = () => {
    if (!preview) return
    setSavedState(null)
    setDrafts((prev) => {
      const next = { ...prev }
      for (const m of preview.matched) next[m.studentId] = { value: String(m.value), status: 'marked' }
      return next
    })
    setPasteOpen(false)
    setPasteText('')
  }

  const cancel = () => (dirty ? setLeaving(true) : onDone())
  const categoryOptions = categories.map((c) => ({ value: c.id, label: c.weight !== null ? t('classrooms.progress.marksStep.categoryWeight', { name: c.name, weight: c.weight }) : c.name }))
  const statusOptions = (['marked', 'blank', 'missing', 'excused'] as MarkStatus[]).map((value) => ({ value, label: t(`classrooms.progress.marksStep.status.${value}`) }))

  return (
    <div className="flex flex-col gap-5">
      <div>
        <button type="button" onClick={cancel} className="inline-flex items-center gap-1 text-sm font-semibold text-[rgb(var(--action-secondary-fg))] hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t('classrooms.progress.backToProgress')}
        </button>
      </div>
      <div className="flex flex-col gap-1">
        {/* One heading per section (L-18): "{subject} marks", the term and classroom, and how far along. */}
        <h2 className="text-2xl font-semibold text-[rgb(var(--text-primary))]">{t('p5.marks.title', { subject: section.courseName || classroomTitle(section) })}</h2>
        <p className="text-sm text-[rgb(var(--text-secondary))]">{[termName, classroomTitle(section)].filter(Boolean).join(' · ')}</p>
        {students.length > 0 && (
          <p className="text-sm tabular-nums text-[rgb(var(--text-secondary))]">
            {t('p5.marks.entered', { entered: formatNumber(counts.marked), total: formatNumber(students.length), left: formatNumber(counts.blank) })}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-5 xl:flex-row xl:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('classrooms.people.searchPlaceholder')}
              aria-label={t('classrooms.people.searchLabel')}
              prefix={<Search className="h-4 w-4" aria-hidden="true" />}
              className="w-72"
            />
            <span className="text-sm text-[rgb(var(--text-secondary))]" aria-live="polite">
              {t('classrooms.progress.marksStep.counts', counts)}
            </span>
            <span className="flex-1" />
            <Button variant="outline" onClick={() => setPasteOpen((v) => !v)} aria-expanded={pasteOpen}>
              <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
              {t('classrooms.progress.marksStep.paste')}
            </Button>
          </div>

          {pasteOpen && (
            <section aria-labelledby="paste-h" className="flex flex-col gap-3 rounded-xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-primary))] p-4">
              <h3 id="paste-h" className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t('classrooms.progress.marksStep.pasteTitle')}</h3>
              <p className="text-xs text-[rgb(var(--text-secondary))]">{t('classrooms.progress.marksStep.pasteHelp', { max: max || '—' })}</p>
              <Textarea value={pasteText} onChange={(e) => setPasteText(e.target.value)} rows={5} aria-label={t('classrooms.progress.marksStep.pasteTitle')} placeholder="DPPSW-2026-00019	18" />
              {preview && (
                <ul className="flex flex-col gap-1 text-sm">
                  <li className="text-[rgb(var(--text-primary))]">{t('classrooms.progress.marksStep.pasteMatched', { count: preview.matched.length })}</li>
                  {preview.over.length > 0 && <li className="text-[rgb(var(--state-danger-fg))]">{t('classrooms.progress.marksStep.pasteOver', { count: preview.over.length, max, names: preview.over.map((o) => o.name).join(', ') })}</li>}
                  {preview.unmatched.length > 0 && <li className="text-[rgb(var(--state-warning-fg))]">{t('classrooms.progress.marksStep.pasteUnmatched', { count: preview.unmatched.length, names: preview.unmatched.slice(0, 5).join(', ') })}</li>}
                </ul>
              )}
              <div className="flex gap-2">
                <Button onClick={fillFromPaste} disabled={!preview || preview.matched.length === 0}>{t('classrooms.progress.marksStep.pasteFill', { count: preview?.matched.length ?? 0 })}</Button>
                <Button variant="ghost" onClick={() => { setPasteOpen(false); setPasteText('') }}>{t('classrooms.actions.cancel')}</Button>
              </div>
            </section>
          )}

          <div ref={listRef} className="overflow-x-auto rounded-xl border border-[rgb(var(--border-primary)/0.3)]">
            <div className="grid min-w-2xl grid-cols-[minmax(10rem,2fr)_10rem_5rem_4rem_10rem] items-center gap-3 bg-[rgb(var(--background-primary))] px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]" aria-hidden="true">
              <span>{t('classrooms.people.col.student')}</span>
              <span>{t('classrooms.progress.marksStep.mark')}</span>
              <span>{t('classrooms.progress.marksStep.percent')}</span>
              <span>{t('classrooms.progress.lens.letter')}</span>
              <span>{t('classrooms.progress.marksStep.statusLabel')}</span>
            </div>
            {shown.map((s) => {
              const d = drafts[s.studentId] ?? { value: '', status: 'blank' as MarkStatus }
              const err = draftError(d, max)
              const pts = draftPoints(d, max)
              const pct = pts !== null && max > 0 ? Math.round((pts / max) * 1000) / 10 : null
              const below = pct !== null && passMark !== null && pct < passMark
              const isFinal = finalIds.has(s.studentId)
              const inputOff = isFinal || d.status === 'missing' || d.status === 'excused'
              return (
                <div key={s.studentId} className="grid min-w-2xl grid-cols-[minmax(10rem,2fr)_10rem_5rem_4rem_10rem] items-center gap-3 border-t border-[rgb(var(--border-secondary))] px-4 py-2">
                  <span className="flex min-w-0 items-center gap-2.5">
                    <UserAvatar userId={s.studentId} userName={s.name} size="sm" />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-semibold text-[rgb(var(--text-primary))]">{s.name}</span>
                      <span className="truncate font-mono text-xs text-[rgb(var(--text-tertiary))]">{s.number}</span>
                    </span>
                  </span>
                  <span className="flex flex-col gap-0.5">
                    <span className="flex items-center gap-1.5">
                      <Input
                        data-mark-input={s.studentId}
                        inputMode="decimal"
                        size="sm"
                        value={d.value}
                        disabled={inputOff}
                        invalid={!!err}
                        onChange={(e) => setDraft(s.studentId, typeMark(e.target.value))}
                        onKeyDown={(e) => {
                          if (e.key !== 'Enter') return
                          e.preventDefault()
                          const i = shown.findIndex((x) => x.studentId === s.studentId)
                          const next = shown[i + 1]
                          if (next) focusInput(next.studentId)
                        }}
                        aria-label={t('classrooms.progress.lens.markFor', { name: s.name, item: name || t('classrooms.progress.marksStep.newAssessment'), max: max || '—' })}
                        aria-describedby={err ? `mark-err-${s.studentId}` : undefined}
                        className="w-20 tabular-nums"
                      />
                      <span className="text-sm text-[rgb(var(--text-tertiary))]">/ {max || '—'}</span>
                    </span>
                    {err && <span id={`mark-err-${s.studentId}`} className="text-xs font-semibold text-[rgb(var(--state-danger-fg))]">{err === 'over' ? t('classrooms.progress.lens.over', { max }) : t('classrooms.progress.lens.notNumber')}</span>}
                  </span>
                  <span className={cn('text-sm tabular-nums', below ? 'font-semibold text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-secondary))]')}>{pct === null ? '—' : `${pct}%`}</span>
                  <span className={cn('text-sm font-semibold', below ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-primary))]')}>{pct === null || unjudged ? '—' : letterFor(pct, policy)?.letter ?? '—'}</span>
                  <Select
                    value={d.status}
                    onChange={(v) => v && setDraft(s.studentId, v === 'marked' ? { value: d.value, status: 'marked' } : { value: '', status: v as MarkStatus })}
                    options={statusOptions}
                    aria-label={t('classrooms.progress.marksStep.statusFor', { name: s.name })}
                    disabled={isFinal}
                    size="sm"
                  />
                </div>
              )
            })}
          </div>
          <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('classrooms.progress.marksStep.keys')}</p>
        </div>

        <div className="flex flex-col gap-4 xl:w-96 xl:flex-none">
          <section aria-labelledby="as-h" className="flex flex-col gap-4 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5">
            <h3 id="as-h" className="text-base font-semibold text-[rgb(var(--text-primary))]">{t('classrooms.progress.marksStep.assessment')}</h3>
            <Select
              required
              label={t('classrooms.progress.marksStep.choose')}
              value={choice.key}
              onChange={(v) => {
                if (!v || v === choice.key) return
                if (dirty) {
                  toast.info(t('classrooms.progress.marksStep.saveFirst'))
                  return
                }
                onAssessment(v)
              }}
              options={[
                ...columns.filter((c) => c.linked).map((c) => ({ value: c.id, label: t('classrooms.progress.marksStep.optLinked', { name: c.name, points: c.possible }) })),
                ...freshItems.map((g) => ({ value: `cw:${g.itemId}`, label: t('classrooms.progress.marksStep.optClasswork', { name: g.title, points: g.possible }) })),
                ...columns.filter((c) => !c.linked).map((c) => ({ value: c.id, label: t('classrooms.progress.marksStep.optTerm', { name: c.name, points: c.possible }) })),
                { value: 'new', label: t('classrooms.progress.marksStep.newAssessment') },
              ]}
            />
            {fixedMeta ? (
              <div className="flex gap-3">
                <Fixed label={t('classrooms.progress.marksStep.name')} value={name} />
                <Fixed label={t('classrooms.progress.marksStep.outOf')} value={String(max)} narrow />
              </div>
            ) : (
              <div className="flex gap-3">
                <Field required label={t('classrooms.progress.marksStep.name')} error={nameError ?? undefined} className="min-w-0 flex-1">
                  <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={255} />
                </Field>
                <Field required label={t('classrooms.progress.marksStep.outOf')} error={maxError ?? undefined} className="w-24">
                  <Input value={possible} onChange={(e) => setPossible(e.target.value)} inputMode="decimal" />
                </Field>
              </div>
            )}
            {fixedMeta && (
              <p className="text-xs text-[rgb(var(--text-tertiary))]">{choice.linked ? t('classrooms.progress.marksStep.fixedLinked') : t('classrooms.progress.marksStep.fixedExisting')}</p>
            )}
            {choice.existing ? (
              <div className="flex gap-3">
                <Fixed label={t('classrooms.progress.marksStep.category')} value={categories.find((c) => c.id === categoryId)?.name ?? categoryId} />
                <Fixed label={t('classrooms.progress.marksStep.assessedOn')} value={date ? longDate(date, calendar) : ''} />
              </div>
            ) : (
              <>
            <Select
              required
              label={t('classrooms.progress.marksStep.category')}
              value={categoryId || null}
              onChange={(v) => {
                setCategoryId(v ?? '')
                setPurpose(purposeOf(v ?? ''))
              }}
              options={categoryOptions}
              disabled={categories.length === 0}
            />
            <div className="flex flex-col gap-1.5 text-sm">
            <span id="purpose-label" className="font-medium text-[rgb(var(--text-secondary))]">{t('classrooms.progress.marksStep.purpose')}</span>
            <RadioGroup
              aria-labelledby="purpose-label"
              value={purpose}
              onChange={(v) => setPurpose(v as Purpose)}
              options={(['formative', 'summative', 'none'] as Purpose[]).map((value) => ({
                value,
                label: t(`classrooms.progress.marksStep.purposeOpt.${value}`),
                description: value === purposeOf(categoryId) && value !== 'none' ? t('classrooms.progress.marksStep.categoryDefault') : undefined,
              }))}
            />
            </div>
            <DateInput label={t('classrooms.progress.marksStep.assessedOn')} value={date} onChange={setDate} calendarSystem={calendar} max={today} today={today} />
              </>
            )}
          </section>

          <section aria-labelledby="st-h" className="flex flex-col gap-2 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5 text-sm">
            <div className="flex items-baseline gap-2">
              <h3 id="st-h" className="text-base font-semibold text-[rgb(var(--text-primary))]">{t('classrooms.progress.marksStep.soFar')}</h3>
              <span className="flex-1" />
              <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('classrooms.progress.marksStep.counted', { count: stats.counted })}</span>
            </div>
            <Stat label={t('classrooms.progress.marksStep.average')} value={stats.average === null ? '—' : `${stats.average} / ${max}${max ? ` · ${Math.round((stats.average / max) * 100)}%` : ''}`} />
            <Stat label={t('classrooms.progress.marksStep.median')} value={stats.median === null ? '—' : String(stats.median)} />
            <Stat label={t('classrooms.progress.marksStep.highLow')} value={stats.high === null ? '—' : `${stats.high} · ${stats.low}`} />
            {passMark !== null && <Stat label={t('classrooms.progress.marksStep.below', { mark: passMark })} value={String(stats.below)} danger={stats.below > 0} />}
          </section>
        </div>
      </div>

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-5 py-3 shadow-lg">
        <span className="text-sm tabular-nums text-[rgb(var(--text-primary))]">{t('classrooms.progress.marksStep.counts', counts)}</span>
        <span className="flex-1" />
        {errors.length > 0 && (
          <button type="button" onClick={() => { setQuery(''); focusInput(errors[0].studentId) }} className="text-sm font-semibold text-[rgb(var(--state-danger-fg))] hover:underline">
            {t('classrooms.progress.marksStep.toFix', { count: errors.length, name: errors[0].name })}
          </button>
        )}
        {savedState ? (
          <>
            <span role="status" className="text-sm font-semibold text-[rgb(var(--state-success-fg))]">{markSavedLine(savedState.at, savedState.average, t, i18n.language, formatNumber)}</span>
            <Button onClick={onDone}>{t('p5.marks.done')}</Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={cancel}>{t('classrooms.actions.cancel')}</Button>
            <Button onClick={() => void save()} isLoading={saving} disabled={saving}>{t('classrooms.progress.marksStep.save')}</Button>
          </>
        )}
      </div>

      <ConfirmSheet
        open={leaving}
        onCancel={() => setLeaving(false)}
        onConfirm={() => {
          setLeaving(false)
          onDone()
        }}
        title={t('classrooms.progress.roll.leaveTitle')}
        body={t('classrooms.progress.marksStep.leaveBody')}
        confirmLabel={t('classrooms.progress.roll.leave')}
        cancelLabel={t('classrooms.progress.roll.stay')}
        tone="danger"
      />
    </div>
  )
}

function Fixed({ label, value, narrow }: { label: string; value: string; narrow?: boolean }) {
  return (
    <div className={cn('flex flex-col gap-1.5 text-sm', narrow ? 'w-24' : 'min-w-0 flex-1')}>
      <span className="font-medium text-[rgb(var(--text-secondary))]">{label}</span>
      <span className="flex h-10 items-center truncate rounded-lg bg-[rgb(var(--background-tertiary))] px-3 font-semibold text-[rgb(var(--text-primary))]">{value || '—'}</span>
    </div>
  )
}

function Stat({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-[rgb(var(--border-secondary))] pt-2">
      <span className="text-[rgb(var(--text-secondary))]">{label}</span>
      <b className={cn('font-semibold tabular-nums', danger ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-primary))]')}>{value}</b>
    </div>
  )
}
