/**
 * S4 One family on a phone (/students?tab=families&family=<id>, #717 plan
 * §4 B2): the children, each guardian once (from the children's records),
 * and, for someone who can see billing, the fee agreement and what the
 * family owes with a way to take a payment.
 *
 * Reads: the family list (shared with Families), the members, one record per
 * child, and the finance family summary and open invoices only with
 * billing:view. A family past the first 200 comes from a child's family read.
 */
import { useMemo } from 'react'
import { useQueries } from '@tanstack/react-query'
import { Phone } from 'lucide-react'
import { Avatar, EmptyState, GroupedList, ListRow, MobilePageFrame, MoreMenu, buttonVariants, lateSeverity } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { useResourcePermissions } from '@edforge/abac'
import { useSchoolDate, useSchoolSettings } from '@edforge/date-utils'
import { appLinkClick } from '@edforge/config/school-context-channel'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { useFamilyOpenInvoices, useFamilySummary } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { useActiveSchoolId } from '../../../../stores/app.store'
import { useFamilies, useFamilyMembers, useStudentFamily } from '../../../../hooks/useFamily'
import { studentKeys } from '../../../../hooks/useStudents'
import { getStudentAtSchool } from '../../../../services/academics.service'
import { householdGuardians, lateInvoices } from '../../../../lib/school/families'
import { fullName, statusGroup } from '../../../../lib/school/students'
import type { StudentWave1 } from '../../../../types/wave1'
import { gradeName } from '../../curriculum/labels'
import { FAMILY_LIST } from './PhoneFamilies'
import { usePush } from './push'

const WARN = 'text-[rgb(var(--state-warning-fg))]'
const MAX_CHILDREN = 12

