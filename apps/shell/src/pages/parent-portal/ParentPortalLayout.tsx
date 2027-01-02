/**
 * Parent Portal Layout
 *
 * Wraps all parent portal pages with children resolution and child selector.
 * Provides ParentPortalContext with the resolved children list and active child,
 * and makes every academics call below it act in the Parent role.
 */

import { createContext, useContext, useRef, useState, useEffect } from 'react'
import { Outlet, useRouterState } from '@tanstack/react-router'
import { useParentChildren, type ChildProfile } from '../../hooks/useParentChildren'
import { v2FrameOn } from '../../config/nav-v2'
import { hasV2Page } from '../../config/nav-v2-pages'
import { Skeleton, Button, EmptyState } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { ChevronDown, Users } from 'lucide-react'
import { RouteErrorBoundary } from '../../components/layout/ErrorBoundary'
import { PortalRoleProvider } from '../../lib/portal-role'
import { PortalAccessError } from '../portal-shared/PortalAccessError'
import { useOptionalShell } from '../../lib/shell-context'
import '../../styles/family-portal.css'
import '../../styles/family-portal-narrow.css'
import { useFontStylesheets } from '../../lib/font-stylesheets'

// ============================================================================
// CONTEXT
// ============================================================================

interface ParentPortalContextValue {
  children: ChildProfile[]
  activeChild: ChildProfile | null
  setActiveChildId: (studentId: string) => void
  /** The child the address names, if it names one. */
  namedChildId?: string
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
  const { children, isParent, isLoading, error, refetch } = useParentChildren()
  const shell = useOptionalShell()
  // Family Today shows every child at once, and so does the v2 Fees page; the picker is for the one-child pages.
  const path = useRouterState({ select: (s) => s.location.pathname.replace(/\/$/, '') })
  const onToday = path === '/parent-portal' || (path === '/parent-portal/fees' && v2FrameOn() && hasV2Page('family-fees', 'parent'))
  // A link from a child's card on Today names the child it is about.
  const asked = useRouterState({ select: (s) => (s.location.search as { child?: unknown }).child })
  const [activeChildId, setActiveChildId] = useState<string | null>(typeof asked === 'string' ? asked : null)

  // The first child, until one of theirs is named.
  useEffect(() => {
    if (children.length > 0 && !children.some((c) => c.studentId === activeChildId)) {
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

  // The children are only asked for once the account and school are known. A read of either
  // that failed means we can't tell, which is not the same as having none.
  const accountFailed = !isParent && shell?.profileLoadFailed
  const schoolsFailed = !shell?.activeSchool && shell?.schoolsLoadFailed
  if (children.length === 0 && (accountFailed || schoolsFailed)) {
    return (
      <PortalAccessError
        error={null}
        portal="parent"
        onRetry={accountFailed ? shell.retryProfileLoad : () => window.location.reload()}
      />
    )
  }

  if (children.length === 0) {
    return (
      <EmptyState
        size="page"
        icon={<Users />}
        title={t('noChildren.title')}
        description={t('noChildren.body')}
        action={<Button onClick={() => (window.location.href = '/home')}>{t('noChildren.home')}</Button>}
      />
    )
  }

  return (
    <PortalRoleProvider value="Parent">
      <ParentPortalContext.Provider value={{ children, activeChild, setActiveChildId, namedChildId: typeof asked === 'string' ? asked : undefined }}>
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
  const toggle = useRef<HTMLButtonElement>(null)
  const active = children.find((c) => c.studentId === activeChildId)

  return (
    <div className="px-6 pt-4 pb-0">
      <div
        className="relative"
        onKeyDown={(e) => {
          if (e.key !== 'Escape' || !isOpen) return
          setIsOpen(false)
          toggle.current?.focus()
        }}
      >
        <button
          ref={toggle}
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
          className="flex max-w-full flex-wrap items-center gap-x-2 px-3 py-2 text-left rounded-lg bg-[rgb(var(--background-secondary))] border border-[rgb(var(--border-primary))] hover:bg-[rgb(var(--background-tertiary))] transition-colors text-sm"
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
            <div className="absolute top-full left-0 mt-1 z-20 bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-primary))] rounded-lg shadow-lg min-w-[min(15rem,100%)] max-w-full">
              {children.map((child) => (
                <button
                  key={child.studentId}
                  type="button"
                  aria-current={child.studentId === activeChildId || undefined}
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
