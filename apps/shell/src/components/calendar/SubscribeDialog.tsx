/**
 * Subscribe to the school calendar (R4B-9): a read-only `.ics` link for a
 * phone or desktop calendar app. The list is read only when the dialog
 * opens, so the calendar page makes no extra request.
 *
 * The link is shown once, right after it is made (or replaced); later the
 * dialog only says it is on, with Get a new link (the old one stops working)
 * and Turn off. A role that may not subscribe (`CALENDAR_FEED_FORBIDDEN`)
 * is told so.
 */
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Copy } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, Field, InlineAlert, Input, Modal, ModalFooter } from '@edforge/ui'
import { createFeed, feedLink, feedsKey, isFeedForbidden, listFeeds, revokeFeed, webcalLink } from '../../lib/calendar/feeds'

export function SubscribeDialog({ schoolId, formatDay, onClose }: { schoolId: string; formatDay: (iso: string) => string; onClose: () => void }) {
  const { t } = useTranslation('calendar')
  const s = (key: string, o?: Record<string, unknown>) => t(`subscribe.${key}`, o)
  const client = useQueryClient()
  const feeds = useQuery({ queryKey: feedsKey, queryFn: ({ signal }) => listFeeds(signal), staleTime: 60_000, retry: false })
  const [link, setLink] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const create = useMutation({
    mutationFn: () => createFeed(schoolId),
    onSuccess: (res) => {
      setLink(feedLink(res.feedUrl, window.location.origin))
      void client.invalidateQueries({ queryKey: feedsKey })
    },
  })
  const revoke = useMutation({
    mutationFn: () => revokeFeed(schoolId),
    onSuccess: () => {
      setLink(null)
      void client.invalidateQueries({ queryKey: feedsKey })
    },
  })
  const feed = feeds.data?.find((f) => f.schoolId === schoolId) ?? null
  const forbidden = isFeedForbidden(feeds.error) || isFeedForbidden(create.error) || isFeedForbidden(revoke.error)
  const failed = !forbidden && (create.isError || revoke.isError)
  const busy = create.isPending || revoke.isPending

  const copy = async () => {
    if (!link) return
    await navigator.clipboard.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <Modal presentation="auto" open onClose={onClose} title={s('title')} description={s('description')} size="md">
      <div className="flex flex-col gap-4">
        {forbidden ? (
          <InlineAlert variant="info">{s('forbidden')}</InlineAlert>
        ) : feeds.isLoading ? (
          <p role="status" className="text-sm text-[rgb(var(--text-secondary))]">{s('loading')}</p>
        ) : feeds.isError ? (
          <InlineAlert variant="danger">
            <span className="flex flex-wrap items-center gap-3">
              {s('loadFailed')}
              <button type="button" className="font-semibold underline" onClick={() => void feeds.refetch()}>{s('retry')}</button>
            </span>
          </InlineAlert>
        ) : link ? (
          <>
            <Field label={s('link')} helperText={s('onceOnly')}>
              <Input readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => void copy()}>
                {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                {copied ? s('copied') : s('copy')}
              </Button>
              <a href={webcalLink(link)} className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold text-[rgb(var(--tint))] hover:underline">
                {s('open')}
              </a>
            </div>
            <p className="text-sm text-[rgb(var(--text-secondary))]">{s('private')}</p>
          </>
        ) : feed ? (
          <p className="text-sm text-[rgb(var(--text-primary))]">{s('on', { date: formatDay(feed.lastRotatedAt ?? feed.createdAt) })}</p>
        ) : (
          <p className="text-sm text-[rgb(var(--text-primary))]">{s('off')}</p>
        )}
        {create.isSuccess && !link && <InlineAlert variant="danger">{s('badLink')}</InlineAlert>}
        {failed && <InlineAlert variant="danger">{s('failed')}</InlineAlert>}
      </div>
      <ModalFooter>
        {!forbidden && feeds.isSuccess && (feed || link) && (
          <Button variant="ghost" disabled={busy} onClick={() => revoke.mutate()}>
            {s('turnOff')}
          </Button>
        )}
        {!forbidden && feeds.isSuccess && (
          <Button variant={link ? 'secondary' : 'primary'} disabled={busy} onClick={() => create.mutate()}>
            {feed || link ? s('replace') : s('make')}
          </Button>
        )}
        {link && <Button onClick={onClose}>{s('done')}</Button>}
      </ModalFooter>
    </Modal>
  )
}
