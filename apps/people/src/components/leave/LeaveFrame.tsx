/** The Leave page around whichever leave it shows: the title, the line under it, whose leave, and the page's one job. */
import { useEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from '@edforge/i18n'
import { MobilePageFrame, PageSchoolLine, Segmented, useIsPhone } from '@edforge/ui'
import type { WhoseLeave } from '../../hooks/useWhoseLeave'

export interface WhoseChoice {
  options: readonly WhoseLeave[]
  value: WhoseLeave
  /** Set when the viewer has just picked, so the control keeps the keyboard's place. */
  picked: { current: boolean }
  onChange: (value: WhoseLeave) => void
}

function Whose({ options, value, picked, onChange }: WhoseChoice) {
  const { t } = useTranslation('people')
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!picked.current) return
    picked.current = false
    ref.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
  }, [picked])
  return (
    <div ref={ref} className="mb-5 flex">
      <Segmented aria-label={t('leaveBoard.whose')} value={value} onChange={onChange} options={options.map((o) => ({ value: o, label: t(`leaveBoard.${o}`) }))} />
    </div>
  )
}

export function LeaveFrame({ sub, action, whose, children }: {
  /** Nothing while it isn't known. */
  sub?: string
  /** The header's button; a phone has it in the dock. */
  action?: ReactNode
  whose: WhoseChoice
  children: ReactNode
}) {
  const { t } = useTranslation('people')
  const phone = useIsPhone()
  // One choice is no choice: the control is drawn from two.
  const choice = whose.options.length > 1 && <Whose {...whose} />
  if (phone) {
    return (
      <MobilePageFrame chrome="root" title={t('leaveBoard.title')} className="bg-transparent">
        <div className="-mt-3">
          {sub && <p className="m-0 mb-4 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))]">{sub}</p>}
          {choice}
          {children}
        </div>
      </MobilePageFrame>
    )
  }
  return (
    <div className="px-8 pt-2 pb-8 touch:px-6">
      <header className="mb-5 flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="m-0 touch:text-2xl touch:leading-7.5">{t('leaveBoard.title')}</h1>
          <PageSchoolLine />
          {sub && <p className="m-0 mt-1 text-sm leading-5">{sub}</p>}
        </div>
        {action}
      </header>
      {choice}
      {children}
    </div>
  )
}
