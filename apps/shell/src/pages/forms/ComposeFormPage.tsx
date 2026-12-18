/**
 * Make and publish a family form (gap 4, screen "forms/compose"): the form,
 * who answers, the questions; the family's phone beside it, changing as you
 * type. Leaders and office staff write forms (the server answers
 * FORM_MANAGERS_ONLY to anyone else). Once published the questions lock; the
 * title, note, date and audience can still change, and closing is final.
 * Routes: /academics/forms/new and /academics/forms/$formId.
 */
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { addIsoDays, formatSchoolDate, useSchoolToday } from '@edforge/date-utils'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { isCode } from '@edforge/api-client/errors'
import { enqueueSave, registerSaveHandler } from '@edforge/api-client/save-queue'
import { createGuardianForm, getGuardianForm, guardianFormKeys, updateGuardianForm, type GuardianForm } from '@edforge/api-client/school-life'
import { Button, DateInput, Drawer, ErrorState, GroupedListSkeleton, InlineAlert, Input, MobilePageFrame, StatusWord, Switch, Textarea, useConfirm, useHigToast, useOnlineStatus, focusRingInset } from '@edforge/ui'
import { cn } from '@/lib/utils'
import { GradeChips } from '../../components/scheduling/GradeChips'
import { useSchoolGradeChips } from '../../components/scheduling/useSchoolGradeChips'
import { useSettings } from '../../lib/shell-context'
import { useAppStore } from '../../stores/app.store'
import { useCanMakeForms } from './use-can-make-forms'
import {
  EMPTY_DRAFT,
  canAddQuestion,
  draftFromForm,
  draftProblems,
  moveQuestion,
  newQuestion,
  toCreateBody,
  toUpdateBody,
  type FormDraft,
} from './compose-model'
import { FamilyPreview } from './FamilyPreview'
import { QuestionEditor } from './QuestionEditor'

const WRITE_KIND = 'guardian-form.write'

type QueuedWrite = { schoolId: string; formId?: string; create?: ReturnType<typeof toCreateBody>; update?: ReturnType<typeof toUpdateBody> }

function useWriteQueue() {
  useEffect(
    () =>
      registerSaveHandler<QueuedWrite, unknown>(WRITE_KIND, {
        send: ({ schoolId, formId, create, update }) => (formId && update ? updateGuardianForm(schoolId, formId, update) : createGuardianForm(schoolId, create!)),
      }),
    [],
  )
}

