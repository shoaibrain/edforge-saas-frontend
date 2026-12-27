/**
 * Record leave for a student: what a family asked for in person or by phone.
 * It goes to the school's queue like the family's own request, so nothing here
 * approves it or marks attendance. A class teacher records for their homeroom.
 */
import { useId, useState } from 'react'
import { CalendarDays, CircleAlert, X } from 'lucide-react'
import { toast } from 'sonner'
import { STUDENT_LEAVE_CATEGORIES, type StudentLeaveCategory, type StudentListItemDto } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { formatGradeLabel } from '@edforge/types'
import { localDigits, useSchoolDate, weekdayName } from '@edforge/date-utils'
import { useAskStudentLeave, useDecideStudentLeave, useStudentLeave, useStudentList } from '@edforge/api-client/hooks'
import { rowPhotoPath, useApiImage } from '@edforge/api-client/photos'
import { navigateApp } from '@edforge/config/school-context-channel'
import { Avatar, Drawer, useOnlineStatus } from '@edforge/ui'
import { Input, Textarea } from '@edforge/ui/forms'
import { useSchoolClosures, useSchoolDays } from '../../hooks/usePeopleData'
import { RECORD_MAX_DAYS, addDays, overlappingLeave, schoolDaysIn, weekdayOf } from '../../lib/people'
import { SchoolDateField } from '../people-ui/SchoolDateField'
import { useLeaveWords } from './leave-words'

export interface Homeroom {
  sectionId: string
  sectionName: string
  gradeLevel?: string
  sectionLetter?: string
}

type Hit = StudentListItemDto & { photoUrl?: string | null }

type Picked = 'today' | 'tomorrow' | 'dates'

const inHomeroom = (s: StudentListItemDto, rooms: readonly Homeroom[]) =>
  rooms.some((r) => r.gradeLevel === s.currentGradeLevel && r.sectionLetter === s.classSection)

function useClassLabel() {
  const { i18n } = useTranslation('people')
  return (s: StudentListItemDto) =>
    localDigits([s.currentGradeLevel && formatGradeLabel(s.currentGradeLevel), s.classSection].filter(Boolean).join(' '), i18n.language)
}

function Face({ student }: { student: Hit }) {
  const photo = useApiImage(student.photoUrl ? rowPhotoPath(student.photoUrl) : null)
  return <Avatar size="sm" decorative name={`${student.firstName} ${student.lastName}`} photoUrl={photo} />
}

