/** A message from the school. It is one-way: no reply box. */
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from '@tanstack/react-router'
import { ArrowRight, ChevronLeft, SquarePen } from 'lucide-react'
import { Button, buttonVariants, cn, useConversationDevice } from '@edforge/ui'
import { useMarkSchoolMessageRead, type SchoolMessage } from '@edforge/api-client/hooks'
import type { RoleContext } from '@edforge/api-client'
import { NIGHT_PAGE } from './staff-inbox'

/** The server paths this page can open: a conversation or a notice. Others have no screen yet. */
const CONVERSATION = /^\/messages\/(?:conversations\/)?([0-9a-f-]{36})\/?$/i
const FORM = /^\/(?:academics\/)?forms\/([0-9a-f-]{36})\/?$/i
const NOTICE = /^\/(?:academics\/)?notices\/([0-9a-f-]{36})\/?$/i

/** A note's job and today's page for it, until the job's new page lands. A job with no page draws no button. */
function jobOf(note: SchoolMessage, role: RoleContext): { words: string; to: string } | undefined {
  if (note.category === 'attendance' && role === 'Parent') return { words: 'noteJob.attendance', to: '/parent-portal/attendance' }
  if (note.category === 'billing' && role === 'Parent') return { words: 'noteJob.fees', to: '/parent-portal/fees' }
  return undefined
}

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
  const form = note.link ? FORM.exec(note.link.trim())?.[1] : undefined
  const night = note.link?.startsWith(NIGHT_PAGE) ? note.link : undefined
  const job = !conversation && !notice && !form && !night ? jobOf(note, role) : undefined
  return (
    <section aria-label={note.title} data-clarity-mask="true" className={cn('flex flex-col', !phone && 'min-h-0 overflow-y-auto rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-5 shadow-raised')}>
      {phone && (
        <Button variant="plain" className="mb-2 self-start" onClick={onBack}>
          <ChevronLeft aria-hidden="true" />
          {t('back')}
        </Button>
      )}
      <h3 className="ef-display m-0 text-[1.375rem] leading-[1.25] font-[650]">{note.title}</h3>
      <p className="m-0 mt-1 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{t('fromSchool', { school, at })}</p>
      <p className="m-0 mt-4 max-w-[56ch] text-base leading-6 whitespace-pre-line text-[rgb(var(--text-primary))]">{note.body}</p>
      {conversation && (
        <Link to="/messages" search={{ view: undefined, c: conversation, about: undefined }} className={cn(buttonVariants({ variant: 'filled' }), 'mt-5 self-start no-underline [&_svg]:!size-5')}>
          {t('openConversation')}
        </Link>
      )}
      {notice && (
        <Link to="/messages" search={{ view: 'notice', c: notice, about: undefined }} className={cn(buttonVariants({ variant: 'filled' }), 'mt-5 self-start no-underline [&_svg]:!size-5')}>
          {t('notice.open')}
        </Link>
      )}
      {form && role === 'Parent' && (
        <Link to="/messages" search={{ view: 'form', c: form, about: note.studentId }} className={cn(buttonVariants({ variant: 'filled' }), 'mt-5 self-start no-underline')}>
          {t('form.answer')}
        </Link>
      )}
      {night && (
        <a href={night} className={cn(buttonVariants({ variant: 'filled' }), 'mt-5 self-start no-underline [&_svg]:!size-5')}>
          <ArrowRight aria-hidden="true" />
          {t('openNight')}
        </a>
      )}
      {job && (
        <Link to={job.to} className={cn(buttonVariants({ variant: 'filled' }), 'mt-5 self-start no-underline [&_svg]:!size-5')}>
          <ArrowRight aria-hidden="true" />
          {t(job.words, { name: note.studentFirstName ?? t('noteJob.child') })}
        </Link>
      )}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-5">
        <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t(onWriteOffice ? 'oneWayOffice' : 'oneWay')}</p>
        {onWriteOffice && (
          <Button variant="plain" className="[&_svg]:!size-5" onClick={onWriteOffice}>
            <SquarePen aria-hidden="true" />
            {t('writeOffice')}
          </Button>
        )}
      </div>
    </section>
  )
}
