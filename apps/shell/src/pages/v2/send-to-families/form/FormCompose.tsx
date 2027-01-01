/**
 * Make and publish a family form (design forms/compose): the form, who answers,
 * the questions, and what a family gets. A published form keeps its questions;
 * its words and answer-by day can change, and it can be closed. Nothing is
 * saved while typing, so nothing typed is ever replaced by a late reply.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Calendar, Check as Tick, ChevronLeft, Ellipsis, List, Lock as LockIcon, PenLine, Plus, Send, Smartphone, ToggleLeft, Trash2, Type, X } from 'lucide-react'
import type { GuardianFormResponseDto } from '@aibrains/shared-types'
import { apiGet } from '@edforge/api-client'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useCreateForm, useForm, useFormAnswers, useFormUnanswered, useSectionsSummary, useUpdateForm } from '@edforge/api-client/hooks'
import { schoolProfileKey } from '@edforge/api-client/school-reads'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { formatSchoolDate, formatSchoolTime, schoolToday } from '@edforge/date-utils'
import { Button, ErrorState, Field, Input, NoAccess, OfflineLine, PageHead, Sheet, SegmentedControl, Skeleton, TaskCommit, TaskPage, TaskStep, Textarea, cn, useBreakpoint, useConfirm, useHigToast, useOnlineStatus } from '@edforge/ui'
import { SchoolLine } from '@/components/layout/SchoolLine'
import { useSchoolGradeChips } from '@/components/scheduling/useSchoolGradeChips'
import { useSchoolChoices } from '../../../../hooks/useSchoolChoices'
import { placeHref, v2Role, type V2Role } from '@/config/nav-v2'
import { useSettings } from '@/lib/shell-context'
import { useAppStore } from '@/stores/app.store'
import { useAuthStore } from '@/stores/auth.store'
import { PickMenu } from '../notice/parts'
import { usePicker } from '../notice/use-picker'
import { KINDS, MAX_QUESTIONS, blockedBy, createBody, draftOf, emptyDraft, newQuestion, updateBody, type DraftQuestion, type FormDraft } from './model'
import { Preview } from './Preview'

// The list of family forms.
const FORMS = '/messages/sent/forms'
const MAKERS: readonly V2Role[] = ['admin', 'principal', 'vice-principal', 'staff']
const KIND_ICON = { yes_no: ToggleLeft, choice: List, text: Type } as const
const chip = 'ef-press inline-flex min-h-9 items-center gap-1.5 rounded-full border-0 px-3.5 py-1.5 text-sm leading-5 font-medium disabled:opacity-60 phone:min-h-11 md:touch:min-h-11'
const chipTone = (on: boolean) => (on ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' : 'bg-background-tertiary text-text-primary')

/** "Monday, Mar 1". */
const dayChip = (day: string) => `${formatSchoolDate(day, 'weekday').split(',')[0]}, ${formatSchoolDate(day, 'monthDay')}`

