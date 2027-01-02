/**
 * Parts every phone Settings page shares (#717 plan §4 A1): the back button
 * that routes inside the app (and a setup page's, which reads "‹ Account" when
 * the account sheet opened it), the school monogram tile, and the frame of a
 * "This school" page with its no-school, loading and can't-read states.
 */
import type { ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import type { AppPath } from '@edforge/config/back'
import { useTranslation } from '@edforge/i18n'
import { InlineAlert, MobilePageFrame, useAccountBack, type MobilePageBack, type MobilePageFrameProps } from '@edforge/ui'
import { monogramOf } from '@/lib/shell-people'
import { cn } from '@/lib/utils'
import type { SchoolRecord } from '@/services/tenant.service'
import type { SchoolPage } from '../school/useSchoolPage'

/** "‹ Settings" (or another parent) that navigates in the app, not a page load. */
export function useBack(label: string, to: AppPath, search?: Record<string, unknown>): MobilePageBack {
  const navigate = useNavigate()
  return { label, href: to, onPress: () => void navigate({ to: to as never, search: search as never }) }
}

export function useSettingsBack(): MobilePageBack {
  const { t } = useTranslation('settings')
  return useBack(t('root.back'), '/settings')
}

/** A setup page's back: its parent, or "‹ Account" on the account sheet's trip (spike CA-6). */
export function useSetupBack(label: string, to: AppPath): MobilePageBack {
  return useAccountBack(useBack(label, to))
}

/** The school's monogram on a neutral tile: 32px in a row, 56px beside a title. */
export function SchoolMonogram({ name, size = 'md' }: { name: string; size?: 'md' | 'lg' }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid flex-none place-items-center bg-[rgb(var(--background-tertiary))] font-bold text-[rgb(var(--text-secondary))]',
        size === 'lg' ? 'h-14 w-14 rounded-2xl text-xl' : 'h-8 w-8 rounded-lg text-xs',
      )}
    >
      {monogramOf(name)}
    </span>
  )
}

type FrameProps = Omit<MobilePageFrameProps, 'children' | 'title' | 'state'>

/** A focused "This school" page: its own bar, no tab bar, and the states before the school is read. */
export function PhoneSchoolPageFrame({
  page,
  title,
  frame,
  children,
}: {
  page: SchoolPage
  title: string | ((school: SchoolRecord) => string)
  frame?: FrameProps | ((school: SchoolRecord) => FrameProps)
  children: (school: SchoolRecord, schoolId: string) => ReactNode
}) {
  const { t } = useTranslation('settings')
  const back = useSettingsBack()
  const school = page.school
  const ready = !!page.schoolId && page.canView && !page.isLoading && !page.error && !!school
  const props = ready && typeof frame === 'function' ? frame(school) : typeof frame === 'object' ? frame : undefined
  const name = ready && typeof title === 'function' ? title(school) : typeof title === 'string' ? title : t('schoolPages.title')
  const notice = !page.schoolId ? t('schoolPages.noSchool') : !page.canView ? t('schoolPages.noAccess') : null

  return (
    <MobilePageFrame chrome="pushed" hideTabBar back={back} titleDisplay="hidden" {...props} title={name} state={notice || ready || !page.isLoading ? 'ready' : 'loading'}>
      {notice ? (
        <InlineAlert variant="info">{notice}</InlineAlert>
      ) : ready ? (
        children(school, page.schoolId!)
      ) : (
        <InlineAlert variant="warning">{t('schoolPages.notFound')}</InlineAlert>
      )}
    </MobilePageFrame>
  )
}
