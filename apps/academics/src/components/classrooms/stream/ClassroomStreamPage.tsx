import { useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Check, PenLine } from 'lucide-react'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { Avatar, SegmentedControl, cn, focusRing, useIsPhone, useOnlineStatus, type MobilePageBack } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import { isFamily, type StreamPersona } from '../../../lib/classroom-stream'
import { AcademicsPage } from '../../common'
import { OfflineLine } from '../../school/students/StudentsStates'
import { useClassroomStream } from './useClassroomStream'
import { SchedulePattern } from './SchedulePattern'
import { StreamView } from './StreamView'
import { FamilyRail, StaffRail } from './StreamRail'
import { FamilyProgress, StaffProgress } from './ProgressView'

const MAX_CHUNKS = 6

export interface ClassroomStreamPageProps {
  section: SectionResponseDto
  schoolId: string
  persona: StreamPersona
  title: string
  view: 'stream' | 'progress'
  canPost: boolean
  canTake: boolean
  menu?: ReactNode
  notices?: ReactNode
  /** Where the page goes back to: Classes for staff, the family's Today for a family. */
  back?: MobilePageBack
  /** The family's pupil in this class (a parent's child, or the signed-in student): the only pupil a family page reads. */
  childId?: string
}

export function ClassroomStreamPage({ section, schoolId, persona, title, view, canPost, canTake, menu, notices, back, childId }: ClassroomStreamPageProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const navigate = useNavigate()
  const phone = useIsPhone()
  const online = useOnlineStatus()
  const family = isFamily(persona)
  const [chunks, setChunks] = useState(1)
  const stream = useClassroomStream(section, schoolId, persona, { chunks, progress: view === 'progress', childId })
  const go = (search: Record<string, unknown>) => void navigate({ search: search as never })

  const teacher = section.primaryTeacherName?.trim() || null
  const room = section.locationRoomNumber?.trim()
  const roomText = room ? (/^\d/.test(room) ? t('classrooms.stream.head.room', { room }) : room) : ''
  const sub = family
    ? [stream.childName ? t('classrooms.stream.head.childClass', { name: stream.childName }) : '', teacher ? t('classrooms.stream.head.classTeacherLower', { name: teacher }) : '', roomText]
    : [teacher ? t('classrooms.stream.head.classTeacher', { name: teacher }) : '', roomText, t('classrooms.stream.head.students', { count: section.currentEnrollment ?? 0, n: formatNumber(section.currentEnrollment ?? 0) })]

  const take = canTake && !family ? { label: t('classrooms.stream.attendance.take'), icon: Check, onPress: () => go({ tab: 'progress', mode: 'attendance' }) } : undefined
  const post = canPost ? { label: t('classrooms.stream.newPost'), icon: PenLine, onPress: () => go({ tab: 'classwork', mode: 'new', type: 'assignment' }) } : undefined

  const setView = (next: string) => void navigate({ search: (next === 'progress' ? { view: 'progress' } : {}) as never, replace: true })
  const classLabel = title

  const rail = family ? (
    <FamilyRail stream={stream} childName={stream.childName} classLabel={classLabel} onProgress={() => setView('progress')} />
  ) : (
    <StaffRail stream={stream} classTeacher={teacher} onClassList={() => go({ tab: 'people' })} />
  )

  const body =
    view === 'progress' ? (
      family ? (
        stream.childId ? (
          <FamilyProgress studentId={stream.childId} schoolId={schoolId} yearId={stream.yearId} persona={persona} />
        ) : (
          <p className="m-0 text-sm text-text-secondary">{t('classrooms.stream.progress.none')}</p>
        )
      ) : (
        <StaffProgress stream={stream} classLabel={classLabel} onOpenStudent={(studentId) => void navigate({ to: '/students/$studentId', params: { studentId } as never })} />
      )
    ) : (
      <StreamView
        stream={stream}
        classLabel={classLabel}
        family={family}
        childName={stream.childName}
        canPost={canPost && !phone}
        canTake={canTake}
        onNewHomework={() => go({ tab: 'classwork', mode: 'new', type: 'assignment' })}
        onTake={() => go({ tab: 'progress', mode: 'attendance' })}
        onOpenItem={(item) => go({ tab: 'classwork', item })}
        onEarlier={() => setChunks((c) => Math.min(MAX_CHUNKS, c + 1))}
      />
    )

  return (
    <AcademicsPage
      kind="pushed"
      wide
      title={title}
      sub={sub.filter(Boolean).join(' · ')}
      back={back ?? { label: t('classrooms.stream.back'), onPress: () => void navigate({ to: '/classrooms', search: { tab: undefined } as never }) }}
      action={phone ? (post ?? take) : undefined}
      secondary={phone ? (post ? take : undefined) : take}
      menu={menu}
      state={stream.error ? 'error' : stream.loading ? 'loading' : 'ready'}
      onRetry={stream.retry}
      errorTitle={t('classrooms.stream.error')}
      className="gap-0"
    >
      {notices}
      {!online && <div className="mb-4"><OfflineLine>{t('classrooms.stream.offline')}</OfflineLine></div>}
      <SchedulePattern day={stream.day} subjects={stream.subjects} nowMin={stream.nowMin} />
      <SegmentedControl
        aria-label={t('classrooms.stream.views')}
        value={view}
        onChange={setView}
        className="mb-6 self-start"
        tabs={[
          { id: 'stream', label: t('classrooms.stream.viewStream') },
          { id: 'progress', label: t('classrooms.stream.viewProgress') },
        ]}
      />
      {phone ? (
        <div className="flex flex-col gap-6">
          {!family && view === 'stream' && <PhoneStudents stream={stream} onOpen={() => go({ tab: 'people' })} />}
          {family && view === 'stream' && rail}
          {body}
        </div>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)_18rem] items-start gap-7 min-[1280px]:grid-cols-[minmax(0,1fr)_20rem] min-[1280px]:gap-10">
          <div className="min-w-0">{body}</div>
          {rail}
        </div>
      )}
    </AcademicsPage>
  )
}

