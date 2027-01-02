/** The open paper beside the shelf: what it is, when it runs out, and what the reader may do with it. */
import type { ReactNode } from 'react'
import { Download, Eye, Trash2, Upload, X } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Facts, cn, recordButton, type SendingSay, type SendAct } from '@edforge/ui'

const DO = 'flex min-h-12 cursor-pointer appearance-none items-center gap-2.5 border-0 bg-transparent px-5 py-3 text-left text-phone-subhead text-[rgb(var(--tint))] hover:bg-tint-soft [&+button]:border-t [&+button]:border-solid [&+button]:border-separator [&_svg]:size-4.5 [&_svg]:flex-none [&_svg]:stroke-[1.75] disabled:cursor-not-allowed disabled:opacity-45'
const DANGER = 'text-[rgb(var(--state-danger-fg))] hover:bg-[rgb(var(--state-danger-bg))]'
const BOX = 'mt-3.5 rounded-xl px-3.5 py-3 text-sm leading-5'

export interface LookAct {
  label: string
  icon: 'upload' | 'delete' | 'stop'
  /** It needs the internet, and there is none. */
  off?: boolean
  onPress: () => void
}

const ICON = { upload: Upload, delete: Trash2, stop: X } as const

function Acts({ acts }: { acts: readonly LookAct[] }) {
  if (acts.length === 0) return null
  return (
    <div className="-mx-5 -mb-5 dark:-mx-4.75 dark:-mb-4.75 mt-3.5 flex flex-col border-0 border-t border-solid border-separator phone:mb-0">
      {acts.map(({ label, icon, off, onPress }) => {
        const Icon = ICON[icon]
        return (
          <button key={label} type="button" className={cn(DO, icon === 'delete' && DANGER)} disabled={off} onClick={onPress}>
            <Icon aria-hidden="true" />
            {label}
          </button>
        )
      })}
    </div>
  )
}

/** Where a paper on its way in has got to. */
export function SendBox({ say, moving, onAct }: { say: SendingSay; moving: boolean; onAct: (act: SendAct) => void }) {
  const failed = say.status.tone === 'danger'
  return (
    <>
      {failed ? (
        <div role="alert" className={cn(BOX, 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]')}>
          <b className="font-semibold">{say.title}</b> {say.text}
        </div>
      ) : (
        <div role="status" className={cn(BOX, 'bg-background-tertiary')}>
          <b className="flex items-center gap-2 font-semibold">
            {moving && <span aria-hidden="true" className="ef-spin flex-none" />}
            {say.title}
          </b>
          <p className="m-0 mt-1 text-text-secondary">{say.text}</p>
        </div>
      )}
      <Acts acts={say.acts.map(([act, label]) => ({ label, icon: act === 'again' ? 'upload' : 'stop', onPress: () => onAct(act) }))} />
    </>
  )
}

/** A file that didn't pass the safety check: kept apart, nobody opens it. */
export function KeptApart({ stays, acts }: { stays?: string; acts: readonly LookAct[] }) {
  const { t } = useTranslation('people')
  return (
    <>
      <div role="alert" className={cn(BOX, 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]')}>
        <b className="font-semibold">{t('staffPapers.apart.title')}</b> {t('staffPapers.apart.text')} {stays}
      </div>
      <Acts acts={acts} />
    </>
  )
}

/** A paper on file: open it, take a copy, and what is known about it. */
export function OnFile({ facts, href, onOpen, acts }: { facts: [string, ReactNode][]; href?: string; onOpen: () => void; acts: readonly LookAct[] }) {
  const { t } = useTranslation('people')
  return (
    <>
      <div className="mb-1 mt-3.5 flex flex-wrap gap-2">
        <button type="button" className={cn(recordButton.gray, 'flex-1 touch:min-h-11 touch:text-base')} onClick={onOpen}>
          <Eye aria-hidden="true" />
          {t('staffPapers.open')}
        </button>
        {href && (
          <a className={cn(recordButton.gray, 'flex-1 no-underline touch:min-h-11 touch:text-base')} href={href} target="_blank" rel="noreferrer">
            <Download aria-hidden="true" />
            {t('staffPapers.download')}
          </a>
        )}
      </div>
      <Facts facts={facts} />
      <Acts acts={acts} />
    </>
  )
}
