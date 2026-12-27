/** Remind, on a record that owes: one reminder to the family, and what came of it said plainly. */
import { toast } from 'sonner'
import { useFinanceSwitches, useSendFeeReminders } from '@edforge/finance-services'

interface Remind {
  studentId: string
  schoolId: string
  enabled: boolean
  k: (key: string, o?: Record<string, unknown>) => string
  day: (date: string) => string
}

export function useRemindFamily({ studentId, schoolId, enabled, k, day }: Remind) {
  const switches = useFinanceSwitches(enabled ? schoolId : '', { canRead: enabled })
  const send = useSendFeeReminders(schoolId)
  const remind = () => {
    if (send.isPending) return
    send.mutate([studentId], {
      onSuccess: ({ results }) => {
        const r = results[0]
        if (r?.status === 'sent') toast.success(k('remindSent'))
        else if (r?.status === 'already_sent') toast.info(k('remindAlready'))
        else if (r?.status === 'waiting') toast.info(k('remindWaiting'))
        else if (r?.status === 'too_soon') toast.info(k('remindTooSoon', { date: day(r.nextAllowedOn) }))
        else if (r?.status === 'nothing_owed') toast.info(k('nothingOwing'))
        else toast.error(k(r?.status === 'not_delivered' && r.reason === 'messaging_off' ? 'remindOff' : 'remindNotSent'))
      },
      onError: () => toast.error(k('remindFailed')),
    })
  }
  return enabled && switches.data?.finRemindSend ? remind : undefined
}
