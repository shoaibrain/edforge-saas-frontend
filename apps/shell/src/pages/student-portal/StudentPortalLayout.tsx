/**
 * Student Portal Layout
 *
 * Wraps all student portal pages with identity resolution.
 * Provides StudentPortalContext with the resolved studentId and profile
 * so child pages don't need to individually resolve identity, and makes
 * every academics call below it act in the Student role.
 */

import { createContext, useContext } from 'react'
import { Outlet } from '@tanstack/react-router'
import { useStudentIdentity } from '../../hooks/useStudentIdentity'
import { Skeleton, Button } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { AlertTriangle } from 'lucide-react'
import { RouteErrorBoundary } from '../../components/layout/ErrorBoundary'
import { PortalRoleProvider } from '../../lib/portal-role'
import { PortalAccessError } from '../portal-shared/PortalAccessError'
import '../../styles/family-portal.css'
import { useFontStylesheets } from '../../lib/font-stylesheets'

// ============================================================================
// CONTEXT
// ============================================================================

interface StudentPortalContextValue {
  studentId: string
  studentProfile: {
    studentId: string
    firstName: string
    lastName: string
    email: string
    gradeLevel?: string
    enrollmentStatus?: string
    schoolId: string
    [key: string]: unknown
  }
}

const StudentPortalContext = createContext<StudentPortalContextValue | null>(null)

export function useStudentPortal() {
  const ctx = useContext(StudentPortalContext)
  if (!ctx) throw new Error('useStudentPortal must be used inside StudentPortalLayout')
  return ctx
}

// ============================================================================
// LAYOUT COMPONENT
// ============================================================================

export default function StudentPortalLayout() {
  useFontStylesheets('geist', 'fraunces')
  const { t } = useTranslation('portal')
  const { studentId, studentProfile, isStudent, isLoading, error, refetch } = useStudentIdentity()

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
    return <PortalAccessError error={error} portal="student" onRetry={() => void refetch()} />
  }

  if (!studentId || !studentProfile) {
    return (
      <div className="min-h-96 flex items-center justify-center p-6">
        <div className="text-center max-w-md">
          <div className="w-16 h-16 rounded-2xl bg-[rgb(var(--state-warning-bg))] flex items-center justify-center mx-auto mb-6">
            <AlertTriangle className="w-8 h-8 text-[rgb(var(--state-warning-fg))]" />
          </div>
          <h1 className="text-xl font-semibold text-[rgb(var(--text-primary))] mb-2">{t('noStudent.title')}</h1>
          <p className="text-sm text-[rgb(var(--text-secondary))] mb-8">{t('noStudent.body')}</p>
          {/* A student's Home is this page, so the button would only reload it. */}
          {!isStudent && <Button onClick={() => (window.location.href = '/home')}>{t('noStudent.home')}</Button>}
        </div>
      </div>
    )
  }

  return (
    <PortalRoleProvider value="Student">
      <StudentPortalContext.Provider value={{ studentId, studentProfile }}>
        <div data-family-portal="true">
          <RouteErrorBoundary>
            <Outlet />
          </RouteErrorBoundary>
        </div>
      </StudentPortalContext.Provider>
    </PortalRoleProvider>
  )
}