export function PhoneFamily({ familyId }: { familyId: string }) {
  const { t, formatNumber } = useAcademicsI18n()
  const push = usePush()
  const schoolId = useActiveSchoolId() || ''
  const perms = useResourcePermissions('students')
  const canBill = useResourcePermissions('billing').view
  const settings = useSchoolSettings()
  const k = (key: string, o?: Record<string, unknown>) => t(`studentsModule.phone.family.${key}`, o)

  const list = useFamilies(schoolId, FAMILY_LIST)
  const members = useFamilyMembers(schoolId, familyId)
  const ids = useMemo(() => (members.data?.items ?? []).map((m) => m.studentId).slice(0, MAX_CHILDREN), [members.data])
  const listed = list.data?.items.find((f) => f.id === familyId)
  const viaChild = useStudentFamily(ids[0] ?? '', schoolId, { enabled: !listed && !list.isLoading && ids.length > 0 })
  const family = listed ?? (viaChild.data?.family?.id === familyId ? viaChild.data.family : undefined)

  const records = useQueries({
    queries: ids.map((id) => ({
      queryKey: studentKeys.atSchool(id, schoolId),
      queryFn: () => getStudentAtSchool(id, schoolId),
      enabled: !!schoolId,
      staleTime: 5 * 60 * 1000,
      retry: false,
    })),
  })
  const stamp = records.map((r) => r.dataUpdatedAt).join(',')
  const children = useMemo(
    () =>
      ids.map((id, i) => {
        const r = records[i]?.data
        const member = members.data?.items.find((m) => m.studentId === id)
        if (!r) return { studentId: id, name: member?.studentName ?? '', grade: '', number: null as string | null, status: 'active', record: null }
        const left = 'historical' in r
        return { studentId: id, name: r.fullName || fullName(r), grade: r.currentGradeLevel, number: r.studentNumber ?? null, status: left ? 'withdrawn' : (r as StudentWave1).status, record: left ? null : (r as StudentWave1) }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ids, stamp, members.data],
  )
  const guardians = useMemo(
    () => householdGuardians(children.flatMap((c) => (c.record ? [c.record] : [])), family?.primaryContact ?? null, (family as { payerContactId?: string | null } | undefined)?.payerContactId),
    [children, family],
  )

  const loading = members.isLoading || (list.isLoading && !family) || (viaChild.isLoading && !family)
  const firstChild = children[0]?.studentId
  const state = loading ? 'loading' : members.isError ? 'error' : 'ready'
  const more = [
    ...(perms.create && firstChild ? [{ label: k('addChild'), ...menuLink(push({ to: '/students/new', search: { sibling: firstChild } })) }] : []),
    ...(perms.edit && firstChild ? [{ label: k('addGuardian'), ...menuLink(push({ to: '/students/$studentId', params: { studentId: firstChild }, search: { tab: 'family' } })) }] : []),
  ]

  return (
    <MobilePageFrame
      title={family?.name ?? k('title')}
      subtitle={
        state === 'ready'
          ? [k('children', { count: ids.length, value: formatNumber(ids.length) }), k('guardians', { count: guardians.length, value: formatNumber(guardians.length) })].join(' · ')
          : undefined
      }
      chrome="pushed"
      back={{ label: k('back'), ...push({ to: '/students', search: { tab: 'families' } }) }}
      trailing={more.length ? <MoreMenu label={k('more')} items={more} /> : undefined}
      state={state}
      onRetry={() => void members.refetch()}
      errorTitle={k('error')}
    >
      {ids.length === 0 ? (
        <EmptyState size="card" title={k('empty')} />
      ) : (
        <>
          <GroupedList header={k('childrenHeader')}>
            {children.map((c) => {
              const group = statusGroup(c.status)
              return (
                <ListRow
                  key={c.studentId}
                  leading={<Avatar decorative name={c.name} src={personPicture('student', c.studentId)} size="md" className="ring-0" />}
                  title={c.name}
                  subtitle={[c.grade ? gradeName(c.grade, t) : '', c.number ? t('studentsModule.phone.number', { number: c.number }) : ''].filter(Boolean).join(' · ') || undefined}
                  status={group === 'left' || group === 'pending' || group === 'suspended' ? { tone: group === 'suspended' ? 'danger' : group === 'pending' ? 'warning' : 'neutral', label: t(`school.students.status.${group}`) } : undefined}
                  {...push({ to: '/students/$studentId', params: { studentId: c.studentId }, search: { family: familyId } })}
                />
              )
            })}
          </GroupedList>

          <GroupedList header={k('guardiansHeader')} footer={guardians.length === 0 ? k('noGuardians') : undefined}>
            {guardians.map((g) => (
              <ListRow
                key={g.key}
                leading={<Avatar decorative name={g.name} src={personPicture('user', g.guardianId)} size="md" className="ring-0" />}
                title={g.name}
                subtitle={
                  <>
                    {[relationship(g.relationship, t), g.billed ? k('billed') : '', g.hasPortalAccess ? k('parentApp') : ''].filter(Boolean).join(' · ')}
                    {!g.phone && !g.masked && !g.restricted && <span className={WARN}> · {k('noPhone')}</span>}
                    {g.restricted ? <span className={WARN}> · {t('guardian.contactRestricted')}</span> : g.masked && ` · ${k('contactHidden')}`}
                  </>
                }
                accessory="none"
                control={
                  g.phone ? (
                    <a
                      href={`tel:${g.phone}`}
                      aria-label={k('call', { name: g.name })}
                      className="grid h-11 w-11 place-items-center rounded-full text-[rgb(var(--tint))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
                    >
                      <Phone className="h-5 w-5" aria-hidden="true" />
                    </a>
                  ) : !g.masked && !g.restricted && perms.edit ? (
                    <a
                      {...linkOf(push({ to: '/students/$studentId', params: { studentId: g.studentId }, search: { tab: 'family' } }), true)}
                      className="inline-flex min-h-11 items-center rounded-full bg-[rgb(var(--tint-soft))] px-4 text-base font-semibold text-[rgb(var(--tint-ink))]"
                    >
                      {k('addPhone')}
                    </a>
                  ) : undefined
                }
              />
            ))}
          </GroupedList>

          {canBill && settings && <Fees familyId={familyId} childCount={ids.length} settings={settings} firstChild={firstChild} />}
        </>
      )}
    </MobilePageFrame>
  )
}

function Fees({ familyId, childCount, settings, firstChild }: { familyId: string; childCount: number; settings: ResolvedSettings; firstChild?: string }) {
  const { t, formatNumber, i18n } = useAcademicsI18n()
  const schoolId = useActiveSchoolId() || ''
  const { today } = useSchoolDate()
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const summary = useFamilySummary(schoolId, familyId)
  const open = useFamilyOpenInvoices(schoolId, familyId)
  const k = (key: string, o?: Record<string, unknown>) => t(`studentsModule.phone.family.${key}`, o)
  if (!summary.data) return null
  const owed = summary.data.totals.balance
  const late = open.data ? lateInvoices(open.data.openInvoices, today) : null
  const pay = `/finance/payments/record?familyId=${encodeURIComponent(familyId)}${firstChild ? `&studentId=${encodeURIComponent(firstChild)}` : ''}`
  const agreement = summary.data.agreement
  return (
    <GroupedList header={k('feesHeader')}>
      {agreement && <ListRow title={agreement.title} subtitle={k('agreementFor', { count: childCount, value: formatNumber(childCount) })} accessory="none" />}
      <ListRow
        title={owed > 0 ? k('owed', { count: childCount, amount: formatWhole(owed), value: formatNumber(childCount) }) : k('nothingOwed')}
        subtitle={
          late ? (
            <span className={lateSeverity(late.days) === 'danger' ? 'text-[rgb(var(--state-danger-fg))]' : WARN}>
              {[k('lateInvoices', { count: late.count, value: formatNumber(late.count) }), k('lateDays', { count: late.days, value: formatNumber(late.days) })].join(' · ')}
            </span>
          ) : undefined
        }
        accessory="none"
        control={
          owed > 0 ? (
            <a href={pay} onClick={appLinkClick(pay)} className={buttonVariants({ size: 'md' })}>
              {k('takePayment')}
            </a>
          ) : undefined
        }
      />
    </GroupedList>
  )
}

function relationship(r: string, t: (k: string) => string): string {
  const label = t(`school.students.relationship.${r}`)
  return label === `school.students.relationship.${r}` ? r : label
}

function menuLink(p: { href: string; onPress: () => void }) {
  return { href: p.href, onSelect: p.onPress }
}

/** A push as anchor props; `stop` keeps the row from also taking the tap. */
function linkOf(p: { href: string; onPress: () => void }, stop = false) {
  return {
    href: p.href,
    onClick: (e: { preventDefault: () => void; stopPropagation: () => void; metaKey: boolean; ctrlKey: boolean }) => {
      if (e.metaKey || e.ctrlKey) return
      e.preventDefault()
      if (stop) e.stopPropagation()
      p.onPress()
    },
  }
}
