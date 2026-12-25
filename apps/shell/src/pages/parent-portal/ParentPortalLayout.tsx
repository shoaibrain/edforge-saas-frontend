/**
 * Parent Portal Layout
 *
 * Wraps all parent portal pages with children resolution and child selector.
 * Provides ParentPortalContext with the resolved children list and active child,
 * and makes every academics call below it act in the Parent role.
 */

import { createContext, useContext, useState, useEffect } from 'react'
import { Outlet, useRouterState } from '@tanstack/react-router'
import { useParentChildren, type ChildProfile } from '../../hooks/useParentChildren'
import { useAllStudentInvoices } from '../../hooks/useAllStudentInvoices'
import { useAppStore } from '../../stores/app.store'
import { Skeleton, Button } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { AlertTriangle, ChevronDown } from 'lucide-react'
import { RouteErrorBoundary } from '../../components/layout/ErrorBoundary'
import { PortalRoleProvider } from '../../lib/portal-role'
import { PortalAccessError } from '../portal-shared/PortalAccessError'
import '../../styles/family-portal.css'
import { useFontStylesheets } from '../../lib/font-stylesheets'

// ============================================================================
// CONTEXT
// ============================================================================

interface ParentPortalContextValue {
  children: ChildProfile[]
  activeChild: ChildProfile | null
  setActiveChildId: (studentId: string) => void
}

const ParentPortalContext = createContext<ParentPortalContextValue | null>(null)

export function useParentPortal() {
  const ctx = useContext(ParentPortalContext)
  if (!ctx) throw new Error('useParentPortal must be used inside ParentPortalLayout')
  return ctx
}

// ============================================================================
// LAYOUT COMPONENT
// ============================================================================

export default function ParentPortalLayout() {
  useFontStylesheets('geist', 'fraunces')
  const { t } = useTranslation('portal')
  const { children, isLoading, error, refetch } = useParentChildren()
  // Family Today shows every child at once; the picker is for the one-child pages.
  const onToday = useRouterState({ select: (s) => s.location.pathname.replace(/\/$/, '') === '/parent-portal' })
  const onFees = useRouterState({ select: (s) => s.location.pathname.replace(/\/$/, '') === '/parent-portal/fees' })
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const [activeChildId, setActiveChildId] = useState<string | null>(null)

  // Auto-select first child
  useEffect(() => {
    if (children.length > 0 && !activeChildId) {
      setActiveChildId(children[0].studentId)
    }
  }, [children, activeChildId])

  const activeChild = children.find((c) => c.studentId === activeChildId) ?? null

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <Skeleton className="h-64" />
      </div>
    )
  }

  if (error) {
    return <PortalAccessError error={error} portal="parent" onRetry={() => void refetch()} />
  }

  if (children.length === 0) {
    return (
      <div className="min-h-96 flex items-center justify-center p-6">
        <div className="text-center max-w-md">
          <div className="w-16 h-16 rounded-2xl bg-[rgb(var(--state-warning-bg))] flex items-center justify-center mx-auto mb-6">
            <AlertTriangle className="w-8 h-8 text-[rgb(var(--state-warning-fg))]" />
          </div>
          <h1 className="text-xl font-semibold text-[rgb(var(--text-primary))] mb-2">{t('noChildren.title')}</h1>
          <p className="text-sm text-[rgb(var(--text-secondary))] mb-8">{t('noChildren.body')}</p>
          <Button onClick={() => (window.location.href = '/home')}>{t('noChildren.home')}</Button>
        </div>
      </div>
    )
  }

  return (
    <PortalRoleProvider value="Parent">
      <ParentPortalContext.Provider value={{ children, activeChild, setActiveChildId }}>
        {onFees &&
          activeChild &&
          children
            .filter((c) => c.studentId !== activeChild.studentId)
            .map((c) => <SiblingBills key={c.studentId} schoolId={schoolId ?? ''} studentId={c.studentId} />)}
        {/* Family Today is built on the shell kit; the other portal pages keep the older portal look until they are rebuilt. */}
        <div data-family-portal={onToday ? undefined : 'true'}>
          {/* Child selector (shown when parent has multiple children) */}
          {children.length > 1 && !onToday && (
            <ChildSelector
              children={children}
              activeChildId={activeChildId}
              onSelect={setActiveChildId}
            />
          )}
          <RouteErrorBoundary>
            <Outlet />
          </RouteErrorBoundary>
        </div>
      </ParentPortalContext.Provider>
    </PortalRoleProvider>
  )
}

/** The frame's figure on Fees counts every child's open bills; the page reads only the child on screen. */
function SiblingBills({ schoolId, studentId }: { schoolId: string; studentId: string }) {
  useAllStudentInvoices(schoolId, studentId)
  return null
}

// ============================================================================
// CHILD SELECTOR
// ============================================================================

function ChildSelector({
  children,
  activeChildId,
  onSelect,
}: {
  children: ChildProfile[]
  activeChildId: string | null
  onSelect: (id: string) => void
}) {
  const [isOpen, setIsOpen] = useState(false)
  const active = children.find((c) => c.studentId === activeChildId)

  return (
    <div className="px-6 pt-4 pb-0">
      <div className="relative">
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[rgb(var(--background-secondary))] border border-[rgb(var(--border-primary))] hover:bg-[rgb(var(--background-tertiary))] transition-colors text-sm"
        >
          <span className="font-medium text-[rgb(var(--text-primary))]">
            {active ? `${active.firstName} ${active.lastName}` : 'Select child'}
          </span>
          {active?.gradeLevel && (
            <span className="text-[rgb(var(--text-secondary))]">
              Grade {active.gradeLevel}
            </span>
          )}
          <ChevronDown className={`w-4 h-4 text-[rgb(var(--text-tertiary))] transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </button>

        {isOpen && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setIsOpen(false)} />
            <div className="absolute top-full left-0 mt-1 z-20 bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-primary))] rounded-lg shadow-lg min-w-60">
              {children.map((child) => (
                <button
                  key={child.studentId}
                  onClick={() => {
                    onSelect(child.studentId)
                    setIsOpen(false)
                  }}
                  className={`w-full text-left px-4 py-3 hover:bg-[rgb(var(--background-secondary))] transition-colors first:rounded-t-lg last:rounded-b-lg ${
                    child.studentId === activeChildId
                      ? 'bg-[rgb(var(--background-secondary))]'
                      : ''
                  }`}
                >
                  <p className="text-sm font-medium text-[rgb(var(--text-primary))]">
                    {child.firstName} {child.lastName}
                  </p>
                  {child.gradeLevel && (
                    <p className="text-xs text-[rgb(var(--text-secondary))]">
                      Grade {child.gradeLevel}
                    </p>
                  )}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
