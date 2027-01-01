/**
 * ClassworkTab — the classroom's Classwork tab (/classrooms/:id?tab=classwork):
 * what the class is working on and how it is marked. A "Needs a look" ribbon
 * (marks to enter, due this week, drafts; tiles with nothing hide), search,
 * type chips and sort, then the stream by topic. Selecting an item opens a
 * side panel (?item=); creating and editing are page steps (?mode=new&type=,
 * ?mode=edit&item=). Writing needs the scheduling permissions; everyone else
 * reads. Marks are recorded on grades:create, or by staff on this classroom.
 * The panel lists the item's files and, for a scheduled item, when it
 * publishes.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { toast } from 'sonner'
import { ArrowDown, ArrowUp, CalendarClock, ChevronRight, ClipboardList, FileText, FolderPlus, HelpCircle, MessageCircle, NotebookPen, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { useResourcePermissions } from '@edforge/abac'
import { Button, Input, NativeSelect, cn, ConfirmSheet } from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useClassroomStaffWrite } from '../../../hooks/useClassroomStaffWrite'
import { useAcademicsI18n } from '../../../lib/i18n'
import { longDate } from '../../../lib/school-date'
import {
  useCreateClassworkTopic,
  useDeleteClassworkItem,
  useDeleteClassworkTopic,
  useReorderClassworkItems,
  useUpdateClassworkItem,
  useUpdateClassworkTopic,
} from '../../../hooks/useClasswork'
import {
  buildStream,
  dueState,
  isGraded,
  moveWithin,
  publishTimeText,
  streamLook,
  typeCounts,
  TILE,
  type ClassworkType,
  type MarkProgress,
  type StreamItem,
  type StreamSort,
  type StreamTopic,
} from '../../../lib/classwork'
import { useClassworkData, type ClassworkData } from './useClassworkData'
import { ClassworkEditor } from './ClassworkEditor'
import { ClassworkFiles } from './ClassworkFiles'

type Translate = (key: string, values?: Record<string, unknown>) => string
type CwSearch = { item?: string; mode?: string; type?: string }

const TYPES: ClassworkType[] = ['assignment', 'quiz', 'question', 'material']
const ICON: Record<ClassworkType, typeof ClipboardList> = { assignment: ClipboardList, quiz: HelpCircle, question: MessageCircle, material: FileText }
export function TypeIcon({ type, className }: { type: ClassworkType; className?: string }) {
  const Icon = ICON[type]
  return <Icon className={className} aria-hidden="true" />
}

export function ClassworkTab({ section }: { section: SectionResponseDto }) {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || section.schoolId
  const search = useSearch({ strict: false }) as CwSearch
  const scheduling = useResourcePermissions('scheduling')
  const gradePerms = useResourcePermissions('grades')
  const isOnStaff = useClassroomStaffWrite()
  const onStaff = isOnStaff({ teacherId: section.primaryTeacherId, coTeacherIds: section.coTeacherIds ?? [] })
  // The server lets a classroom's own staff write its classwork, as the stream's New post does.
  const perms = { create: scheduling.create || onStaff, edit: scheduling.edit || onStaff, delete: scheduling.delete || onStaff }
  const canRecordMarks = gradePerms.create || onStaff
  const data = useClassworkData(section, schoolId)
  const [query, setQuery] = useState('')
  const [type, setType] = useState<ClassworkType | null>(null)
  const [sort, setSort] = useState<StreamSort>('topic')
  const [focus, setFocus] = useState<'mark' | 'soon' | 'drafts' | null>(null)
  const [creating, setCreating] = useState(false)
  const [newTopic, setNewTopic] = useState<string | null>(null)

  const setSearch = (patch: Partial<CwSearch>) => navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never, replace: true })
  const createTopic = useCreateClassworkTopic(section.sectionId)

  const look = streamLook(data.items, data.progress, data.today)
  const counts = typeCounts(data.items)
  const focused = useMemo(() => {
    if (!focus) return data.items
    return data.items.filter((i) => {
      if (focus === 'drafts') return i.status === 'draft'
      if (focus === 'soon') return i.status !== 'draft' && dueState(i.dueDate, data.today) === 'soon'
      const p = data.progress.get(i.itemId)
      return isGraded(i) && !!p?.linked && p.marked < p.total
    })
  }, [focus, data.items, data.progress, data.today])
  const sections = buildStream(focused, focus ? [] : data.topics, { search: query, type, sort })
  const panelItem = search.item && search.mode !== 'edit' ? data.items.find((i) => i.itemId === search.item) ?? null : null

  // Someone who may not write gets the list at an editor's address, never an empty page.
  if ((search.mode === 'new' || search.mode === 'edit') && (perms.create || perms.edit)) {
    const item = search.mode === 'edit' ? data.items.find((i) => i.itemId === search.item) ?? null : null
    if (data.isLoading) return <Skeleton />
    return (
      <ClassworkEditor
        key={item?.itemId ?? `new-${search.type}`}
        section={section}
        schoolId={schoolId}
        data={data}
        item={item}
        initialType={TYPES.includes(search.type as ClassworkType) ? (search.type as ClassworkType) : 'assignment'}
        canRecordMarks={canRecordMarks}
        onDone={(itemId) => setSearch({ mode: undefined, type: undefined, item: itemId })}
        t={t}
      />
    )
  }

  const addTopic = () => {
    const name = newTopic?.trim()
    if (!name) return
    createTopic.mutate({ sectionId: section.sectionId, schoolId, name }, { onSuccess: () => setNewTopic(null) })
  }

  const tiles = [
    look.marksToEnter > 0 && { key: 'mark' as const, tone: 'orange', icon: NotebookPen, big: t('classrooms.cw.look.marks', { count: look.marksToEnter }), label: t('classrooms.cw.look.marksLabel', { count: look.itemsToMark }) },
    look.dueSoon > 0 && { key: 'soon' as const, tone: 'gold', icon: CalendarClock, big: String(look.dueSoon), label: t('classrooms.cw.look.soon') },
    look.drafts > 0 && { key: 'drafts' as const, tone: 'violet', icon: Pencil, big: String(look.drafts), label: t('classrooms.cw.look.drafts', { count: look.drafts }) },
  ].filter(Boolean) as Array<{ key: 'mark' | 'soon' | 'drafts'; tone: 'orange' | 'gold' | 'violet'; icon: typeof Pencil; big: string; label: string }>

  return (
    <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
      <div className="flex min-w-0 flex-1 flex-col gap-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-semibold text-[rgb(var(--text-primary))]">{t('classrooms.tabs.classwork')}</h2>
          <span className="flex-1" />
          {perms.create && (
            <>
              <Button variant="outline" onClick={() => setNewTopic('')}>
                <FolderPlus className="h-4 w-4" aria-hidden="true" />{t('classrooms.cw.newTopic')}
              </Button>
              <div className="relative">
                <Button onClick={() => setCreating((v) => !v)} aria-expanded={creating} aria-haspopup="menu">
                  <Plus className="h-4 w-4" aria-hidden="true" />{t('classrooms.cw.create')}
                </Button>
                {creating && (
                  <div role="menu" className="absolute right-0 z-20 mt-1 flex w-56 flex-col rounded-xl border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-secondary))] p-1 shadow-lg">
                    {TYPES.map((ty) => (
                      <button
                        key={ty}
                        type="button"
                        role="menuitem"
                        onClick={() => { setCreating(false); setSearch({ mode: 'new', type: ty, item: undefined }) }}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]"
                      >
                        <span className={cn('grid h-7 w-7 place-items-center rounded-lg', TILE[ty])}><TypeIcon type={ty} className="h-4 w-4" /></span>
                        {t(`classrooms.cw.type.${ty}`)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {!perms.create && !perms.edit && <p className="rounded-xl bg-[rgb(var(--background-primary))] px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.cw.readOnly')}</p>}

        {tiles.length > 0 && (
          <div role="group" aria-label={t('classrooms.people.needsLook')} className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {tiles.map((tile) => (
              <button
                key={tile.key}
                type="button"
                aria-pressed={focus === tile.key}
                onClick={() => setFocus(focus === tile.key ? null : tile.key)}
                className={cn(
                  'flex items-start gap-3 rounded-xl border bg-[rgb(var(--background-primary))] px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]',
                  focus === tile.key ? 'border-[rgb(var(--text-primary))] shadow-[inset_0_0_0_1px_rgb(var(--text-primary))]' : 'border-transparent hover:border-[rgb(var(--border-primary)/0.5)]',
                )}
              >
                <span className={cn('grid h-9 w-9 flex-none place-items-center rounded-lg', LOOK_TONE[tile.tone])} aria-hidden="true"><tile.icon className="h-4.5 w-4.5" /></span>
                <span>
                  <span className="block text-lg font-bold tabular-nums text-[rgb(var(--text-primary))]">{tile.big}</span>
                  <span className="block text-sm text-[rgb(var(--text-secondary))]">{tile.label}</span>
                </span>
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('classrooms.cw.searchPlaceholder')} aria-label={t('classrooms.cw.searchLabel')} prefix={<Search className="h-4 w-4" aria-hidden="true" />} className="w-64" />
          <div role="group" aria-label={t('classrooms.cw.typeFilter')} className="flex flex-wrap gap-1.5">
            <button type="button" aria-pressed={!type} onClick={() => setType(null)} className={chip(!type)}>{t('classrooms.people.allGrades')} <b className="font-semibold tabular-nums">{data.items.length}</b></button>
            {TYPES.filter((ty) => counts[ty] > 0).map((ty) => (
              <button key={ty} type="button" aria-pressed={type === ty} onClick={() => setType(type === ty ? null : ty)} className={chip(type === ty)}>
                {t(`classrooms.cw.typePlural.${ty}`)} <b className="font-semibold tabular-nums">{counts[ty]}</b>
              </button>
            ))}
          </div>
          <span className="flex-1" />
          <NativeSelect value={sort} onChange={(v) => v && setSort(v as StreamSort)} options={(['topic', 'due', 'newest'] as StreamSort[]).map((value) => ({ value, label: t(`classrooms.cw.sort.${value}`) }))} aria-label={t('classrooms.cw.sortLabel')} className="w-52" />
        </div>

        {newTopic !== null && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-[rgb(var(--border-primary)/0.6)] px-4 py-3">
            <Input autoFocus value={newTopic} onChange={(e) => setNewTopic(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addTopic(); if (e.key === 'Escape') setNewTopic(null) }} placeholder={t('classrooms.cw.topicName')} aria-label={t('classrooms.cw.topicName')} maxLength={200} className="w-72" />
            <Button variant="outline" onClick={addTopic} disabled={!newTopic.trim()} isLoading={createTopic.isPending}>{t('classrooms.cw.addTopic')}</Button>
            <Button variant="ghost" onClick={() => setNewTopic(null)}>{t('classrooms.actions.cancel')}</Button>
          </div>
        )}

        {data.isLoading ? (
          <Skeleton />
        ) : data.isError ? (
          <div className="flex flex-col items-center gap-3 rounded-xl bg-[rgb(var(--state-danger-bg))] px-4 py-6 text-center text-sm text-[rgb(var(--state-danger-fg))]">
            <span>{t('classrooms.classwork.failedToLoad')}</span>
            <Button variant="outline" size="sm" onClick={() => void data.refetch()}>{t('classrooms.actions.retry')}</Button>
          </div>
        ) : data.items.length === 0 && data.topics.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[rgb(var(--border-primary)/0.5)] px-6 py-12 text-center">
            <p className="font-semibold text-[rgb(var(--text-primary))]">{t('classrooms.cw.emptyTitle')}</p>
            <p className="max-w-md text-sm text-[rgb(var(--text-secondary))]">{t(perms.create ? 'classrooms.cw.emptyBody' : 'classrooms.cw.emptyBodyReadOnly')}</p>
          </div>
        ) : sections.length === 0 || sections.every((s) => s.items.length === 0 && !s.topic) ? (
          <p className="rounded-xl bg-[rgb(var(--background-primary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.cw.noMatch')}</p>
        ) : (
          <div className="flex flex-col gap-6">
            {sections.map((s, si) => (
              <TopicBlock
                key={s.topic?.topicId ?? 'loose'}
                section={section}
                schoolId={schoolId}
                topic={s.topic}
                topics={data.topics}
                index={si}
                items={s.items}
                data={data}
                canEdit={perms.edit && sort === 'topic' && !query && !type && !focus}
                canDelete={perms.delete}
                openId={panelItem?.itemId ?? null}
                onOpen={(id) => setSearch({ item: id })}
                flat={sort !== 'topic' || !!focus}
                t={t}
              />
            ))}
          </div>
        )}
      </div>

      {panelItem && (
        <div className="order-first xl:sticky xl:top-4 xl:order-none xl:w-100 xl:flex-none">
          <ItemPanel
            key={panelItem.itemId}
            section={section}
            schoolId={schoolId}
            item={panelItem}
            data={data}
            canEdit={perms.edit}
            canDelete={perms.delete}
            onClose={() => {
              setSearch({ item: undefined })
              requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-cw-open="${panelItem.itemId}"]`)?.focus())
            }}
            onEdit={() => setSearch({ mode: 'edit', item: panelItem.itemId })}
            onRecordMarks={canRecordMarks ? (assessment) => navigate({ search: { tab: 'progress', mode: 'marks', assessment } as never }) : undefined}
            t={t}
          />
        </div>
      )}
    </div>
  )
}

const LOOK_TONE = {
  orange: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  gold: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  violet: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
}

function Skeleton() {
  return (
    <div className="flex flex-col gap-2" aria-busy="true">
      {Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-16 rounded-xl bg-[rgb(var(--background-tertiary))]" />)}
    </div>
  )
}

function TopicBlock({
  section,
  schoolId,
  topic,
  topics,
  index,
  items,
  data,
  canEdit,
  canDelete,
  openId,
  onOpen,
  flat,
  t,
}: {
  section: SectionResponseDto
  schoolId: string
  topic: StreamTopic | null
  topics: StreamTopic[]
  index: number
  items: StreamItem[]
  data: ClassworkData
  canEdit: boolean
  canDelete: boolean
  openId: string | null
  onOpen: (id: string) => void
  flat: boolean
  t: Translate
}) {
  const updateTopic = useUpdateClassworkTopic(section.sectionId)
  const deleteTopic = useDeleteClassworkTopic(section.sectionId)
  const reorder = useReorderClassworkItems(section.sectionId)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const sortedTopics = useMemo(() => [...topics].sort((a, b) => a.sortOrder - b.sortOrder), [topics])
  const topicIndex = topic ? sortedTopics.findIndex((x) => x.topicId === topic.topicId) : -1

  const moveTopic = (dir: -1 | 1) => {
    const order = moveWithin(sortedTopics, topicIndex, dir, (x) => x.topicId)
    if (order) reorder.mutate({ schoolId, sectionId: section.sectionId, items: order.map((o) => ({ ...o, type: 'topic' as const })) })
  }
  const moveItem = (i: number, dir: -1 | 1) => {
    const order = moveWithin(items, i, dir, (x) => x.itemId)
    if (order) reorder.mutate({ schoolId, sectionId: section.sectionId, items: order.map((o) => ({ ...o, type: 'item' as const, topicId: topic?.topicId ?? null })) })
  }
  const rename = () => {
    const name = renaming?.trim()
    if (!topic || !name) return
    updateTopic.mutate({ topicId: topic.topicId, schoolId, sectionId: section.sectionId, data: { name } }, { onSuccess: () => setRenaming(null) })
  }
  const headingId = `cw-topic-${topic?.topicId ?? 'loose'}-${index}`

  return (
    <section aria-labelledby={flat ? undefined : headingId} className="flex flex-col gap-2">
      {!flat && (
        <div className="flex flex-wrap items-center gap-2 border-b border-[rgb(var(--border-secondary))] pb-2">
          {renaming !== null ? (
            <>
              <Input autoFocus value={renaming} onChange={(e) => setRenaming(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') rename(); if (e.key === 'Escape') setRenaming(null) }} aria-label={t('classrooms.cw.topicName')} maxLength={200} className="w-64" />
              <Button size="sm" onClick={rename} disabled={!renaming.trim()}>{t('classrooms.cw.saveTopic')}</Button>
              <Button size="sm" variant="ghost" onClick={() => setRenaming(null)}>{t('classrooms.actions.cancel')}</Button>
            </>
          ) : (
            <h3 id={headingId} className="text-base font-semibold text-[rgb(var(--text-primary))]">{topic?.name ?? t('classrooms.cw.noTopic')}</h3>
          )}
          <span className="text-xs tabular-nums text-[rgb(var(--text-tertiary))]">{t('classrooms.cw.itemCount', { count: items.length })}</span>
          <span className="flex-1" />
          {topic && canEdit && renaming === null && (
            <span className="flex items-center gap-0.5">
              <IconBtn label={t('classrooms.cw.renameTopic', { name: topic.name })} onClick={() => setRenaming(topic.name)}><Pencil className="h-3.5 w-3.5" /></IconBtn>
              <IconBtn label={t('classrooms.cw.topicUp', { name: topic.name })} onClick={() => moveTopic(-1)} disabled={topicIndex <= 0}><ArrowUp className="h-3.5 w-3.5" /></IconBtn>
              <IconBtn label={t('classrooms.cw.topicDown', { name: topic.name })} onClick={() => moveTopic(1)} disabled={topicIndex >= sortedTopics.length - 1}><ArrowDown className="h-3.5 w-3.5" /></IconBtn>
              {canDelete && <IconBtn label={t('classrooms.cw.deleteTopic', { name: topic.name })} onClick={() => setConfirm(true)}><Trash2 className="h-3.5 w-3.5" /></IconBtn>}
            </span>
          )}
        </div>
      )}
      {items.length === 0 ? (
        <p className="px-1 text-sm text-[rgb(var(--text-tertiary))]">{t('classrooms.cw.emptyTopic')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((item, i) => (
            <li key={item.itemId} className="flex items-center gap-2">
              <ItemRow item={item} progress={data.progress.get(item.itemId)} today={data.today} calendar={data.calendar} open={openId === item.itemId} onOpen={() => onOpen(item.itemId)} t={t} />
              {canEdit && !flat && (
                <span className="flex flex-col">
                  <IconBtn label={t('classrooms.cw.itemUp', { name: item.title })} onClick={() => moveItem(i, -1)} disabled={i === 0}><ArrowUp className="h-3.5 w-3.5" /></IconBtn>
                  <IconBtn label={t('classrooms.cw.itemDown', { name: item.title })} onClick={() => moveItem(i, 1)} disabled={i === items.length - 1}><ArrowDown className="h-3.5 w-3.5" /></IconBtn>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {topic && (
        <ConfirmSheet
          open={confirm}
          onCancel={() => setConfirm(false)}
          onConfirm={async () => {
            await deleteTopic.mutateAsync({ topicId: topic.topicId, schoolId, sectionId: section.sectionId })
            setConfirm(false)
          }}
          title={t('classrooms.cw.deleteTopicTitle', { name: topic.name })}
          body={t('classrooms.cw.deleteTopicBody', { count: items.length })}
          confirmLabel={t('classrooms.cw.delete')}
          cancelLabel={t('classrooms.cw.keep')}
          tone="danger"
          busy={deleteTopic.isPending}
        />
      )}
    </section>
  )
}

function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className="grid h-7 w-7 place-items-center rounded-md text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))] disabled:opacity-30 [&_svg]:pointer-events-none">
      <span aria-hidden="true">{children}</span>
    </button>
  )
}

function DueChip({ dueDate, today, calendar, t }: { dueDate?: string; today: string; calendar: string; t: Translate }) {
  const state = dueState(dueDate, today)
  if (!dueDate || !state) return null
  return (
    <span className={cn(
      'inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold',
      state === 'over' ? 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]' : state === 'soon' ? 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]' : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
    )}>
      {t('classrooms.cw.due', { date: longDate(dueDate, calendar) })}
    </span>
  )
}

function ItemRow({ item, progress, today, calendar, open, onOpen, t }: { item: StreamItem; progress?: MarkProgress; today: string; calendar: string; open: boolean; onOpen: () => void; t: Translate }) {
  const showMarks = isGraded(item) && progress?.linked && progress.total > 0
  return (
    <button
      type="button"
      onClick={onOpen}
      data-cw-open={item.itemId}
      aria-expanded={open}
      className={cn(
        'flex min-w-0 flex-1 items-center gap-3.5 rounded-2xl border bg-[rgb(var(--background-secondary))] px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]',
        open ? 'border-[rgb(var(--tint))] shadow-[inset_0_0_0_1px_rgb(var(--tint))]' : 'border-[rgb(var(--border-primary)/0.3)] hover:border-[rgb(var(--tint))]',
      )}
    >
      <span className={cn('grid h-10 w-10 flex-none place-items-center rounded-xl', TILE[item.type])}><TypeIcon type={item.type} className="h-5 w-5" /></span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate font-semibold text-[rgb(var(--text-primary))]">{item.title}</span>
        <span className="flex flex-wrap items-center gap-2.5 text-xs text-[rgb(var(--text-secondary))]">
          <span>{t(`classrooms.cw.type.${item.type}`)}</span>
          {item.status !== 'published' && <span className="inline-flex h-6 items-center rounded-full bg-[rgb(var(--background-tertiary))] px-2 font-semibold text-[rgb(var(--text-secondary))]">{t(`classrooms.cw.status.${item.status}`)}</span>}
          <DueChip dueDate={item.dueDate} today={today} calendar={calendar} t={t} />
          {typeof item.possiblePoints === 'number' && <span>{t('classrooms.progress.lens.points', { points: item.possiblePoints })}</span>}
        </span>
      </span>
      {showMarks && progress && (
        <span className="hidden items-center gap-2 text-xs tabular-nums text-[rgb(var(--text-secondary))] sm:flex">
          <span className="h-1.5 w-20 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]" aria-hidden="true">
            <span className="block h-full rounded-full bg-[rgb(var(--tint))]" style={{ width: `${Math.round((progress.marked / progress.total) * 100)}%` }} />
          </span>
          {t('classrooms.cw.marked', { marked: progress.marked, total: progress.total })}
        </span>
      )}
      <ChevronRight className="h-4 w-4 flex-none text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
    </button>
  )
}

function ItemPanel({
  section,
  schoolId,
  item,
  data,
  canEdit,
  canDelete,
  onClose,
  onEdit,
  onRecordMarks,
  t,
}: {
  section: SectionResponseDto
  schoolId: string
  item: StreamItem
  data: ClassworkData
  canEdit: boolean
  canDelete: boolean
  onClose: () => void
  onEdit: () => void
  onRecordMarks?: (assessment: string) => void
  t: Translate
}) {
  const update = useUpdateClassworkItem(section.sectionId)
  const remove = useDeleteClassworkItem(section.sectionId)
  const [confirm, setConfirm] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => headingRef.current?.focus(), [])
  const progress = data.progress.get(item.itemId)
  const graded = isGraded(item)
  const topicName = data.topics.find((x) => x.topicId === item.topicId)?.name
  const category = data.categories.find((c) => c.id === item.categoryId)

  const setStatus = (status: 'draft' | 'published') =>
    update.mutate({ itemId: item.itemId, schoolId, sectionId: section.sectionId, data: { status } })
  const moveTo = (topicId: string | null) =>
    update.mutate({ itemId: item.itemId, schoolId, sectionId: section.sectionId, data: { topicId: topicId || null } })

  return (
    <aside id="classwork-panel" aria-labelledby="cw-panel-h" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }} className="flex flex-col overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
      <div className="flex items-start gap-3 px-5 py-4">
        <span className={cn('grid h-10 w-10 flex-none place-items-center rounded-xl', TILE[item.type])}><TypeIcon type={item.type} className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <h3 id="cw-panel-h" ref={headingRef} tabIndex={-1} className="text-lg font-semibold text-[rgb(var(--text-primary))] !outline-none">{item.title}</h3>
          <p className="text-sm text-[rgb(var(--text-secondary))]">{t(`classrooms.cw.type.${item.type}`)} · {t(`classrooms.cw.status.${item.status}`)}</p>
        </div>
        <button type="button" onClick={onClose} aria-label={t('classrooms.cw.closePanel')} className="grid h-8 w-8 place-items-center rounded-lg text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-secondary))]"><X className="h-4 w-4" aria-hidden="true" /></button>
      </div>
      <dl className="flex flex-col gap-2 border-t border-[rgb(var(--border-secondary))] px-5 py-4 text-sm">
        {graded && <Kv label={t('classrooms.cw.dueLabel')} value={item.dueDate ? longDate(item.dueDate, data.calendar) : t('classrooms.cw.noDue')} />}
        {graded && <Kv label={t('classrooms.cw.pointsLabel')} value={typeof item.possiblePoints === 'number' ? String(item.possiblePoints) : '—'} />}
        {graded && <Kv label={t('classrooms.cw.categoryLabel')} value={category ? category.name : '—'} />}
        <Kv label={t('classrooms.cw.topicLabel')} value={topicName ?? t('classrooms.cw.noTopic')} />
        {item.status === 'scheduled' && item.scheduledAt && <Kv label={t('classrooms.cw.schedule.publishes')} value={publishTimeText(item.scheduledAt, data.calendar, data.timeZone, t)} />}
      </dl>
      {graded && (
        <div className="flex flex-col gap-2 border-t border-[rgb(var(--border-secondary))] px-5 py-4 text-sm">
          <span className="text-xs font-semibold text-[rgb(var(--text-tertiary))]">{t('classrooms.cw.marksHeading')}</span>
          {progress?.linked ? (
            <span className="text-[rgb(var(--text-primary))]">{t('classrooms.cw.marked', { marked: progress.marked, total: progress.total })}</span>
          ) : (
            <span className="text-[rgb(var(--text-secondary))]">{t('classrooms.cw.notLinked')}</span>
          )}
          {onRecordMarks && typeof item.possiblePoints === 'number' && item.possiblePoints > 0 && (
            <Button variant="outline" size="sm" className="self-start" onClick={() => onRecordMarks(progress?.linked ? item.itemId : `cw:${item.itemId}`)}>{t('classrooms.progress.recordMarks')}</Button>
          )}
        </div>
      )}
      <div className="flex flex-col gap-1.5 border-t border-[rgb(var(--border-secondary))] px-5 py-4 text-sm">
        <span className="text-xs font-semibold text-[rgb(var(--text-tertiary))]">{item.type === 'question' ? t('classrooms.cw.questionHeading') : t('classrooms.cw.instructions')}</span>
        <p className="whitespace-pre-wrap text-[rgb(var(--text-primary))]">{item.description?.trim() || t('classrooms.cw.noInstructions')}</p>
      </div>
      <div className="border-t border-[rgb(var(--border-secondary))] px-5 py-4">
        <ClassworkFiles itemId={item.itemId} schoolId={schoolId} sectionId={section.sectionId} canEdit={canEdit} t={t} />
      </div>
      {canEdit && (
        <div className="flex flex-col gap-3 border-t border-[rgb(var(--border-secondary))] px-5 py-4">
          <NativeSelect
            label={t('classrooms.cw.moveTo')}
            optionalText={null}
            value={item.topicId ?? ''}
            onChange={(v) => moveTo(v || null)}
            options={[{ value: '', label: t('classrooms.cw.noTopic') }, ...data.topics.map((x) => ({ value: x.topicId, label: x.name }))]}
          />
          {item.status === 'scheduled' && !item.scheduledAt && <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('classrooms.cw.scheduledNote')}</p>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 bg-[rgb(var(--background-primary))] px-5 py-4">
        {canEdit && <Button variant="outline" size="sm" onClick={onEdit}><Pencil className="h-3.5 w-3.5" aria-hidden="true" />{t('classrooms.cw.edit')}</Button>}
        {canEdit && item.status === 'draft' && <Button size="sm" onClick={() => setStatus('published')} isLoading={update.isPending}>{t('classrooms.cw.publish')}</Button>}
        {canEdit && item.status === 'published' && <Button variant="ghost" size="sm" onClick={() => setStatus('draft')} isLoading={update.isPending}>{t('classrooms.cw.unpublish')}</Button>}
        <span className="flex-1" />
        {canDelete && (
          <Button variant="outline" size="sm" onClick={() => setConfirm(true)} className="border-[rgb(var(--state-danger-border))] text-[rgb(var(--state-danger-fg))] hover:bg-[rgb(var(--state-danger-bg))]">
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />{t('classrooms.cw.delete')}
          </Button>
        )}
      </div>
      <ConfirmSheet
        open={confirm}
        onCancel={() => setConfirm(false)}
        onConfirm={async () => {
          try {
            await remove.mutateAsync({ itemId: item.itemId, schoolId, sectionId: section.sectionId })
            setConfirm(false)
            onClose()
          } catch {
            toast.error(t('classrooms.cw.deleteFailed'))
          }
        }}
        title={t('classrooms.cw.deleteTitle', { name: item.title })}
        body={progress?.linked ? t('classrooms.cw.deleteBodyMarked') : t('classrooms.cw.deleteBody')}
        confirmLabel={t('classrooms.cw.delete')}
        cancelLabel={t('classrooms.cw.keep')}
        tone="danger"
        busy={remove.isPending}
      />
    </aside>
  )
}

function Kv({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-[rgb(var(--text-secondary))]">{label}</dt>
      <dd className="text-right font-semibold text-[rgb(var(--text-primary))]">{value}</dd>
    </div>
  )
}

function chip(on: boolean): string {
  return cn(
    'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm',
    on
      ? 'border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft))] font-semibold text-[rgb(var(--tint-ink))]'
      : 'border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] font-medium text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))]',
  )
}
