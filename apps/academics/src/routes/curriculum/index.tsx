/**
 * Curriculum module (/curriculum).
 *
 * - No `?tab=` (or `courses`): the courses by grade with their teachers
 *   (components/school/curriculum/CurriculumPage, AC-14), at every size.
 * - `?tab=grade-levels`: the grade map, grades down and subjects across.
 * - `?tab=standards`: the school's learning standards by subject and grade.
 *
 * The grade map and the standards are secondary views, opened from the
 * courses' ⋯ and pushed with "‹ Curriculum". Curriculum itself opens from the
 * Academics overview and leads back with "‹ Academics".
 */
import { useNavigate, useSearch } from '@tanstack/react-router'
import { AcademicsPage } from '../../components/common'
import { CurriculumPage } from '../../components/school/curriculum/CurriculumPage'
import { GradeMapTab } from '../../components/school/curriculum/GradeMapTab'
import { StandardsTab } from '../../components/school/curriculum/StandardsTab'
import { TabErrorBoundary } from '../../components/common/TabErrorBoundary'
import { useAcademicsI18n } from '../../lib/i18n'
import type { CurriculumModuleSearch } from '../../lib/school/curriculum-search'

export function CurriculumModule() {
  const search = useSearch({ strict: false }) as CurriculumModuleSearch
  if (search.tab === 'grade-levels' || search.tab === 'standards') return <CurriculumView tab={search.tab} />
  return <CurriculumPage />
}

function CurriculumView({ tab }: { tab: 'grade-levels' | 'standards' }) {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const title = t(tab === 'grade-levels' ? 'curriculum.views.gradeMap' : 'curriculum.views.standards')
  return (
    <AcademicsPage
      kind="pushed"
      title={title}
      back={{ label: t('curriculum.title'), href: '/academics/curriculum', onPress: () => void navigate({ to: '/curriculum', search: {} as never }) }}
      wide
    >
      <TabErrorBoundary tabName={title}>{tab === 'grade-levels' ? <GradeMapTab /> : <StandardsTab />}</TabErrorBoundary>
    </AcademicsPage>
  )
}
