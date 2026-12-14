/**
 * The admit sheet on a phone (#717 plan §4 B2, S5): a waiting student, their
 * grade, a classroom of that grade with how many are in it, and what
 * admitting does. "Admit" writes the year's enrollment the way the desktop
 * finish-admission path does, then adds the student to the classroom picked.
 * The classroom list (year's classrooms and the courses that give their
 * grades) is read only while the sheet is open.
 */
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import type { StudentResponseDto } from '@aibrains/shared-types'
import { Avatar, Button, GroupedList, ListRow, PickerSheet, Sheet } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { useSchoolDate } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { useCreateEnrollment } from '../../../../hooks/useStudents'
import { useAllSchoolSections, useEnrollStudent } from '../../../../hooks/useSections'
import { useAllSchoolCourses } from '../../../../hooks/useCourses'
import { enrollmentKeys } from '../../../../hooks/useEnrollments'
import { parseApiError, type CreateEnrollmentDto } from '../../../../services/academics.service'
import { enrollmentPayload } from '../../../../lib/school/admission'
import { fullName } from '../../../../lib/school/students'
import { GRADE_LEVEL_DESCRIPTORS } from '../../../../schemas/edfi-descriptors'
import { gradeName } from '../../curriculum/labels'

interface Props {
  student: StudentResponseDto | null
  schoolId: string
  yearId: string
  onClose: () => void
}

export function AdmitSheet({ student, schoolId, yearId, onClose }: Props) {
  const { t, formatNumber } = useAcademicsI18n()
  const { today, format } = useSchoolDate()
  const open = !!student
  const grade = student?.currentGradeLevel ?? ''
  const sections = useAllSchoolSections(schoolId, open ? yearId : undefined)
  const courses = useAllSchoolCourses(schoolId, {}, open)
  const queryClient = useQueryClient()
  const createEnrollment = useCreateEnrollment()
  const enroll = useEnrollStudent()
  const [picked, setPicked] = useState<string | null>(null)
  const [choosing, setChoosing] = useState(false)
  const [busy, setBusy] = useState(false)
  const k = (key: string, o?: Record<string, unknown>) => t(`studentsModule.phone.admit.${key}`, o)

  const rooms = useMemo(() => {
    const gradesOf = new Map(courses.courses.map((c) => [c.courseId, c.gradeLevels ?? []]))
    return sections.sections
      .filter((s) => s.status !== 'closed' && !!s.courseId && (gradesOf.get(s.courseId) ?? []).includes(grade))
      .map((s) => ({ id: s.sectionId, name: s.sectionName || `${s.courseName || s.courseCode || ''} ${s.sectionNumber}`.trim(), count: s.currentEnrollment }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [sections.sections, courses.courses, grade])
  const room = rooms.find((r) => r.id === picked) ?? (rooms.length === 1 ? rooms[0] : undefined)
  const name = student ? fullName(student) : ''
  const first = student?.firstName ?? name

  const close = () => {
    if (busy) return
    setPicked(null)
    onClose()
  }

  const admit = async () => {
    if (!student || busy || !grade) return
    setBusy(true)
    try {
      const body = enrollmentPayload({ gradeLevel: grade, joinedAs: 'new', startDate: today, previousSchool: '', lastGradePassed: '' }, student.studentId, schoolId, yearId, GRADE_LEVEL_DESCRIPTORS[grade])
      try {
        await createEnrollment.mutateAsync(body as unknown as CreateEnrollmentDto)
      } catch {
        return
      }
      void queryClient.invalidateQueries({ queryKey: enrollmentKeys.all })
      if (room) {
        try {
          await enroll.mutateAsync({ sectionId: room.id, schoolId, studentId: student.studentId })
        } catch (err) {
          toast.error(k('roomFailed', { name: first, classroom: room.name, reason: parseApiError(err).message }))
          setPicked(null)
          onClose()
          return
        }
      }
      toast.success(room ? k('admittedTo', { name: first, classroom: room.name }) : k('admitted', { name: first }))
      setPicked(null)
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Sheet
        open={open && !choosing}
        onClose={close}
        height="auto"
        ariaLabel={k('title', { name })}
        closeDisabled={busy}
        footer={
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" size="lg" onClick={close} disabled={busy}>
              {k('notNow')}
            </Button>
            <Button size="lg" onClick={() => void admit()} isLoading={busy} disabled={!grade || !yearId}>
              {room ? k('admitTo', { classroom: room.name }) : k('admit')}
            </Button>
          </div>
        }
      >
        {student && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <Avatar decorative name={name} src={personPicture('student', student.studentId)} size="lg" className="ring-0" />
              <span className="flex min-w-0 flex-col">
                <b className="text-xl font-bold text-[rgb(var(--text-primary))]">{name}</b>
                {student.createdAt && <span className="text-base text-[rgb(var(--text-secondary))]">{k('applied', { date: format(student.createdAt, 'monthDay') })}</span>}
              </span>
            </div>
            <GroupedList aria-label={k('where')}>
              <ListRow title={k('grade')} value={grade ? gradeName(grade, t) : k('noGrade')} />
              <ListRow
                title={k('classroom')}
                value={sections.isLoading || courses.isLoading ? k('loading') : room ? k('room', { name: room.name, count: room.count, value: formatNumber(room.count) }) : rooms.length ? k('choose') : k('noRoom')}
                {...(rooms.length > 1 ? { onPress: () => setChoosing(true) } : {})}
              />
            </GroupedList>
            <p className="m-0 text-base text-[rgb(var(--text-secondary))]">
              {room ? k('consequence', { name: first, classroom: room.name }) : k('consequenceNoRoom', { name: first, grade: grade ? gradeName(grade, t) : '' })}
            </p>
          </div>
        )}
      </Sheet>
      <PickerSheet
        open={choosing}
        onClose={() => setChoosing(false)}
        title={k('classroom')}
        options={rooms.map((r) => ({ value: r.id, label: r.name, description: k('students', { count: r.count, value: formatNumber(r.count) }) }))}
        value={room?.id ?? null}
        onSelect={(v) => {
          setPicked(v)
          setChoosing(false)
        }}
      />
    </>
  )
}
