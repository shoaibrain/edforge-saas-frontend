/**
 * A classroom's stream: what its teachers and the school posted, newest first,
 * by school day. Staff read it on the classroom page and families on their view
 * of the same address; the server decides what each sees and who may comment.
 */

import { useRef, useState, type ReactNode } from 'react'
import { CalendarDays } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useAddComment, usePostComments } from '@edforge/api-client/hooks'
import { formatSchoolDate, formatSchoolTime, schoolDayOf, schoolToday } from '@edforge/date-utils'
import { PlainInput } from '@edforge/ui/forms'
import {
  Button,
  ErrorState,
  StreamAttachment,
  StreamBody,
  StreamCard,
  StreamComment,
  StreamDay,
  StreamError,
  StreamEvent,
  StreamFirstNote,
  StreamFooter,
  StreamFrame,
  StreamLoading,
  StreamMore,
  StreamNowLine,
} from '@edforge/ui'
import type { RoleContext } from '@edforge/api-client'
import { formatFileSize } from '../../../lib/presigned-upload'
import { useFamilyScoreCards, type ScoreReader, type StreamExtra } from './useFamilyScoreCards'
import { dayWords, weekday } from './dayWords'
import { postTitle } from './postTitle'
import { useClassFeed, type ClassPost } from './useClassFeed'

export interface ClassTeacher {
  courseName: string
}

const NONE: readonly string[] = []

/** The month of a day as the school's calendar names it, and the same with its year to tell two apart. */
const monthOf = (day: string) => {
  const words = formatSchoolDate(day, 'long')
  return { key: words.replace(/\b\d{1,2}\b/, ''), name: words.match(/[\p{L}\p{M}]+/u)?.[0] ?? '' }
}

export function ClassStream({ schoolId, sectionId, siblings = NONE, courses, feedReady = true, teacher, role, composer, extras, reader, comingUp, now, firstDay, firstNote, failedTitle }: { schoolId: string; sectionId: string; /** The class's other classrooms: their posts are the class's too. */ siblings?: readonly string[]; /** Subject by classroom, for a post from a sibling. */ courses?: ReadonlyMap<string, string>; /** False while the class's classrooms are still being found. */ feedReady?: boolean; teacher: ClassTeacher; role?: RoleContext; composer?: ReactNode; extras?: StreamExtra[]; reader?: ScoreReader; comingUp?: ReactNode; /** The clock now ("10:48 AM"), on a school day: draws the now line at the top of Today. */ now?: string; /** What stands under Today before anything has happened. */ firstDay?: ReactNode; firstNote?: string; failedTitle?: string }) {
  const { t, i18n } = useTranslation('portal')
  const feed = useClassFeed(schoolId, sectionId, siblings, { role, enabled: feedReady })
  const own = useFamilyScoreCards(schoolId, sectionId, teacher, role, reader)
  // The stream opens on its newest month; each "Earlier in …" opens one more month that has something in it.
  const [months, setMonths] = useState(1)

  if (feed.state === 'loading') return <StreamLoading aside={false} />
  if (feed.state !== 'ready') {
    return <StreamError title={failedTitle ?? t('classroom.failed')} onRetry={feed.refetch} />
  }

  const today = schoolToday()
  // A card older than the loaded posts waits for the earlier ones.
  const oldest = feed.hasMore ? feed.posts.at(-1)?.postedAt : undefined
  const all = [
    ...feed.posts.map((post: ClassPost) => ({
      at: post.postedAt,
      node: <Post key={`${post.kind}:${post.sectionId}:${post.postId}`} post={post} schoolId={schoolId} courseName={(post.sectionId === sectionId ? teacher.courseName : courses?.get(post.sectionId)) ?? ''} role={role} family={!!reader} />,
    })),
    ...[...(extras ?? []), ...own].filter((e) => !oldest || e.at >= oldest),
  ].sort((a, b) => b.at.localeCompare(a.at))

  const dated = all.map((entry) => {
    const day = schoolDayOf(entry.at) ?? today
    return { ...entry, day, month: monthOf(day) }
  })
  // Newest month with anything in it first, so a month that has only just begun doesn't open on nothing.
  const keys = [...new Set(dated.map((e) => e.month.key))]
  const shown = new Set(keys.slice(0, months))
  const entries = dated.filter((e) => shown.has(e.month.key))
  const next = dated.find((e) => !shown.has(e.month.key))
  const earlierMonth = next?.month.name ?? (feed.hasMore ? (dated.at(-1)?.month.name ?? monthOf(today).name) : undefined)
  const more = earlierMonth !== undefined && (
    <StreamMore
      label={t('classroom.earlierIn', { month: earlierMonth })}
      onSelect={() => {
        setMonths((n) => n + 1)
        feed.loadMore()
      }}
      busy={feed.loadingMore}
    />
  )
  const missed = feed.partial && <ErrorState size="inline" onRetry={feed.refetch} />
  const end = more || missed ? <>{missed}{more}</> : undefined

  const nowLine = now ? <StreamNowLine key="now" timeLabel={now.replace(/\s?(AM|PM)$/, '')} label={t('classroom.now', { time: now })} /> : null
  if (all.length === 0) {
    return (
      <StreamFrame composer={composer} comingUp={comingUp} end={end}>
        {nowLine && (
          <StreamDay title={t('classroom.today')} date={dayWords(today, i18n.language)}>
            {nowLine}
            {firstDay}
          </StreamDay>
        )}
        <StreamFirstNote>{firstNote ?? t('classroom.first')}</StreamFirstNote>
      </StreamFrame>
    )
  }

  const days = new Map<string, ReactNode[]>(nowLine ? [[today, [nowLine]]] : [])
  for (const entry of entries) days.set(entry.day, [...(days.get(entry.day) ?? []), entry.node])

  return (
    <StreamFrame composer={composer} comingUp={comingUp} end={end}>
      {[...days].map(([day, nodes]) => (
        <StreamDay key={day} title={day === today ? t('classroom.today') : weekday(day, i18n.language)} date={day === today ? dayWords(day, i18n.language) : formatSchoolDate(day, 'monthDay')}>
          {nodes}
        </StreamDay>
      ))}
    </StreamFrame>
  )
}