function Who({ schoolId, rooms, student, onPick }: {
  schoolId: string
  /** A class teacher's homerooms; undefined for a leader, who finds anyone. */
  rooms?: readonly Homeroom[]
  student: StudentListItemDto | null
  onPick: (s: StudentListItemDto | null) => void
}) {
  const { t } = useTranslation('people')
  const label = useClassLabel()
  const [typed, setTyped] = useState('')
  const id = useId()
  const search = typed.trim()
  const one = rooms?.length === 1 ? rooms[0] : undefined
  const read = useStudentList(
    schoolId,
    { search, sectionId: one?.sectionId, include: ['classSection'], limit: 20 },
    { canRead: !student && search.length >= 2 },
  )
  const hits = search.length >= 2 ? (rooms && !one ? read.rows.filter((s) => inHomeroom(s, rooms)) : read.rows).slice(0, 8) : []

  return (
    <div>
      <label htmlFor={id} className="ef-fld-label mb-1.5">{t('leaveBoard.studentRecord.who')}</label>
      {student ? (
        <div className="flex min-h-11 items-center gap-2 rounded-md border border-[rgb(var(--border-primary))] px-3">
          <Face student={student} />
          <span id={id} className="min-w-0 truncate text-base" data-clarity-mask="true">
            {student.firstName} {student.lastName} <span className="text-[rgb(var(--text-tertiary))]">· {label(student)}</span>
          </span>
          <button type="button" className="ef-sheet-close ml-auto h-6 w-6 after:-inset-2.5" aria-label={t('leaveBoard.studentRecord.another')} onClick={() => onPick(null)}>
            <X aria-hidden="true" />
          </button>
        </div>
      ) : (
        <Input id={id} autoFocus autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
      )}
      {!student && hits.length > 0 && (
        <ul aria-label={t('leaveBoard.studentRecord.matching')} className="m-0 mt-2 list-none p-0">
          {hits.map((s) => (
            <li key={s.studentId}>
              <button type="button" className="flex min-h-14 w-full items-center gap-3 rounded-md px-3 text-left hover:bg-[rgb(var(--background-tertiary))]" data-clarity-mask="true" onClick={() => { setTyped(''); onPick(s) }}>
                <Face student={s} />
                <span className="min-w-0">
                  <span className="block truncate text-phone-subhead">{s.firstName} {s.lastName}</span>
                  <span className="block text-phone-footnote text-[rgb(var(--text-secondary))]">{label(s)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!student && rooms && rooms.length > 0 && (
        <p className="ef-fhelp">{t('leaveBoard.studentRecord.homeroomOnly', { class: rooms.map((r) => r.sectionName).join(', ') })}</p>
      )}
    </div>
  )
}

export function RecordStudentLeave({ schoolId, rooms, onClose }: {
  schoolId: string
  rooms?: readonly Homeroom[]
  onClose: () => void
}) {
  const { t, i18n } = useTranslation('people')
  const language = i18n.language
  const online = useOnlineStatus()
  const { today, format } = useSchoolDate()
  const { n, dates } = useLeaveWords()
  const schoolDays = useSchoolDays(schoolId)
  const [student, setStudent] = useState<StudentListItemDto | null>(null)
  const [category, setCategory] = useState<StudentLeaveCategory>('sick')
  const [picked, setPicked] = useState<Picked>('today')
  const [range, setRange] = useState({ from: today, to: today })
  const [reason, setReason] = useState('')
  const [failed, setFailed] = useState(false)
  const reasonId = useId()

  const from = picked === 'today' ? today : picked === 'tomorrow' ? addDays(today, 1) : range.from
  const to = picked === 'dates' ? range.to : from
  const ordered = !!from && !!to && from <= to
  const closed = useSchoolClosures(schoolId, from, to, ordered)
  const days = ordered && closed.data ? schoolDaysIn(from, to, schoolDays, new Map(closed.data.map((c) => [c.day, c.name]))).length : undefined
  const theirs = useStudentLeave(schoolId, student?.studentId)
  const clash = ordered ? overlappingLeave(theirs.data?.items ?? [], from, to) : undefined
  const tooLong = ordered && addDays(from, RECORD_MAX_DAYS - 1) < to
  const ask = useAskStudentLeave(schoolId, student?.studentId)
  const decide = useDecideStudentLeave(schoolId)

  const ready = !!student && ordered && !tooLong && !clash && !!reason.trim()
  const save = async () => {
    if (!ready) return
    setFailed(false)
    try {
      const made = await ask.mutateAsync({ fromDate: from, toDate: to, category, reason: reason.trim() })
      toast.success(t('leaveBoard.studentRecord.done', { name: student.firstName }), {
        action: {
          label: t('leaveBoard.studentRecord.undo'),
          onClick: () => void decide.mutateAsync({ studentId: made.studentId, leaveId: made.leaveId, action: 'cancel', version: made.version })
            .catch(() => toast.error(t('leaveBoard.studentRecord.undoFailed'))),
        },
      })
      onClose()
    } catch {
      setFailed(true)
      theirs.refetch()
    }
  }

  const note = !student
    ? t('leaveBoard.studentRecord.pickWho')
    : clash
      ? t('leaveBoard.studentRecord.pickOtherDays')
      : t(rooms ? 'leaveBoard.studentRecord.joinsYours' : 'leaveBoard.studentRecord.joins')
  const day = picked !== 'dates' ? `${weekdayName(weekdayOf(from), language)}, ${format(from, 'monthDay')}` : ordered ? dates(from, to) : ''
  const counted = days === undefined ? '' : t('leaveBoard.student.days', { count: days, n: n(days) })

  return (
    <Drawer
      open
      onClose={onClose}
      presentation="auto"
      sheetHeight="auto"
      title={t('leaveBoard.student.recordFor')}
      closeLabel={t('staffLook.close')}
      closeDisabled={ask.isPending}
      footer={
        <div className="flex w-full flex-col gap-3">
          {failed ? (
            <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">
              <b>{t('leaveBoard.studentRecord.failed')}</b> {t('leaveBoard.studentRecord.kept')}
            </p>
          ) : (
            <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{online ? note : t('leaveBoard.record.offline')}</p>
          )}
          <button type="button" className="ef-btn filled touch w-full" aria-disabled={!ready || !online || ask.isPending || undefined} onClick={() => void (online && !ask.isPending && save())}>
            {failed ? t('leaveBoard.studentRecord.tryAgain') : ready && days ? t('leaveBoard.studentRecord.record', { count: days, n: n(days) }) : t('leaveBoard.record.open')}
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <Who schoolId={schoolId} rooms={rooms} student={student} onPick={setStudent} />
        {student && (
          <>
            <div>
              <span id={`${reasonId}-kind`} className="ef-fld-label mb-1.5">{t('leaveBoard.studentRecord.kind')}</span>
              <div role="radiogroup" aria-labelledby={`${reasonId}-kind`} className="flex flex-wrap gap-2">
                {STUDENT_LEAVE_CATEGORIES.map((c) => (
                  <button key={c} type="button" role="radio" aria-checked={category === c} className="ef-chip" onClick={() => setCategory(c)}>
                    {t(`leaveBoard.student.category.${c}`)}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span id={`${reasonId}-days`} className="ef-fld-label mb-1.5">{t('leaveBoard.studentRecord.whichDays')}</span>
              <div role="radiogroup" aria-labelledby={`${reasonId}-days`} className="flex flex-wrap gap-2">
                {(['today', 'tomorrow', 'dates'] as const).map((p) => (
                  <button key={p} type="button" role="radio" aria-checked={picked === p} className="ef-chip" onClick={() => setPicked(p)}>
                    {p === 'dates' && <CalendarDays aria-hidden="true" />}
                    {t(`leaveBoard.studentRecord.${p}`)}
                  </button>
                ))}
              </div>
              {picked === 'dates' && (
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <SchoolDateField label={t('leaveBoard.record.from')} id="student-leave-from" required value={range.from} onChange={(d) => setRange((r) => ({ from: d, to: r.to < d ? d : r.to }))} />
                  <SchoolDateField label={t('leaveBoard.record.to')} id="student-leave-to" required value={range.to} onChange={(d) => setRange((r) => ({ ...r, to: d }))} />
                </div>
              )}
              {clash ? (
                <p role="alert" className="ef-ferr">
                  <CircleAlert aria-hidden="true" />
                  <span>
                    {t('leaveBoard.studentRecord.overlap', { name: student.firstName, dates: dates(clash.fromDate, clash.toDate) })}{' '}
                    <button type="button" className="underline" onClick={() => navigateApp(`/academics/students/${student.studentId}`)}>{t('leaveBoard.studentRecord.openIt')}</button>
                  </span>
                </p>
              ) : !ordered ? (
                <p role="alert" className="ef-ferr"><CircleAlert aria-hidden="true" />{t('leaveBoard.record.order')}</p>
              ) : tooLong ? (
                <p role="alert" className="ef-ferr"><CircleAlert aria-hidden="true" />{t('leaveBoard.studentRecord.tooLong', { n: n(RECORD_MAX_DAYS) })}</p>
              ) : (
                <p className="ef-fhelp">{[day, counted].filter(Boolean).join(' · ')}</p>
              )}
            </div>
            <div>
              <label htmlFor={reasonId} className="ef-fld-label mb-1.5">{t('leaveBoard.studentRecord.said')}</label>
              <Textarea id={reasonId} rows={3} maxLength={500} value={reason} data-clarity-mask="true" onChange={(e) => setReason(e.target.value)} />
              <p className="ef-fhelp">{t('leaveBoard.studentRecord.whoSees')}</p>
            </div>
          </>
        )}
      </div>
    </Drawer>
  )
}
