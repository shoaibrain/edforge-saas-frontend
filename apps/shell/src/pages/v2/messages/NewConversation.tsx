/**
 * Start a conversation: pick people by face. One makes a direct conversation;
 * two or more colleagues make a group, which needs a name. The first message
 * goes with the start, so a conversation is never empty.
 */
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Search, Send, X } from 'lucide-react'
import { Avatar, Button, Drawer, Field, Input, Textarea, cn, useConversationDevice, useOnlineStatus } from '@edforge/ui'
import { useStartConversation, type Recipient } from '@edforge/api-client/hooks'
import { partyKey } from './conversation-model'
import { forget, readUnsent, unsentKey, useUnsent } from './unsent'

export interface NewConversationProps {
  schoolId: string
  me: string
  /** Who can be picked: the recipients of the segment it was opened from. */
  people: readonly Recipient[]
  school: string
  /** Picked already: the face pressed to open this. */
  initial?: Recipient
  /** A group is for colleagues only. */
  groups: boolean
  onClose: () => void
  onStarted: (conversationId: string) => void
}

const keyOf = (r: Recipient) => `${partyKey(r.party)}:${r.about?.studentId ?? ''}`
const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--tint))]'
const secondary = 'text-[rgb(var(--text-secondary))]'

interface NewUnsent {
  picked: Recipient[]
  title: string
  text: string
  /** One id for one message: trying again cannot send it twice. */
  clientMessageId: string | null
  status: 'writing' | 'sending' | 'failed'
}

const NOTHING_NEW: NewUnsent = { picked: [], title: '', text: '', clientMessageId: null, status: 'writing' }

