/**
 * Write a notice (design final-notices-compose, place send-to-families, view
 * notice; approved by Shoaib). The Task kit's shape: numbered steps, the commit
 * in the task foot, and beside them exactly what readers get, which changes as
 * the person types. Office staff and the school's leaders write notices; the
 * page says so to anyone else.
 *
 * - Saved as a draft as they type (POST, then PATCH with the version read), so
 *   no one sees it until Publish. Offline it is kept on this device and
 *   Publish says why it is off.
 * - A tag or a saved group reaching more than 3,000 students is refused before
 *   saving, with the way out (all families, or a smaller pick).
 * - Someone else's change (409) loads the latest, marks what changed and asks
 *   them to save again. A failed publish stays a draft (FR-4, Try again).
 * - After Publish the page opens the notice on the Notice board with a toast.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQuery, useQueries, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { ChevronLeft, Clock, Send } from 'lucide-react'
import type { NoticeResponseDto, PeopleGroupMembersDto } from '@aibrains/shared-types'
import { apiGet } from '@edforge/api-client'
import { useFeatureSwitches } from '@edforge/api-client/features'
import {
  noticeKeys,
  peopleGroupKeys,
  useCreateNotice,
  useNotice,
  usePeopleGroups,
  usePeopleTags,
  useSaveNotice,
  useSectionsSummary,
} from '@edforge/api-client/hooks'
import { schoolProfileKey } from '@edforge/api-client/school-reads'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { draftOwner, isOwnDraft, noticeDraftKey } from '@edforge/config/user-storage'
import {
  ErrorState,
  Field,
  Input,
  NoAccess,
  NoticeCircular,
  OfflineLine,
  PageHead,
  Skeleton,
  StatusWord,
  TaskCommit,
  TaskPage,
  TaskStep,
  Textarea,
  brandFromSchool,
  monogramOf,
  useBreakpoint,
  useHigToast,
  useOnlineStatus,
  type SchoolBrandSource,
} from '@edforge/ui'
import { useAuthStore } from '@/stores/auth.store'
import { useAppStore } from '@/stores/app.store'
import { useSettings } from '@/lib/shell-context'
import { placeHref, v2Role, type V2Role } from '@/config/nav-v2'
import { useSchoolGradeChips } from '@/components/scheduling/useSchoolGradeChips'
import {
  EMPTY_DRAFT,
  createBody,
  draftOf,
  isBlank,
  marked,
  pickKindWord,
  pickName,
  publishAtOf,
  say,
  tooLarge,
  updateBody,
  type FamilyPick,
  type Narrow,
  type NoticeDraft,
} from './model'
import { AckPreview, AckSwitch, Chips, PickMenu, PickedFamilies, PushLine, SideLabel, type Brand, type MenuChoice } from './parts'
import { usePicker } from './use-picker'

/** Who writes notices (rights: Notice and form, create). Teacher send waits on edforge #2491. */
const WRITERS: readonly V2Role[] = ['admin', 'principal', 'vice-principal', 'staff']

const AUDIENCES = [
  { id: 'school', label: 'Whole school' },
  { id: 'families', label: 'Families' },
  { id: 'staff', label: 'Staff' },
] as const

const NARROWS = [
  { id: 'all', label: 'All families' },
  { id: 'grades', label: 'Grades' },
  { id: 'classrooms', label: 'Classrooms' },
  { id: 'tag', label: 'A tag' },
  { id: 'group', label: 'A saved group' },
] as const

const WHEN = [
  { id: 'now', label: 'Now' },
  { id: 'later', label: 'Later' },
] as const

const SAVE_AFTER_MS = 1200

interface SchoolProfile extends SchoolBrandSource {
  name: string
}

const timeOf = (at: Date, zone: string) => at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: zone })

function readStored(key: string | null): { draft: NoticeDraft; id?: string; version?: number } | null {
  if (!key) return null
  try {
    const raw = window.localStorage.getItem(key)
    const stored: unknown = raw ? JSON.parse(raw) : null
    return stored && isOwnDraft(stored) ? (stored as { draft: NoticeDraft; id?: string; version?: number }) : null
  } catch {
    return null
  }
}

