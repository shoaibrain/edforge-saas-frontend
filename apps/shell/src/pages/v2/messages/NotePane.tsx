/** A message from the school. It is one-way: no reply box. */
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from '@tanstack/react-router'
import { ChevronLeft, SquarePen } from 'lucide-react'
import { Button, buttonVariants, cn, useConversationDevice } from '@edforge/ui'
import { useMarkSchoolMessageRead, type SchoolMessage } from '@edforge/api-client/hooks'
import type { RoleContext } from '@edforge/api-client'

/** The server paths this page can open: a conversation or a notice. Others have no screen yet. */
const CONVERSATION = /^\/messages\/(?:conversations\/)?([0-9a-f-]{36})\/?$/i
const NOTICE = /^\/(?:academics\/)?notices\/([0-9a-f-]{36})\/?$/i

export interface NotePaneProps {
  schoolId: string
  note: SchoolMessage
  role: RoleContext
  at: string
  school: string
  onBack: () => void
  /** A parent writes to the office from here; nobody else can. */
  onWriteOffice?: () => void
}

export function NotePane({ schoolId, note, role, at, school, onBack, onWriteOffice }: NotePaneProps) {
  const { t } = useTranslation('messages')
  const phone = useConversationDevice() === 'phone'
  const markRead = useMarkSchoolMessageRead(schoolId, role)
  const mark = markRead.mutate
  useEffect(() => {
    if (!note.readAt) mark({ sendId: note.sendId, deliveredAt: note.deliveredAt })
  }, [note.sendId, note.deliveredAt, note.readAt, mark])

  const conversation = note.link ? CONVERSATION.exec(note.link.trim())?.[1] : undefined
  const notice = note.link ? NOTICE.exec(note.link.trim())?.[1] : undefined
  return (
    <section aria-label={note.title} data-clarity-mask="true" className={cn('flex flex-col', !phone && 'min-h-0 overflow-y-auto rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-5 shadow-raised')}>
      {phone && (
        <Button variant="plain" className="mb-2 self-start" onClick={onBack}>
          <ChevronLeft aria-hidden="true" />
          {t('back')}
        </Button>
      )}
      <h2 className="ef-display m-0 text-lg leading-6.5 font-semibold">{note.title}</h2>
      <p className="m-0 mt-1 text-phone-footnote text-[rgb(var(--text-secondary))]">{t('fromSchool', { school, at })}</p>
      <p className="m-0 mt-3 max-w-[60ch] whitespace-pre-line">{note.body}</p>
      {conversation && (
        <Link to="/messages" search={{ view: undefined, c: conversation, about: undefined }} className={cn(buttonVariants({ variant: 'filled' }), 'mt-4 self-start no-underline')}>
          {t('openConversation')}
        </Link>
      )}
      {notice && (
        <Link to="/messages" search={{ view: 'notice', c: notice, about: undefined }} className={cn(buttonVariants({ variant: 'filled' }), 'mt-4 self-start no-underline')}>
          {t('notice.open')}
        </Link>
      )}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-5">
        <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t(onWriteOffice ? 'oneWayOffice' : 'oneWay')}</p>
        {onWriteOffice && (
          <Button variant="plain" onClick={onWriteOffice}>
            <SquarePen aria-hidden="true" />
            {t('writeOffice')}
          </Button>
        )}
      </div>
    </section>
  )
}
