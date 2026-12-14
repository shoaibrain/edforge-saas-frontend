/**
 * Edit classroom — /classrooms/:sectionId/edit.
 */
import { useMemo } from 'react'
import { useParams, useNavigate, useSearch } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { z } from 'zod'
import { useActiveSchoolId } from '../../stores/app.store'
import { useSection } from '../../hooks/useSections'
import { ClassroomFormPage } from '../../components/classrooms/classroom-page/ClassroomFormPage'
import { useAcademicsI18n } from '../../lib/i18n'
import { classroomGuide, type ClassroomGuideSearch } from '../../lib/school/classroom-guide'

export function SectionEditPage() {
  const params = useParams({ strict: false }) as { sectionId?: string }
  const sectionId = params.sectionId || ''
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || ''
  const { t } = useAcademicsI18n()
  const search = useSearch({ strict: false }) as ClassroomGuideSearch

  const isValidId = useMemo(() => z.string().uuid().safeParse(sectionId).success, [sectionId])

  const { data: section, isLoading } = useSection({
    sectionId,
    schoolId,
    enabled: isValidId && !!schoolId,
  })

  if (isLoading) {
    return (
      <div className="min-h-full p-6">
        <div className="animate-pulse space-y-6 max-w-3xl">
          <div className="h-8 w-48 rounded bg-surface-secondary" />
          <div className="h-4 w-64 rounded bg-surface-secondary" />
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-32 rounded-xl bg-surface-secondary" />
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (!section) {
    return (
      <div className="min-h-full flex items-center justify-center p-6">
        <div className="text-center">
          <h2 className="text-lg font-semibold text-text-primary mb-2">{t('classrooms.empty.sectionNotFound')}</h2>
          <p className="text-sm text-text-secondary mb-4">
            {t('classrooms.empty.sectionNotFoundDescription')}
          </p>
          <button
            type="button"
            onClick={() => navigate({ to: '/classrooms', search: { tab: undefined } })}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[rgb(var(--action-primary-fg))] bg-[rgb(var(--action-primary-bg))] rounded-lg hover:bg-[rgb(var(--action-primary-bg-hover))] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('classrooms.actions.backToClassrooms')}
          </button>
        </div>
      </div>
    )
  }

  return <ClassroomFormPage key={section.sectionId} mode="edit" section={section} guide={classroomGuide(search, section.sectionId)} />
}
