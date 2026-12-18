/**
 * Curriculum before the first course (curriculum/courses.html `empty`): the
 * list's column heads with English, Nepali and Mathematics faint under them,
 * and Add a course. The review's Copy from last year waits on a copy endpoint
 * the API does not have, so the help names adding one by one only.
 */
import { BookOpen, Plus } from 'lucide-react'
import { Button, EmptyListShape, EmptyState } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'

export function CoursesFirstRun({ year, onAdd }: { year?: string; onAdd?: () => void }) {
  const { t } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`school.curriculum.firstRun.${key}`, o)
  return (
    <EmptyListShape
      columns={[k('columns.course'), k('columns.grade'), k('columns.periods'), k('columns.teacher')]}
      leads={[k('leads.one'), k('leads.two'), k('leads.three')]}
    >
      <EmptyState
        size="inline"
        icon={<BookOpen />}
        title={year ? k('title', { year }) : t('school.curriculum.emptyTitle')}
        description={k('body')}
        action={
          onAdd ? (
            <Button onClick={onAdd}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {k('action')}
            </Button>
          ) : undefined
        }
      />
    </EmptyListShape>
  )
}
