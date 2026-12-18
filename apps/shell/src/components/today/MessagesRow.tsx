/**
 * Staff reach their conversations from Today on a phone and an iPad, whose
 * docks keep four places (gap 2). One quiet row with the unread count; it is
 * not drawn while the school's staff messages are off.
 */
import { useTranslation } from '@edforge/i18n'
import { useCachedSwitches } from '../../hooks/useCachedSwitches'
import { MessageSquareText } from 'lucide-react'
import { GroupedList, ListRow } from '@edforge/ui'
import { useMessagesUnread } from '../../hooks/useMessagesUnread'

export function MessagesRow({ phone }: { phone: boolean }) {
  const { t } = useTranslation('nav')
  const on = useCachedSwitches()('acadConversations')
  const unread = useMessagesUnread()
  if (!on) return null
  return (
    <section aria-label={t('phoneTabs.messages')} className={phone ? 'mt-6 flex flex-col px-4' : 'flex flex-col'}>
      <GroupedList>
        <ListRow icon={MessageSquareText} title={t('phoneTabs.messages')} value={unread > 0 ? String(unread) : undefined} href="/messages/conversations" />
      </GroupedList>
    </section>
  )
}