function Post({ post, schoolId, courseName, role, family }: { post: ClassPost; schoolId: string; courseName: string; role?: RoleContext; family: boolean }) {
  const { t, i18n } = useTranslation('portal')
  const time = formatSchoolTime(post.postedAt, { language: i18n.language })
  const notice = post.kind === 'notice'
  const kind = notice
    ? t('classroom.notice')
    : t(`classroom.${post.kind === 'diary' ? 'diary' : post.classwork?.type === 'material' ? 'material' : 'homework'}${courseName ? '' : 'Alone'}`, { course: courseName })
  // The server's name for who wrote it (edforge#2775). Never the class teacher's: someone else may have posted.
  const name = (post as { authorName?: string }).authorName || (notice ? t('classroom.school') : courseName || kind)
  const due = post.classwork?.dueDate
  const files = post.classwork?.attachments?.filter((a) => a.fileUrl) ?? []
  // A title is not said twice: not where the post is named by its first words, nor where its file carries the name.
  const titled = !(post.title && post.text && postTitle(post.text) === post.title) && !files.some((a) => a.fileName === post.title)
  const comments = post.commentsOpen && (post.commentCount > 0 || (family && post.canComment))
  return (
    <StreamEvent timeLabel={time}>
      <StreamCard
        author={{ name, role: name === kind ? '' : kind }}
        tag={notice ? { kind: 'notice', label: t('classroom.notice') } : post.kind === 'classwork' && post.classwork?.type !== 'material' ? { kind: 'homework', label: t('classroom.tag.homework') } : undefined}
        timeLabel={time}
        title={titled ? post.title : undefined}
        footer={comments ? <Comments post={post} schoolId={schoolId} sectionId={post.sectionId} role={role} family={family} /> : undefined}
      >
        {post.text && <StreamBody className={titled && post.title ? 'mt-1 whitespace-pre-line' : 'whitespace-pre-line'}>{post.text}</StreamBody>}
        {post.diary?.homework && <StreamBody>{post.diary.homework}</StreamBody>}
        {due && (
          <p className="mt-2.5 mb-0 flex items-center gap-1.5 text-phone-footnote leading-5.5 font-semibold text-[rgb(var(--text-primary))]">
            <CalendarDays className="size-4.5 shrink-0" aria-hidden="true" />
            {t('classroom.due', { date: dayWords(due, i18n.language) })}
          </p>
        )}
        {files.map((a) => (
          <StreamAttachment key={a.attachmentId} title={a.fileName} detail={[a.fileType.split('/').pop()!.toUpperCase(), typeof a.fileSize === 'number' && formatFileSize(a.fileSize)].filter(Boolean).join(' · ')} href={a.fileUrl} />
        ))}
      </StreamCard>
    </StreamEvent>
  )
}

function Comments({ post, schoolId, sectionId, role, family }: { post: ClassPost; schoolId: string; sectionId: string; role?: RoleContext; family: boolean }) {
  const { t, i18n } = useTranslation('portal')
  const ref = { kind: post.kind, postId: post.postId }
  const comments = usePostComments(schoolId, sectionId, post.commentCount > 0 ? ref : undefined, { role })
  const add = useAddComment(schoolId, sectionId, ref, role)
  const [text, setText] = useState('')
  // Enter can arrive again before the button's disabled state is drawn: one send at a time.
  const sending = useRef(false)
  const list = (
    <>
      {comments.rows.map((c) => (
        <StreamComment key={c.commentId} author={{ name: c.authorName || t('classroom.someone') }} timeLabel={formatSchoolTime(c.createdAt, { language: i18n.language })}>
          {c.text}
        </StreamComment>
      ))}
      {comments.state === 'failed' && <ErrorState size="inline" onRetry={comments.refetch} />}
      {comments.hasMore && (
        <Button variant="ghost" size="sm" className="self-start" onClick={comments.loadMore}>
          {t('classroom.moreComments')}
        </Button>
      )}
    </>
  )
  // Staff read the thread under the post as drawn, and keep the box where the server lets them answer.
  const Thread = family ? StreamFooter : 'div'
  return (
    <Thread className={family ? 'flex-col items-stretch' : 'mt-3 flex flex-col gap-2.5'}>
      {list}
      {post.canComment && (
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!text.trim() || sending.current) return
            sending.current = true
            add.mutate(text.trim(), { onSuccess: () => setText(''), onSettled: () => void (sending.current = false) })
          }}
        >
          <PlainInput
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={1000}
            aria-label={t('classroom.comment')}
            placeholder={t('classroom.comment')}
            className="min-h-11 min-w-0 flex-1 rounded-full border-0 bg-[rgb(var(--background-tertiary))] px-4 text-phone-subhead text-[rgb(var(--text-primary))]"
          />
          {text.trim() && (
            <Button type="submit" size="sm" disabled={add.isPending}>
              {t('classroom.send')}
            </Button>
          )}
        </form>
      )}
      {add.isError && <p role="alert" className="m-0 text-[rgb(var(--state-danger-fg))]">{t('classroom.sendFailed')}</p>}
    </Thread>
  )
}
