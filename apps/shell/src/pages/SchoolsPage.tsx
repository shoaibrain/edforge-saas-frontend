/**
 * `/schools` (#717 plan A2 T2, T2b; P-6, R4-6): the Schools hub on every
 * width for an organization admin with two or more schools. Phones show the
 * phone hub, tablet and desktop the wide hub. With one school: Your school on
 * a phone, This school in Settings on a wide screen (an admin with one school
 * never sees the hub). With none: adding the first school. Settings ›
 * Organization keeps the organization's settings only, so nothing here sends
 * the admin there. Anyone who is not an organization admin goes back to Today.
 */
import { Navigate } from '@tanstack/react-router'
import { MobilePageFrame, useBreakpoint } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useSchoolChoices } from '../hooks/useSchoolChoices'
import { HUB_FIGURES_MAX } from '../hooks/useSchoolPulses'
import { v2FrameOn } from '../config/nav-v2'
import { AllSchools } from './v2/schools/AllSchools'
import { SchoolsHub } from '../components/schools/phone/SchoolsHub'
import { OneSchool } from '../components/schools/phone/OneSchool'
import { BandSkeleton, WideSchoolsHub } from '../components/schools/wide/WideSchoolsHub'

const ADD_FIRST_SCHOOL = '/settings/organization/schools/new'

function PhoneSchools() {
  const { t } = useTranslation('nav')
  const { schools, activeSchool, isLoading } = useSchoolChoices()
  if (isLoading) return <MobilePageFrame chrome="root" title={t('phoneTabs.schools')} state="loading">{null}</MobilePageFrame>
  if (schools.length >= 2) return <SchoolsHub />
  const school = activeSchool ?? schools[0]
  if (!school) return <Navigate to={ADD_FIRST_SCHOOL} search={{ leaId: undefined } as never} replace />
  return <OneSchool school={school} />
}

function WideSchools() {
  const { schools, isLoading } = useSchoolChoices()
  // A loading state while the schools load, never a blank page (HQ audit).
  if (isLoading) return <BandSkeleton />
  if (schools.length >= 2) return <WideSchoolsHub />
  if (schools.length === 1) return <Navigate to="/settings/school" replace />
  return <Navigate to={ADD_FIRST_SCHOOL} search={{ leaId: undefined } as never} replace />
}

export default function SchoolsPage() {
  const layout = useBreakpoint()
  const { isTenantAdmin } = useSchoolChoices()
  const { schools } = useSchoolChoices()
  if (!isTenantAdmin) return <Navigate to="/home" replace />
  // Design 2 reads each school from the browser, which holds to ten (SC-9); above that the older hub lists them.
  if (v2FrameOn() && schools.length >= 2 && schools.length <= HUB_FIGURES_MAX) return <AllSchools />
  const isPhone = layout === 'phone'
  return isPhone ? <PhoneSchools /> : <WideSchools />
}
