/**
 * Starting a conversation: pick colleagues, name the group when there is more
 * than one, write the first message. One colleague makes a direct thread; the
 * server decides who may be messaged and says so if not. The start carries a
 * `clientMessageId`, so a retry after a dropped answer returns the same thread.
 */
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { X } from 'lucide-react'
import { MAX_GROUP_PARTIES } from '@aibrains/shared-types'
import { Avatar, Skeleton, cn, focusRing } from '@edforge/ui'
import { staffParty } from './conversation-model'
import { useColleagues, useStart, type Colleague } from './use-conversations'
import { filled } from './styles'

interface NewProps {
  schoolId: string
  me: string
  onStarted: (conversationId: string) => void
}

const field = cn('min-h-11 w-full rounded-[12px] bg-[rgb(var(--background-tertiary))] px-3 text-base text-[rgb(var(--text-primary))]', focusRing)

export function NewConversation({ schoolId, me, onStarted }: NewProps) {
  const { t } = useTranslation('messages')
  const [term, setTerm] = useState('')
  const [chosen, setChosen] = useState<Colleague[]>([])
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const key = useRef(crypto.randomUUID())
  const colleagues = useColleagues(schoolId, term.trim())
  const start = useStart(schoolId)
  const group = chosen.length > 1
  const ready = chosen.length > 0 && chosen.length < MAX_GROUP_PARTIES && text.trim().length > 0 && (!group || title.trim().length > 0)
  const list = (colleagues.data ?? []).filter((c) => `staff:${c.staffId}` !== me)

  const toggle = (c: Colleague) => {
    setChosen((cur) => (cur.some((x) => x.staffId === c.staffId) ? cur.filter((x) => x.staffId !== c.staffId) : [...cur, c]))
    key.current = crypto.randomUUID()
  }

  return (
    <form
      className="flex flex-col gap-4 p-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!ready || start.isPending) return
        start.mutate(
          { kind: group ? 'group' : 'direct', parties: chosen.map((c) => staffParty(c.staffId)), ...(group ? { title: title.trim() } : {}), text: text.trim(), clientMessageId: key.current },
          { onSuccess: (r) => onStarted(r.conversation.conversationId) },
        )
      }}
    >
      <h2 className="ef-display m-0 text-lg leading-6 font-semibold text-[rgb(var(--text-primary))]">{t('conv.start.head')}</h2>

      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium text-[rgb(var(--text-secondary))]" htmlFor="conv-to">{t('conv.start.to')}</label>
        {chosen.length > 0 && (
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {chosen.map((c) => (
              <li key={c.staffId} className="flex items-center gap-1 rounded-full bg-[rgb(var(--tint-soft))] py-1 pr-1 pl-3 text-sm font-medium text-[rgb(var(--tint-ink))]">
                {c.name}
                <button type="button" aria-label={t('conv.start.remove', { name: c.name })} onClick={() => toggle(c)} className={cn('grid size-6 place-items-center rounded-full', focusRing)}>
                  <X aria-hidden="true" className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <input id="conv-to" type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder={t('conv.start.search')} className={field} autoComplete="off" />
        <div className="max-h-56 overflow-y-auto rounded-[12px] bg-[rgb(var(--background-tertiary)/0.5)]">
          {colleagues.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : colleagues.isError ? (
            <p role="alert" className="m-0 p-3 text-sm text-[rgb(var(--text-secondary))]">{t('conv.start.failed')}</p>
          ) : list.length === 0 ? (
            <p className="m-0 p-3 text-sm text-[rgb(var(--text-secondary))]">{t('conv.start.none')}</p>
          ) : (
            <ul className="m-0 list-none p-0">
              {list.map((c) => {
                const on = chosen.some((x) => x.staffId === c.staffId)
                return (
                  <li key={c.staffId}>
                    <button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(c)} className={cn('flex min-h-12 w-full items-center gap-3 px-3 text-left', on && 'bg-[rgb(var(--tint-soft))]', focusRing)}>
                      <Avatar decorative personKind="staff" personId={c.staffId} name={c.name} size="sm" className="size-8 flex-none" />
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate text-base font-medium text-[rgb(var(--text-primary))]">{c.name}</span>
                        {c.position && <span className="truncate text-sm text-[rgb(var(--text-secondary))]">{c.position}</span>}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>

      {group && (
        <div className="flex flex-col gap-2">
          <label className="text-sm font-medium text-[rgb(var(--text-secondary))]" htmlFor="conv-title">{t('conv.start.group')}</label>
          <input id="conv-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('conv.start.groupHint')} maxLength={80} className={field} />
        </div>
      )}

      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium text-[rgb(var(--text-secondary))]" htmlFor="conv-first">{t('conv.start.first')}</label>
        <textarea id="conv-first" value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} rows={3} className={cn(field, 'py-2.5')} />
      </div>

      {start.isError && <p role="alert" className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('conv.start.failedStart')}</p>}
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-[rgb(var(--text-secondary))]">{chosen.length > 0 ? t('conv.start.chosen', { n: chosen.length }) : ''}</span>
        <button type="submit" disabled={!ready || start.isPending} className={filled}>{t('conv.start.go')}</button>
      </div>
    </form>
  )
}
