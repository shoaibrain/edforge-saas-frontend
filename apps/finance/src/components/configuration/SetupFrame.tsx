/**
 * The frame of a Finance setup page the account sheet opens (fee structures,
 * discount rules; phone spec §6.6). On a phone it is a pushed screen with no
 * module switch (spike Y-5): its back reads "‹ Account" on the sheet's trip,
 * returning to the page the sheet was opened over (CA-6), and "‹ Finance"
 * otherwise. Elsewhere the page is as it was.
 */
import type { ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { MobilePageFrame, useAccountBack, useIsPhone } from '@edforge/ui'

export function SetupFrame({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useTranslation('nav')
  const navigate = useNavigate()
  const phone = useIsPhone()
  const back = useAccountBack({ label: t('module.finance'), href: '/finance', onPress: () => void navigate({ to: '/' }) })
  if (phone) {
    return (
      <MobilePageFrame chrome="pushed" title={title} back={back}>
        {children}
      </MobilePageFrame>
    )
  }
  return (
    <div className="flex flex-col gap-5 p-6">
      <h1 className="sr-only">{title}</h1>
      {children}
    </div>
  )
}
