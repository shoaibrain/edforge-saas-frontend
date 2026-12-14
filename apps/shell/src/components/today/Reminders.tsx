/**
 * "Reminders" on a teacher's Today: what a school leader asked them to do
 * (today, an attendance roll still to take), from `GET /messages/inbox?kind=reminder`.
 * Shown only when there is one; a failed read shows nothing, since Today does not depend on it.
 */
import { useQuery } from '@tanstack/react-query'
import { GroupedList, ListRow, OverviewPanel } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate } from '@edforge/date-utils'
import type { MessageInboxItemDto } from '@aibrains/shared-types'
import { apiGet } from '../../lib/api'
import { useSettings } from '../../lib/shell-context'

export type ReminderItem = Pick<MessageInboxItemDto, 'sendId' | 'subject' | 'body' | 'sentAt' | 'reminder'>

export const remindersKey = (schoolId: string) => ['home', 'my-reminders', schoolId] as const

export async function getMyReminders(schoolId: string, signal?: AbortSignal): Promise<ReminderItem[]> {
  const res = await apiGet<{ items?: ReminderItem[] }>('/messages/inbox', { schoolId, kind: 'reminder' }, signal ? { signal } : undefined)
  return (res.items ?? []).filter((i) => i.reminder)
}

const SHOWN = 5

export function RemindersSection({ schoolId, phone }: { schoolId: string; phone: boolean }) {
  const { t, i18n } = useTranslation('dashboard')
  const { calendarSystem } = useSettings()
  const read = useQuery({
    queryKey: remindersKey(schoolId),
    queryFn: ({ signal }) => getMyReminders(schoolId, signal),
    enabled: !!schoolId,
    staleTime: 60 * 1000,
    retry: false,
  })
  const items = (read.data ?? []).slice(0, SHOWN)
  if (items.length === 0) return null
  const title = t('todayPage.reminders.title')
  const list = (
    <GroupedList>
      {items.map((i) => (
        <ListRow
          key={i.sendId}
          title={i.subject}
          subtitle={t('todayPage.reminders.forDay', { date: formatSchoolDate(i.reminder!.date, 'medium', { calendar: calendarSystem, language: i18n.language }) })}
        />
      ))}
    </GroupedList>
  )
  if (phone) {
    return (
      <section aria-label={title} className="mt-6 flex flex-col">
        <h2 className="mb-1.5 px-8 text-phone-footnote font-semibold uppercase text-[rgb(var(--text-secondary))]">{title}</h2>
        <div className="flex flex-col px-4">{list}</div>
      </section>
    )
  }
  return <OverviewPanel title={title}>{list}</OverviewPanel>
}
