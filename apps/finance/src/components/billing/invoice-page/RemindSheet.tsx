/** One reminder to the family of what this student owes, confirmed first, with what came of it said plainly. */
import { toast } from 'sonner'
import { ConfirmSheet } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useSendFeeReminders } from '@edforge/finance-services'

interface RemindSheetProps {
  schoolId: string
  studentId: string
  student: string
  online: boolean
  onClose: () => void
}

export function RemindSheet({ schoolId, studentId, student, online, onClose }: RemindSheetProps) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`invoicePage.reminder.${key}`, o)
  const send = useSendFeeReminders(schoolId)
  const confirm = () =>
    send.mutate([studentId], {
      onSuccess: ({ results }) => {
        const r = results[0]
        if (r?.status === 'sent') toast.success(k('sent'))
        else if (r?.status === 'already_sent') toast.info(k('already'))
        else if (r?.status === 'waiting') toast.info(k('waiting'))
        else if (r?.status === 'too_soon') toast.info(k('tooSoon', { date: new Intl.DateTimeFormat(i18n.language?.startsWith('ne') ? 'ne-NP' : 'en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${r.nextAllowedOn.slice(0, 10)}T00:00:00Z`)) }))
        else if (r?.status === 'nothing_owed') toast.info(k('nothingOwed'))
        else toast.error(k(r?.status === 'not_delivered' && r.reason === 'messaging_off' ? 'off' : 'notSent'))
        onClose()
      },
    })
  return (
    <ConfirmSheet
      open
      presentation="auto"
      title={k('title')}
      body={k('body', { student })}
      confirmLabel={k('send')}
      busy={send.isPending}
      // A send tapped offline would wait and go by itself on reconnect.
      confirmDisabled={!online}
      progress={online ? undefined : k('needsConnection')}
      error={send.isError ? k('failed') : undefined}
      onCancel={onClose}
      onConfirm={confirm}
    />
  )
}
