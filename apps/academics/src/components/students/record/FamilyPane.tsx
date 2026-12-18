/**
 * The record's Family and health: the guardians (staff call them from here),
 * the health note for the roles that may read it (the others see only that
 * there is one), the emergency contacts and the home address.
 */
import { HeartPulse, Lock, MapPin, Phone, ShieldCheck } from 'lucide-react'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { Avatar, ListRow, cn, focusRing } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import { relationshipLabel, type RecordSees } from '../../../lib/school/studentRecord'
import { Banner, RecordGroup } from './RecordParts'

type Address = NonNullable<NonNullable<StudentProfileResponseDto['contactInfo']>['address']>

function addressLine(a: Address | undefined): string {
  if (!a) return ''
  const ward = a.municipality && a.wardNumber ? `${a.municipality} ${a.wardNumber}` : a.municipality
  return [a.street1, a.street2, ward, a.city, a.district].filter(Boolean).join(', ')
}

const telOf = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`

function CallButton({ phone, label }: { phone: string; label: string }) {
  const { t } = useAcademicsI18n()
  return (
    <a href={telOf(phone)} aria-label={label} className={cn('inline-flex min-h-9 items-center gap-1.5 rounded-full bg-background-tertiary px-3.5 text-sm font-semibold text-text-primary no-underline', focusRing)}>
      <Phone className="h-4 w-4" aria-hidden="true" />
      {t('studentRecord.actions.call')}
    </a>
  )
}

export function FamilyPane({ student, sees }: { student: StudentProfileResponseDto; sees: RecordSees }) {
  const { t } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`studentRecord.${key}`, o)
  const guardians = student.guardians ?? []
  const med = student.medicalInfo
  const list = (v: readonly string[] | undefined) => (v?.length ? v.join(', ') : null)
  const health = med
    ? [
        { key: 'conditions', icon: HeartPulse, value: list(med.conditions) },
        { key: 'allergies', icon: ShieldCheck, value: list(med.allergies) ?? k('family.noneKnown') },
        { key: 'medications', icon: HeartPulse, value: list(med.medications) },
        { key: 'dietary', icon: HeartPulse, value: list(med.dietaryRestrictions) },
        { key: 'notes', icon: HeartPulse, value: med.notes?.trim() || null },
      ].filter((h): h is { key: string; icon: typeof HeartPulse; value: string } => !!h.value)
    : []
  const home = addressLine(student.contactInfo?.address)
  const first = student.firstName || student.fullName

  const guardiansGroup = (
    <RecordGroup title={k('family.guardians')}>
      {guardians.length ? (
        guardians.map((g, i) => {
          const name = `${g.firstName} ${g.lastName}`.trim()
          const relation = relationshipLabel(g.relationship, t)
          return (
            <ListRow
              key={g.guardianId ?? i}
              leading={<Avatar decorative name={name} personId={g.guardianId} className="h-10 w-10 text-base" />}
              title={name}
              subtitle={g.phone ? k('family.relation', { relation, phone: g.phone }) : relation}
              control={sees.family && g.phone ? <CallButton phone={g.phone} label={k('actions.callWho', { name })} /> : undefined}
            />
          )
        })
      ) : (
        <ListRow title={k('family.noGuardians')} />
      )}
    </RecordGroup>
  )
  const emergency = (student.emergencyContacts ?? []).length > 0 && (
    <RecordGroup title={k('family.emergency')}>
      {(student.emergencyContacts ?? []).map((c, i) => (
        <ListRow
          key={i}
          initials={c.name}
          title={c.name}
          subtitle={k('family.emergencyLine', { relation: relationshipLabel(c.relationship, t), phone: c.phone })}
          control={sees.family ? <CallButton phone={c.phone} label={k('actions.callWho', { name: c.name })} /> : undefined}
        />
      ))}
    </RecordGroup>
  )
  const homeGroup = home && (
    <RecordGroup title={k('family.home')}>
      <ListRow icon={MapPin} title={home} />
    </RecordGroup>
  )
  const healthGroup =
    health.length === 0 ? null : sees.health ? (
      <RecordGroup title={k('family.health')}>
        {health.map((h) => (
          <ListRow key={h.key} icon={h.icon} title={k(`family.${h.key}`)} subtitle={h.value} />
        ))}
      </RecordGroup>
    ) : (
      <section className="mb-6">
        <Banner tone="neutral" icon={<Lock className="h-4 w-4" />}>
          {k('family.locked', { name: first })}
        </Banner>
      </section>
    )

  return (
    <div className="grid grid-cols-1 items-start gap-x-6 md:grid-cols-2">
      <div>
        {guardiansGroup}
        {homeGroup}
      </div>
      <div>
        {healthGroup}
        {emergency}
      </div>
    </div>
  )
}