/** The Thursday of next week: the usual day to ask families back by. */
function nextThursday(today: string): string {
  const d = new Date(`${today}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + ((8 - d.getUTCDay()) % 7 || 7) + 3)
  return d.toISOString().slice(0, 10)
}

export function FormCompose() {
  useFramePage()
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const role = v2Role(user, schoolId)
  const switches = useFeatureSwitches()
  const schoolName = useSchoolChoices().activeSchool?.name
  const editId = useRouterState({ select: (s) => new URLSearchParams(s.location.searchStr).get('form') })
  const title = editId ? 'Family form' : 'New family form'
  // Only the editor is a task; a refusal or a switched-off school is an ordinary page with its way back.
  const editing = !!role && MAKERS.includes(role) && switches.status !== 'loading' && switches.isOn('acadGuardianForms')
  useDockPlace(editing ? { shape: 'task', kind: 'Notice and form' } : { shape: 'record', kind: 'Notice and form', back: { label: 'Forms', onPress: () => void navigate({ href: FORMS }) } })

  if (!role || !MAKERS.includes(role)) {
    return (
      <Shell title="Family forms">
        <NoAccess title={role === 'teacher' ? 'Teachers can’t make family forms' : undefined} who="School leaders and office staff send forms. Ask the office or the principal to send one. You can read the answers for your classes." />
      </Shell>
    )
  }
  if (!schoolId || switches.status === 'loading') return <Loading title={title} />
  if (!switches.isOn('acadGuardianForms')) {
    return (
      <Shell title="Family forms">
        <p className="m-0 max-w-140 rounded-xl bg-background-secondary px-5 py-4.5 text-phone-subhead leading-5.5 text-text-secondary">Family forms aren’t used at {schoolName ?? 'this school'}.</p>
      </Shell>
    )
  }
  return editId ? <Existing key={editId} schoolId={schoolId} role={role} formId={editId} /> : <Editor key={schoolId} schoolId={schoolId} role={role} />
}

function Shell({ title, children }: { title: string; children: ReactNode }) {
  const phone = useBreakpoint() === 'phone'
  // A page headed "Family forms" is not inside a form, so it draws no trail.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('edforge:crumb', { detail: { segment: 'send', label: title } }))
  }, [title])
  return (
    <TaskPage className="px-0 pt-0">
      <PageHead title={title} />
      {phone && <SchoolLine />}
      {children}
    </TaskPage>
  )
}

function Loading({ title }: { title: string }) {
  return (
    <Shell title={title}>
      <div aria-busy="true" className="max-w-160">
        <p role="status" className="sr-only">Loading the form…</p>
        <Skeleton className="mb-3 h-44 w-full rounded-2xl" />
        <Skeleton className="h-44 w-full rounded-2xl" />
      </div>
    </Shell>
  )
}

/** A form already saved: its words are read once, then only the person changes what is on screen. */
function Existing({ schoolId, role, formId }: { schoolId: string; role: V2Role; formId: string }) {
  const form = useForm(schoolId, formId)
  const [opened, setOpened] = useState<GuardianFormResponseDto>()
  useEffect(() => {
    if (!opened && form.data && !form.stale) setOpened(form.data)
  }, [opened, form.data, form.stale])
  if (opened) return <Editor schoolId={schoolId} role={role} form={opened} />
  if (form.state === 'loading' || (form.state === 'ready' && !form.stale)) return <Loading title="Family form" />
  return (
    <Shell title="Family form">
      <ErrorState title={form.state === 'missing' ? 'This form isn’t here' : "Couldn't load the form"} onRetry={form.refetch} />
    </Shell>
  )
}

function Editor({ schoolId, role, form }: { schoolId: string; role: V2Role; form?: GuardianFormResponseDto }) {
  const phone = useBreakpoint() === 'phone'
  const online = useOnlineStatus()
  const zone = useSettings().timezone
  const today = schoolToday(zone)
  const navigate = useNavigate()
  const toast = useHigToast()
  const { confirm, sheet } = useConfirm()
  const [draft, setDraft] = useState<FormDraft>(() => (form ? draftOf(form) : emptyDraft()))
  const [saved, setSaved] = useState(() => (form ? { id: form.formId, version: form.version, status: form.status } : null))
  const [dirty, setDirty] = useState(false)
  const [failed, setFailed] = useState<'save' | 'refused' | 'changed' | null>(null)
  const [seeing, setSeeing] = useState(false)
  const [picking, setPicking] = useState(false)
  const [openQuestion, setOpenQuestion] = useState<string | null>(null)
  const [savedAt, setSavedAt] = useState(form?.updatedAt)
  const published = saved?.status === 'published'
  const closed = saved?.status === 'closed'
  const create = useCreateForm(schoolId)
  const update = useUpdateForm(schoolId, saved?.id)
  const unanswered = useFormUnanswered(schoolId, saved?.id, { canRead: published })
  const answers = useFormAnswers(schoolId, saved?.id, { canRead: saved?.status === 'published' })
  const { grades } = useSchoolGradeChips(schoolId)
  const [readAt, setReadAt] = useState(() => new Date())
  useEffect(() => {
    if (online) setReadAt(new Date())
  }, [online, answers.rows?.length, unanswered.rows?.length])

  // The counts below are over every answer, so every page of them is read.
  useEffect(() => {
    if (answers.hasMore && !answers.moreFailed) answers.loadMore?.()
  }, [answers])
  const school = useQuery({ queryKey: schoolProfileKey(schoolId), queryFn: () => apiGet<{ name: string }>(`/schools/${schoolId}`), staleTime: 5 * 60 * 1000 })
  const sections = useSectionsSummary(schoolId)
  const picker = usePicker<'grades' | 'classrooms'>()
  const items = sections.data?.items ?? []
  const own = items.filter((s) => !s.courseId)
  const rooms = own.length ? own : items
  const chosen = rooms.filter((s) => (draft.audience === 'grades' ? !!s.gradeLevel && draft.gradeLevels.includes(s.gradeLevel) : draft.audience === 'classrooms' ? draft.sectionIds.includes(s.sectionId) : true))
  const students = sections.state === 'ready' ? chosen.reduce((n, s) => n + s.studentCount, 0) : undefined
  const families = students ? `${students.toLocaleString('en-US')} ${students === 1 ? 'family' : 'families'}` : 'families'
  const busy = create.isPending || update.isPending

  useEffect(() => {
    if (!dirty) return
    const hold = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', hold)
    return () => window.removeEventListener('beforeunload', hold)
  }, [dirty])

  const change = (patch: Partial<FormDraft>) => {
    setDraft((d) => ({ ...d, ...patch }))
    setDirty(true)
    setFailed(null)
  }
  const question = (id: string, patch: Partial<DraftQuestion>) => change({ questions: draft.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)) })

  const leave = () => void navigate({ to: FORMS as string })
  const back = async () => {
    if (dirty && !(await confirm({ tier: 2, title: 'Leave without saving?', body: 'What you typed here will be lost.', confirmLabel: 'Leave' }))) return
    leave()
  }

  const save = async (publish: boolean) => {
    setFailed(null)
    try {
      const res = saved ? await update.mutateAsync(updateBody(draft, saved.version, published, publish)) : await create.mutateAsync(createBody(draft, publish))
      setSaved({ id: res.formId, version: res.version, status: res.status })
      setSavedAt(res.updatedAt)
      setDirty(false)
      toast({ message: publish ? 'Form published' : published ? 'Changes saved' : 'Draft saved' })
      if (publish) {
        const answers = placeHref('who-answered', role, { sendId: res.formId })
        void navigate({ to: answers ?? '/home' })
      }
    } catch (err) {
      const status = (err as { response?: { status?: number } } | null)?.response?.status
      // Only an answer from the server says the form was not published; silence does not.
      setFailed(status === 409 ? 'changed' : publish && status && status < 500 ? 'refused' : 'save')
    }
  }

  const close = async () => {
    if (!saved) return
    const waiting = unanswered.state === 'ready' && !unanswered.stale ? unanswered.total : undefined
    const still = waiting ? `${waiting} ${waiting === 1 ? 'family hasn’t' : 'families haven’t'} answered. ` : ''
    if (!(await confirm({ tier: 2, title: 'Close this form?', body: `${still}Once it’s closed, no one can answer or change an answer, and it can’t open again.`, confirmLabel: 'Close form', cancelLabel: 'Keep open' }))) return
    try {
      const res = await update.mutateAsync({ action: 'close', version: saved.version })
      setSaved({ id: res.formId, version: res.version, status: res.status })
      toast({ message: 'Form closed' })
    } catch {
      toast({ message: 'Couldn’t close the form. It is still open.' })
    }
  }

  const locked = published || closed
  const blocked = closed ? 'This form is closed.' : !online ? 'No internet, so nothing can be saved.' : blockedBy(draft, today, !published)
  const gradeOf = (id: string) => rooms.find((s) => s.sectionId === id)?.gradeLevel
  const gradesShown =
    draft.audience === 'grades' ? draft.gradeLevels : draft.audience === 'classrooms' ? [...new Set(draft.sectionIds.map(gradeOf).filter((g): g is string => !!g))] : []
  const roomName = (s: (typeof rooms)[number]) => s.sectionName ?? s.sectionNumber ?? ''
  const shownRooms = rooms.filter((s) => !!s.gradeLevel && gradesShown.includes(s.gradeLevel)).sort((x, y) => roomName(x).localeCompare(roomName(y), undefined, { numeric: true }))
  const roomOn = (id: string, grade: string) => (draft.audience === 'grades' ? draft.gradeLevels.includes(grade) : draft.sectionIds.includes(id))
  const toggleRoom = (id: string) => {
    const on = shownRooms.filter((s) => roomOn(s.sectionId, s.gradeLevel ?? '')).map((s) => s.sectionId)
    const next = on.includes(id) ? on.filter((x) => x !== id) : [...on, id]
    change({ audience: 'classrooms', sectionIds: next, gradeLevels: [] })
  }
  const gradeLabel = (code: string) => grades.find((g) => g.code === code)?.label ?? `Grade ${code}`
  const suggested = nextThursday(today)
  const read = published && answers.state === 'ready' && !answers.stale && !answers.hasMore && unanswered.state === 'ready' && !unanswered.stale
  const answeredCount = read ? (answers.rows?.length ?? 0) : undefined
  const total = read ? (answers.rows?.length ?? 0) + (unanswered.total ?? 0) : 0
  const lead = draft.questions[0]?.type === 'yes_no' ? draft.questions[0] : undefined
  const said = (v: boolean) => (lead ? (answers.rows ?? []).filter((a) => a.answers[lead.id] === v).length : 0)
  const toAnswers = () => void navigate({ to: (saved && placeHref('who-answered', role, { sendId: saved.id })) || (FORMS as string) })
  const closeButton = (
    <Button variant="danger-text" disabled={!online || busy} onClick={() => void close()}>
      Close the form
    </Button>
  )

  const steps = (
    <>
      {published && read && total > 0 && (
        <div className="mb-3.5 rounded-2xl bg-background-secondary px-4.5 py-4">
          <p className="m-0 mb-2.5 text-phone-subhead leading-5.5 text-text-secondary">
            <b className="font-semibold text-text-primary">{`${answeredCount} of ${total} families have answered.`}</b>
            {lead ? ` ${said(true)} said yes, ${said(false)} said no.` : ''}
          </p>
          <div role="img" aria-label={`${answeredCount} of ${total} answered`} className="h-1.5 overflow-hidden rounded-full bg-[rgb(var(--track))]">
            <div className="h-full origin-left rounded-full bg-[rgb(var(--tint))]" style={{ transform: `scaleX(${(answeredCount ?? 0) / total})` }} />
          </div>
          <p className="ef-fresh mt-2 mb-0">{`As of ${formatSchoolTime(readAt, { timeZone: zone })}`}</p>
        </div>
      )}
      {published && (answers.state === 'failed' || unanswered.state === 'failed') && (
        <ErrorState
          title="Couldn't load the answers"
          onRetry={() => {
            answers.refetch?.()
            unanswered.refetch?.()
          }}
        />
      )}
      {saved ? (
        <p role="status" className="m-0 mb-3.5 flex flex-wrap items-center gap-2.5 text-sm text-text-secondary">
          <span className={cn('rounded-sm px-2 py-0.5 text-xs leading-4 font-semibold', published ? 'bg-state-success-bg text-state-success-fg' : 'bg-background-tertiary text-text-secondary')}>{closed ? 'Closed' : published ? 'Published' : 'Draft'}</span>
          <span>
            {closed
              ? 'No one can answer it now.'
              : published
                ? `Families answer until ${dayChip(draft.dueDate)}`
                : !online
                  ? 'Not published · can’t publish offline'
                  : `${savedAt ? `Saved ${formatSchoolTime(savedAt, { timeZone: zone })} · ` : ''}families can’t see it yet`}
          </span>
        </p>
      ) : null}
      {phone && (
        <Button variant="plain" className="mb-3 px-0" onClick={() => setSeeing(true)}>
          <Smartphone aria-hidden="true" className="h-4.5 w-4.5" />
          See what families get
        </Button>
      )}
      <Lock on={closed}>
        <TaskStep roomy id="ff-s1" n={1} title="The form">
          <Field label="Title" optionalText={null} controlId="ff-title">
            <Input id="ff-title" value={draft.title} maxLength={150} onChange={(e) => change({ title: e.target.value })} />
          </Field>
          <Field label="Note to families" required={false} optionalText="optional" controlId="ff-note" className="mt-4">
            <Textarea id="ff-note" rows={3} className="[field-sizing:content]" maxLength={5000} value={draft.note} onChange={(e) => change({ note: e.target.value })} />
          </Field>
          <p id="ff-due-label" className="m-0 mt-4 mb-1.5 text-sm font-semibold">
            Answer by
          </p>
          <div role="radiogroup" aria-labelledby="ff-due-label" className="flex flex-wrap gap-2">
            {[...new Set([suggested, draft.dueDate].filter(Boolean))].map((day) => (
              <button key={day} type="button" role="radio" aria-checked={draft.dueDate === day} className={cn(chip, chipTone(draft.dueDate === day))} onClick={() => change({ dueDate: day })}>
                {dayChip(day)}
              </button>
            ))}
            <button type="button" role="radio" aria-checked={false} className={cn(chip, chipTone(false))} onClick={() => setPicking(true)}>
              <Calendar aria-hidden="true" className="h-4 w-4" />
              Pick a date
            </button>
          </div>
          {picking && <Input aria-label="Answer by date" type="date" className="mt-2 max-w-60" min={today} value={draft.dueDate} onChange={(e) => change({ dueDate: e.target.value })} />}
          <p className="ef-fhelp mt-2 mb-0">Families can change an answer until then.</p>
        </TaskStep>
        <TaskStep roomy id="ff-s2" n={2} title="Who answers" value={students ? families : undefined}>
          <Lock on={locked}>
            <div role="radiogroup" aria-label="Who answers" className="flex flex-wrap gap-2">
              <button type="button" role="radio" aria-checked={draft.audience === 'school'} className={cn(chip, chipTone(draft.audience === 'school'))} onClick={() => change({ audience: 'school' })}>
                Whole school
              </button>
              {gradesShown.length > 0 && (
                <button type="button" role="radio" aria-checked className={cn(chip, chipTone(true))} onClick={() => change({ audience: 'grades', gradeLevels: gradesShown, sectionIds: [] })}>
                  {gradesShown.map(gradeLabel).join(', ')}
                </button>
              )}
              <button type="button" role="radio" aria-checked={false} className={cn(chip, chipTone(false))} onClick={(e) => picker.show('grades', e.currentTarget)}>
                Pick grades or classes
              </button>
            </div>
            {shownRooms.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {shownRooms.map((s) => {
                  const on = roomOn(s.sectionId, s.gradeLevel ?? '')
                  return (
                    <label key={s.sectionId} className={cn('ef-press inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md px-3 text-sm focus-within:outline-2 focus-within:outline-action-primary-bg phone:min-h-11 md:touch:min-h-11', chipTone(on))}>
                      <input
                        // allow-native-form-control: the drawing's section chip is its own checkbox
                        type="checkbox" className="sr-only" checked={on} onChange={() => toggleRoom(s.sectionId)} />
                      {on && <Tick aria-hidden="true" className="h-4 w-4" />}
                      {`${roomName(s).replace(/^Grade /, '')} · ${s.studentCount.toLocaleString('en-US')} students`}
                    </label>
                  )
                })}
              </div>
            )}
          </Lock>
          <p className="ef-fhelp mt-2.5 mb-0">{students ? `${families} answer, once for each child. Staff can always see the form.` : 'Families answer once for each child.'}</p>
          {picker.open && (
            <PickMenu
              anchor={picker.open.anchor}
              label="Grades"
              choices={grades.map((g) => ({ id: g.code, label: g.label }))}
              picked={gradesShown}
              onPick={(ids) => change({ audience: 'grades', gradeLevels: ids, sectionIds: [] })}
              onClose={picker.close}
            />
          )}
        </TaskStep>
        <TaskStep roomy id="ff-s3" className="mb-0" n={3} title="Questions" value={`${draft.questions.length} of ${MAX_QUESTIONS}`}>
          {locked && (
            <p className="m-0 mb-3 flex items-start gap-2 text-sm leading-5 text-text-secondary">
              <LockIcon aria-hidden="true" className="mt-px h-4.5 w-4.5 flex-none" />
              <span>{closed ? 'Questions can’t change on a closed form.' : 'Questions are locked now that families are answering. The title, note and answer-by date can still change.'}</span>
            </p>
          )}
          <Lock on={locked}>
            {draft.questions.length > 0 && (
              <ol className="m-0 mb-3 list-none overflow-hidden rounded-xl border-[0.5px] border-separator p-0">
                {draft.questions.map((q, i) => {
                  const Icon = KIND_ICON[q.type]
                  // A question still being written is always open.
                  const open = !locked && (openQuestion === q.id || !q.label.trim())
                  return (
                    <li key={q.id} className={cn('flex items-start gap-3 border-t-[0.5px] border-separator py-3 pr-2 pl-3.5 first:border-t-0', open && 'bg-background-tertiary')}>
                      <span aria-hidden="true" className="mt-0.5 inline-flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-background-tertiary text-text-secondary">
                        <Icon className="h-4.5 w-4.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        {open ? (
                          <Input aria-label={`Question ${i + 1}`} value={q.label} maxLength={300} onFocus={() => setOpenQuestion(q.id)} onChange={(e) => question(q.id, { label: e.target.value })} />
                        ) : (
                          <p className="m-0 text-phone-subhead leading-5.5 font-medium">{q.label}</p>
                        )}
                        <p className="m-0 mt-0.5 text-phone-footnote leading-4.5 text-text-secondary">
                          {`${KINDS.find((k) => k.id === q.type)?.label} · ${q.required ? 'needs an answer' : 'optional'}${q.type === 'choice' && !open ? ` · ${q.options.length} options` : ''}`}
                        </p>
                        {open && q.type === 'choice' && (
                          <div className="mt-2.5">
                            {q.options.map((o, j) => (
                              <div key={j} className="mb-1.5 flex items-center gap-2">
                                <span aria-hidden="true" className="h-4 w-4 flex-none rounded-full border-[1.5px] border-text-tertiary" />
                                <Input aria-label={`Question ${i + 1}, option ${j + 1}`} value={o} maxLength={100} onChange={(e) => question(q.id, { options: q.options.map((x, k) => (k === j ? e.target.value : x)) })} />
                                <Button variant="plain" aria-label={`Remove option ${j + 1}`} disabled={q.options.length <= 2} onClick={() => question(q.id, { options: q.options.filter((_, k) => k !== j) })}>
                                  <X aria-hidden="true" className="h-4.5 w-4.5" />
                                </Button>
                              </div>
                            ))}
                            {q.options.length < 20 && (
                              <Button variant="plain" onClick={() => question(q.id, { options: [...q.options, ''] })}>
                                Add an option
                              </Button>
                            )}
                          </div>
                        )}
                        {open && (
                          <div className="mt-3 flex flex-wrap items-center gap-3">
                            <SegmentedControl
                              aria-label="Kind of question"
                              value={q.type}
                              onChange={(type) => question(q.id, { type: type as DraftQuestion['type'], options: type === 'choice' ? (q.options.length ? q.options : ['', '']) : q.options })}
                              tabs={KINDS.map((k) => ({ id: k.id, label: k.id === 'text' ? 'Written' : k.label }))}
                            />
                            <Check label="Needs an answer" on={q.required} onToggle={() => question(q.id, { required: !q.required })} />
                            <Button variant="danger-text" aria-label={`Remove question ${i + 1}`} onClick={() => change({ questions: draft.questions.filter((x) => x.id !== q.id) })}>
                              <Trash2 aria-hidden="true" className="h-4.5 w-4.5" />
                              Remove
                            </Button>
                          </div>
                        )}
                      </div>
                      {!locked && (
                        <Button variant="plain" aria-label={`More for question ${i + 1}`} aria-expanded={open} onClick={() => setOpenQuestion(open ? null : q.id)}>
                          <Ellipsis aria-hidden="true" className="h-4.5 w-4.5" />
                        </Button>
                      )}
                    </li>
                  )
                })}
              </ol>
            )}
            {draft.questions.length < MAX_QUESTIONS ? (
              !locked && (
                <div role="group" aria-label="Add a question" className="mb-4 flex flex-wrap items-center gap-2">
                  <span className="mr-1 text-sm font-semibold text-text-secondary">Add a question</span>
                  {KINDS.map((k) => {
                    const Icon = KIND_ICON[k.id]
                    return (
                      <button
                        key={k.id}
                        type="button"
                        className={cn(chip, chipTone(false))}
                        onClick={() => {
                          const q = newQuestion(k.id, draft.questions)
                          change({ questions: [...draft.questions, q] })
                          setOpenQuestion(q.id)
                        }}
                      >
                        <Icon aria-hidden="true" className="h-4.5 w-4.5" />
                        {k.label}
                      </button>
                    )
                  })}
                </div>
              )
            ) : (
              <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-text-secondary">
                <Button variant="gray" disabled aria-describedby="ff-limit">
                  <Plus aria-hidden="true" className="h-4.5 w-4.5" />
                  Add a question
                </Button>
                <span id="ff-limit">A form holds 20 questions. Remove one to add another, or send a second form.</span>
              </div>
            )}
            <div className="flex items-center gap-3 rounded-xl bg-background-tertiary px-3.5 py-3">
              <PenLine aria-hidden="true" className="h-5 w-5 flex-none text-text-secondary" />
              <span className="min-w-0 flex-1">
                <b className="block text-phone-subhead font-semibold">Ask for a signature</b>
                <small className="block text-phone-footnote leading-4.5 text-text-secondary">The family types their full name to sign.</small>
              </span>
              <Toggle on={draft.signature} onToggle={() => change({ signature: !draft.signature })} label="Ask for a signature" />
            </div>
          </Lock>
        </TaskStep>
      </Lock>
    </>
  )

  const heading = form || saved ? draft.title || 'Family form' : 'New family form'
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('edforge:crumb', { detail: { segment: 'send', label: heading } }))
  }, [heading])

  return (
    <TaskPage className="px-0 pt-0">
      <PageHead title={heading} />
      {phone && <SchoolLine />}
      {sheet}
      {!online && (
        <div data-page-offline="" className="mb-3">
          <OfflineLine asOf={formatSchoolTime(readAt, { timeZone: zone })} offline savesHere={false} note="you can’t make changes until you’re back online" />
        </div>
      )}
      {phone && (
        <Sheet open={seeing} onClose={() => setSeeing(false)} title="What families see">
          <Preview draft={draft} school={school.data?.name ?? 'Your school'} />
        </Sheet>
      )}
      {school.isError && !school.data && <ErrorState title="Couldn’t load the school’s name" onRetry={() => void school.refetch()} />}
      <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-[minmax(0,1fr)_--spacing(85)] lg:grid-cols-[minmax(0,1fr)_--spacing(93)] md:gap-8">
        <div className="min-w-0">{steps}</div>
        {!phone && (
          <aside className="md:sticky md:top-18">
            <p className="m-0 mb-2.5 flex items-center gap-1.5 text-phone-footnote font-semibold text-text-secondary">
              <Smartphone aria-hidden="true" className="h-4 w-4" />
              What families see
            </p>
            <Preview draft={draft} school={school.data?.name ?? 'Your school'} />
          </aside>
        )}
      </div>
      <TaskCommit
        wayOut={{ label: 'Forms', icon: ChevronLeft, onPress: () => void back() }}
        outcome={
          published ? (
            closeButton
          ) : blocked || phone ? undefined : (
            <span>
              <b>{families}</b> can answer until {dayChip(draft.dueDate)}. Questions lock once it’s published.
            </span>
          )
        }
        blocked={
          published && !dirty ? undefined : !online && !closed ? (
            <span>
              <b>No internet, so it can’t publish.</b> Keep this page open and publish when you’re back online.
            </span>
          ) : (
            (blocked ?? undefined)
          )
        }
        quiet={locked ? undefined : { label: 'Keep as draft', shortLabel: 'Draft', onPress: () => void save(false), enabled: online && !busy && !!draft.title.trim() && !!draft.dueDate && !blockedBy(draft, today, false) }}
        commit={
          closed || (published && !dirty)
            ? saved && (published || closed)
              ? { label: answeredCount === undefined ? 'See the answers' : `See ${answeredCount} ${answeredCount === 1 ? 'answer' : 'answers'}`, icon: <ArrowRight className="h-4.5 w-4.5" aria-hidden="true" />, onPress: toAnswers }
              : undefined
            : {
                label: published ? 'Save changes' : `Publish to ${families}`,
                icon: published ? undefined : <Send className="h-4.5 w-4.5" aria-hidden="true" />,
                onPress: () => void save(!published),
                enabled: !blocked && !busy && failed !== 'changed',
              }
        }
        busy={busy ? (published ? 'Saving…' : 'Publishing…') : undefined}
        failed={
          failed === 'changed' ? (
            <>
              <b>Someone else changed this form.</b> Reload the page to see their version before saving.
            </>
          ) : failed === 'refused' ? (
            <>
              <b>Didn’t publish.</b> The form is still a draft, so no family has it.
            </>
          ) : failed ? (
            <>
              <b>Didn’t save.</b> EdForge couldn’t be reached. What you typed is still here.
            </>
          ) : undefined
        }
      />
    </TaskPage>
  )
}

function Check({ label, on, onToggle }: { label: string; on: boolean; onToggle: () => void }) {
  return (
    <div className="flex items-center gap-2.5 text-sm leading-5">
      <span>{label}</span>
      <Toggle on={on} onToggle={onToggle} label={label} />
    </div>
  )
}

/** A fieldset only while the fields are locked, so an open form's choices count as the page's own. */
function Lock({ on, children }: { on: boolean; children: ReactNode }) {
  return on ? (
    <fieldset disabled className="m-0 min-w-0 border-0 p-0">
      {children}
    </fieldset>
  ) : (
    <div>{children}</div>
  )
}

function Toggle({ on, onToggle, label }: { on: boolean; onToggle: () => void; label: string }) {
  return (
    <input
      // allow-native-form-control: the drawing's 44 by 26 switch; the shared one is another size
      type="checkbox"
      role="switch"
      checked={on}
      onChange={onToggle}
      aria-label={label}
      className={cn(
        'relative m-0 h-6.5 w-11 flex-none cursor-pointer appearance-none rounded-full disabled:opacity-55',
        "after:absolute after:top-0.75 after:left-0.75 after:h-5 after:w-5 after:rounded-full after:bg-background-secondary after:shadow-[var(--shadow-raised)] after:transition-[left] after:content-['']",
        on ? 'bg-[rgb(var(--tint))] after:left-5.25' : 'bg-[rgb(var(--track))]',
      )}
    />
  )
}
