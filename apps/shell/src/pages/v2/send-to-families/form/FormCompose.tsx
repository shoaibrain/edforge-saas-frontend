/**
 * Make and publish a family form (design forms/compose): the form, who answers,
 * the questions, and what a family gets. A published form keeps its questions;
 * its words and answer-by day can change, and it can be closed. Nothing is
 * saved while typing, so nothing typed is ever replaced by a late reply.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, Send, Trash2, X } from 'lucide-react'
import type { GuardianFormResponseDto } from '@aibrains/shared-types'
import { apiGet } from '@edforge/api-client'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useCreateForm, useForm, useFormUnanswered, useSectionsSummary, useUpdateForm } from '@edforge/api-client/hooks'
import { schoolProfileKey } from '@edforge/api-client/school-reads'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { schoolToday } from '@edforge/date-utils'
import { Button, ErrorState, Field, Input, NoAccess, PageHead, Sheet, Skeleton, TaskCommit, TaskPage, TaskStep, Textarea, useBreakpoint, useConfirm, useHigToast, useOnlineStatus } from '@edforge/ui'
import { Switch } from '@edforge/ui/forms'
import { useSchoolGradeChips } from '@/components/scheduling/useSchoolGradeChips'
import { placeHref, v2Role, type V2Role } from '@/config/nav-v2'
import { useSettings } from '@/lib/shell-context'
import { useAppStore } from '@/stores/app.store'
import { useAuthStore } from '@/stores/auth.store'
import { Chips, PickMenu, PickedFamilies, SideLabel } from '../notice/parts'
import { usePicker } from '../notice/use-picker'
import { KINDS, MAX_QUESTIONS, blockedBy, createBody, draftOf, emptyDraft, newQuestion, updateBody, type Audience, type DraftQuestion, type FormDraft } from './model'
import { Preview } from './Preview'

const MAKERS: readonly V2Role[] = ['admin', 'principal', 'vice-principal', 'staff']
const AUDIENCES: ReadonlyArray<{ id: Audience; label: string }> = [
  { id: 'school', label: 'Whole school' },
  { id: 'grades', label: 'Grades' },
  { id: 'classrooms', label: 'Classrooms' },
]

export function FormCompose() {
  useFramePage()
  useDockPlace({ shape: 'task', kind: 'Notice and form' })
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const role = v2Role(user, schoolId)
  const switches = useFeatureSwitches()
  const editId = useRouterState({ select: (s) => new URLSearchParams(s.location.searchStr).get('form') })
  const title = editId ? 'Family form' : 'New family form'

  if (!role || !MAKERS.includes(role)) {
    return (
      <Shell title="Family forms">
        <NoAccess who="School leaders and office staff send forms. You can read the answers for your classrooms." />
      </Shell>
    )
  }
  if (!schoolId || switches.status === 'loading') return <Loading title={title} />
  if (!switches.isOn('acadGuardianForms')) {
    return (
      <Shell title="Family forms">
        <p className="m-0 text-base leading-6">Family forms aren’t used at this school.</p>
      </Shell>
    )
  }
  return editId ? <Existing key={editId} schoolId={schoolId} role={role} formId={editId} /> : <Editor key={schoolId} schoolId={schoolId} role={role} />
}

function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <TaskPage className="px-0 pt-0">
      <PageHead title={title} />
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
      <ErrorState title={form.state === 'missing' ? 'This form isn’t here' : 'Couldn’t load the form'} onRetry={form.refetch} />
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
  const [failed, setFailed] = useState<'save' | 'changed' | null>(null)
  const [seeing, setSeeing] = useState(false)
  const published = saved?.status === 'published'
  const closed = saved?.status === 'closed'
  const create = useCreateForm(schoolId)
  const update = useUpdateForm(schoolId, saved?.id)
  const unanswered = useFormUnanswered(schoolId, saved?.id, { canRead: published })
  const { grades } = useSchoolGradeChips(schoolId)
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

  const leave = () => void navigate({ to: placeHref('messages', role) ?? '/home' })
  const back = async () => {
    if (dirty && !(await confirm({ tier: 2, title: 'Leave without saving?', body: 'What you typed here will be lost.', confirmLabel: 'Leave' }))) return
    leave()
  }

  const save = async (publish: boolean) => {
    setFailed(null)
    try {
      const res = saved ? await update.mutateAsync(updateBody(draft, saved.version, published, publish)) : await create.mutateAsync(createBody(draft, publish))
      setSaved({ id: res.formId, version: res.version, status: res.status })
      setDirty(false)
      toast({ message: publish ? 'Form published' : published ? 'Changes saved' : 'Draft saved' })
      if (publish) {
        const answers = placeHref('who-answered', role, { sendId: res.formId })
        void navigate({ to: answers ?? '/home' })
      }
    } catch (err) {
      setFailed((err as { response?: { status?: number } } | null)?.response?.status === 409 ? 'changed' : 'save')
    }
  }

  const close = async () => {
    if (!saved) return
    const waiting = unanswered.state === 'ready' && !unanswered.stale ? unanswered.total : undefined
    const still = waiting ? `${waiting} ${waiting === 1 ? 'family hasn’t' : 'families haven’t'} answered. ` : ''
    if (!(await confirm({ tier: 2, title: 'Close this form?', body: `${still}Once it’s closed, no one can answer or change an answer, and it can’t open again.`, confirmLabel: 'Close form' }))) return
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
  const choices =
    picker.open?.which === 'grades'
      ? grades.map((g) => ({ id: g.code, label: g.label }))
      : rooms.map((s) => ({ id: s.sectionId, label: s.sectionName ?? s.sectionNumber ?? '', line: `${s.studentCount.toLocaleString('en-US')} students` }))
  const picked = draft.audience === 'grades' ? draft.gradeLevels : draft.sectionIds
  const pickedNames =
    draft.audience === 'grades' ? grades.filter((g) => picked.includes(g.code)).map((g) => g.label) : rooms.filter((s) => picked.includes(s.sectionId)).map((s) => s.sectionName ?? '')

  const steps = (
    <>
      {saved && (
        <p role="status" className="m-0 mb-3.5 text-sm text-text-secondary">
          {closed ? 'Closed. No one can answer it now.' : published ? 'Published. Families can answer it now.' : 'Draft. Families can’t see it yet.'}
        </p>
      )}
      <fieldset disabled={closed} className="m-0 min-w-0 border-0 p-0">
        <TaskStep roomy id="ff-s1" n={1} title="The form">
          <Field label="Title" optionalText={null} controlId="ff-title">
            <Input id="ff-title" value={draft.title} maxLength={150} onChange={(e) => change({ title: e.target.value })} />
          </Field>
          <Field label="Note to families" required={false} optionalText="optional" controlId="ff-note" className="mt-4">
            <Textarea id="ff-note" rows={3} maxLength={5000} value={draft.note} onChange={(e) => change({ note: e.target.value })} />
          </Field>
          <Field label="Answer by" optionalText={null} controlId="ff-due" className="mt-4" helperText="Families can change an answer until then.">
            <Input id="ff-due" type="date" min={today} value={draft.dueDate} onChange={(e) => change({ dueDate: e.target.value })} />
          </Field>
        </TaskStep>
        <TaskStep roomy id="ff-s2" n={2} title="Who answers" value={students ? families : undefined}>
          <fieldset disabled={locked} className="m-0 min-w-0 border-0 p-0">
            <Chips
              label="Who answers"
              choices={AUDIENCES}
              value={draft.audience}
              onPress={(id, el) => {
                change({ audience: id })
                if (id !== 'school' && !(id === 'grades' ? draft.gradeLevels : draft.sectionIds).length) picker.show(id, el)
              }}
            />
            {draft.audience !== 'school' && picked.length > 0 && (
              <PickedFamilies name={pickedNames.join(', ')} line={students !== undefined ? `${students.toLocaleString('en-US')} students today` : ''} onChange={(el) => draft.audience !== 'school' && picker.show(draft.audience, el)} />
            )}
          </fieldset>
          <p className="ef-fhelp mt-2.5 mb-0">Families answer once for each child.</p>
          {picker.open && (
            <PickMenu
              anchor={picker.open.anchor}
              label={picker.open.which === 'grades' ? 'Grades' : 'Classrooms'}
              choices={choices}
              picked={picker.open.which === 'grades' ? draft.gradeLevels : draft.sectionIds}
              onPick={(ids) => change(picker.open?.which === 'grades' ? { gradeLevels: ids } : { sectionIds: ids })}
              onClose={picker.close}
            />
          )}
        </TaskStep>
        <TaskStep roomy id="ff-s3" className="mb-0" n={3} title="Questions" value={`${draft.questions.length} of ${MAX_QUESTIONS}`}>
          {locked && <p className="m-0 mb-3 text-sm text-text-secondary">Questions are locked now that families can answer. The title, note and answer-by day can still change.</p>}
          <fieldset disabled={locked} className="m-0 min-w-0 border-0 p-0">
            <ol className="m-0 list-none p-0">
              {draft.questions.map((q, i) => (
                <li key={q.id} className="mb-4 border-b-[0.5px] border-separator pb-4">
                  <div className="flex items-end gap-2">
                    <Field label={`Question ${i + 1}`} optionalText={null} controlId={`ff-${q.id}`} className="min-w-0 flex-1" helperText={KINDS.find((k) => k.id === q.type)?.label}>
                      <Input id={`ff-${q.id}`} value={q.label} maxLength={300} onChange={(e) => question(q.id, { label: e.target.value })} />
                    </Field>
                    <Button variant="plain" aria-label={`Remove question ${i + 1}`} onClick={() => change({ questions: draft.questions.filter((x) => x.id !== q.id) })}>
                      <Trash2 aria-hidden="true" className="h-4.5 w-4.5" />
                    </Button>
                  </div>
                  {q.type === 'choice' && (
                    <div className="mt-2">
                      {q.options.map((o, j) => (
                        <div key={j} className="mb-2 flex items-center gap-2">
                          <Input aria-label={`Question ${i + 1}, option ${j + 1}`} value={o} maxLength={100} onChange={(e) => question(q.id, { options: q.options.map((x, k) => (k === j ? e.target.value : x)) })} />
                          {q.options.length > 2 && (
                            <Button variant="plain" aria-label={`Remove option ${j + 1}`} onClick={() => question(q.id, { options: q.options.filter((_, k) => k !== j) })}>
                              <X aria-hidden="true" className="h-4.5 w-4.5" />
                            </Button>
                          )}
                        </div>
                      ))}
                      {q.options.length < 20 && (
                        <Button variant="plain" onClick={() => question(q.id, { options: [...q.options, ''] })}>
                          Add an option
                        </Button>
                      )}
                    </div>
                  )}
                  <Check label="Needs an answer" on={q.required} onToggle={() => question(q.id, { required: !q.required })} />
                </li>
              ))}
            </ol>
            {draft.questions.length < MAX_QUESTIONS ? (
              <div role="group" aria-label="Add a question" className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-text-secondary">Add a question</span>
                {KINDS.map((k) => (
                  <Button key={k.id} variant="gray" onClick={() => change({ questions: [...draft.questions, newQuestion(k.id, draft.questions)] })}>
                    {k.label}
                  </Button>
                ))}
              </div>
            ) : (
              <p className="m-0 text-sm text-text-secondary">A form holds 20 questions. Remove one to add another, or send a second form.</p>
            )}
            <Check label="Ask for a signature" line="The family types their full name to sign." on={draft.signature} onToggle={() => change({ signature: !draft.signature })} />
          </fieldset>
        </TaskStep>
      </fieldset>
      {published && (
        <Button variant="danger-text" className="mt-4" disabled={!online || busy} onClick={() => void close()}>
          Close the form
        </Button>
      )}
    </>
  )

  return (
    <TaskPage className="px-0 pt-0">
      <PageHead title={form || saved ? draft.title || 'Family form' : 'New family form'} />
      {sheet}
      {phone && (
        <>
          <Button variant="plain" className="mb-3" onClick={() => setSeeing(true)}>
            See what families get
          </Button>
          <Sheet open={seeing} onClose={() => setSeeing(false)} title="What families see">
            <Preview draft={draft} school={school.data?.name ?? 'Your school'} />
          </Sheet>
        </>
      )}
      <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-[minmax(0,1fr)_--spacing(90)] md:gap-8">
        <div className="min-w-0">{steps}</div>
        {!phone && (
          <aside className="md:sticky md:top-18">
            <SideLabel>What families see</SideLabel>
            <Preview draft={draft} school={school.data?.name ?? 'Your school'} />
          </aside>
        )}
      </div>
      <TaskCommit
        wayOut={{ label: 'Messages', icon: ChevronLeft, onPress: () => void back() }}
        outcome={blocked ? undefined : published ? <span>Families see the change right away.</span> : <span>Questions lock once it’s published.</span>}
        blocked={blocked ?? undefined}
        quiet={locked ? undefined : { label: 'Keep as draft', shortLabel: 'Draft', onPress: () => void save(false), enabled: online && !busy && !!draft.title.trim() && !!draft.dueDate && !blockedBy(draft, today, false) }}
        commit={
          closed
            ? undefined
            : {
                label: published ? 'Save changes' : `Publish to ${families}`,
                icon: published ? undefined : Send,
                onPress: () => void save(!published),
                enabled: !blocked && !busy && failed !== 'changed' && (!published || dirty),
              }
        }
        busy={busy ? (published ? 'Saving…' : 'Publishing…') : undefined}
        failed={
          failed === 'changed' ? (
            <>
              <b>Someone else changed this form.</b> Reload the page to see their version before saving.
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

function Check({ label, line, on, onToggle }: { label: string; line?: string; on: boolean; onToggle: () => void }) {
  return (
    <div className="mt-3 flex items-center justify-between gap-3 text-sm leading-5">
      <span>
        {label}
        {line && <small className="block text-xs text-text-secondary">{line}</small>}
      </span>
      <Switch checked={on} onChange={onToggle} aria-label={label} />
    </div>
  )
}
