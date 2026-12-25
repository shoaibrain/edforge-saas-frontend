import type { ReactNode } from 'react'
import { appLinkClick } from '@edforge/config/school-context-channel'

/** A step that leads somewhere; with nowhere to lead it is not drawn. */
export function StepLink({ href, plain, children }: { href: string | null | undefined; plain?: boolean; children: ReactNode }) {
  if (!href) return null
  return (
    <a href={href} onClick={appLinkClick(href)} className={plain ? 'ef-btn plain' : 'ef-btn filled'}>
      {children}
    </a>
  )
}