function errorCode(err: unknown): string | undefined {
  const code = (err as { response?: { data?: { code?: unknown } } } | null)?.response?.data?.code
  return typeof code === 'string' ? code : undefined
}

const statusOf = (err: unknown) => (err as { response?: { status?: number } } | null)?.response?.status

export function NoticeCompose() {
  useFramePage()
  useDockPlace({ shape: 'task', kind: 'Notice and form' })
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const role = v2Role(user, schoolId)
  const switches = useFeatureSwitches()
  const editId = useRouterState({ select: (s) => new URLSearchParams(s.location.searchStr).get('notice') })

  if (!role || !WRITERS.includes(role)) return <Denied editing={!!editId} />
  if (switches.status === 'loading') return <Loading editing={!!editId} />
  if (!switches.isOn('acadNotices')) return <Off editing={!!editId} />
  return <Compose schoolId={schoolId} role={role} editId={editId} />
}

function Title({ editing }: { editing: boolean }) {
  return <PageHead title={editing ? 'Edit notice' : 'New notice'} />
}

function Denied({ editing }: { editing: boolean }) {
  return (
    <TaskPage className="px-0 pt-0">
      <Title editing={editing} />
      <NoAccess who="Only office staff and the school’s leaders write notices." />
    </TaskPage>
  )
}

function Off({ editing }: { editing: boolean }) {
  const schoolName = useSchoolName()
  return (
    <TaskPage className="px-0 pt-0">
      <Title editing={editing} />
      <div className="max-w-140 py-5">
        <p className="m-0 mb-1.5 text-base leading-6">{schoolName} doesn’t post notices in EdForge.</p>
        <p className="m-0 text-sm leading-5 text-[rgb(var(--text-secondary))]">An organization admin can turn the notice board on in Settings.</p>
      </div>
    </TaskPage>
  )
}

function Columns({ main, side }: { main: ReactNode; side: ReactNode }) {
  return (
    <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-[minmax(0,1fr)_--spacing(100)] md:gap-8 md:touch:grid-cols-[minmax(0,1fr)_--spacing(90)] md:touch:gap-6">
      <div className="min-w-0">{main}</div>
      {side}
    </div>
  )
}

function Loading({ editing }: { editing: boolean }) {
  const phone = useBreakpoint() === 'phone'
  const step = (
    <section aria-hidden="true" className="mb-3 rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4 md:px-5 md:py-4.5">
      <Skeleton className="mb-3.5 h-5 w-[30%]" />
      <Skeleton className="mb-3 h-11 w-full" />
      <Skeleton className="h-27.5 w-full" />
    </section>
  )
  return (
    <TaskPage className="px-0 pt-0">
      <Title editing={editing} />
      <Columns
        main={
          <div aria-busy="true">
            {step}
            {step}
          </div>
        }
        side={
          phone ? null : (
            <aside aria-hidden="true" className="md:sticky md:top-18">
              <Skeleton className="mb-3.5 h-14.5 w-full rounded-[1.125rem]" />
              <Skeleton className="h-75 w-full rounded-[0.625rem]" />
            </aside>
          )
        }
      />
    </TaskPage>
  )
}

function useSchoolProfile(schoolId: string | null) {
  return useQuery<SchoolProfile>({
    queryKey: schoolProfileKey(schoolId),
    queryFn: () => apiGet<SchoolProfile>(`/schools/${schoolId}`),
    enabled: !!schoolId,
    staleTime: 5 * 60 * 1000,
  })
}

function useSchoolName(): string {
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const { data, isError } = useSchoolProfile(schoolId)
  const name = !isError && data?.name
  return name || 'This school'
}

function useBrand(schoolId: string | null): { brand: Brand | null; failed: boolean; retry: () => void } {
  const { data, isError, refetch } = useSchoolProfile(schoolId)
  const brand = useMemo(() => {
    if (!data) return null
    const brand = brandFromSchool(data, '')
    return {
      // An accent the same as the color is no second color: the crest draws no rule for it.
      brand: { ...brand, accent: brand.accent?.toLowerCase() === brand.color.toLowerCase() ? undefined : brand.accent, monogram: monogramOf(brand) },
      name: data.branding?.formalName ?? data.name,
      motto: data.branding?.tagline ?? '',
      address: brand.address?.en ?? '',
    }
  }, [data])
  return { brand, failed: isError && !data, retry: () => void refetch() }
}