export function NewConversation({ schoolId, me, people, school, initial, groups, onClose, onStarted }: NewConversationProps) {
  const { t } = useTranslation('messages')
  const start = useStartConversation(schoolId, 'Staff')
  const online = useOnlineStatus()
  const desktop = useConversationDevice() === 'desktop'
  const key = unsentKey('new', schoolId, me, groups ? 'colleagues' : 'families')
  const [{ picked, title, text, status }, setUnsent] = useUnsent(key, NOTHING_NEW)
  const [find, setFind] = useState('')
  const open = useRef(true)
  useEffect(() => {
    open.current = true
    return () => {
      open.current = false
    }
  }, [])

  /** An edit makes it a new message, with a new id. */
  const edit = (change: Partial<NewUnsent>) => setUnsent((now) => ({ ...now, ...change, clientMessageId: null, status: 'writing' }))
  useEffect(() => {
    if (initial) edit({ picked: [initial] })
    // Only what was pressed to open the sheet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const isPicked = (r: Recipient) => picked.some((p) => keyOf(p) === keyOf(r))
  const toggle = (r: Recipient) => {
    edit({ picked: isPicked(r) ? picked.filter((p) => keyOf(p) !== keyOf(r)) : groups ? [...picked, r] : [r] })
  }
  const group = picked.length > 1
  const ready = online && status !== 'sending' && picked.length > 0 && text.trim() !== '' && (!group || title.trim() !== '')
  const q = find.trim().toLocaleLowerCase()
  const shown = people.filter((r) => !q || r.name.toLocaleLowerCase().includes(q) || r.about?.name.toLocaleLowerCase().includes(q))
  const lineOf = (r: Recipient) => (r.about ? t('aboutChild', { name: r.about.name }) : r.role ? t(`job.${r.role}`, { defaultValue: '' }) : '')

  const send = () => {
    if (!ready) return
    const clientMessageId = readUnsent<NewUnsent>(key)?.clientMessageId ?? crypto.randomUUID()
    setUnsent((now) => ({ ...now, clientMessageId, status: 'sending' }))
    const about = picked[0].about?.studentId
    start
      .mutateAsync({
        kind: group ? 'group' : 'direct',
        parties: picked.map((p) => p.party),
        ...(group ? { title: title.trim() } : {}),
        ...(about && !group ? { studentId: about } : {}),
        text: text.trim(),
        clientMessageId,
      })
      .then(
        (r) => {
          forget(key)
          if (open.current) onStarted(r.conversation.conversationId)
        },
        () => setUnsent((now) => ({ ...now, status: 'failed' })),
      )
  }

  return (
    <Drawer
      open
      // A sheet on a phone, the panel at the side otherwise.
      presentation="auto"
      sheetHeight="auto"
      closeLabel={t('close')}
      className="w-115"
      onClose={onClose}
      title={t('newConversation')}
      footer={
        <div className="flex w-full flex-col gap-2">
          {group && <p className={cn('m-0 text-sm', desktop ? 'leading-[1.55]' : 'leading-[1.45]', secondary)}>{t('groupSum', { count: picked.length + 1 })}</p>}
          <Button variant="filled" className="w-full text-base leading-[1.4]" disabled={!ready} onClick={send}>
            <Send aria-hidden="true" className="h-5 w-5" />
            {group ? t('startGroup', { count: picked.length }) : picked.length === 1 ? t('messageOne', { name: picked[0].name.split(' ')[0] }) : t('send')}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-1.5 border-b-[.5px] border-[rgb(var(--separator))] pt-2 pb-3.5">
          <span className={cn('mr-1 text-phone-footnote font-semibold', secondary)}>{t('to')}</span>
          {picked.map((p) => (
            <span key={keyOf(p)} data-clarity-mask="true" className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[rgb(var(--tint-soft))] pr-0.5 pl-1 text-sm font-medium text-[rgb(var(--tint-ink))]">
              <Avatar decorative name={p.name} photoUrl={p.photoUrl} className="h-6 w-6 flex-none" />
              {p.name}
              <button type="button" aria-label={t('remove', { name: p.name })} onClick={() => toggle(p)} className={cn('grid h-7 w-7 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-inherit', focusRing)}>
                <X aria-hidden="true" className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
          <Input
            type="search"
            aria-label={groups ? t('findColleague') : t('findPerson')}
            placeholder={groups ? t('findColleague') : t('findPerson')}
            value={find}
            onChange={(e) => setFind(e.target.value)}
            prefix={<Search aria-hidden="true" className="h-3.5 w-3.5" />}
            className="h-8 min-h-0 w-auto min-w-35 flex-1 touch:min-h-0 border-0 bg-transparent"
          />
        </div>
        {group && (
          <Field label={t('groupName')} helperText={t('groupNameHelp')} optionalText="">
            <Input value={title} onChange={(e) => edit({ title: e.target.value })} />
          </Field>
        )}
        {picked.length > 0 && (
          <Field label={t('firstMessage')} optionalText="">
            <Textarea rows={3} className={desktop ? 'leading-[1.55]' : 'text-base leading-[1.4]'} value={text} onChange={(e) => edit({ text: e.target.value })} />
          </Field>
        )}
        {!online && (
          <p role="status" className={cn('m-0 text-sm', secondary)}>
            {t('offlineSend')}
          </p>
        )}
        {status === 'failed' && (
          <p role="alert" className="m-0 text-sm">
            {t('notSent')}
          </p>
        )}
        <h3 className="ef-display m-0 mt-1.5 text-lg leading-6.5 font-semibold">{groups ? t('colleaguesAt', { school }) : t('familiesAt')}</h3>
        <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-1 p-0">
          {shown.map((r) => {
            const on = isPicked(r)
            const line = lineOf(r)
            return (
              <li key={keyOf(r)}>
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={line ? `${r.name}, ${line}` : r.name}
                  onClick={() => toggle(r)}
                  data-clarity-mask="true"
                  className={cn(
                    'relative flex w-full cursor-pointer flex-col items-center gap-0.5 rounded-[var(--radius-md)] border-0 px-0.5 py-2 text-[rgb(var(--text-primary))]',
                    on ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' : 'bg-transparent hover:bg-[rgb(var(--background-tertiary))]',
                    focusRing,
                  )}
                >
                  <Avatar decorative name={r.name} photoUrl={r.photoUrl} className="h-12 w-12" />
                  {on && (
                    <span aria-hidden="true" className="absolute top-1.5 left-[calc(50%+12px)] grid h-5 w-5 place-items-center rounded-full bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]">
                      <Check className="h-3.25 w-3.25" strokeWidth={3} />
                    </span>
                  )}
                  <span className="mt-1 text-phone-footnote leading-4.5 font-medium">{r.name.split(' ')[0]}</span>
                  <small className={cn('max-w-full text-xs leading-4 [overflow-wrap:anywhere]', !on && secondary)}>{line}</small>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </Drawer>
  )
}
