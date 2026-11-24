/**
 * Create or edit a classwork item — a Classwork tab step (?mode=new&type=,
 * ?mode=edit&item=). The type is locked once created; questions and
 * materials have no due date, points or category. "Record marks for this"
 * adds an empty column to the current term in Progress with the item's id,
 * so the item and its marks are one assessment. Save as draft, Publish, or
 * pick a publish time (`acadClassworkSchedule`; the server publishes it within
 * five minutes of that time). Files wait for `acadClassworkAttachments`: on a
 * new item they upload right after the save.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowLeft } from 'lucide-react'
import { useAcadFlag } from '@edforge/abac'
import { Button, Checkbox, DateInput, Field, Input, RadioGroup, Select, Switch, Textarea, cn } from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { ConfirmationDialog } from '../../common/ConfirmationDialog'
import { classworkKeys } from '../../../hooks/useClasswork'
import { gradeKeys } from '../../../hooks/useGrades'
import { useUploadQueue } from '../../../hooks/useUploadQueue'
import { createClassworkItem, createClassworkTopic, recordBulkGrades, updateClassworkItem } from '../../../services/academics.service'
import { uploadClassworkFile } from '../../../services/academic-files.service'
import { contentRefusal } from '../../../lib/content-refusals'
import { gradeRefusal } from '../../../lib/grade-refusals'
import { longDate } from '../../../lib/school-date'
import {
  GRADED,
  TILE,
  createPayload,
  formFromItem,
  publishTimeText,
  scheduleChange,
  scheduleInstant,
  scheduleParts,
  scheduleProblem,
  updatePayload,
  validateEditor,
  type ClassworkType,
  type EditorForm,
  type StreamItem,
} from '../../../lib/classwork'
import type { ClassworkData } from './useClassworkData'
import { ClassworkFiles, DraftClassworkFiles } from './ClassworkFiles'
import { TypeIcon } from './ClassworkTab'

type Translate = (key: string, values?: Record<string, unknown>) => string
const TYPES: ClassworkType[] = ['assignment', 'quiz', 'question', 'material']
const NEW_TOPIC = '__new__'

export function ClassworkEditor({
  section,
  schoolId,
  data,
  item,
  initialType,
  canRecordMarks,
  onDone,
  t,
}: {
  section: SectionResponseDto
  schoolId: string
  data: ClassworkData
  item: StreamItem | null
  initialType: ClassworkType
  /** grades:create, or staff on this classroom: what adding the marks column needs. */
  canRecordMarks: boolean
  onDone: (itemId?: string) => void
  t: Translate
}) {
  const queryClient = useQueryClient()
  const editing = !!item
  const purposeOf = (categoryId: string) => data.categories.find((c) => c.id === categoryId)?.purpose ?? 'none'
  const blank: EditorForm = useMemo(() => {
    const categoryId = data.categories[0]?.id ?? ''
    return { type: initialType, title: '', description: '', topicId: '', dueDate: '', possiblePoints: '100', categoryId, purpose: purposeOf(categoryId) as EditorForm['purpose'] }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialType, data.categories])
  const start = item ? formFromItem(item) : blank
  const [form, setForm] = useState<EditorForm>(start)
  const [newTopic, setNewTopic] = useState('')
  const [recordMarks, setRecordMarks] = useState(!editing)
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState<null | 'draft' | 'published' | 'save'>(null)
  const [leaving, setLeaving] = useState(false)
  const scheduleOn = useAcadFlag('acadClassworkSchedule')
  const filesOn = useAcadFlag('acadClassworkAttachments')
  const canSchedule = scheduleOn && (!item || item.status !== 'published')
  const startAt = item?.scheduledAt ? scheduleParts(item.scheduledAt, data.timeZone) : null
  const [later, setLater] = useState(!!startAt)
  const [publishDay, setPublishDay] = useState(startAt?.day ?? '')
  const [publishTime, setPublishTime] = useState(startAt?.time ?? '')
  const describeUpload = useCallback((err: unknown) => contentRefusal(err, t), [t])
  const files = useUploadQueue(describeUpload)

  useEffect(() => {
    if (!editing) setForm((f) => ({ ...f, categoryId: f.categoryId || blank.categoryId, purpose: f.categoryId ? f.purpose : blank.purpose }))
  }, [blank, editing])

  const graded = GRADED.includes(form.type)
  const errors = validateEditor(form)
  const scheduling = canSchedule && later
  const timeProblem = scheduling ? scheduleProblem(publishDay, publishTime, data.timeZone) : null
  const shownErrors = tried ? errors : {}
  const dirty = JSON.stringify(form) !== JSON.stringify(start) || !!newTopic.trim() || later !== !!startAt || publishDay !== (startAt?.day ?? '') || publishTime !== (startAt?.time ?? '') || files.items.length > 0
  const category = data.categories.find((c) => c.id === form.categoryId)
  const canLink = canRecordMarks && graded && !editing && Number(form.possiblePoints) > 0 && !!data.termId && !!data.yearId && !!section.courseId && !!section.primaryTeacherId
  const set = <K extends keyof EditorForm>(key: K, value: EditorForm[K]) => setForm((f) => ({ ...f, [key]: value }))

  const resolveTopic = async (): Promise<string> => {
    if (form.topicId !== NEW_TOPIC) return form.topicId
    const name = newTopic.trim()
    if (!name) return ''
    const topic = await createClassworkTopic({ sectionId: section.sectionId, schoolId, name })
    return topic.topicId
  }

  const submit = async (mode: 'draft' | 'published' | 'save') => {
    setTried(true)
    const schedules = scheduling && mode !== 'draft' && mode !== 'published'
    if (Object.keys(errors).length > 0 || (schedules && timeProblem)) return
    const wanted = schedules ? scheduleInstant(publishDay, publishTime, data.timeZone) : null
    setSaving(mode)
    try {
      const topicId = await resolveTopic()
      const f = { ...form, topicId }
      let itemId = item?.itemId
      if (item) {
        const patch = { ...updatePayload(item, f, mode === 'save' ? undefined : mode, category?.name), ...(canSchedule && mode === 'save' ? scheduleChange(item.scheduledAt, wanted) : {}) }
        if (Object.keys(patch).length > 0) await updateClassworkItem(item.itemId, schoolId, section.sectionId, patch)
      } else {
        const payload = wanted ? { ...createPayload(f, 'scheduled', category?.name), scheduledAt: wanted } : createPayload(f, mode === 'save' ? 'draft' : mode, category?.name)
        const created = await createClassworkItem({ sectionId: section.sectionId, schoolId, ...payload } as never)
        itemId = created.itemId
        if (recordMarks && canLink && data.roster.length > 0) {
          try {
            await recordBulkGrades({
              courseId: section.courseId!,
              courseName: section.courseName,
              sectionId: section.sectionId,
              schoolId,
              termId: data.termId!,
              academicYearId: data.yearId,
              teacherId: section.primaryTeacherId!,
              assignment: {
                assignmentId: created.itemId,
                assignmentName: f.title.trim(),
                assignmentType: f.type,
                categoryId: f.categoryId,
                assessmentCategory: f.purpose === 'none' ? undefined : f.purpose,
                possiblePoints: Number(f.possiblePoints),
                dueDate: f.dueDate || undefined,
              },
              grades: data.roster.map((s) => ({ studentId: s.studentId, studentName: s.studentName })),
            })
            await queryClient.invalidateQueries({ queryKey: gradeKeys.sectionGrades() })
          } catch (err) {
            toast.error(t('classrooms.cw.editor.linkFailed', { reason: gradeRefusal(err, t).text }))
          }
        }
      }
      if (!item && itemId && files.items.length > 0) {
        const newId = itemId
        const failed = await files.run(files.items, (file, onProgress) => uploadClassworkFile(newId, schoolId, section.sectionId, file, onProgress))
        if (failed > 0) toast.error(t('content.files.someFailed', { count: failed }))
      }
      await queryClient.invalidateQueries({ queryKey: classworkKeys.section(section.sectionId) })
      const name = f.title.trim()
      toast.success(wanted && !editing ? t('classrooms.cw.schedule.scheduled', { name, when: publishTimeText(wanted, data.calendar, data.timeZone, t) }) : t(editing ? 'classrooms.cw.editor.updated' : mode === 'published' ? 'classrooms.cw.editor.published' : 'classrooms.cw.editor.drafted', { name }))
      onDone(itemId)
    } catch (err) {
      toast.error(t('classrooms.cw.editor.saveFailed', { reason: contentRefusal(err, t) }))
    } finally {
      setSaving(null)
    }
  }

  const cancel = () => (dirty ? setLeaving(true) : onDone(item?.itemId))
  const titleKey = editing ? 'classrooms.cw.editor.editTitle' : `classrooms.cw.editor.newTitle.${form.type}`

  return (
    <div className="flex flex-col gap-5">
      <div>
        <button type="button" onClick={cancel} className="inline-flex items-center gap-1 text-sm font-semibold text-[rgb(var(--action-secondary-fg))] hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />{t('classrooms.cw.editor.back')}
        </button>
      </div>
      <h2 className="text-2xl font-semibold text-[rgb(var(--text-primary))]">{t(titleKey)}</h2>

      <div className="flex flex-col gap-5 xl:flex-row xl:items-start">
        <section className="flex min-w-0 max-w-3xl flex-1 flex-col gap-4 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5">
          <div className="flex flex-col gap-2">
            <span id="cw-type-l" className="text-sm font-medium text-[rgb(var(--text-secondary))]">{t('classrooms.cw.editor.type')}</span>
            <div role="radiogroup" aria-labelledby="cw-type-l" className="inline-flex w-fit flex-wrap gap-0.5 rounded-xl bg-[rgb(var(--background-tertiary))] p-1">
              {TYPES.map((ty) => (
                <button
                  key={ty}
                  type="button"
                  role="radio"
                  aria-checked={form.type === ty}
                  disabled={editing && form.type !== ty}
                  onClick={() => set('type', ty)}
                  className={cn('inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm disabled:opacity-40', form.type === ty ? 'bg-[rgb(var(--background-secondary))] font-semibold text-[rgb(var(--text-primary))] shadow-sm' : 'font-medium text-[rgb(var(--text-secondary))]')}
                >
                  <TypeIcon type={ty} className="h-3.5 w-3.5" />{t(`classrooms.cw.type.${ty}`)}
                </button>
              ))}
            </div>
            <p className="text-xs text-[rgb(var(--text-tertiary))]">{editing ? t('classrooms.cw.editor.typeLocked') : t('classrooms.cw.editor.typeHelp')}</p>
          </div>

          <Field required label={t('classrooms.cw.editor.title')} error={shownErrors.title ? t(`classrooms.cw.editor.titleError.${shownErrors.title}`) : undefined}>
            <Input value={form.title} onChange={(e) => set('title', e.target.value)} placeholder={t('classrooms.cw.editor.titlePlaceholder')} maxLength={255} autoFocus={!editing} />
          </Field>
          <Field label={form.type === 'question' ? t('classrooms.cw.questionHeading') : t('classrooms.cw.instructions')} optionalText={null}>
            <Textarea value={form.description} onChange={(e) => set('description', e.target.value)} rows={5} maxLength={5000} placeholder={t('classrooms.cw.editor.instructionsPlaceholder')} />
          </Field>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Select
              label={t('classrooms.cw.topicLabel')}
              optionalText={null}
              value={form.topicId}
              onChange={(v) => set('topicId', v ?? '')}
              options={[{ value: '', label: t('classrooms.cw.noTopic') }, ...data.topics.map((x) => ({ value: x.topicId, label: x.name })), { value: NEW_TOPIC, label: t('classrooms.cw.editor.newTopicOption') }]}
            />
            {form.topicId === NEW_TOPIC ? (
              <Field label={t('classrooms.cw.topicName')} optionalText={null}>
                <Input value={newTopic} onChange={(e) => setNewTopic(e.target.value)} maxLength={200} />
              </Field>
            ) : graded ? (
              <DateInput label={t('classrooms.cw.dueLabel')} value={form.dueDate} onChange={(d) => set('dueDate', d)} calendarSystem={data.calendar} today={data.today} />
            ) : null}
          </div>
          {graded && form.topicId === NEW_TOPIC && (
            <DateInput label={t('classrooms.cw.dueLabel')} value={form.dueDate} onChange={(d) => set('dueDate', d)} calendarSystem={data.calendar} today={data.today} />
          )}

          {graded && (
            <>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <Select
                  label={t('classrooms.cw.categoryLabel')}
                  optionalText={null}
                  value={form.categoryId || null}
                  onChange={(v) => setForm((f) => ({ ...f, categoryId: v ?? '', purpose: purposeOf(v ?? '') as EditorForm['purpose'] }))}
                  options={data.categories.map((c) => ({ value: c.id, label: c.weight !== null ? t('classrooms.progress.marksStep.categoryWeight', { name: c.name, weight: c.weight }) : c.name }))}
                  disabled={data.categories.length === 0}
                />
                <Field label={t('classrooms.cw.pointsLabel')} optionalText={null} error={shownErrors.possiblePoints ? t('classrooms.cw.editor.pointsError') : undefined}>
                  <Input value={form.possiblePoints} onChange={(e) => set('possiblePoints', e.target.value)} inputMode="decimal" />
                </Field>
              </div>
              <div className="flex flex-col gap-1.5 text-sm">
                <span id="cw-purpose-l" className="font-medium text-[rgb(var(--text-secondary))]">{t('classrooms.progress.marksStep.purpose')}</span>
                <RadioGroup
                  aria-labelledby="cw-purpose-l"
                  direction="horizontal"
                  value={form.purpose}
                  onChange={(v) => set('purpose', v as EditorForm['purpose'])}
                  options={(['formative', 'summative', 'none'] as const).map((value) => ({
                    value,
                    label: t(`classrooms.progress.marksStep.purposeOpt.${value}`),
                    description: value !== 'none' && value === purposeOf(form.categoryId) ? t('classrooms.progress.marksStep.categoryDefault') : undefined,
                  }))}
                />
              </div>
            </>
          )}

          {item ? (
            <ClassworkFiles itemId={item.itemId} schoolId={schoolId} sectionId={section.sectionId} canEdit t={t} />
          ) : (
            filesOn && <DraftClassworkFiles queue={files} disabled={!!saving} t={t} />
          )}
        </section>

        <div className="flex flex-col gap-4 xl:w-96 xl:flex-none">
          {canSchedule && (
            <section aria-labelledby="cw-when-h" className="flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5 text-sm">
              <h3 id="cw-when-h" className="text-base font-semibold text-[rgb(var(--text-primary))]">{t('classrooms.cw.schedule.heading')}</h3>
              <Switch
                checked={later}
                onChange={(on) => {
                  setLater(on)
                  if (on && !publishDay) setPublishDay(data.today)
                }}
                label={t('classrooms.cw.schedule.later')}
                description={t('classrooms.cw.schedule.laterHelp')}
              />
              {later && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-1">
                  <DateInput label={t('classrooms.cw.schedule.day')} value={publishDay} onChange={setPublishDay} calendarSystem={data.calendar} today={data.today} />
                  <Field label={t('classrooms.cw.schedule.time')} optionalText={null}>
                    <Input type="time" value={publishTime} onChange={(e) => setPublishTime(e.target.value)} />
                  </Field>
                  {tried && timeProblem && <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))] sm:col-span-2 xl:col-span-1">{t(`classrooms.cw.schedule.problem.${timeProblem}`)}</p>}
                </div>
              )}
            </section>
          )}
          {graded && !editing && canRecordMarks && (
            <section aria-labelledby="cw-marks-h" className="flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5 text-sm">
              <h3 id="cw-marks-h" className="text-base font-semibold text-[rgb(var(--text-primary))]">{t('classrooms.cw.marksHeading')}</h3>
              <Checkbox
                checked={recordMarks && canLink}
                onChange={() => setRecordMarks((v) => !v)}
                disabled={!canLink}
                label={t('classrooms.cw.editor.recordMarks')}
                description={canLink ? t('classrooms.cw.editor.recordMarksHelp', { term: data.termName ?? t('classrooms.progress.marks.title') }) : t('classrooms.cw.editor.recordMarksOff')}
              />
              {data.termName && <Row label={t('classrooms.cw.editor.term')} value={data.termName} />}
              {category && <Row label={t('classrooms.cw.editor.countsToward')} value={category.weight !== null ? `${category.name} · ${category.weight}%` : category.name} />}
            </section>
          )}
          <section aria-label={t('classrooms.cw.editor.preview')} className="flex flex-col gap-3 rounded-2xl bg-[rgb(var(--background-tertiary))] p-5">
            <span className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('classrooms.cw.editor.preview')}</span>
            <div className="flex items-center gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-4 py-3">
              <span className={cn('grid h-10 w-10 flex-none place-items-center rounded-xl', TILE[form.type])}><TypeIcon type={form.type} className="h-5 w-5" /></span>
              <span className="flex min-w-0 flex-col gap-1">
                <span className="truncate font-semibold text-[rgb(var(--text-primary))]">{form.title.trim() || t('classrooms.cw.editor.yourTitle')}</span>
                <span className="flex flex-wrap gap-2 text-xs text-[rgb(var(--text-secondary))]">
                  <span>{t(`classrooms.cw.type.${form.type}`)}</span>
                  {graded && form.dueDate && <span>{t('classrooms.cw.due', { date: longDate(form.dueDate, data.calendar) })}</span>}
                  {graded && form.possiblePoints && <span>{t('classrooms.progress.lens.points', { points: form.possiblePoints })}</span>}
                </span>
              </span>
            </div>
          </section>
        </div>
      </div>

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-5 py-3 shadow-lg">
        <span className="text-xs text-[rgb(var(--text-tertiary))]">
          {editing
            ? item?.status === 'scheduled' && !canSchedule ? t('classrooms.cw.scheduledNote') : ''
            : scheduling ? t('classrooms.cw.schedule.visibility') : t('classrooms.cw.editor.visibilityHelp')}
        </span>
        <span className="flex-1" />
        <Button variant="ghost" onClick={cancel} disabled={!!saving}>{t('classrooms.actions.cancel')}</Button>
        {editing ? (
          <>
            {(item?.status === 'draft' || item?.status === 'scheduled') && !scheduling && <Button variant="outline" onClick={() => void submit('published')} isLoading={saving === 'published'} disabled={!!saving}>{t('classrooms.cw.editor.saveAndPublish')}</Button>}
            <Button onClick={() => void submit('save')} isLoading={saving === 'save'} disabled={!!saving}>{t('classrooms.cw.editor.saveChanges')}</Button>
          </>
        ) : (
          <>
            <Button variant="outline" onClick={() => void submit('draft')} isLoading={saving === 'draft'} disabled={!!saving}>{t('classrooms.cw.editor.saveDraft')}</Button>
            {scheduling ? (
              <Button onClick={() => void submit('save')} isLoading={saving === 'save'} disabled={!!saving}>{t('classrooms.cw.schedule.action')}</Button>
            ) : (
              <Button onClick={() => void submit('published')} isLoading={saving === 'published'} disabled={!!saving}>{t('classrooms.cw.publish')}</Button>
            )}
          </>
        )}
      </div>

      <ConfirmationDialog
        open={leaving}
        onClose={() => setLeaving(false)}
        onConfirm={() => {
          setLeaving(false)
          onDone(item?.itemId)
        }}
        title={t('classrooms.progress.roll.leaveTitle')}
        description={t('classrooms.cw.editor.leaveBody')}
        confirmText={t('classrooms.progress.roll.leave')}
        cancelText={t('classrooms.progress.roll.stay')}
        variant="destructive"
      />
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-[rgb(var(--border-secondary))] pt-2">
      <span className="text-[rgb(var(--text-secondary))]">{label}</span>
      <b className="font-semibold text-[rgb(var(--text-primary))]">{value}</b>
    </div>
  )
}