interface Saved {
  id?: string
  version?: number
  at?: Date
  /** Kept on this device only (offline, or no server copy yet). */
  local?: boolean
}

function Compose({ schoolId, role, editId }: { schoolId: string | null; role: V2Role; editId: string | null }) {
  const phone = useBreakpoint() === 'phone'
  const online = useOnlineStatus()
  const zone = useSettings().timezone
  const navigate = useNavigate()
  const toast = useHigToast()
  const queryClient = useQueryClient()
  const { brand, failed: schoolFailed, retry: retrySchool } = useBrand(schoolId)
  const { grades } = useSchoolGradeChips(schoolId)
  const tags = usePeopleTags(schoolId)
  const groups = usePeopleGroups(schoolId)
  const sections = useSectionsSummary(schoolId)
  const existing = useNotice(schoolId, editId)

  const userId = useAuthStore((s) => s.user?.id)
  const draftKey = userId && schoolId ? noticeDraftKey(userId, schoolId) : null
  const stored = useMemo(() => (editId ? null : readStored(draftKey)), [editId, draftKey])
  const [draft, setDraft] = useState<NoticeDraft>(stored?.draft ?? EMPTY_DRAFT)
  const [saved, setSaved] = useState<Saved>(stored ? { id: stored.id, version: stored.version, local: true } : {})
  const [conflict, setConflict] = useState<{ at: Date; before: string } | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState(!editId)
  const [published, setPublished] = useState<NoticeResponseDto | null>(null)
  const picker = usePicker<Exclude<Narrow, 'all'>>()

  const create = useCreateNotice(schoolId)
  const update = useSaveNotice(schoolId)
  // Saves run one at a time, each on the version the one before it got back: two
  // in flight would conflict with each other, or create the notice twice.
  const record = useRef<Pick<Saved, 'id' | 'version'>>({ id: saved.id, version: saved.version })
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  // Raised by a conflict, so saves already waiting never write over the latest.
  const generation = useRef(0)
  const sent = useRef(false)
  // The body as the server last had it from this page: a conflict marks what changed since.
  const serverBody = useRef('')

  useEffect(() => {
    if (loaded || existing.state !== 'ready' || !existing.data) return
    setDraft(draftOf(existing.data, zone))
    serverBody.current = existing.data.body
    record.current = { id: existing.data.noticeId, version: existing.data.version }
    setSaved({ ...record.current, at: new Date(existing.data.updatedAt) })
    setPublished(existing.data.status === 'published' ? existing.data : null)
    setLoaded(true)
  }, [existing.state, existing.data, loaded, zone])

  const editing = !!published || (!!editId && existing.data?.status === 'published')

  // Homerooms: the classes that are not a course's lessons.
  const homerooms = useMemo(() => {
    const items = sections.data?.items ?? []
    const own = items.filter((s) => !s.courseId)
    return own.length ? own : items
  }, [sections.data])
  const allStudents = sections.state === 'ready' ? homerooms.reduce((n, s) => n + s.studentCount, 0) : undefined

  const groupCounts = useQueries({
    queries: draft.groupIds.map((groupId) => ({
      queryKey: peopleGroupKeys.members(schoolId, groupId),
      queryFn: () => apiGet<PeopleGroupMembersDto>(`/academics/schools/${encodeURIComponent(schoolId ?? '')}/groups/${encodeURIComponent(groupId)}/members`),
      enabled: !!schoolId && draft.narrow === 'group',
    })),
  })

  const pick: FamilyPick | null = useMemo(() => {
    if (draft.audience !== 'families' || draft.narrow === 'all') return null
    if (draft.narrow === 'grades') {
      if (!draft.gradeLevels.length) return null
      const names = draft.gradeLevels.map((g) => grades.find((x) => x.code === g)?.label ?? g)
      const counted = sections.state === 'ready' ? homerooms.filter((s) => s.gradeLevel && draft.gradeLevels.includes(s.gradeLevel)).reduce((n, s) => n + s.studentCount, 0) : undefined
      return { kind: 'grades', names, students: counted }
    }
    if (draft.narrow === 'classrooms') {
      if (!draft.sectionIds.length) return null
      const picked = homerooms.filter((s) => draft.sectionIds.includes(s.sectionId))
      return { kind: 'classrooms', names: picked.map((s) => s.sectionName ?? s.sectionNumber ?? ''), students: sections.state === 'ready' ? picked.reduce((n, s) => n + s.studentCount, 0) : undefined }
    }
    if (draft.narrow === 'tag') {
      if (!draft.tagIds.length) return null
      const picked = (tags.data?.items ?? []).filter((t) => draft.tagIds.includes(t.tagId))
      return { kind: 'tag', names: picked.map((t) => t.name), students: tags.state === 'ready' ? picked.reduce((n, t) => n + (t.memberCount ?? 0), 0) : undefined }
    }
    if (!draft.groupIds.length) return null
    const picked = (groups.data?.items ?? []).filter((g) => draft.groupIds.includes(g.groupId))
    const counts = groupCounts.map((q) => q.data?.total)
    return { kind: 'group', names: picked.map((g) => g.name), students: counts.every((c) => c !== undefined) ? counts.reduce<number>((n, c) => n + (c ?? 0), 0) : undefined }
  }, [draft, grades, homerooms, sections.state, tags.data, tags.state, groups.data, groupCounts])

  const later = draft.when === 'later'
  const publishAt = publishAtOf(draft, zone)
  const at = publishAt ? new Date(publishAt) : null
  const whenWords = at ? `${at.toLocaleDateString('en-US', { weekday: 'long', timeZone: zone })} ${timeOf(at, zone)}` : 'later'
  const whenAt = at ? `${at.toLocaleDateString('en-US', { weekday: 'long', timeZone: zone })} at ${timeOf(at, zone)}` : 'the time you set'
  const schoolName = brand?.name ?? 'the school'
  const words = say({ draft, pick, allStudents, schoolName, whenWords, whenAt, editing, offline: !online })
  const blank = isBlank(draft)
  const big = draft.audience === 'families' && tooLarge(pick)
  const staff = draft.audience === 'staff'

  // Kept as a draft as they type: on the server when online, on this device always.
  const timer = useRef<number | undefined>(undefined)
  const createNotice = create.mutateAsync
  const updateNotice = update.mutateAsync
  const persist = useCallback(
    (next: NoticeDraft, publish: boolean): Promise<NoticeResponseDto | null> => {
      const at = generation.current
      const run = queue.current.then(async () => {
        if (at !== generation.current || isBlank(next)) return null
        const { id, version } = record.current
        try {
          const res =
            id && version !== undefined
              ? await updateNotice({ noticeId: id, ...updateBody(next, version, publish, zone) })
              : await createNotice(createBody(next, publish, zone))
          serverBody.current = next.body
          record.current = { id: res.noticeId, version: res.version }
          setSaved({ ...record.current, at: new Date() })
          return res
        } catch (err) {
          if (statusOf(err) === 409) generation.current += 1
          throw err
        }
      })
      queue.current = run.catch(() => null)
      return run
    },
    [updateNotice, createNotice, zone],
  )

  useEffect(() => {
    if (!draftKey || editing || !loaded || sent.current) return
    try {
      window.localStorage.setItem(draftKey, JSON.stringify({ draft, id: saved.id, version: saved.version, owner: draftOwner() }))
    } catch {
      // A full or blocked store keeps the draft in the page only.
    }
  }, [draft, saved.id, saved.version, draftKey, editing, loaded])

  const onConflict = useCallback(async () => {
    window.clearTimeout(timer.current)
    const before = serverBody.current
    const noticeId = record.current.id ?? editId
    await queryClient.invalidateQueries({ queryKey: noticeKeys.record(schoolId, noticeId) })
    const latest = await queryClient.fetchQuery({
      queryKey: noticeKeys.record(schoolId, noticeId),
      queryFn: () => apiGet<NoticeResponseDto>(`/academics/notices/${encodeURIComponent(noticeId ?? '')}`, { schoolId }),
    })
    setDraft(draftOf(latest, zone))
    record.current = { id: latest.noticeId, version: latest.version }
    setSaved({ ...record.current, at: new Date(latest.updatedAt) })
    serverBody.current = latest.body
    setConflict({ at: new Date(latest.updatedAt), before })
  }, [queryClient, schoolId, editId, zone])

  const change = (patch: Partial<NoticeDraft>) => {
    const next = { ...draft, ...patch }
    setDraft(next)
    setFailed(false)
    if (editing || !online) return
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      persist(next, false).catch((err) => {
        if (statusOf(err) === 409) void onConflict()
      })
    }, SAVE_AFTER_MS)
  }
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const goBoard = (notice: NoticeResponseDto | null) => {
    const board = notice ? placeHref('who-answered/notice-board', role, { sendId: notice.noticeId }) : null
    void navigate({ to: board ?? placeHref('messages', role) ?? '/home' })
  }

  const commit = async () => {
    if (blank || big || !online || busy) return
    window.clearTimeout(timer.current)
    setBusy(true)
    setFailed(false)
    try {
      const res = await persist(draft, !editing)
      if (!res) return
      sent.current = true
      if (draftKey) window.localStorage.removeItem(draftKey)
      toast({ message: editing ? 'Notice saved' : later ? `Notice scheduled for ${whenWords}` : 'Notice published' })
      goBoard(res)
    } catch (err) {
      if (statusOf(err) === 409) await onConflict()
      else if (errorCode(err) === 'NOTICE_AUDIENCE_TOO_LARGE') setFailed(false)
      else setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  const keepAsDraft = async () => {
    window.clearTimeout(timer.current)
    try {
      await persist(draft, false)
    } catch (err) {
      if (statusOf(err) === 409) await onConflict()
    }
    goBoard(null)
  }

  const growBody = useRef<HTMLTextAreaElement>(null)
  const growTitle = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const fields = [growTitle.current, growBody.current].filter((el): el is HTMLTextAreaElement => !!el)
    const fit = () => {
      for (const el of fields) {
        el.style.height = 'auto'
        el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`
      }
    }
    fit()
    const width = new ResizeObserver(fit)
    for (const el of fields) width.observe(el.parentElement ?? el)
    return () => width.disconnect()
  }, [draft.title, draft.body, conflict, loaded, brand])

  if (schoolFailed) {
    return (
      <TaskPage className="px-0 pt-0">
        <Title editing={!!editId} />
        <ErrorState title="Couldn’t load the school" onRetry={retrySchool} />
      </TaskPage>
    )
  }
  if (!loaded || !brand) return <Loading editing={!!editId} />

  const menuChoices = (which: Exclude<Narrow, 'all'>): MenuChoice[] => {
    if (which === 'grades') return grades.map((g) => ({ id: g.code, label: g.label }))
    if (which === 'classrooms') return homerooms.map((s) => ({ id: s.sectionId, label: s.sectionName ?? s.sectionNumber ?? '', line: `${s.studentCount.toLocaleString('en-US')} students` }))
    if (which === 'tag') return (tags.data?.items ?? []).filter((t) => t.status !== 'archived').map((t) => ({ id: t.tagId, label: t.name, line: `${(t.memberCount ?? 0).toLocaleString('en-US')} students` }))
    return (groups.data?.items ?? []).map((g) => ({ id: g.groupId, label: g.name }))
  }
  const pickedOf = (which: Exclude<Narrow, 'all'>) =>
    which === 'grades' ? draft.gradeLevels : which === 'classrooms' ? draft.sectionIds : which === 'tag' ? draft.tagIds : draft.groupIds
  const setPicked = (which: Exclude<Narrow, 'all'>, ids: string[]) =>
    change(which === 'grades' ? { gradeLevels: ids } : which === 'classrooms' ? { sectionIds: ids } : which === 'tag' ? { tagIds: ids } : { groupIds: ids })
  const MENU_LABEL: Record<Exclude<Narrow, 'all'>, string> = { grades: 'Grades', classrooms: 'Classrooms', tag: 'A tag', group: 'A saved group' }

  const status = conflict ? (
    <div role="alert" className="mb-3.5 flex items-start gap-2.5 rounded-[var(--radius-md)] bg-[rgb(var(--state-warning-bg))] px-3.5 py-3 text-sm leading-5 text-[rgb(var(--state-warning-fg))]">
      <span>
        <b className="font-semibold">Someone changed this notice at {timeOf(conflict.at, zone)}.</b> Here’s the latest, with their change marked. Check it, then save again.
      </span>
    </div>
  ) : (
    <div className="mb-3.5 flex flex-wrap items-center gap-2.5 text-sm text-[rgb(var(--text-secondary))]">
      <StatusWord tone="neutral" label="Draft" glyph={null} />
      <span>
        {!online ? 'Kept on this device · can’t publish offline' : saved.at ? `Saved ${timeOf(saved.at, zone)} · no one can see it yet` : 'Not saved yet'}
      </span>
    </div>
  )

  const bodyField = conflict ? (
    <button
      type="button"
      onClick={() => setConflict(null)}
      className="block min-h-27.5 w-full rounded-[var(--radius-sm)] border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-3 py-2.5 text-left text-base leading-5.5 text-[rgb(var(--text-primary))] md:text-sm"
    >
      {marked(conflict.before, draft.body).map((part, i) =>
        part.was ? (
          <span key={i} className="text-[rgb(var(--text-tertiary))] line-through">
            {part.text}
          </span>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </button>
  ) : (
    <Textarea
      id="nc-b"
      ref={growBody}
      value={draft.body}
      rows={2}
      resize="none"
      className="min-h-10 overflow-hidden leading-5.5 phone:min-h-27.5 md:touch:min-h-27.5"
      placeholder="Say what is happening, when, and what families should do"
      onChange={(e) => change({ body: e.target.value })}
    />
  )

  const stepOne = (
    <TaskStep roomy id="nc-s1" n={1} title="The notice">
      <Field label="Title" optionalText={null} controlId="nc-t" helperText="Families see this line on their lock screen.">
        <Textarea
          id="nc-t"
          ref={growTitle}
          autoFocus={!phone && !editId && !draft.title}
          value={draft.title}
          maxLength={150}
          rows={1}
          resize="none"
          enterKeyHint="next"
          className="min-h-10 overflow-hidden py-2.5 leading-5.5 phone:min-h-11 md:touch:min-h-11"
          placeholder="What the notice is about, in a line"
          onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
          onChange={(e) => change({ title: e.target.value.replace(/\s*\n\s*/g, ' ') })}
        />
      </Field>
      <Field label="Notice" optionalText={null} controlId="nc-b" className="mt-4 mb-4">
        {bodyField}
      </Field>
    </TaskStep>
  )

  const pickLine = pick ? `${pickKindWord(pick)}${pick.students !== undefined ? ` · ${pick.students.toLocaleString('en-US')} students today` : ''}` : ''
  const stepTwo = (
    <TaskStep roomy id="nc-s2" n={2} title="Who reads it" value={words.reach || undefined}>
      <Chips label="Who reads it" choices={AUDIENCES} value={draft.audience} onPress={(id) => change({ audience: id })} />
      {draft.audience === 'families' && !blank ? (
        <>
          <p className="mt-3.5 mb-2 text-phone-footnote leading-4.5 font-semibold text-[rgb(var(--text-secondary))]">Which families</p>
          <Chips
            label="Which families"
            choices={NARROWS}
            value={draft.narrow}
            onPress={(id, el) => {
              change({ narrow: id })
              if (id !== 'all' && !pickedOf(id).length) picker.show(id, el)
            }}
          />
          {pick ? (
            <PickedFamilies name={pickName(pick)} line={pickLine} bad={big} onChange={(el) => draft.narrow !== 'all' && picker.show(draft.narrow, el)} />
          ) : null}
          {big ? (
            <p role="alert" className="mt-2 mb-0 text-sm leading-5 text-[rgb(var(--state-danger-fg))]">
              A notice to a tag or a group can reach at most 3,000 students. Send it to all families instead, or pick a smaller group.
            </p>
          ) : (
            <p className="ef-fhelp mt-2.5 mb-0">{words.help}</p>
          )}
        </>
      ) : (
        <p className="ef-fhelp mt-2.5 mb-0">{words.help}</p>
      )}
      {picker.open ? (
        <PickMenu
          anchor={picker.open.anchor}
          label={MENU_LABEL[picker.open.which]}
          choices={menuChoices(picker.open.which)}
          picked={pickedOf(picker.open.which)}
          onPick={(ids) => picker.open && setPicked(picker.open.which, ids)}
          onClose={picker.close}
        />
      ) : null}
    </TaskStep>
  )

  const stepThree = (
    <TaskStep roomy id="nc-s3" className="mb-0" n={3} title="When">
      <Chips label="When" choices={WHEN} value={draft.when} onPress={(id) => change({ when: id })} />
      {later ? (
        <div className="mt-3 grid grid-cols-2 gap-3 phone:grid-cols-1">
          <Field label="Day" controlId="nc-day">
            <Input id="nc-day" type="date" value={draft.day} onChange={(e) => change({ day: e.target.value })} />
          </Field>
          <Field label="Time" controlId="nc-time">
            <Input id="nc-time" type="time" value={draft.time} onChange={(e) => change({ time: e.target.value })} />
          </Field>
        </div>
      ) : null}
      <div className="mt-3 grid grid-cols-2 gap-3 phone:grid-cols-1">
        <Field label="Take it down after" required={false} optionalText="optional" controlId="nc-down">
          <Input id="nc-down" type="date" value={draft.takeDown} onChange={(e) => change({ takeDown: e.target.value })} />
        </Field>
      </div>
      <AckSwitch on={draft.ack} onToggle={() => change({ ack: !draft.ack })} />
    </TaskStep>
  )

  const date = (at ?? new Date()).toLocaleDateString('en-US', later ? { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric', timeZone: zone } : { month: 'long', day: 'numeric', year: 'numeric', timeZone: zone })
  const side = (
    <aside className="md:sticky md:top-18">
      <SideLabel>
        {staff ? 'What staff get' : 'What families get'}
        <span className="font-normal">· as it opens in Messages</span>
      </SideLabel>
      {staff ? (
        <p className="mb-3.5 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">Staff find it in Messages. No push is sent.</p>
      ) : (
        <PushLine school={brand} when={at ? `${at.toLocaleDateString('en-US', { weekday: 'short', timeZone: zone })} ${timeOf(at, zone)}` : 'now'} title={draft.title.trim() || 'Your title goes here'} />
      )}
      <NoticeCircular
        brand={brand.brand}
        kind="Notice"
        date={date}
        title={draft.title}
        body={draft.body}
        forLine={`${words.forLine}${draft.ack ? ' · Please acknowledge' : ''}`}
        blank={blank && !draft.title && !draft.body}
        label="The notice as readers will see it"
        crestLabel={`${brand.name} logo`}
      />
      {draft.ack ? <AckPreview /> : null}
    </aside>
  )

  const dead = blank || big || !online
  const failLine = (
    <>
      <b>Didn’t publish.</b> EdForge couldn’t be reached. The notice is still a draft, so no one has it.
    </>
  )
  const outcome = (
    <span>
      {words.outcome.lead && <b className="font-semibold text-[rgb(var(--text-primary))]">{words.outcome.lead}</b>}
      {words.outcome.rest}
    </span>
  )
  const showLine = !phone || failed || words.blocked

  return (
    <TaskPage className="px-0 pt-0">
      {!online ? <OfflineLine offline asOf={timeOf(new Date(), zone)} /> : null}
      <Title editing={editing || !!conflict} />
      <Columns
        main={
          <>
            {status}
            {stepOne}
            {stepTwo}
            {stepThree}
          </>
        }
        side={side}
      />
      <TaskCommit
        wayOut={{ label: 'Notices', icon: ChevronLeft, onPress: () => goBoard(null) }}
        outcome={showLine && !words.blocked ? outcome : undefined}
        blocked={showLine && words.blocked ? outcome : undefined}
        quiet={phone || editing || conflict ? undefined : { label: 'Keep as draft', onPress: () => void keepAsDraft() }}
        commit={
          phone && dead && online
            ? undefined
            : { label: words.commit, icon: later ? <Clock aria-hidden="true" className="h-5 w-5 flex-none" /> : <Send aria-hidden="true" className="h-5 w-5 flex-none" />, onPress: () => void commit(), enabled: !dead }
        }
        busy={busy ? 'Publishing…' : undefined}
        failed={failed ? failLine : undefined}
      />
    </TaskPage>
  )
}

