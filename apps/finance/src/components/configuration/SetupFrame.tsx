/**
 * The frame of a Finance setup page the account sheet opens (fee structures,
 * discount rules; phone spec §6.6). On a phone it is a pushed screen with no
 * module switch (spike Y-5): its back reads "‹ Account" on the sheet's trip,
 * returning to the page the sheet was opened over (CA-6), and "‹ Finance"
 * otherwise. Tablet and desktop keep the page as it was.
 */
import type { ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { MobilePageFrame, PageHead, Tabs, useAccountBack, useIsPhone } from '@edforge/ui'

/** Fee setup is one place with three parts; each keeps its own address. */
const PARTS = [
  { id: 'fees', to: '/configuration/fee-structures' },
  { id: 'discounts', to: '/configuration/discount-rules' },
  { id: 'methods', to: '/configuration/payment-gateways' },
] as const

/**
 * `head` draws the drawn page head above the parts: the title, a line under it
 * and the page's own controls. `parts` false leaves the three parts out, for a
 * year that has ended.
 */
export function SetupFrame({ title, head, parts = true, children }: { title: string; head?: { line?: ReactNode; actions?: ReactNode }; parts?: boolean; children: ReactNode }) {
  const { t } = useTranslation('payments')
  const navigate = useNavigate()
  const phone = useIsPhone()
  const back = useAccountBack({ label: t('setupFrame.back'), href: '/finance', onPress: () => void navigate({ to: '/' }) })
  // The list pages only: a new or edit form is a task of its own.
  const part = PARTS.find((p) => window.location.pathname.replace(/\/$/, '').endsWith(p.to))
  const tabs = part && parts ? (
    <Tabs
      variant="segmented"
      aria-label={t('setupFrame.parts')}
      className={phone ? 'flex w-full [&>button]:flex-1' : undefined}
      value={part.id}
      onChange={(id) => void navigate({ to: PARTS.find((p) => p.id === id)!.to })}
      tabs={PARTS.map((p) => ({ id: p.id, label: t(`setupFrame.part.${p.id}`) }))}
    />
  ) : null
  if (phone) {
    return (
      <MobilePageFrame chrome="pushed" title={title} back={back}>
        {head?.line ? <p className="mb-3 text-phone-subhead text-[rgb(var(--text-secondary))]">{head.line}</p> : null}
        {tabs ? <div className="mb-3">{tabs}</div> : null}
        {head?.actions ? <div className="mb-3 flex flex-wrap items-center gap-2">{head.actions}</div> : null}
        {children}
      </MobilePageFrame>
    )
  }
  return (
    <div className="flex flex-col gap-3 px-6 pb-24 touch:pt-6 lg:px-8">
      {head ? (
        <PageHead title={title} sub={head.line} actions={head.actions} />
      ) : (
        <h1 className="sr-only">{title}</h1>
      )}
      {tabs ? <div>{tabs}</div> : null}
      {children}
    </div>
  )
}
