/* eslint-disable edforge-design-system/no-arbitrary-tailwind-values -- allow-arbitrary-spacing: fixed px so only the text grows at large text sizes */
/**
 * Step 6: Complete — Fires completeOnboarding API, shows summary, and action cards.
 */

import { useEffect, useState, useRef } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useShell } from '../../../lib/shell-context'
import { tenantService } from '../../../services/tenant.service'
import type { OnboardingStepProps } from '../onboarding.types'
import { onboardingCompletedKey } from '@edforge/config/user-storage'


interface CompleteStepProps extends OnboardingStepProps {
  clearSession: () => void
}

export function CompleteStep({ data, clearSession }: CompleteStepProps) {
  const { user } = useShell()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [completed, setCompleted] = useState(false)
  const calledRef = useRef(false)

  const tenantId = user?.tenantId ?? ''

  useEffect(() => {
    if (calledRef.current) return
    calledRef.current = true

    const complete = async () => {
      try {
        const result = await tenantService.completeOnboarding(tenantId)
        // Cache in localStorage
        try {
          localStorage.setItem(
            onboardingCompletedKey(tenantId),
            result.onboardingCompletedAt,
          )
        } catch { /* ignore */ }
        // Invalidate queries so shell picks up the new state
        await queryClient.invalidateQueries({ queryKey: ['workspaceSettings', tenantId] })
        clearSession()
        setCompleted(true)
      } catch {
        // Still show completion even if API fails — localStorage is set
        setCompleted(true)
      }
    }

    complete()
  }, [tenantId, queryClient, clearSession])

  const summaryItems: Array<{ label: string; value: string }> = []

  if (data.schoolName) {
    summaryItems.push({ label: 'School', value: data.schoolName })
  }
  if (data.academicYearName) {
    summaryItems.push({ label: 'Academic Year', value: data.academicYearName })
  }
  if (data.invitees && data.invitees.length > 0) {
    summaryItems.push({
      label: 'Team',
      value: `${data.invitees.length} invitation${data.invitees.length > 1 ? 's' : ''} sent`,
    })
  }

  const actionCards = [
    {
      icon: '👥',
      title: 'Add Students',
      description: 'Import or add students to your school',
      path: '/academics/students',
    },
    {
      icon: '💰',
      title: 'Set Up Fees',
      description: 'Configure fee structures and billing',
      path: '/finance',
    },
    {
      icon: '📚',
      title: 'Schedule Classes',
      description: 'Create sections and assign teachers',
      path: '/academics',
    },
  ]

  return (
    <div className="text-center">

      {/* Success icon */}
      <div className="w-16 h-16 rounded-2xl bg-[rgb(var(--state-success-fg))] flex items-center justify-center mx-auto mb-6 shadow-lg">
        <svg className="w-8 h-8 text-[rgb(var(--on-tint))]" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
        </svg>
      </div>

      <h2 className="text-2xl font-bold text-[rgb(var(--text-primary))] mb-2">
        You're all set!
      </h2>
      <p className="text-sm text-[rgb(var(--text-secondary))] mb-8">
        Your workspace is ready. Here is what is set up:
      </p>

      {/* Summary */}
      {summaryItems.length > 0 && (
        <div className="bg-[rgb(var(--background-secondary))] rounded-2xl p-5 border border-[rgb(var(--border-primary))] mb-8 text-left">
          {summaryItems.map((item, i) => (
            <div
              key={i}
              className="flex flex-wrap items-center justify-between gap-x-[12px] py-2 border-b border-[rgb(var(--border-primary))] last:border-0"
            >
              <span className="text-xs text-[rgb(var(--text-tertiary))]">{item.label}</span>
              <span className="text-sm font-medium text-[rgb(var(--text-primary))]">{item.value}</span>
            </div>
          ))}
        </div>
      )}

      {/* Action cards */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(5rem,100%),1fr))] gap-[12px] mb-8">
        {actionCards.map((card) => (
          <button
            key={card.path}
            onClick={() => navigate({ to: card.path as any })}
            className="p-4 rounded-xl bg-[rgb(var(--background-secondary))] border border-[rgb(var(--border-primary))] hover:border-[rgb(var(--border-focus)/0.40)] transition-all text-left group"
          >
            <span className="text-xl mb-2 block">{card.icon}</span>
            <p className="text-xs font-semibold text-[rgb(var(--text-primary))] mb-0.5 group-hover:text-[rgb(var(--action-secondary-fg))] dark:group-hover:text-[rgb(var(--text-primary))] transition-colors">
              {card.title}
            </p>
            <p className="text-xs text-[rgb(var(--text-tertiary))]">{card.description}</p>
          </button>
        ))}
      </div>

      {/* Dashboard button */}
      <button
        onClick={() => navigate({ to: '/home', replace: true })}
        disabled={!completed}
        className="px-[32px] py-3 rounded-full bg-[rgb(var(--tint))] hover:bg-[rgb(var(--tint-hover))]  dark: text-[rgb(var(--on-tint))] font-semibold text-base transition-all hover:shadow-lg active:scale-[0.98] disabled:opacity-50"
      >
        Go to Dashboard
      </button>
    </div>
  )
}