function PhoneStudents({ stream, onOpen }: { stream: ReturnType<typeof useClassroomStream>; onOpen: () => void }) {
  const { t, formatNumber } = useAcademicsI18n()
  const reg = stream.todayRegister
  return (
    <button type="button" onClick={onOpen} className={cn('flex min-h-14 items-center gap-3 rounded-2xl bg-background-secondary px-4 text-start', focusRing)}>
      <span aria-hidden="true" className="flex -space-x-2">
        {stream.roster.slice(0, 5).map((s) => (
          <Avatar key={s.studentId} size="xs" name={s.studentName} personId={s.studentId} personKind="student" className="ring-2 ring-background-secondary" />
        ))}
      </span>
      <span className="min-w-0 flex-1 text-sm text-text-primary">
        {t('classrooms.stream.rail.students', { count: stream.roster.length, n: formatNumber(stream.roster.length) })}
        {reg && <span className="text-text-secondary"> · {t('classrooms.stream.rail.hereShort', { n: formatNumber(reg.present) })}</span>}
      </span>
    </button>
  )
}

export function ClassroomStreamSkeleton() {
  const bar = 'block animate-pulse rounded-lg bg-background-tertiary'
  return (
    <div aria-busy="true" className="mx-auto flex w-full flex-col gap-5 px-8 pb-12 pt-2" data-stream-loading="">
      <span className={cn(bar, 'h-9 w-56')} />
      <span className={cn(bar, 'h-4 w-80')} />
      <span className={cn(bar, 'h-2 w-full rounded-full')} />
      <span className={cn(bar, 'h-9 w-40')} />
      <div className="grid grid-cols-[minmax(0,1fr)_18rem] gap-7 min-[1280px]:grid-cols-[minmax(0,1fr)_20rem] min-[1280px]:gap-10">
        <div className="flex flex-col gap-4 ps-20">
          <span className={cn(bar, 'h-28 w-full rounded-2xl')} />
          <span className={cn(bar, 'h-40 w-full rounded-2xl')} />
          <span className={cn(bar, 'h-32 w-full rounded-2xl')} />
        </div>
        <div className="grid grid-cols-6 content-start gap-2">
          {Array.from({ length: 36 }, (_, i) => (
            <span key={i} className={cn(bar, 'h-8 w-8 rounded-full')} />
          ))}
        </div>
      </div>
    </div>
  )
}
