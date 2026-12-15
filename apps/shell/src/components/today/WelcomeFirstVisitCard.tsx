import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Button } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { schoolsWithRole } from '@/lib/school-roles'
import { useAuthStore } from '@/stores/auth.store'
import type { AroundTheSchoolColleague } from './AroundTheSchool'

const STORAGE_PREFIX = 'edforge.welcome.dismissed.'

function firstStepForRole(user: ReturnType<typeof useAuthStore.getState>['user'], t: (k: string) => string) {
  if (!user) return { label: t('preferences.page.todayPresence.firstStepLeader'), to: '/academics/classrooms' }
  if (user.globalRole === 'TenantAdmin' || schoolsWithRole(user, 'Principal').length > 0 || schoolsWithRole(user, 'VicePrincipal').length > 0) {
    return { label: t('preferences.page.todayPresence.firstStepLeader'), to: '/academics/classrooms' }
  }
  if (schoolsWithRole(user, 'Accountant').length > 0) {
    return { label: t('preferences.page.todayPresence.firstStepAccountant'), to: '/finance/payments' }
  }
  return { label: t('preferences.page.todayPresence.firstStepTeacher'), to: '/academics/classrooms' }
}

export interface WelcomeFirstVisitCardProps {
  colleaguesHere?: readonly AroundTheSchoolColleague[]
}

export function WelcomeFirstVisitCard({ colleaguesHere = [] }: WelcomeFirstVisitCardProps) {
  const { t } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const storageKey = user?.id ? `${STORAGE_PREFIX}${user.id}` : undefined

  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (!storageKey || typeof window === 'undefined') return false
    try {
      return window.localStorage.getItem(storageKey) === '1'
    } catch {
      return false
    }
  })

  const isParentOrStudent =
    (user?.globalRole as string) === 'Parent' ||
    (user?.globalRole as string) === 'Student' ||
    Object.values(user?.assignments ?? {}).some((r) => r === 'Parent' || r === 'Student')
  if (!user || isParentOrStudent || dismissed) return null

  const step = firstStepForRole(user, t)
  const dismiss = () => {
    setDismissed(true)
    if (storageKey) {
      try {
        window.localStorage.setItem(storageKey, '1')
      } catch {
        // Ignore storage quota errors
      }
    }
  }

  return (
    <section
      aria-label={t('preferences.page.todayPresence.welcomeTitle')}
      className="flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))] p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex flex-col gap-1.5">
        <h2 className="m-0 text-base font-semibold text-[rgb(var(--text-primary))]">
          {t('preferences.page.todayPresence.welcomeTitle')}
        </h2>
        {colleaguesHere.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-[rgb(var(--text-secondary))]">
            <span>{t('preferences.page.todayPresence.welcomeAlreadyHere')}</span>
            <span className="flex items-center gap-1.5">
              {colleaguesHere.slice(0, 4).map((c) => (
                <span key={c.userId} className="inline-flex items-center gap-1">
                  <Avatar name={c.name} src={personPicture('user', c.userId, c.avatarUrl)} size="xs" />
                  <span>{c.name}</span>
                </span>
              ))}
            </span>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Link
          to={step.to as never}
          className="inline-flex h-9 items-center rounded-lg bg-[rgb(var(--action-primary-bg))] px-3.5 text-sm font-medium text-[rgb(var(--action-primary-fg))] transition-opacity hover:opacity-90"
        >
          {step.label}
        </Link>
        <Button type="button" variant="ghost" size="sm" onClick={dismiss}>
          {t('preferences.page.todayPresence.welcomeDismiss')}
        </Button>
      </div>
    </section>
  )
}
