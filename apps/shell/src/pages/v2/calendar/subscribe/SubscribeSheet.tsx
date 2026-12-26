/**
 * The school calendar in another calendar app (shell/calendar/month, the
 * `subscribe` states): a private link that app reads. The server gives the link
 * once, when it is made; after that the sheet says it is on, makes a new one or
 * turns it off. Nothing is read until the sheet opens.
 */
import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleAlert, Loader2 } from 'lucide-react'
import { cn, Drawer } from '@edforge/ui'
import { schoolDayOf } from '@edforge/date-utils'
import { PlainInput } from '@edforge/ui/forms'
import { createFeed, feedLink, feedsKey, isFeedForbidden, listFeeds, revokeFeed, webcalLink } from '../../../../lib/calendar/feeds'
import { WEEKDAYS, weekdayOf, type Dates } from '../dates'
import { SUBSCRIBE_WORDS as WORDS } from './words'

export interface SubscribeSheetProps {
  open: boolean
  schoolId: string
  schoolName: string
  dates: Dates
  timeZone: string | undefined
  online: boolean
  onClose: () => void
}

/** Kit `.panel-f .ef-btn`: the panel's foot stacks its buttons, each the full width. */
const ACTION = 'ef-btn min-h-12 w-full text-base'

const Line = ({ quiet, children }: { quiet?: boolean; children: ReactNode }) => (
  <p className={cn('mb-3 mt-0 text-phone-subhead leading-5.25', quiet ? 'text-text-secondary' : 'text-text-primary')}>{children}</p>
)

function Failed({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="m-0 flex w-full items-start gap-1.5 text-sm leading-5 text-state-danger-fg">
      <CircleAlert aria-hidden="true" className="mt-px h-4.5 w-4.5 flex-none" strokeWidth={1.75} />
      <b className="font-semibold">{children}</b>
    </p>
  )
}

export function SubscribeSheet({ open, schoolId, schoolName, dates, timeZone, online, onClose }: SubscribeSheetProps) {
  const client = useQueryClient()
  const feeds = useQuery({ queryKey: feedsKey, queryFn: ({ signal }) => listFeeds(signal), staleTime: 60_000, retry: false })
  const [link, setLink] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const settled = () => void client.invalidateQueries({ queryKey: feedsKey })
  const create = useMutation({
    mutationFn: async () => {
      const made = feedLink((await createFeed(schoolId)).feedUrl, window.location.origin)
      if (!made) throw new Error('feed link outside the contract')
      return made
    },
    onSuccess: (made) => {
      setLink(made)
      setCopied(false)
    },
    onSettled: settled,
  })
  const revoke = useMutation({ mutationFn: () => revokeFeed(schoolId), onSuccess: () => setLink(null), onSettled: settled })

  const feed = feeds.data?.find((each) => each.schoolId === schoolId)
  const forbidden = [feeds.error, create.error, revoke.error].some(isFeedForbidden)
  const busy = create.isPending || revoke.isPending
  // A moment, so the day it falls on at the school.
  const made = feed && schoolDayOf(feed.lastRotatedAt ?? feed.createdAt, timeZone)

  const make = () => {
    revoke.reset()
    create.mutate()
  }
  const turnOff = () => {
    create.reset()
    revoke.mutate()
  }
  const copy = () => void navigator.clipboard.writeText(link!).then(() => setCopied(true))
  const button = (words: string, kind: 'plain' | 'filled', onPress: () => void, waiting = false) => (
    <button type="button" className={cn(ACTION, kind)} aria-disabled={!online || busy || undefined} aria-busy={waiting || undefined} onClick={() => online && !busy && onPress()}>
      {waiting && <Loader2 aria-hidden="true" className="animate-spin" />}
      {words}
    </button>
  )
  const holds = (
    <>
      <Line>{WORDS.holds}</Line>
      <Line quiet>{WORDS.stays}</Line>
    </>
  )

  function view(): { body: ReactNode; foot?: ReactNode } {
    if (forbidden) return { body: <Line>{WORDS.forbidden}</Line> }
    if (link) {
      return {
        body: (
          <>
            <label className="mb-3 block">
              <span className="mb-1.5 block text-phone-footnote font-semibold leading-4.5 text-text-secondary">{WORDS.link}</span>
              <PlainInput readOnly value={link} onFocus={(event) => event.currentTarget.select()} className="h-11 w-full rounded-[var(--radius-md)] border border-solid border-border-primary bg-background-secondary px-3 text-text-primary" />
            </label>
            <Line>{WORDS.once}</Line>
            <Line quiet>{WORDS.google}</Line>
          </>
        ),
        foot: (
          <>
            <button type="button" className={cn(ACTION, 'plain')} onClick={copy}>
              {copied ? WORDS.copied : WORDS.copy}
            </button>
            <a className={cn(ACTION, 'filled')} href={webcalLink(link)}>
              {WORDS.openApp}
            </a>
          </>
        ),
      }
    }
    if (feeds.isPending) return { body: holds }
    if (feeds.isError) {
      return {
        body: holds,
        foot: (
          <>
            <Failed>{WORDS.checkFailed}</Failed>
            {button(WORDS.again, 'filled', () => void feeds.refetch(), feeds.isFetching)}
          </>
        ),
      }
    }
    if (made) {
      return {
        body: (
          <>
            <Line>
              <b className="font-semibold">{WORDS.on(`${WEEKDAYS[weekdayOf(made)]}, ${dates.shortDay(made)}`)}</b>
            </Line>
            {holds}
            <Line quiet>{WORDS.lost}</Line>
          </>
        ),
        foot: (
          <>
            {revoke.isError && <Failed>{WORDS.offFailed}</Failed>}
            {create.isError && <Failed>{WORDS.makeFailed}</Failed>}
            {button(WORDS.off, 'plain', turnOff, revoke.isPending)}
            {button(WORDS.replace, 'plain', make, create.isPending)}
          </>
        ),
      }
    }
    return {
      body: holds,
      foot: (
        <>
          {!online && <p className="m-0 w-full text-sm leading-5 text-text-secondary">{WORDS.offline}</p>}
          {create.isError && <Failed>{WORDS.makeFailed}</Failed>}
          {button(create.isError ? WORDS.again : WORDS.make, 'filled', make, create.isPending)}
        </>
      ),
    }
  }

  const { body, foot } = view()
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={link ? WORDS.linkTitle : WORDS.title}
      description={schoolName}
      closeLabel={WORDS.close}
      presentation="auto"
      sheetHeight="auto"
      closeDisabled={busy}
      footer={foot && <div className="flex w-full flex-col gap-2.5">{foot}</div>}
    >
      <div className="text-text-primary">{body}</div>
    </Drawer>
  )
}
