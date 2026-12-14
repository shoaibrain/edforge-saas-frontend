import { useMutation } from '@tanstack/react-query'
import { isCode } from '@edforge/api-client/errors'
import { apiPost } from '../lib/api'

const MAX_PER_SEND = 25

export interface ReminderOutcome {
  sent: number
  limited: number
  failed: number
  forbidden: boolean
}

interface ReminderText {
  subject: string
  body: string
}

/** `POST /messages/staff` with `reminder`: a nudge to the teachers of classes whose attendance is not marked. */
export function useAttendanceReminders(schoolId: string) {
  return useMutation({
    mutationFn: async ({ sectionIds, date, text }: { sectionIds: readonly string[]; date: string; text: ReminderText }): Promise<ReminderOutcome> => {
      const out: ReminderOutcome = { sent: 0, limited: 0, failed: 0, forbidden: false }
      for (let i = 0; i < sectionIds.length; i += MAX_PER_SEND) {
        const chunk = sectionIds.slice(i, i + MAX_PER_SEND)
        try {
          await apiPost('/messages/staff', { schoolId, sectionIds: chunk, subject: text.subject, body: text.body, reminder: { reason: 'attendance_not_marked', date } })
          out.sent += chunk.length
        } catch (err) {
          if (isCode(err, 'REMINDER_RATE_LIMITED')) out.limited += chunk.length
          else if (isCode(err, 'REMINDER_LEADER_ONLY')) out.forbidden = true
          else out.failed += chunk.length
        }
      }
      return out
    },
  })
}
