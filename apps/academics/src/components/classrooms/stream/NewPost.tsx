/**
 * New post in a classroom (?mode=post): the kind, the words, for homework the
 * subject, the due date and a file, and who will see it. Only the kinds the
 * server lets this person post. Homework belongs to a subject, so it goes to
 * that subject's classroom in the class.
 */

import { useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Calendar, CircleAlert, CircleCheck, FileText, RefreshCw, Send, Upload, Users } from 'lucide-react'
import { ABACContext, useAcadFlag } from '@edforge/abac'
import { useCreateNotice } from '@edforge/api-client/hooks'
import { useDockPlace } from '@edforge/config/dock-place'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { formatSchoolTime, schoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import {
  Button,
  ChoiceChips,
  DateInput,
  ErrorState,
  Field,
  InlineAlert,
  NoAccess,
  OfflineBanner,
  PageHead,
  PillSelect,
  SegmentedControl,
  Skeleton,
  TaskCommit,
  TaskPage,
  Textarea,
  useIsPhone,
  useMediaQuery,
  useOnlineStatus,
  useTaskFrame,
} from '@edforge/ui'
import type { CreateNoticeDto, SectionResponseDto } from '@aibrains/shared-types'
import { createClassworkItem, updateClassworkItem } from '../../../services/academics.service'
import { removeClassworkAttachment, uploadClassworkFile } from '../../../services/academic-files.service'
import { classworkKeys } from '../../../hooks/useClasswork'
import { useAllSchoolSections } from '../../../hooks/useSections'
import { useSchoolDays } from '../../../hooks/useSchoolDays'
import { classroomTitle, publishTrail } from '../../../lib/classroom-title'
import type { ClassroomSearch } from '../../../lib/classroom-search'
import { DAY_IDS } from '../../../lib/classroom-rules'
import { classworkFileCheck } from '../../../lib/file-checks'
import { formatFileSize } from '../../../lib/presigned-upload'
import { useAcademicsI18n } from '../../../lib/i18n'
import { ATTACHMENT_CONTENT_TYPES } from '../../../types/wave1'
import { FilePickButton } from '../../common/UploadList'
import { dayWords } from './dayWords'
import { postTitle } from './postTitle'
import { useClassGroup } from './useClassGroup'
import { usePostAccess, type PostKind } from './usePostKinds'

/** The server's limit on a homework description; a notice is held to it too. */
const MESSAGE_MAX = 2000

type Access = ReturnType<typeof usePostAccess>
type Group = ReturnType<typeof useClassGroup>
type Due = 'tomorrow' | 'week' | 'other'
type Frame = (sub: string, children: ReactNode, footer?: ReactNode) => ReactNode

/** A draft kept after a failed send, so trying again does not make a second item. */
interface Draft {
  itemId: string
  sectionId: string
  file?: File
  attachmentId?: string
}

interface Posted {
  at: number
  kind: PostKind
  /** The due date sent, for homework that has one. */
  due?: string
  file: boolean
  /** The post shows on this classroom's own stream. */
  here: boolean
  students: number
}

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/** The last school day of this week when it is past tomorrow, else of the next. */
function weekEnd(today: string, schoolDays: readonly string[]) {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay()
  const ahead = Math.max(...schoolDays.map((d) => (DAY_IDS as readonly string[]).indexOf(d))) - weekday
  return addDays(today, ahead >= 2 ? ahead : ahead + 7)
}

function useInHand() {
  const phone = useIsPhone()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  return { phone, inHand: phone || touch }
}

export function NewPost({ section, schoolId }: { section: SectionResponseDto; schoolId: string }) {
  const { t } = useTranslation('portal')
  const navigate = useNavigate()
  const { phone, inHand } = useInHand()
  const access = usePostAccess(section)
  const group = useClassGroup(section)
  const back = () => void navigate({ search: {} as never, replace: true })
  const letter = section.sectionNumber ?? ''
  const name = group.shortName ?? (/^\d+$/.test(section.gradeLevel ?? '') && letter ? `${section.gradeLevel} ${letter}` : classroomTitle(section))
  const title = t('classroom.post.title', { name })
  const short = t('classroom.post.short')
  useDockPlace({ shape: 'task', kind: 'Section' })
  useTaskFrame({ title: short, onCancel: back })
  const full = classroomTitle(section)
  const classes = t('classroom.classes')
  const denied = !access.pending && !access.failed && access.kinds.length === 0
  useEffect(
    () =>
      publishTrail(
        `/classrooms/${section.sectionId}`,
        // A refused page draws no trail; the shell hides one of a single step.
        denied
          ? [{ label: short }]
          : [
              { label: classes, path: '/academics/classrooms' },
              { label: full, path: `/academics/classrooms/${section.sectionId}` },
              { label: short },
            ],
      ),
    [denied, section.sectionId, classes, full, short],
  )

  const wayOut = { label: t('common:cancel'), onPress: back }
  const frame: Frame = (sub, children, footer) => (
    <TaskPage>
      <div className={inHand ? 'mx-auto w-full max-w-170' : 'w-full'}>
        {inHand ? <p className="mt-0 mb-4 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{sub}</p> : <PageHead title={title} sub={sub} />}
        {children}
      </div>
      {footer ?? (inHand && <TaskCommit wayOut={wayOut} />)}
    </TaskPage>
  )
  const sub = t('classroom.post.sub', { of: group.name, count: section.currentEnrollment })
  const loading = frame(
    sub,
    <div role="status" aria-label={t('classroom.post.loading')} className="flex flex-col gap-4">
      <Skeleton className="h-4 w-60" />
      <Skeleton className="h-33 w-full rounded-xl" />
    </div>,
  )
  // In the hand the foot holds Try again; on a computer the card does.
  const failed = (retry: () => void) =>
    frame(
      sub,
      <ErrorState title={t('classroom.post.loadError')} description={t('classroom.post.loadErrorBody')} onRetry={inHand ? undefined : retry} />,
      inHand ? <TaskCommit wayOut={wayOut} commit={{ label: t('classroom.post.retry'), icon: <RefreshCw className="size-5" aria-hidden="true" />, onPress: retry }} /> : undefined,
    )

  if (access.pending) return loading
  if (access.failed) return failed(access.retry)
  if (access.kinds.length === 0) {
    return frame(
      sub,
      <NoAccess
        title={t('classroom.post.deny')}
        who={section.primaryTeacherName ? t('classroom.post.denyWho', { name: section.primaryTeacherName }) : undefined}
      />,
    )
  }
  // The class's subjects come from the list of its classrooms.
  if (group.classes.loading) return loading
  if (group.classes.error) return failed(group.classes.retry)
  return <PostForm section={section} schoolId={schoolId} access={access} group={group} name={name} back={back} wayOut={wayOut} frame={frame} inHand={inHand} phone={phone} />
}

function PostForm({ section, schoolId, access, group, name, back, wayOut, frame, inHand, phone }: {
  section: SectionResponseDto
  schoolId: string
  access: Access
  group: Group
  name: string
  back: () => void
  wayOut: { label: string; onPress: () => void }
  frame: Frame
  inHand: boolean
  phone: boolean
}) {
  const { t, i18n } = useTranslation('portal')
  const { t: tAcademics } = useAcademicsI18n()
  const queryClient = useQueryClient()
  const notice = useCreateNotice(schoolId)
  const user = useContext(ABACContext)?.user
  const online = useOnlineStatus()
  const filesOn = useAcadFlag('acadClassworkAttachments')
  const schoolDays = useSchoolDays(schoolId)
  const { sections } = useAllSchoolSections(schoolId, group.classes.yearId || undefined)
  const asked = (useSearch({ strict: false }) as ClassroomSearch).post
  const [picked, setPicked] = useState<PostKind>()
  const [subject, setSubject] = useState('')
  const [text, setText] = useState('')
  const [dueChoice, setDueChoice] = useState<Due>('week')
  const [otherDay, setOtherDay] = useState('')
  const [file, setFile] = useState<File>()
  const [fileProblem, setFileProblem] = useState<string>()
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [posted, setPosted] = useState<Posted>()
  const draft = useRef<Draft | undefined>(undefined)

  const kind = picked ?? access.kinds.find((k) => k === asked) ?? access.kinds[0]
  const homework = kind === 'homework'
  const regional = getSchoolContext().resolvedSettings
  const today = schoolToday(regional?.timezone)

  // The class's subject classrooms, the one with most periods first: a teacher's are their own.
  const subjects = group.rows
    .filter((r) => r.subject)
    .map((r) => ({ row: r, dto: sections.find((s) => s.sectionId === r.id) }))
    .filter(({ row, dto }) => access.admin || access.onStaff({ teacherId: row.teacherId, coTeacherIds: dto?.coTeacherIds ?? [] }))
    .sort((a, b) => b.row.meetings.length - a.row.meetings.length || a.row.subject.localeCompare(b.row.subject))
  // A teacher of several subjects has no picker: the homework stays on this classroom.
  const chosen = subjects.find((s) => s.row.id === (subject || section.sectionId)) ?? (access.admin || subjects.length === 1 ? subjects[0] : undefined)
  const target = chosen?.row.id ?? section.sectionId
  const targetSubject = chosen?.row.subject ?? section.courseName
  const students = homework && chosen ? chosen.row.students : section.currentEnrollment

  const week = weekEnd(today, schoolDays.days)
  const due = dueChoice === 'tomorrow' ? addDays(today, 1) : dueChoice === 'week' ? week : otherDay
  const message = text.trim()
  const invalid = tried && !message
  const blocked = invalid || !online || (homework && !due)

  const sub = access.asTeacher && targetSubject
    ? t('classroom.post.sub', { of: targetSubject, count: chosen?.row.students ?? section.currentEnrollment })
    : t('classroom.post.sub', { of: group.name, count: section.currentEnrollment })

  const sendHomework = async () => {
    const fields = { title: postTitle(message), description: message, dueDate: due }
    const attach = filesOn ? file : undefined
    if (draft.current && draft.current.sectionId !== target) draft.current = undefined
    if (!draft.current) {
      if (!attach) {
        await createClassworkItem({ sectionId: target, schoolId, type: 'assignment', status: 'published', ...fields } as never)
        return
      }
      // A draft until its file is up, so nobody is sent the homework without it.
      const made = await createClassworkItem({ sectionId: target, schoolId, type: 'assignment', status: 'draft', ...fields } as never)
      draft.current = { itemId: made.itemId, sectionId: target }
    }
    const kept = draft.current
    if (kept.file !== attach) {
      if (kept.attachmentId) {
        await removeClassworkAttachment(kept.itemId, kept.attachmentId, schoolId, target)
        kept.attachmentId = undefined
        kept.file = undefined
      }
      if (attach) {
        const up = await uploadClassworkFile(kept.itemId, schoolId, target, attach)
        kept.attachmentId = up.attachment.attachmentId
        kept.file = attach
      }
    }
    await updateClassworkItem(kept.itemId, schoolId, target, { ...fields, status: 'published' })
    draft.current = undefined
  }

  const post = async () => {
    if (!message) return setTried(true)
    if (blocked || busy) return
    setBusy(true)
    setFailed(false)
    try {
      if (homework) await sendHomework()
      else await notice.mutateAsync({ title: postTitle(message), body: message, audience: 'families', sectionIds: [section.sectionId], publish: true } as CreateNoticeDto)
      setPosted({ at: Date.now(), kind, due: homework ? due : undefined, file: homework && filesOn && !!file, here: !homework || target === section.sectionId, students })
      // The post is sent: a stream that cannot be read again must not read as a failed send.
      void queryClient.invalidateQueries({ queryKey: ['class-stream', schoolId, section.sectionId] })
      if (homework) void queryClient.invalidateQueries({ queryKey: classworkKeys.section(target) })
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  const time = posted ? formatSchoolTime(new Date(posted.at), { language: i18n.language }) : ''
  const summary = t('classroom.post.to', { count: students })
  const footer = (commit: { label: string; icon?: ReactNode; onPress: () => void; enabled?: boolean }, line: string, sendFailed?: ReactNode) =>
    inHand ? (
      <TaskCommit footnote={!sendFailed} wayOut={wayOut} outcome={phone && !posted ? undefined : line} failed={sendFailed} busy={busy ? t('classroom.post.sending') : undefined} commit={commit} />
    ) : null
  const deskFoot = (commit: { label: string; icon?: ReactNode; onPress: () => void; enabled?: boolean }, line: string, sendFailed?: ReactNode) =>
    inHand ? null : (
      <div className="mt-7 flex items-center gap-3 border-t-[0.5px] border-[rgb(var(--separator))] pt-4">
        <span role={sendFailed ? 'alert' : undefined} className={`min-w-0 ${sendFailed ? 'flex items-center gap-1.5 text-sm leading-5.5 text-[rgb(var(--state-danger-fg))]' : 'flex-1 leading-4.5 text-phone-footnote text-[rgb(var(--text-secondary))]'}`}>
          {sendFailed ? <><CircleAlert className="size-4.5 flex-none" aria-hidden="true" />{sendFailed}</> : line}
        </span>
        <Button className="text-phone-subhead" onClick={commit.onPress} disabled={busy || commit.enabled === false} aria-busy={busy || undefined}>
          {busy ? t('classroom.post.sending') : sendFailed ? t('classroom.post.retry') : <>{commit.icon}{commit.label}</>}
        </Button>
      </div>
    )

  if (posted) {
    const commit = { label: t('classroom.post.back'), onPress: back }
    const line = t('classroom.post.postedAt', { time })
    return frame(
      sub,
      <div className="max-w-160">
        <InlineAlert data-posted="" variant="neutral" icon={<CircleCheck className="size-4" aria-hidden="true" />} className="mb-5">
          {[t('classroom.post.postedTo', { name, time }), posted.here && t('classroom.post.onTop')].filter(Boolean).join(' ')}
        </InlineAlert>
        {posted.kind === 'homework' && posted.due && (
          <section aria-labelledby="new-post-next">
            <h2 id="new-post-next" className="m-0 mb-2 px-1 font-display text-lg leading-6.5 font-semibold text-[rgb(var(--text-primary))]">
              {t('classroom.post.next')}
            </h2>
            {/* The drawing's row element with nowhere to go: an anchor without href is plain text to a reader. */}
            <a className="flex items-center gap-3 rounded-xl bg-[rgb(var(--background-secondary))] px-4 py-2.5">
              <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]">
                <Users className="size-4.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-phone-subhead leading-5 font-semibold text-[rgb(var(--text-primary))]">{t('classroom.post.families', { count: posted.students })}</span>
                <span className="block text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
                  {t(posted.file ? 'classroom.post.seesWithFile' : 'classroom.post.sees', { date: dayWords(posted.due, i18n.language) })}
                </span>
              </span>
            </a>
          </section>
        )}
        {deskFoot(commit, line)}
      </div>,
      footer(commit, line),
    )
  }

  const commit = {
    label: t('classroom.post.send'),
    icon: <Send className="size-4.5" aria-hidden="true" />,
    onPress: () => void post(),
    enabled: !blocked,
  }
  const sendFailed = failed ? <span><b>{t('classroom.post.failed')}</b> {t('classroom.post.nothingSent')}</span> : undefined
  const who = [
    t(kind === 'notice' ? 'classroom.post.whoNotice' : 'classroom.post.who', { count: students }),
    !access.asTeacher && user?.name && t('classroom.post.signed', { name: user.name }),
  ].filter(Boolean).join(' ')

  return frame(
    sub,
    <div className="max-w-160">
      {!online && <OfflineBanner offline className="mb-4 [&_svg]:size-4.5" message={t('classroom.post.offline')} />}
      <div className="flex flex-col gap-5">
        <div className="flex flex-col items-start gap-1.5">
          <label className="ef-fld-label">{t('classroom.post.kind')}</label>
          <SegmentedControl
            aria-label={t('classroom.post.kind')}
            value={kind}
            onChange={(value) => setPicked(value as PostKind)}
            tabs={access.kinds.map((k) => ({ id: k, label: t(`classroom.post.kinds.${k}`) }))}
          />
        </div>
        <Field label={t('classroom.post.message')} optionalText={null}>
          <Textarea className={`min-h-33 ${invalid ? 'border-[rgb(var(--state-danger-fg))]' : ''} rounded-[var(--radius-sm)] px-3.5 py-3 ${inHand ? 'text-base leading-6' : 'text-phone-subhead leading-5.5'}`} maxLength={MESSAGE_MAX} value={text} onChange={(e) => setText(e.target.value)} invalid={invalid} aria-describedby={invalid ? 'new-post-empty' : undefined} />
          {invalid && <span id="new-post-empty" aria-live="polite" className="text-phone-footnote text-[rgb(var(--state-danger-fg))]">{t('classroom.post.empty')}</span>}
        </Field>
        {homework && access.admin && subjects.length > 1 && (
          <div role="group" aria-labelledby="new-post-subject" className="flex flex-col items-start gap-1.5">
            <label id="new-post-subject" className="ef-fld-label">{t('classroom.post.subject')}</label>
            <PillSelect
              className="[&_button]:bg-[rgb(var(--background-tertiary))] [&_button]:shadow-none"
              onPage
              label={t('classroom.post.subject')}
              hideLabel
              value={target}
              onChange={setSubject}
              options={subjects.map(({ row }) => ({
                value: row.id,
                label: subjects.filter((s) => s.row.subject === row.subject).length > 1 ? `${row.subject} · ${row.teacher}` : row.subject,
              }))}
            />
          </div>
        )}
        {homework && (
          <div className="flex flex-col gap-1.5">
            <label id="new-post-due" className="ef-fld-label">{t('classroom.post.due')}</label>
            <ChoiceChips
              className="[&_.ef-chip]:gap-1.5 [&_.ef-chip]:pr-3 [&_.ef-chip_svg]:size-4"
              aria-labelledby="new-post-due"
              value={dueChoice}
              onChange={(v) => setDueChoice(v as Due)}
              options={[
                { value: 'tomorrow', label: t('classroom.post.tomorrow') },
                { value: 'week', label: dayWords(week, i18n.language) },
                { value: 'other', label: <><Calendar aria-hidden="true" />{t('classroom.post.anotherDay')}</> },
              ]}
            />
            {dueChoice === 'other' && (
              <DateInput aria-label={t('classroom.post.anotherDay')} value={otherDay} onChange={setOtherDay} calendarSystem={regional?.calendarSystem ?? 'gregorian'} today={today} />
            )}
          </div>
        )}
        {homework && filesOn && (
          <div className="flex flex-col items-start gap-1.5">
            <label className="ef-fld-label">{t('classroom.post.file')}</label>
            {file ? (
              <div className="flex w-full items-center gap-3 rounded-xl bg-[rgb(var(--background-tertiary))] px-3 py-2.5">
                <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]">
                  <FileText className="size-4.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-phone-subhead leading-5 font-semibold">{file.name.replace(/\.[^.]+$/, '')}</span>
                  <span className="block text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
                    {[file.name.split('.').pop()?.toUpperCase(), formatFileSize(file.size)].join(' · ')}
                  </span>
                </span>
                <Button variant="plain" onClick={() => setFile(undefined)}>
                  {t('classroom.post.removeFile')}
                </Button>
              </div>
            ) : (
              <FilePickButton
                accept={ATTACHMENT_CONTENT_TYPES}
                label={t('classroom.post.addFile')}
                variant="secondary"
                onPick={([next]) => {
                  const problem = next ? classworkFileCheck(tAcademics, 1)(next) : null
                  setFileProblem(problem ?? undefined)
                  if (next && !problem) setFile(next)
                }}
              >
                <Upload className="size-4.5" aria-hidden="true" />
                {t('classroom.post.addFile')}
              </FilePickButton>
            )}
            {fileProblem && <span role="alert" className="text-phone-footnote text-[rgb(var(--state-danger-fg))]">{fileProblem}</span>}
          </div>
        )}
        <p data-testid="np-who" className="m-0 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{who}</p>
      </div>
      {deskFoot(commit, summary, sendFailed)}
    </div>,
    footer(commit, summary, sendFailed),
  )
}
