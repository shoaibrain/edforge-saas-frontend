/**
 * StudentDashboard — V2
 *
 * Home page layout for students, migrated to V2 design system.
 *
 * Sprint 3 enhancements:
 * - 3.5a: V2 layout wrapper with motion container
 * - 3.5b: Student KPI tiles — DEFERRED (no student-specific API endpoints available)
 *         Backend task required: /academics/students/:id/attendance-summary
 *                                /academics/students/:id/grades-summary
 */

import { motion } from 'framer-motion'
import { HomeTitle } from './HomeTitle'
import { useTranslation } from '@edforge/i18n'

const prefersReducedMotion =
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const staggerContainer = prefersReducedMotion
  ? undefined
  : { visible: { transition: { staggerChildren: 0.06 } } }

interface StudentDashboardProps {
  schoolId: string | null
}

export function StudentDashboard({ schoolId }: StudentDashboardProps) {
  const { t } = useTranslation('dashboard')

  if (!schoolId) {
    return (
      <div className="py-16 text-center">
        <p className="text-sm text-[rgb(var(--text-tertiary))]">
          {t('homeV2.selectSchoolTeacher')}
        </p>
      </div>
    )
  }

  return (
    <motion.div
      className="flex flex-col gap-4 px-7 py-5 min-h-full bg-[rgb(var(--background-primary))]"
      variants={staggerContainer}
      initial={prefersReducedMotion ? undefined : 'hidden'}
      animate="visible"
    >
      <HomeTitle />
    </motion.div>
  )
}
