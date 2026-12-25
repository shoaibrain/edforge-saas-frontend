/**
 * Start a conversation: pick people by face. One makes a direct conversation;
 * two or more colleagues make a group, which needs a name. The first message
 * goes with the start, so a conversation is never empty.
 */
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Avatar, Button, Checkbox, Input, Sheet, Textarea, useOnlineStatus } from '@edforge/ui'
import { useStartConversation, type Recipient } from '@edforge/api-client/hooks'
import { partyKey } from './conversation-model'

export interface NewConversationProps {
  schoolId: string
  /** Who can be picked: the recipients of the segment it was opened from. */
  people: readonly Recipient[]
  /** A group is for colleagues only. */
  groups: boolean
  onClose: () => void
  onStarted: (conversationId: string) => void
}

const keyOf = (r: Recipient) => `${partyKey(r.party)}:${r.about?.studentId ?? ''}`

export function NewConversation({ schoolId, people, groups, onClose, onStarted }: NewConversationProps) {
  const { t } = useTranslation('messages')
  const start = useStartConversation(schoolId, 'Staff')
  const online = useOnlineStatus()
  const [picked, setPicked] = useState<Recipient[]>([])
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [find, setFind] = useState('')
  // One id for one message: trying again cannot send it twice.
  const sending = useRef<string | null>(null)

  const changed = () => {
    sending.current = null
  }
  const toggle = (r: Recipient) => {
    changed()
    const has = picked.some((p) => keyOf(p) === keyOf(r))
    setPicked(has ? picked.filter((p) => keyOf(p) !== keyOf(r)) : groups ? [...picked, r] : [r])
  }
  const group = picked.length > 1
  const ready = online && picked.length > 0 && text.trim() !== '' && (!group || title.trim() !== '')
  const q = find.trim().toLocaleLowerCase()
  const shown = people.filter((r) => !q || r.name.toLocaleLowerCase().includes(q) || r.about?.name.toLocaleLowerCase().includes(q))

  const send = () => {
    if (!ready || start.isPending) return
    sending.current ??= crypto.randomUUID()
    const about = picked[0].about?.studentId
    start.mutate(
      {
        kind: group ? 'group' : 'direct',
        parties: picked.map((p) => p.party),
        ...(group ? { title: title.trim() } : {}),
        ...(about && !group ? { studentId: about } : {}),
        text: text.trim(),
        clientMessageId: sending.current,
      },
      { onSuccess: (r) => onStarted(r.conversation.conversationId) },
    )
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={t('newConversation')}
      footer={
        <Button variant="filled" className="w-full" disabled={!ready || start.isPending} onClick={send}>
          {group ? t('startGroup', { count: picked.length + 1 }) : picked.length === 1 ? t('messageOne', { name: picked[0].name.split(' ')[0] }) : t('send')}
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <Input type="search" aria-label={t('findPerson')} placeholder={t('findPerson')} value={find} onChange={(e) => setFind(e.target.value)} />
        <ul className="m-0 max-h-64 list-none overflow-y-auto p-0">
          {shown.map((r) => (
            <li key={keyOf(r)}>
              <label className="flex min-h-12 cursor-pointer items-center gap-3">
                <Avatar decorative name={r.name} photoUrl={r.photoUrl} className="h-8 w-8 flex-none" data-clarity-mask="true" />
                <span className="min-w-0 flex-1" data-clarity-mask="true">
                  <span className="block truncate text-sm font-medium">{r.name}</span>
                  {r.about && <span className="block truncate text-xs text-[rgb(var(--text-secondary))]">{t('aboutChild', { name: r.about.name })}</span>}
                </span>
                <Checkbox aria-label={r.name} checked={picked.some((p) => keyOf(p) === keyOf(r))} onChange={() => toggle(r)} />
              </label>
            </li>
          ))}
        </ul>
        {group && (
          <Input
            aria-label={t('groupName')}
            placeholder={t('groupName')}
            value={title}
            onChange={(e) => {
              changed()
              setTitle(e.target.value)
            }}
          />
        )}
        <Textarea
          aria-label={t('firstMessage')}
          placeholder={t('firstMessage')}
          rows={3}
          value={text}
          onChange={(e) => {
            changed()
            setText(e.target.value)
          }}
        />
        {!online && (
          <p role="status" className="m-0 text-sm text-[rgb(var(--text-secondary))]">
            {t('offlineSend')}
          </p>
        )}
        {start.isError && (
          <p role="alert" className="m-0 text-sm">
            {t('notSent')}
          </p>
        )}
      </div>
    </Sheet>
  )
}
