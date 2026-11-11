/**
 * TeacherDetailDrawer Component
 *
 * Slide-over drawer showing teacher profile and assigned sections.
 */

import { useMemo } from 'react'
import { Drawer, useRetainedValue } from '@edforge/ui'
import {
  Mail,
  Phone,
  BookOpen,
  Users,
  Calendar,
  GraduationCap,
} from 'lucide-react'
import { useSections, flattenSectionPages } from '../../hooks'
import { useActiveSchoolId } from '../../stores/app.store'
import { useAcademicsI18n } from '../../lib/i18n'

// ============================================================================
// TYPES
// ============================================================================

interface StaffMember {
  staffId?: string
  userId?: string
  firstName: string
  lastSurname?: string
  lastName?: string
  email?: string
  phone?: string
  role?: string
  employmentStatus?: string
  status?: string
  hireDate?: string
}

interface TeacherDetailDrawerProps {
  member: StaffMember | null
  onClose: () => void
}

// ============================================================================
// COMPONENT
// ============================================================================

export function TeacherDetailDrawer({ member: memberProp, onClose }: TeacherDetailDrawerProps) {
  // Opens on a member; keeps showing the last one through the close transition.
  const member = useRetainedValue(memberProp)
  const { t, formatNumber, formatDate, enumLabel } = useAcademicsI18n()
  const schoolId = useActiveSchoolId() || ''
  const teacherId = member?.staffId || member?.userId || ''

  // Fetch teacher's sections
  const { data: sectionsData, isLoading: sectionsLoading } = useSections({
    schoolId,
    filters: { teacherId, isActive: true },
    enabled: !!teacherId && !!schoolId && !!member,
  })

  const sections = useMemo(() => flattenSectionPages(sectionsData), [sectionsData])

  const fullName = member
    ? `${member.firstName} ${member.lastSurname || member.lastName || ''}`
    : ''

  return (
    <Drawer
      open={!!memberProp}
      onClose={onClose}
      title={t('teachersModule.drawer.title')}
      size="md"
    >
      {member && (
        <div className="space-y-6">
          {/* Profile Header */}
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-[rgb(var(--state-info-bg)/0.20)] to-[rgb(var(--state-info-bg)/0.14)] flex items-center justify-center">
              <GraduationCap className="w-7 h-7 text-[rgb(var(--state-info-fg))]" />
            </div>
            <div>
              <h4 className="text-lg font-semibold text-text-primary">{fullName}</h4>
              <p className="text-sm text-text-secondary capitalize">
                {member.role ? enumLabel('teachersModule.roles', member.role) : t('teachersModule.roles.staff')}
              </p>
            </div>
          </div>

          {/* Contact Info */}
          <div className="space-y-3">
            <h5 className="text-xs font-semibold text-text-tertiary uppercase tracking-wider">
              {t('teachersModule.drawer.contactInformation')}
            </h5>
            {member.email && (
              <div className="flex items-center gap-3 text-sm">
                <Mail className="w-4 h-4 text-text-tertiary" />
                <span className="text-text-primary">{member.email}</span>
              </div>
            )}
            {member.phone && (
              <div className="flex items-center gap-3 text-sm">
                <Phone className="w-4 h-4 text-text-tertiary" />
                <span className="text-text-primary">{member.phone}</span>
              </div>
            )}
            {member.hireDate && (
              <div className="flex items-center gap-3 text-sm">
                <Calendar className="w-4 h-4 text-text-tertiary" />
                <span className="text-text-primary">
                  {t('teachersModule.drawer.hiredOn', { date: formatDate(member.hireDate) })}
                </span>
              </div>
            )}
          </div>

          {/* Assigned Sections */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h5 className="text-xs font-semibold text-text-tertiary uppercase tracking-wider">
                {t('teachersModule.drawer.assignedSections')}
              </h5>
              <span className="text-xs text-text-tertiary">
                {t('teachersModule.drawer.sectionCount', {
                  count: sections.length,
                  value: formatNumber(sections.length),
                })}
              </span>
            </div>

            {sectionsLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="h-14 bg-surface-secondary rounded-lg animate-pulse" />
                ))}
              </div>
            ) : sections.length === 0 ? (
              <div className="py-6 text-center">
                <BookOpen className="w-8 h-8 mx-auto text-text-tertiary mb-2" />
                <p className="text-sm text-text-secondary">{t('teachersModule.drawer.noSections')}</p>
              </div>
            ) : (
              <div className="space-y-2">
                {sections.map((section) => (
                  <div
                    key={section.sectionId}
                    className="p-3 bg-surface-secondary rounded-lg border border-border-secondary"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-text-primary">
                          {section.courseName || section.courseCode || t('teachersModule.drawer.sectionFallback')}
                        </p>
                        <p className="text-xs text-text-tertiary">
                          {t('teachersModule.drawer.sectionTitle', { section: section.sectionNumber })}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-text-tertiary">
                        <Users className="w-3.5 h-3.5" />
                        {section.currentEnrollment}/{section.maxEnrollment}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Drawer>
  )
}
