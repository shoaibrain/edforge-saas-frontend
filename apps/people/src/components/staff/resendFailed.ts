/**
 * A failed invitation resend, in the same words everywhere it can be sent
 * from. A login whose email is a placeholder can never accept an invite: the
 * way out is Change login email, offered right here when the caller knows the
 * login is eligible, otherwise on the Access tab. A login that moved or no
 * longer exists means the list was stale: it reloads (here, or by the
 * caller's mutation when it passes no query client).
 */
import { toast } from 'sonner'
import type { QueryClient } from '@tanstack/react-query'
import { invalidatePeople } from '../../hooks'
import { resendInvitationError, type Translate } from '../../lib/staff-lifecycle'

export function resendFailed(
  err: unknown,
  { t, queryClient, changeEmail, openAccess }: { t: Translate; queryClient?: QueryClient; changeEmail?: () => void; openAccess?: () => void },
): void {
  const kind = resendInvitationError(err)
  if (kind === 'notDeliverable') {
    const action = changeEmail
      ? { label: t('changeEmail.action'), onClick: changeEmail }
      : openAccess
        ? { label: t('resend.openAccess'), onClick: openAccess }
        : undefined
    toast.error(t('resend.notDeliverable'), { description: t(changeEmail || openAccess ? 'resend.notDeliverableFix' : 'resend.notDeliverableNote'), action })
    return
  }
  if (kind === 'gone') {
    toast.info(t('resend.gone'))
    if (queryClient) invalidatePeople(queryClient)
    return
  }
  toast.error(t('staffLook.sendFailed'))
}
