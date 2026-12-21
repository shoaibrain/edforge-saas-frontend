/**
 * What Add student shows once a student is admitted: who they are, what was
 * made (student, this year's enrollment, family link), the documents chosen
 * on the form as they upload, and the next steps a front office usually takes.
 */
import { Link } from '@tanstack/react-router'
import { Check, LayoutGrid, Plus, User, Users } from 'lucide-react'
import { Button, useBreakpoint, useTaskDone } from '@edforge/ui'
import { gradeName } from '../curriculum/labels'
import { UploadList } from '../../common/UploadList'
import type { QueuedUpload } from '../../../hooks/useUploadQueue'

type Translate = (key: string, values?: Record<string, unknown>) => string

export interface AdmittedStudent {
  studentId: string
  name: string
  number: string | null
  grade: string
  familyName: string | null
  siblings: readonly string[]
  primary: string | null
  reportingId: string | null
}

const NEXT = 'flex items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm no-underline'

export function AdmissionWelcome({
  student,
  t,
  documents = [],
  onRetryDocument,
  onAnother,
  onSibling,
}: {
  student: AdmittedStudent
  t: Translate
  documents?: readonly QueuedUpload[]
  onRetryDocument?: (document: QueuedUpload) => void
  onAnother: () => void
  onSibling: () => void
}) {
  const first = student.name.split(' ')[0]
  const title = t('school.students.welcome.title', { name: first })
  const task = t('school.students.add.title')
  // Admitted: the task is over. On a phone the shell draws "‹ Students", you and the task's name, and no dock.
  useTaskDone(task, { label: t('school.students.title'), href: '/academics/students' })
  const phone = useBreakpoint() === 'phone'
  return (
    <div className="min-h-full bg-[rgb(var(--background-primary))] px-6 py-10">
      {!phone && <h1 className="ef-display m-0 mx-auto mb-6 max-w-2xl text-2xl font-semibold text-[rgb(var(--text-primary))]">{task}</h1>}
      <div className="mx-auto flex max-w-2xl flex-col gap-5" role="status" aria-live="polite">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="grid h-16 w-16 place-items-center rounded-full bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]" aria-hidden="true">
            <Check className="h-8 w-8" />
          </span>
          <h2 className="text-2xl font-extrabold text-[rgb(var(--text-primary))]">{title}</h2>
          <p className="text-sm text-[rgb(var(--text-secondary))]">
            {t('school.students.welcome.body', { name: student.name, grade: gradeName(student.grade, t) })}
            {student.number && ` · ${student.number}`}
          </p>
        </div>

        <ul className="flex flex-col gap-2 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-4 text-sm" aria-label={t('school.students.welcome.made')}>
          <li className="flex items-center gap-2.5"><Check className="h-4 w-4 text-[rgb(var(--tint-ink))]" aria-hidden="true" />{t('school.students.welcome.enrolled', { grade: gradeName(student.grade, t) })}</li>
          {student.familyName && (
            <li className="flex items-center gap-2.5"><Check className="h-4 w-4 text-[rgb(var(--tint-ink))]" aria-hidden="true" />{t('school.students.welcome.family', { family: student.familyName, siblings: student.siblings.join(', ') })}</li>
          )}
          {student.primary && (
            <li className="flex items-center gap-2.5"><Check className="h-4 w-4 text-[rgb(var(--tint-ink))]" aria-hidden="true" />{t('school.students.welcome.primary', { name: student.primary })}</li>
          )}
          {!student.reportingId && (
            <li className="flex items-center gap-2.5 text-[rgb(var(--text-secondary))]"><span className="grid h-4 w-4 place-items-center rounded-full bg-[rgb(var(--tint-soft))] text-2xs font-bold text-[rgb(var(--tint-ink))]" aria-hidden="true">i</span>{t('school.students.welcome.noReporting')}</li>
          )}
        </ul>

        {documents.length > 0 && (
          <section aria-labelledby="welcome-docs-h" aria-live="off" className="flex flex-col gap-2 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-4">
            <h2 id="welcome-docs-h" className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t('school.students.welcome.documents')}</h2>
            <UploadList items={documents} label={t('school.students.welcome.documents')} t={t} onRetry={onRetryDocument} />
            {documents.some((d) => d.status === 'failed' || d.status === 'rejected') && (
              <p className="text-xs text-[rgb(var(--text-secondary))]">{t('school.students.welcome.documentsLater')}</p>
            )}
          </section>
        )}

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Link to="/classrooms" search={{ grade: student.grade } as never} className={`${NEXT} bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]`}>
            <LayoutGrid className="h-5 w-5" aria-hidden="true" />
            <span className="flex flex-col"><b>{t('school.students.putInClassroom')}</b><small className="opacity-80">{t('school.students.welcome.classroomSub', { grade: gradeName(student.grade, t) })}</small></span>
          </Link>
          <Link to="/students/$studentId" params={{ studentId: student.studentId }} search={{ tab: undefined }} className={`${NEXT} bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]`}>
            <User className="h-5 w-5" aria-hidden="true" />
            <span className="flex flex-col"><b>{t('school.students.welcome.profile')}</b><small className="opacity-80">{t('school.students.welcome.profileSub')}</small></span>
          </Link>
          <button type="button" onClick={onSibling} className={`${NEXT} bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]`}>
            <Users className="h-5 w-5" aria-hidden="true" />
            <span className="flex flex-col"><b>{t('school.students.welcome.sibling')}</b><small className="opacity-80">{t('school.students.welcome.siblingSub')}</small></span>
          </button>
          <Button variant="outline" onClick={onAnother} className="h-auto justify-start gap-3 rounded-2xl px-4 py-3">
            <Plus className="h-5 w-5" aria-hidden="true" />
            {t('school.students.welcome.another')}
          </Button>
        </div>
      </div>
    </div>
  )
}
