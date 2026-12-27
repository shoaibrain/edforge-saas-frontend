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
import { MobilePageFrame, Tabs, useAccountBack, useIsPhone } from '@edforge/ui'

/** Fee setup is one place with three parts; each keeps its own address. */
const PARTS = [
  { id: 'fees', to: '/configuration/fee-structures' },
  { id: 'discounts', to: '/configuration/discount-rules' },
  { id: 'methods', to: '/configuration/payment-gateways' },
] as const

/**
 * `ownTitle`: the page draws its title as a visible h1 itself (e.g. in its
 * band's head row), so on wider screens the frame adds no hidden one.
 */
export function SetupFrame({ title, ownTitle = false, children }: { title: string; ownTitle?: boolean; children: ReactNode }) {
  const { t } = useTranslation('payments')
  const navigate = useNavigate()
  const phone = useIsPhone()
  const back = useAccountBack({ label: t('setupFrame.back'), href: '/finance', onPress: () => void navigate({ to: '/' }) })
  // The list pages only: a new or edit form is a task of its own.
  const part = PARTS.find((p) => window.location.pathname.replace(/\/$/, '').endsWith(p.to))
  const tabs = part ? (
    <Tabs
      variant="segmented"
      aria-label={t('setupFrame.parts')}
      value={part.id}
      onChange={(id) => void navigate({ to: PARTS.find((p) => p.id === id)!.to })}
      tabs={PARTS.map((p) => ({ id: p.id, label: t(`setupFrame.part.${p.id}`) }))}
    />
  ) : null
  if (phone) {
    return (
      <MobilePageFrame chrome="pushed" title={title} back={back}>
        {tabs ? <div className="mb-3">{tabs}</div> : null}
        {children}
      </MobilePageFrame>
    )
  }
  return (
    <div className="flex flex-col gap-5 p-6">
      {!ownTitle && <h1 className="sr-only">{title}</h1>}
      {tabs ? <div>{tabs}</div> : null}
      {children}
    </div>
  )
}
