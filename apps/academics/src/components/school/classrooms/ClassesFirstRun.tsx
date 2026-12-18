/**
 * Classes before the first section (classes/list.html `empty`): the list's
 * column heads with Nursery, Grade 1 and Grade 2 faint under them, and the one
 * step, Add grades and sections, which opens the school's grades-and-classes
 * setup. Without the right to add, only the words show.
 */
import { Plus, Presentation } from 'lucide-react'
import { useResourcePermissions } from '@edforge/abac'
import { appLinkClick } from '@edforge/config/school-context-channel'
import { EmptyListShape, EmptyState, buttonVariants } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'

const SETUP = '/academics/setup/classes'

export function ClassesFirstRun() {
  const { t } = useAcademicsI18n()
  const canAdd = useResourcePermissions('scheduling').create
  const k = (key: string) => t(`school.classrooms.firstRun.${key}`)
  return (
    <EmptyListShape
      columns={[k('columns.class'), k('columns.teacher'), k('columns.students'), k('columns.attendance')]}
      leads={[k('leads.one'), k('leads.two'), k('leads.three')]}
    >
      <EmptyState
        size="inline"
        icon={<Presentation />}
        title={k('title')}
        description={k('body')}
        action={
          canAdd ? (
            <a href={SETUP} onClick={appLinkClick(SETUP)} className={buttonVariants({ size: 'md' })}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {k('action')}
            </a>
          ) : undefined
        }
      />
    </EmptyListShape>
  )
}
