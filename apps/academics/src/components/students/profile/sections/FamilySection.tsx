import { Users } from 'lucide-react'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import type { FamilyResponse, FamilySibling } from '@edforge/types'
import { EmptyState, HouseholdTree, SectionCard, ViewInLink, type HouseholdPerson, type HouseholdRole } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { relationshipLabel } from '../../../../lib/school/studentRecord'
import { gradeName } from '../../../school/curriculum/labels'
import type { Link } from './link'

type Guardian = NonNullable<StudentProfileResponseDto['guardians']>[number]

const HOUSEHOLD = new Set(['mother', 'father', 'guardian', 'grandparent', 'local_guardian'])
const MAX_GUARDIANS = 3

const fullName = (g: Pick<Guardian, 'firstName' | 'lastName'>) => [g.firstName, g.lastName].filter(Boolean).join(' ')
const digits = (s: string | undefined) => (s ?? '').replace(/\D/g, '').slice(-10)

/** Whether this guardian is the family's primary contact, who the school bills. */
function pays(g: Guardian, family: FamilyResponse | null): boolean {
  const c = family?.primaryContact
  if (!c) return false
  if (c.phone && g.phone && digits(c.phone) === digits(g.phone)) return true
  return !!c.name && c.name.trim().toLowerCase() === fullName(g).trim().toLowerCase()
}

export interface FamilySectionProps {
  student: StudentProfileResponseDto
  family: FamilyResponse | null
  siblings: readonly FamilySibling[]
  /** The family in the Families area, when the student has one. */
  families?: Link
  /** The student's own guardians screen. */
  guardians: Link
  /** Students drawn before the fold; fewer on a phone keeps every name whole. */
  maxStudents?: number
}

/**
 * The household as one tree: the guardians who live with the student on top,
 * the students at the school below, everyone else in a small row. Roles are
 * badges (main contact, pays fees, can pick up) and one sentence says who to
 * call first.
 */
export function FamilySection({ student, family, siblings, families, guardians, maxStudents = 3 }: FamilySectionProps) {
  const { t } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`studentsModule.phone.student.page.family.${key}`, o)
  const list = student.guardians ?? []

  const person = (g: Guardian, i: number): HouseholdPerson => {
    const roles: HouseholdRole[] = []
    if (g.isPrimary) roles.push('main')
    if (pays(g, family)) roles.push('pays')
    if (g.canPickup) roles.push('pickup')
    return { id: g.guardianId ?? `g${i}`, name: fullName(g), caption: relationshipLabel(g.relationship, t), roles }
  }
  const people = list.map(person)
  const top = people.filter((_, i) => list[i]!.isPrimary || HOUSEHOLD.has(list[i]!.relationship)).slice(0, MAX_GUARDIANS)
  const contacts = people.filter((p) => !top.includes(p))

  const students: HouseholdPerson[] = [
    { id: student.studentId, name: student.fullName, src: personPicture('student', student.studentId), caption: gradeName(student.currentGradeLevel, t), current: true },
    ...siblings
      .filter((s) => s.studentId !== student.studentId)
      .map((s) => ({ id: s.studentId, name: s.studentName, src: personPicture('student', s.studentId), caption: s.gradeLevel ? gradeName(s.gradeLevel, t) : undefined })),
  ]

  const main = people.find((p) => p.roles?.includes('main'))
  const payer = people.find((p) => p.roles?.includes('pays'))
  const first = (p: HouseholdPerson) => p.name.split(' ')[0] || p.name
  const summary = !main
    ? k('noMain')
    : !payer || payer === main
      ? k(payer ? 'mainAndPays' : 'mainOnly', { name: first(main) })
      : k('mainPays', { main: first(main), pays: first(payer) })

  const title = k('title')
  const link = families ?? guardians
  return (
    <SectionCard
      role="region"
      aria-label={title}
      title={title}
      footer={list.length ? <ViewInLink {...link}>{k(families ? 'viewFamilies' : 'viewGuardians')}</ViewInLink> : undefined}
    >
      {list.length > 0 ? (
      <HouseholdTree
        guardians={top}
        students={students}
        contacts={contacts}
        contactsLabel={k('others')}
        roleLabels={{ main: k('main'), pays: k('pays'), pickup: k('pickup') }}
        maxStudents={maxStudents}
        moreLabel={(count) => k('more', { count })}
        summary={summary}
      />
      ) : (
        <EmptyState
          size="inline"
          icon={<Users className="h-8 w-8 motion-safe:animate-pulse" aria-hidden="true" />}
          title={k('emptyTitle')}
          description={k('emptyBody')}
          action={<ViewInLink {...guardians}>{k('emptyAction')}</ViewInLink>}
        />
      )}
    </SectionCard>
  )
}
