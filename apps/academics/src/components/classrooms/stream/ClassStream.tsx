/**
 * A classroom's stream: what its teachers and the school posted, newest first,
 * by school day. Staff read it on the classroom page and families on their view
 * of the same address; the server decides what each sees and who may comment.
 */

import { useRef, useState, type ReactNode } from 'react'
import { useTranslation } from '@edforge/i18n'
import { useAddComment, useClassPosts, usePostComments } from '@edforge/api-client/hooks'
import { addIsoDays, formatSchoolDate, formatSchoolTime, schoolDayOf, schoolToday, weekdayName } from '@edforge/date-utils'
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
} from '@edforge/ui'
import type { StreamPostDto } from '@aibrains/shared-types'
import type { RoleContext } from '@edforge/api-client'
import { useFamilyScoreCards, type ScoreReader, type StreamExtra } from './useFamilyScoreCards'
import { postTitle } from './postTitle'

const weekday = (day: string, language: string) => weekdayName(new Date(`${day}T00:00:00Z`).getUTCDay(), language)
/** "Wednesday, Feb 10": the drawn day, in the school's calendar. */
const dayWords = (day: string, language: string) => `${weekday(day, language)}, ${formatSchoolDate(day, 'monthDay')}`

export interface ClassTeacher {
  courseName: string
}

export function ClassStream({ schoolId, sectionId, teacher, role, composer, extras, reader }: { schoolId: string; sectionId: string; teacher: ClassTeacher; role?: RoleContext; composer?: ReactNode; extras?: StreamExtra[]; reader?: ScoreReader }) {
  const { t, i18n } = useTranslation('portal')
  const posts = useClassPosts(schoolId, sectionId, { role })
  const own = useFamilyScoreCards(schoolId, sectionId, teacher, role, reader)

  if (posts.state === 'loading') return <StreamLoading aside={false} />
  if (posts.state !== 'ready') {
    return <StreamError title={t('classroom.failed')} onRetry={posts.refetch} />
  }

  const today = schoolToday()
  // A score card older than the loaded posts waits for "Earlier posts".
  const oldest = posts.hasMore ? posts.rows.at(-1)?.postedAt : undefined
  const entries = [
    ...posts.rows.map((post: StreamPostDto) => ({
      at: post.postedAt,
      node: <Post key={`${post.kind}:${post.postId}`} post={post} schoolId={schoolId} sectionId={sectionId} teacher={teacher} role={role} />,
    })),
    ...[...(extras ?? []), ...own].filter((e) => !oldest || e.at >= oldest),
  ].sort((a, b) => b.at.localeCompare(a.at))

  if (entries.length === 0) {
    return (
      <StreamFrame composer={composer}>
        <StreamFirstNote>{t('classroom.first')}</StreamFirstNote>
      </StreamFrame>
    )
  }

  const days = new Map<string, ReactNode[]>()
  for (const entry of entries) {
    const day = schoolDayOf(entry.at) ?? today
    days.set(day, [...(days.get(day) ?? []), entry.node])
  }
  const near = (day: string) => (day === today ? t('classroom.today') : day === addIsoDays(today, -1) ? t('classroom.yesterday') : null)

  return (
    <StreamFrame composer={composer} end={posts.hasMore ? <StreamMore label={t('classroom.earlier')} onSelect={posts.loadMore} busy={posts.loadingMore} /> : undefined}>
      {[...days].map(([day, nodes]) => (
        <StreamDay key={day} title={near(day) ?? weekday(day, i18n.language)} date={near(day) ? dayWords(day, i18n.language) : formatSchoolDate(day, 'monthDay')}>
          {nodes}
        </StreamDay>
      ))}
    </StreamFrame>
  )
}

function Post({ post, schoolId, sectionId, teacher, role }: { post: StreamPostDto; schoolId: string; sectionId: string; teacher: ClassTeacher; role?: RoleContext}) {
  const { t, i18n } = useTranslation('portal')
  const time = formatSchoolTime(post.postedAt, { language: i18n.language })
  const notice = post.kind === 'notice'
  const kind = notice
    ? t('classroom.notice')
    : t(`classroom.${post.kind === 'diary' ? 'diary' : post.classwork?.type === 'material' ? 'material' : 'homework'}${teacher.courseName ? '' : 'Alone'}`, { course: teacher.courseName })
  // The server's name for who wrote it (edforge#2775). Never the class teacher's: someone else may have posted.
  const name = notice ? t('classroom.school') : (post as { authorName?: string }).authorName || teacher.courseName || kind
  const due = post.classwork?.dueDate
  return (
    <StreamEvent timeLabel={time}>
      <StreamCard
        author={{ name, role: name === kind ? '' : kind }}
        timeLabel={time}
        /* A post made from one message is named by its first words: they are not said twice. */
        title={post.title && post.text && postTitle(post.text) === post.title ? undefined : post.title}
        footer={post.commentsOpen && (post.commentCount > 0 || post.canComment) ? <Comments post={post} schoolId={schoolId} sectionId={sectionId} role={role} /> : undefined}
      >
        {post.text && <StreamBody className="whitespace-pre-line">{post.text}</StreamBody>}
        {post.diary?.homework && <StreamBody>{post.diary.homework}</StreamBody>}
        {due && <StreamBody className="font-semibold">{t('classroom.due', { date: dayWords(due, i18n.language) })}</StreamBody>}
        {post.classwork?.attachments?.filter((a) => a.fileUrl).map((a) => (
          <StreamAttachment key={a.attachmentId} title={a.fileName} detail={a.fileType.split('/').pop()!.toUpperCase()} href={a.fileUrl} />
        ))}
      </StreamCard>
    </StreamEvent>
  )
}

function Comments({ post, schoolId, sectionId, role }: { post: StreamPostDto; schoolId: string; sectionId: string; role?: RoleContext}) {
  const { t, i18n } = useTranslation('portal')
  const ref = { kind: post.kind, postId: post.postId }
  const comments = usePostComments(schoolId, sectionId, post.commentCount > 0 ? ref : undefined, { role })
  const add = useAddComment(schoolId, sectionId, ref, role)
  const [text, setText] = useState('')
  // Enter can arrive again before the button's disabled state is drawn: one send at a time.
  const sending = useRef(false)
  return (
    <StreamFooter className="flex-col items-stretch">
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
    </StreamFooter>
  )
}
