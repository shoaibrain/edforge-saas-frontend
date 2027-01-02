/** School papers (/people/documents): shaped by what the reader may open at this school. */
import { useContext } from 'react'
import { ABACContext, rolesAtSchool } from '@edforge/abac'
import type { DocumentActorRole } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { useFramePage } from '@edforge/config/dock-place'
import { LoadingState, NoAccess } from '@edforge/ui'
import { useActiveSchoolId } from '../stores/app.store'
import { maySeeSchoolPapers } from '../lib/people/school-papers'
import { SchoolPapers } from '../components/school-papers/SchoolPapers'

export default function SchoolPapersPage() {
  const schoolId = useActiveSchoolId()
  const { t } = useTranslation('people')
  const me = useContext(ABACContext)?.user
  useFramePage()
  if (!me || !schoolId) return <LoadingState />
  const roles = (me.globalRole === 'TenantAdmin' ? ['TenantAdmin'] : rolesAtSchool(me, schoolId)) as DocumentActorRole[]
  if (!maySeeSchoolPapers(roles)) return <NoAccess page={t('schoolPapers.title')} />
  return <SchoolPapers key={schoolId} schoolId={schoolId} roles={roles} />
}
