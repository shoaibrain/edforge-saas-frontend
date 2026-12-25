/**
 * A student's homework across their classes, by the day it is due. It comes
 * from the classroom streams; the server takes no hand-ins, so nothing here
 * says whether a piece was handed in.
 */

import { useState } from 'react'
import { Navigate } from '@tanstack/react-router'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate, schoolToday } from '@edforge/date-utils'
import { EmptyState, PageHero, StreamAttachment, StreamError, StreamLoading, useIsPhone } from '@edforge/ui'
import { ChevronLeft, NotebookPen } from 'lucide-react'
import { useSettings, useShell } from '../../lib/shell-context'
import { useAppStore } from '../../stores/app.store'
import { useStudentSections } from '../../hooks/useStudentSections'
import { usePortalPosts, type SectionPost } from '../portal-shared/usePortalPosts'
import { useStudentPortal } from './StudentPortalLayout'

const card = 'rounded-[16px] bg-[rgb(var(--background-secondary))]'

export default function StudentHomeworkPage() {
  const { t } = useTranslation('portal')
  const switches = useFeatureSwitches()
  const on = switches.isOn('acadClassroomStream')
  const { studentId, studentProfile } = useStudentPortal()
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? studentProfile.schoolId
  const { activeSchoolYear } = useShell()
  const today = schoolToday(useSettings()?.timezone)
  const isPhone = useIsPhone()
  const [openId, setOpenId] = useState<string>()
  const sections = useStudentSections(studentId, schoolId, { academicYearId: activeSchoolYear?.id })
  const feed = usePortalPosts(schoolId, sections.data?.map((s) => s.sectionId) ?? [], on)

  if (!on && switches.status !== 'loading') return <Navigate to="/student-portal" replace />

  const course = (post: SectionPost) => sections.data?.find((s) => s.sectionId === post.sectionId)
  const homework = feed.posts
    .filter((p) => p.kind === 'classwork' && p.classwork?.type !== 'material' && p.classwork?.dueDate)
    .sort((a, b) => a.classwork!.dueDate!.localeCompare(b.classwork!.dueDate!))
  const due = homework.filter((p) => p.classwork!.dueDate!.slice(0, 10) >= today)
  const past = homework.filter((p) => p.classwork!.dueDate!.slice(0, 10) < today).reverse()
  const groups = [
    ...[...new Set(due.map((p) => p.classwork!.dueDate!.slice(0, 10)))].map((day) => ({
      head: t('homework.dueOn', { date: formatSchoolDate(day, 'weekday') }),
      rows: due.filter((p) => p.classwork!.dueDate!.startsWith(day)),
    })),
    { head: t('homework.earlier'), rows: past },
  ].filter((g) => g.rows.length > 0)
  const open = homework.find((p) => p.postId === openId) ?? (isPhone ? undefined : due[0] ?? past[0])

  const list = (
    <div className="flex flex-col gap-6">
      {groups.map((group) => (
        <section key={group.head} aria-label={group.head}>
          <h2 className="mx-1 mt-0 mb-2 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">{group.head}</h2>
          <ul className={`${card} m-0 list-none overflow-hidden p-0`}>
            {group.rows.map((p) => (
              <li key={p.postId} className="border-t-[0.5px] border-[rgb(var(--separator))] first:border-t-0">
                <button
                  type="button"
                  onClick={() => setOpenId(p.postId)}
                  aria-current={!isPhone && open?.postId === p.postId ? 'true' : undefined}
                  className="flex min-h-16 w-full flex-col justify-center border-0 bg-transparent px-4 py-2 text-start text-inherit aria-[current=true]:bg-[rgb(var(--background-tertiary))]"
                >
                  <span className="text-phone-subhead leading-5 font-semibold">{p.title}</span>
                  <span className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
                    {[course(p)?.courseName, course(p)?.teacherName].filter(Boolean).join(' · ')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )

  const detail = open && (
    <article className={`${card} p-5`} aria-label={open.title}>
      <h2 className="m-0 text-lg leading-6 font-semibold">{open.title}</h2>
      <p className="mt-1 mb-3 text-phone-footnote text-[rgb(var(--text-secondary))]">
        {[course(open)?.courseName, course(open)?.teacherName, t('homework.dueOn', { date: formatSchoolDate(open.classwork!.dueDate, 'weekday') })].filter(Boolean).join(' · ')}
      </p>
      {open.text && <p className="m-0 text-base leading-6 whitespace-pre-line">{open.text}</p>}
      {open.classwork?.attachments?.filter((a) => a.fileUrl).map((a) => (
        <StreamAttachment key={a.attachmentId} title={a.fileName} detail={a.fileType.split('/').pop()!.toUpperCase()} href={a.fileUrl} />
      ))}
    </article>
  )

  const loading = switches.status === 'loading' || sections.isLoading || feed.loading
  return (
    <div className="flex flex-col gap-4 p-4 lg:p-6">
      <PageHero variant="page" title={t('homework.title')} className="pb-0 md:pb-0" />
      {loading ? (
        <StreamLoading aside={false} />
      ) : sections.isError || feed.failed ? (
        <StreamError title={t('homework.failed')} onRetry={() => { void sections.refetch(); feed.refetch() }} />
      ) : homework.length === 0 ? (
        <EmptyState icon={<NotebookPen />} title={t('homework.none')} description={t('homework.noneHint')} />
      ) : isPhone ? (
        open ? (
          <>
            <button type="button" onClick={() => setOpenId(undefined)} className="flex min-h-11 items-center gap-1 self-start border-0 bg-transparent p-0 text-phone-subhead font-semibold text-[rgb(var(--tint-ink))]">
              <ChevronLeft className="size-4" aria-hidden="true" />
              {t('homework.title')}
            </button>
            {detail}
          </>
        ) : list
      ) : (
        <div className="grid grid-cols-2 items-start gap-7">
          {list}
          <div className="sticky top-18">{detail}</div>
        </div>
      )}
    </div>
  )
}
