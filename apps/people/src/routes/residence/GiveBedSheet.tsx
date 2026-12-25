/** Give a bed: the student search for one free bed, those the room suits first. */
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useGiveBed, useStudentList } from '@edforge/api-client/hooks'
import { readApiError } from '@edforge/api-client/errors'
import { useSchoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Sheet } from '@edforge/ui'
import { bedCandidates, type Room } from '../../lib/care-transport/rooms'

interface Props {
  schoolId: string
  residenceId: string
  room: Room
  bed: string
  /** Students who already hold a bed in this residence. */
  taken: ReadonlySet<string>
  onClose: () => void
}

export function GiveBedSheet({ schoolId, residenceId, room, bed, taken, onClose }: Props) {
  const { t } = useTranslation('people')
  const today = useSchoolToday()
  const [search, setSearch] = useState('')
  const [picked, setPicked] = useState<string>()
  const found = useStudentList(schoolId, { search: search.trim() || undefined, include: ['classSection'], limit: 50 })
  const give = useGiveBed(schoolId)
  const list = useMemo(() => bedCandidates(found.rows, room, taken).slice(0, 8), [found.rows, room, taken])

  const save = async () => {
    if (!picked) return
    try {
      const stay = await give.mutateAsync({ residenceId, roomId: room.roomId, bed, studentId: picked, startDate: today })
      toast.success(stay.warnings?.length ? t('rooms.givenOutside') : t('rooms.given'))
      onClose()
    } catch (error) {
      toast.error(readApiError(error).message || t('rooms.giveFailed'))
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={t('rooms.sheetTitle', { room: room.name, bed })}
      footer={
        <button type="button" className="ef-btn filled" onClick={() => void save()} aria-disabled={!picked || give.isPending || undefined}>
          {t('rooms.giveThe')}
        </button>
      }
    >
      <label className="block text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]" htmlFor="give-bed-search">{t('rooms.whoGets')}</label>
      <input
        id="give-bed-search"
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={t('rooms.typeName')}
        className="mt-1 min-h-11 w-full rounded-[var(--radius-md)] bg-[rgb(var(--background-tertiary))] px-3 text-phone-body text-[rgb(var(--text-primary))]"
      />
      <ul role="list" className="m-0 mt-3 flex list-none flex-col gap-1 p-0">
        {list.map(({ student, suits }) => (
          <li key={student.studentId}>
            <button
              type="button"
              aria-pressed={picked === student.studentId}
              data-clarity-mask="true"
              onClick={() => setPicked(student.studentId)}
              className="flex w-full items-center gap-3 rounded-[var(--radius-md)] p-2 text-left aria-pressed:bg-[rgb(var(--tint-soft))]"
            >
              <Avatar decorative name={`${student.firstName} ${student.lastName}`} size="md" />
              <span className="min-w-0">
                <span className="block text-phone-subhead text-[rgb(var(--text-primary))]">{student.firstName} {student.lastName}</span>
                <span className="block text-phone-footnote text-[rgb(var(--text-secondary))]">
                  {[student.currentGradeLevel && t('rooms.grade', { grade: [student.currentGradeLevel, student.classSection].filter(Boolean).join(' ') }), suits ? t('rooms.suitsRoom') : t('rooms.outsideRule')].filter(Boolean).join(' · ')}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
