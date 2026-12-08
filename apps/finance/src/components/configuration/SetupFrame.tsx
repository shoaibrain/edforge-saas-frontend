/**
 * The frame of a Finance setup page the account sheet opens (fee structures,
 * discount rules; phone spec §6.6). On a phone it is a pushed screen with no
 * module switch (spike Y-5): its back reads "‹ Account" on the sheet's trip,
 * returning to the page the sheet was opened over (CA-6), and "‹ Finance"
 * otherwise. Landscape, tablet and desktop keep the page as it was.
 */
import type { ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { MobilePageFrame, useAccountBack, useIsPhonePortrait } from '@edforge/ui'

/**
 * `ownTitle`: the page draws its title as a visible h1 itself (e.g. in its
 * band's head row), so on wider screens the frame adds no hidden one.
 */
export function SetupFrame({ title, ownTitle = false, children }: { title: string; ownTitle?: boolean; children: ReactNode }) {
  const { t } = useTranslation('payments')
  const navigate = useNavigate()
  const phone = useIsPhonePortrait()
  const back = useAccountBack({ label: t('setupFrame.back'), href: '/finance', onPress: () => void navigate({ to: '/' }) })
  if (phone) {
    return (
      <MobilePageFrame chrome="pushed" title={title} back={back}>
        {children}
      </MobilePageFrame>
    )
  }
  return (
    <div className="flex flex-col gap-5 p-6">
      {!ownTitle && <h1 className="sr-only">{title}</h1>}
      {children}
    </div>
  )
}