export default function ComposeFormPage() {
  const { t, i18n } = useTranslation('academics')
  const language = i18n.language
  const { formId } = useParams({ strict: false }) as { formId?: string }
  const navigate = useNavigate()
  const toast = useHigToast()
  const online = useOnlineStatus()
  const queryClient = useQueryClient()
  const { confirm, sheet } = useConfirm()
  const switches = useFeatureSwitches()
  const on = switches.isOn('acadGuardianForms')
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const canMake = useCanMakeForms(schoolId)
  const today = useSchoolToday()
  const settings = useSettings()
  const bs = settings?.calendarSystem === 'bikram_sambat'
  const { grades } = useSchoolGradeChips(schoolId || null)
  useWriteQueue()

  const existing = useQuery({
    queryKey: guardianFormKeys.one(schoolId, formId ?? '', 'Staff'),
    queryFn: () => getGuardianForm(schoolId, formId!, 'Staff'),
    enabled: on && !!schoolId && !!formId,
  })
  const form: GuardianForm | undefined = existing.data
  const [draft, setDraft] = useState<FormDraft>(EMPTY_DRAFT)
  const [loadedVersion, setLoadedVersion] = useState<number | null>(null)
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [problem, setProblem] = useState<'denied' | 'changed' | 'pastDue' | 'locked' | 'failed' | null>(null)

  useEffect(() => {
    if (form && form.version !== loadedVersion) {
      setDraft(draftFromForm(form))
      setLoadedVersion(form.version)
    }
  }, [form, loadedVersion])

  const status = form?.status ?? 'draft'
  const locked = status !== 'draft'
  const frozen = status === 'closed'
  const problems = draftProblems(draft, today)
  const patch = (p: Partial<FormDraft>) => setDraft((d) => ({ ...d, ...p }))
  const dayOf = (iso: string) => formatSchoolDate(iso, 'weekday', { language })

  const failWith = (err: unknown) => {
    setProblem(
      isCode(err, 'FORM_MANAGERS_ONLY')
        ? 'denied'
        : isCode(err, 'FORM_CHANGED')
          ? 'changed'
          : isCode(err, 'FORM_PAST_DUE')
            ? 'pastDue'
            : isCode(err, 'FORM_QUESTIONS_LOCKED', 'FORM_STATUS_CONFLICT')
              ? 'locked'
              : 'failed',
    )
    if (isCode(err, 'FORM_CHANGED', 'FORM_QUESTIONS_LOCKED', 'FORM_STATUS_CONFLICT')) void queryClient.invalidateQueries({ queryKey: guardianFormKeys.all })
  }

  const save = async (publish: boolean) => {
    setTried(true)
    setProblem(null)
    if (publish && problems.count) return
    if (!draft.title.trim()) return
    const create = toCreateBody(draft, publish)
    const update = form ? toUpdateBody(draft, form.version, { locked, action: publish ? 'publish' : undefined }) : undefined
    if (!online) {
      enqueueSave<QueuedWrite>({ kind: WRITE_KIND, payload: { schoolId, formId: form?.formId, create, update }, subject: { formId: form?.formId ?? 'new' }, label: draft.title.trim() })
      toast({ message: t('forms.compose.queued') })
      return
    }
    setBusy(true)
    try {
      const saved = form ? await updateGuardianForm(schoolId, form.formId, update!) : await createGuardianForm(schoolId, create)
      await queryClient.invalidateQueries({ queryKey: guardianFormKeys.all })
      toast({ message: publish ? t('forms.compose.published') : t('forms.compose.draftSaved') })
      if (!form) void navigate({ to: '/academics/forms/$formId', params: { formId: saved.formId }, replace: true })
      else setLoadedVersion(null)
    } catch (err) {
      failWith(err)
    } finally {
      setBusy(false)
    }
  }

  const close = async () => {
    if (!form) return
    const ok = await confirm({
      tier: 2,
      title: t('forms.compose.closeTitle', { title: form.title }),
      body: t('forms.compose.closeBody'),
      confirmLabel: t('forms.compose.closeConfirm'),
      cancelLabel: t('forms.compose.keepOpen'),
    })
    if (!ok) return
    setBusy(true)
    setProblem(null)
    try {
      await updateGuardianForm(schoolId, form.formId, { action: 'close', version: form.version })
      await queryClient.invalidateQueries({ queryKey: guardianFormKeys.all })
      setLoadedVersion(null)
      toast({ message: t('forms.compose.closed') })
    } catch (err) {
      failWith(err)
    } finally {
      setBusy(false)
    }
  }

  const title = formId ? form?.title ?? t('forms.compose.pageTitle') : t('forms.compose.newTitle')
  const frame = (body: React.ReactNode, footer?: React.ReactNode) => (
    <>
      <MobilePageFrame
        title={title}
        chrome="pushed"
        back={{ label: t('forms.compose.back'), href: '/academics/forms' }}
        desktopHeader={
          <div className="mx-auto w-full max-w-5xl px-6 pt-6">
            <h1 className="ef-display m-0 text-3xl text-[rgb(var(--text-primary))]">{title}</h1>
          </div>
        }
      >
        <div className="mx-auto w-full max-w-5xl px-0 pb-6 pt-2 md:px-6 md:pt-4">{body}</div>
        {footer}
      </MobilePageFrame>
      {sheet}
    </>
  )

  if (switches.status === 'loading' || existing.isLoading) return frame(<GroupedListSkeleton rows={4} label={title} />)
  if (!on) return frame(<p className="m-0 max-w-prose text-base text-[rgb(var(--text-secondary))]">{t('forms.off')}</p>)
  if (formId && (existing.isError || !form)) return frame(<ErrorState size="card" title={title} action={<Button variant="secondary" onClick={() => void existing.refetch()}>{t('forms.tryAgain')}</Button>} />)
  if (problem === 'denied' || !canMake) return frame(<InlineAlert variant="warning">{t('forms.compose.denied')}</InlineAlert>)

  const statusWord = frozen ? { tone: 'neutral' as const, label: t('forms.status.closed') } : locked ? { tone: 'success' as const, label: t('forms.status.published') } : { tone: 'neutral' as const, label: t('forms.status.draft') }
  const presets = [3, 7, 14].map((n) => addIsoDays(today, n))
  const step = (n: number, heading: string, children: React.ReactNode) => (
    <section className="flex flex-col gap-4">
      <h2 className="m-0 flex items-center gap-3 text-lg font-semibold text-[rgb(var(--text-primary))]">
        <span aria-hidden="true" className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[rgb(var(--background-secondary))] text-sm">
          {n}
        </span>
        {heading}
      </h2>
      {children}
    </section>
  )

  const editor = (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-3">
        <StatusWord tone={statusWord.tone} label={statusWord.label} />
        {frozen && <span className="text-sm text-[rgb(var(--text-secondary))]">{t('forms.compose.closedNote')}</span>}
        {locked && !frozen && <span className="text-sm text-[rgb(var(--text-secondary))]">{t('forms.compose.lockedNote')}</span>}
      </div>
      {!online && <InlineAlert variant="warning">{t('forms.compose.offline')}</InlineAlert>}
      {problem === 'changed' && <InlineAlert variant="warning">{t('forms.compose.changed')}</InlineAlert>}
      {problem === 'locked' && <InlineAlert variant="warning">{t('forms.compose.lockedNow')}</InlineAlert>}
      {problem === 'pastDue' && <InlineAlert variant="warning">{t('forms.compose.pastDue')}</InlineAlert>}
      {problem === 'failed' && <InlineAlert variant="danger">{t('forms.compose.failed')}</InlineAlert>}

      {step(
        1,
        t('forms.compose.stepForm'),
        <div className="flex flex-col gap-4" data-clarity-mask="true">
          <div className="flex flex-col gap-1">
            <label htmlFor="form-title" className="text-sm font-medium text-[rgb(var(--text-secondary))]">
              {t('forms.compose.title')}
            </label>
            <Input id="form-title" value={draft.title} onChange={(e) => patch({ title: e.target.value })} maxLength={150} disabled={frozen} aria-invalid={(tried && problems.title) || undefined} />
            {tried && problems.title && (
              <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">
                {t('forms.compose.problems.title')}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="form-body" className="text-sm font-medium text-[rgb(var(--text-secondary))]">
              {t('forms.compose.note')} <span className="font-normal">{t('forms.optional')}</span>
            </label>
            <Textarea id="form-body" value={draft.body} onChange={(e) => patch({ body: e.target.value })} rows={4} maxLength={5000} size="md" disabled={frozen} />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="form-due" className="text-sm font-medium text-[rgb(var(--text-secondary))]">
              {t('forms.compose.answerBy')}
            </label>
            <div role="radiogroup" aria-label={t('forms.compose.answerBy')} className="flex flex-wrap gap-2">
              {presets.map((d) => (
                <button
                  key={d}
                  type="button"
                  role="radio"
                  aria-checked={draft.dueDate === d}
                  disabled={frozen}
                  onClick={() => patch({ dueDate: d })}
                  className={cn(
                    'inline-flex min-h-11 items-center rounded-full border px-4 text-sm disabled:opacity-60',
                    focusRingInset,
                    draft.dueDate === d ? 'border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft))] font-semibold text-[rgb(var(--tint-ink))]' : 'border-[rgb(var(--border-primary)/0.55)] text-[rgb(var(--text-primary))]',
                  )}
                >
                  {dayOf(d)}
                </button>
              ))}
            </div>
            <DateInput id="form-due" value={draft.dueDate} onChange={(d) => patch({ dueDate: d })} calendarSystem={bs ? 'bikram_sambat' : 'gregorian'} today={today} disabled={frozen} />
            <span className="text-sm text-[rgb(var(--text-secondary))]">{t('forms.compose.answerByHelp')}</span>
            {tried && problems.due && (
              <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">
                {t(`forms.compose.problems.due_${problems.due}`)}
              </p>
            )}
          </div>
        </div>,
      )}

      {step(
        2,
        t('forms.compose.stepWho'),
        <div className="flex flex-col gap-2">
          <GradeChips grades={grades} value={draft.gradeLevels} onChange={(g) => patch({ gradeLevels: g })} label={t('forms.compose.stepWho')} />
          <span className="text-sm text-[rgb(var(--text-secondary))]">{draft.gradeLevels.length ? t('forms.compose.whoSome') : t('forms.compose.whoAll')}</span>
        </div>,
      )}

      {step(
        3,
        t('forms.compose.stepQuestions'),
        <div className="flex flex-col gap-4">
          {tried && problems.empty && <InlineAlert variant="warning">{t('forms.compose.problems.empty')}</InlineAlert>}
          <ol className="m-0 flex list-none flex-col gap-3 p-0">
            {draft.questions.map((q, i) => (
              <QuestionEditor
                key={q.id}
                q={q}
                index={i}
                count={draft.questions.length}
                locked={locked}
                problem={tried ? problems.questions[q.id] : undefined}
                onChange={(next) => patch({ questions: draft.questions.map((x) => (x.id === q.id ? next : x)) })}
                onMove={(by) => patch({ questions: moveQuestion(draft.questions, i, by) })}
                onRemove={() => patch({ questions: draft.questions.filter((x) => x.id !== q.id) })}
              />
            ))}
          </ol>
          {!locked &&
            (canAddQuestion(draft) ? (
              <Button variant="outline" className="min-h-11 self-start" onClick={() => patch({ questions: [...draft.questions, newQuestion(draft, 'yes_no')] })}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t('forms.compose.addQuestion')}
              </Button>
            ) : (
              <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('forms.compose.limit')}</p>
            ))}
          <Switch
            checked={draft.requiresSignature}
            onChange={(v) => patch({ requiresSignature: v })}
            disabled={locked}
            label={t('forms.compose.signature')}
            description={t('forms.compose.signatureHelp')}
          />
        </div>,
      )}
    </div>
  )

  const footer = frozen ? null : (
    <div className="sticky bottom-0 z-10 mx-auto flex w-full max-w-5xl flex-wrap items-center gap-3 bg-[rgb(var(--background-primary)/0.9)] px-0 py-3 backdrop-blur md:px-6">
      <Button variant="ghost" className="min-h-11 lg:hidden" onClick={() => setPreviewing(true)}>
        <Eye className="h-4 w-4" aria-hidden="true" />
        {t('forms.compose.seeWhatFamiliesGet')}
      </Button>
      {locked && (
        <Button variant="ghost" className="min-h-11 text-[rgb(var(--state-danger-fg))]" onClick={() => void close()} disabled={busy}>
          {t('forms.compose.closeForm')}
        </Button>
      )}
      <span className="flex-1" />
      {tried && problems.count > 0 && !locked && <span className="text-sm text-[rgb(var(--state-danger-fg))]">{t('forms.compose.problemsCount', { count: problems.count, n: problems.count })}</span>}
      {locked ? (
        <Button className="min-h-12" onClick={() => void save(false)} isLoading={busy}>
          {t('forms.compose.saveChanges')}
        </Button>
      ) : (
        <>
          <Button variant="outline" className="min-h-12" onClick={() => void save(false)} disabled={busy}>
            {t('forms.compose.saveDraft')}
          </Button>
          <Button className="min-h-12" onClick={() => void save(true)} isLoading={busy}>
            {draft.gradeLevels.length ? t('forms.compose.publishToGrades') : t('forms.compose.publish')}
          </Button>
        </>
      )}
    </div>
  )

  return frame(
    <>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        {editor}
        <aside className="sticky top-4 hidden self-start lg:block" aria-label={t('forms.preview.label')}>
          <FamilyPreview draft={draft} />
        </aside>
      </div>
      <Drawer open={previewing} onClose={() => setPreviewing(false)} title={t('forms.preview.label')} presentation="auto">
        <FamilyPreview draft={draft} />
      </Drawer>
    </>,
    footer,
  )
}
