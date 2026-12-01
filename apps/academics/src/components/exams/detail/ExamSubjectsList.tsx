/**
 * Subjects (plan §5.3.4): the exam's papers with their marks scheme. Papers
 * are edited in one place, the exam's edit page; they lock once the exam
 * starts so every paper is marked against the same scheme.
 */
import { Plus } from 'lucide-react'
import type { CourseResponseDto, ExamCourseResponseDto, ExamResponseDto } from '@aibrains/shared-types'
import { BandAction, InlineAlert, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@edforge/ui'
import { gradeListLabel } from '../../../lib/exams/grades'
import type { ExamsContext } from '../../../hooks/useExamsContext'
import { useAcademicsI18n } from '../../../lib/i18n'

export interface ExamSubjectsListProps {
  ctx: ExamsContext
  exam: ExamResponseDto
  papers: readonly ExamCourseResponseDto[]
  courses: readonly CourseResponseDto[]
  canEdit: boolean
  canEverEdit: boolean
  onEdit: () => void
}

const TH = 'px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'

export function ExamSubjectsList({ ctx, exam, papers, courses, canEdit, canEverEdit, onEdit }: ExamSubjectsListProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.subjects.${key}`, o)
  const total = papers.reduce((n, p) => n + p.maxMarks, 0)
  const lock = !canEverEdit ? k('lockRole') : exam.status !== 'draft' && exam.status !== 'scheduled' ? k('lockStarted') : null
  return (
    <div className="flex flex-col gap-4">
      {lock && <InlineAlert variant="info">{lock}</InlineAlert>}
      <div className="flex flex-wrap items-center gap-3 text-sm text-[rgb(var(--text-secondary))]">
        <span>
          <b className="font-semibold text-[rgb(var(--text-primary))]">{k('count', { count: papers.length })}</b> · {k('line', { marks: formatNumber(total), grades: gradeListLabel(exam.gradeLevels ?? [], ctx.gradeOrder, ctx.gradeLabel) })}
        </span>
        <span className="flex-1" />
        {canEdit && (
          <BandAction tone="primary" icon={<Plus className="h-4 w-4" />} onClick={onEdit}>
            {k('add')}
          </BandAction>
        )}
      </div>
      {papers.length === 0 ? (
        <p className="rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-6 py-10 text-center text-sm text-[rgb(var(--text-secondary))]">{k('empty')}</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
          <Table className="w-full text-sm">
            <TableHeader className="bg-[rgb(var(--background-primary))]">
              <TableRow>
                <TableHead scope="col" className={TH}>{k('subject')}</TableHead>
                <TableHead scope="col" className={TH}>{k('scheme')}</TableHead>
                <TableHead scope="col" className={`${TH} text-right`}>{k('full')}</TableHead>
                <TableHead scope="col" className={TH}>{k('passRule')}</TableHead>
                <TableHead scope="col" className={`${TH} text-right`}>{k('credits')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {papers.map((p) => {
                const course = courses.find((c) => c.courseId === p.courseId)
                return (
                  <TableRow key={p.examCourseId} className="border-t border-[rgb(var(--border-secondary))]">
                    <TableCell className="px-3 py-3">
                      <span className="block font-semibold text-[rgb(var(--text-primary))]">{p.courseName ?? course?.courseName}</span>
                      <span className="block font-mono text-xs text-[rgb(var(--text-tertiary))]">{p.courseCode ?? course?.courseCode}</span>
                    </TableCell>
                    <TableCell className="px-3 py-3">
                      <span className="flex flex-wrap gap-1.5">
                        {(p.components?.length ? p.components : [{ code: 'ALL', label: k('single'), fullMarks: p.maxMarks, passMarks: p.passingMarks }]).map((c) => (
                          <span key={c.code} className="rounded-md bg-[rgb(var(--background-tertiary))] px-2 py-0.5 text-xs text-[rgb(var(--text-secondary))]">
                            {k('part', { part: c.label ?? c.code, full: c.fullMarks, pass: c.passMarks })}
                          </span>
                        ))}
                      </span>
                    </TableCell>
                    <TableCell className="px-3 py-3 text-right font-semibold tabular-nums">{formatNumber(p.maxMarks)}</TableCell>
                    <TableCell className="px-3 py-3">{p.components?.length ? k('passEach') : k('passN', { pass: p.passingMarks })}</TableCell>
                    <TableCell className="px-3 py-3 text-right">
                      {p.creditHours ?? '—'}
                      {p.creditHours !== undefined && p.creditHours === course?.credits && <span className="block text-xs text-[rgb(var(--text-tertiary))]">{k('fromCourse')}</span>}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
