/**
 * The family's classroom (AC-08 under errata E-14): a parent or a student
 * reads their class under their own Today, never under /academics, which is
 * staff-only. The Shell lazy-loads this entry (`@edforge/academics/family`)
 * on its Today routes and renders it inside its own router: this file reads
 * only the URL's search, never Academics' routes.
 */
import { useEffect, useMemo, useState } from 'react'
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query'
import { useSearch } from '@tanstack/react-router'
import { z } from 'zod'
import { readApiError } from '@edforge/api-client'
import { getSchoolContext, onSchoolChange, type SchoolContextPayload } from '@edforge/config/school-context-channel'
import { EmptyState, type MobilePageBack } from '@edforge/ui'
import { AcademicsPage } from './components/common'
import { ClassroomStreamPage, ClassroomStreamSkeleton } from './components/classrooms/stream/ClassroomStreamPage'
import { ClassesDenied } from './components/school/classes/ClassesStates'
import { gradeName } from './components/school/curriculum/labels'
import { useSection } from './hooks/useSections'
import { sectionTitle } from './lib/classroom-title'
import { useAcademicsI18n } from './lib/i18n'
import { useActiveSchoolId, useAppStore } from './stores/app.store'
import { setActingRole, type RoleContext } from './lib/api'

interface FamilyClassroomProps {
  sectionId: string
  persona: 'parent' | 'student'
  /** The pupil the page is for: a parent's child, or the signed-in student themself. Without it the page reads nothing. */
  childId?: string
  /** Back to the family's Today. */
  back: MobilePageBack
}

function useSchoolFromShell() {
  useEffect(() => {
    const { setActiveSchoolId, setActiveSchoolStatus } = useAppStore.getState()
    const take = ({ schoolId, schoolStatus }: Readonly<SchoolContextPayload>) => {
      if (!schoolId) return
      setActiveSchoolId(schoolId)
      setActiveSchoolStatus(schoolStatus)
    }
    take(getSchoolContext())
    return onSchoolChange(take)
  }, [])
}

/** Every academics read on this page acts in the family role; set before the first query starts. */
function useActingRole(role: RoleContext) {
  setActingRole(role)
  useEffect(() => {
    setActingRole(role)
    return () => setActingRole(undefined)
  }, [role])
}

export default function FamilyClassroom(props: FamilyClassroomProps) {
  const role: RoleContext = props.persona === 'parent' ? 'Parent' : 'Student'
  useActingRole(role)
  // Its own cache: a person who is also staff never sees staff-role answers here, nor leaves family-role ones behind.
  const outer = useQueryClient()
  const [client] = useState(() => new QueryClient({ defaultOptions: outer.getDefaultOptions() }))
  useSchoolFromShell()
  if (!props.childId) {
    return (
      <AcademicsPage kind="pushed" title={props.back.label} titleHidden back={props.back}>
        <ClassesDenied />
      </AcademicsPage>
    )
  }
  return (
    <QueryClientProvider client={client}>
      <FamilyClass {...props} childId={props.childId} />
    </QueryClientProvider>
  )
}

function FamilyClass({ sectionId, persona, childId, back }: FamilyClassroomProps & { childId: string }) {
  const { t } = useAcademicsI18n()
  const schoolId = useActiveSchoolId() || ''
  const search = useSearch({ strict: false }) as { view?: string }
  const validId = useMemo(() => z.string().uuid().safeParse(sectionId).success, [sectionId])
  const { data: section, isLoading, error, refetch } = useSection({ sectionId, schoolId, enabled: validId && !!schoolId })
  const status = readApiError(error).status

  if (status === 403) {
    return (
      <AcademicsPage kind="pushed" title={back.label} titleHidden back={back}>
        <ClassesDenied />
      </AcademicsPage>
    )
  }
  if (isLoading) return <ClassroomStreamSkeleton />
  if (validId && error && status !== 404) {
    return (
      <AcademicsPage kind="pushed" wide title={back.label} titleHidden back={back} state="error" errorTitle={t('classrooms.stream.error')} onRetry={() => void refetch()}>
        {null}
      </AcademicsPage>
    )
  }
  if (!section) {
    return (
      <AcademicsPage kind="pushed" title={back.label} titleHidden back={back}>
        <EmptyState size="page" className="mx-auto max-w-lg" title={t('classrooms.empty.sectionNotFound')} description={t('classrooms.empty.sectionNotFoundDescription')} />
      </AcademicsPage>
    )
  }

  return (
    <ClassroomStreamPage
      section={section}
      schoolId={schoolId}
      persona={persona}
      childId={childId}
      title={sectionTitle(section, (code) => gradeName(code, t))}
      view={search.view === 'progress' ? 'progress' : 'stream'}
      canPost={false}
      canTake={false}
      back={back}
    />
  )
}

