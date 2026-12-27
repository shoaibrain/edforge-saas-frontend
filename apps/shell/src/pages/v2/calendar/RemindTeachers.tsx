/** "Remind the teachers": their registers weren't taken (edforge #2420). Said once it is sent; a school without reminders draws no button. */
import { useRemindAttendance } from '@edforge/api-client/hooks'
import { useHigToast } from '@edforge/ui'
import { useShell } from '../../../lib/shell-context'
import { WORDS } from './words'

export function RemindTeachers({ date, sectionIds }: { date: string; sectionIds: string[] }) {
  const { activeSchoolId } = useShell()
  const remind = useRemindAttendance(activeSchoolId ?? '')
  const toast = useHigToast()
  const sent = remind.data?.results.some((each) => each.status === 'queued' || each.status === 'duplicate') ?? false
  const failed = () => toast({ message: WORDS.notReminded })
  return (
    <button
      type="button"
      className="ef-btn"
      disabled={sent || remind.isPending}
      onClick={() =>
        remind.mutate(
          { date, sectionIds },
          {
            onSuccess: ({ results }) => {
              if (!results.some((each) => each.status === 'queued' || each.status === 'duplicate')) failed()
            },
            onError: failed,
          },
        )
      }
    >
      {sent ? WORDS.reminded : WORDS.remind(sectionIds.length)}
    </button>
  )
}
