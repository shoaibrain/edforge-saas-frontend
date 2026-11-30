/**
 * The Guardians tab (/students?tab=guardians): the school's guardian
 * directory from the server, one entry per contact across the children (the
 * contact the school linked, else email, else phone), so one person shows
 * twice when their details differ between children. A band counts them and
 * flags links to check; the toolbar searches names, contacts and children on
 * the server and filters by portal link. Contacts show as the server sends
 * them: masked for roles that may not see them in full, with a marker, and
 * restricted guardians are marked. Pages of 50, with the server's total.
 */
import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Search, ShieldX } from 'lucide-react'
import { Button, EmptyState, Flag, InlineAlert, PillSelect, PulseBand, PulseSection, SearchPill, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@edforge/ui'
import { isCode } from '@edforge/api-client/errors'
import type { GuardianDirectoryItemDto, GuardianLinkStatus } from '@aibrains/shared-types'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { useDebounce } from '../../../hooks/useDebounce'
import { useGuardianDirectory, useGuardianTotal } from '../../../hooks/useStudents'
import { GuardianContactMarker } from '../../students/profile/GuardianContactMarker'
import { GuardianLinkBadge } from '../../students/profile/GuardianLinkBadge'
import { gradeName } from '../curriculum/labels'

type Translate = (key: string, values?: Record<string, unknown>) => string

const LINK_STATUSES: readonly GuardianLinkStatus[] = ['linked', 'invited', 'missing', 'failed']
const TH = 'px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
const GRADE_CHIP = 'inline-flex h-5 items-center rounded-md bg-[rgb(var(--tint-soft))] px-1.5 text-2xs font-semibold text-[rgb(var(--tint-ink))]'

export function GuardiansTab() {
  const { t } = useAcademicsI18n()
  const schoolId = useActiveSchoolId() || ''
  const [text, setText] = useState('')
  const [linkStatus, setLinkStatus] = useState<GuardianLinkStatus | null>(null)
  const search = useDebounce(text, 300).trim()
  const query = useMemo(() => ({ ...(search && { search }), ...(linkStatus && { linkStatus }) }), [search, linkStatus])
  const filtered = !!search || !!linkStatus

  const list = useGuardianDirectory(schoolId, query)
  const guardians = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data])
  const total = list.data?.pages[0]?.total ?? null
  const everyone = useGuardianTotal(schoolId, {}, filtered)
  const missing = useGuardianTotal(schoolId, { linkStatus: 'missing' })
  const failed = useGuardianTotal(schoolId, { linkStatus: 'failed' })
  const allTotal = filtered ? everyone.data ?? null : total
  const staffOnly = isCode(list.error, 'GUARDIAN_DIRECTORY_STAFF_ONLY')

  if (staffOnly) {
    return <EmptyState size="page" icon={<ShieldX className="h-6 w-6" aria-hidden="true" />} title={t('school.students.guardians.staffOnly')} description={t('school.students.guardians.staffOnlyBody')} />
  }

  const flags = [
    { status: 'missing' as const, count: missing.data ?? 0, tone: 'gold' as const },
    { status: 'failed' as const, count: failed.data ?? 0, tone: 'red' as const },
  ].filter((f) => f.count > 0)

  const clear = () => {
    setText('')
    setLinkStatus(null)
  }

  const retry = () => void (list.isFetchNextPageError ? list.fetchNextPage() : list.refetch())
  const loadFailure = (
    <InlineAlert variant="danger">
      <span className="flex flex-wrap items-center justify-between gap-3">
        {t('school.students.guardians.loadFailed')}
        <Button variant="outline" size="sm" onClick={retry}>{t('school.students.guardians.retry')}</Button>
      </span>
    </InlineAlert>
  )

  return (
    <div className="flex flex-col gap-4">
      <PulseBand label={t('school.students.guardians.heroLabel')}>
        <PulseSection
          tone="teal"
          label={t('school.students.guardians.hero.guardians')}
          value={allTotal === null ? '…' : String(allTotal)}
          unit={t('school.students.guardians.hero.unit')}
          caption={t('school.students.guardians.hero.how')}
        />
        <PulseSection tone="orange" label={t('school.students.hero.toCheck')} caption={flags.length ? t('school.students.guardians.hero.pick') : t('school.students.hero.nothingToCheck')}>
          {flags.length > 0 && (
            <div role="group" aria-label={t('school.students.hero.checkFlags')} className="flex flex-wrap gap-2">
              {flags.map((f) => (
                <Flag key={f.status} tone={f.tone} count={f.count} label={t(`school.students.guardians.check.${f.status}`, { count: f.count })} pressed={linkStatus === f.status} onClick={() => setLinkStatus(linkStatus === f.status ? null : f.status)} />
              ))}
            </div>
          )}
        </PulseSection>
      </PulseBand>

      <div className="flex flex-wrap items-center gap-2.5">
        <SearchPill
          className="w-full sm:w-80"
          value={text}
          onChange={setText}
          placeholder={t('school.students.guardians.search')}
          label={t('school.students.guardians.searchLabel')}
          clearLabel={t('school.students.guardians.clearSearch')}
        />
        <PillSelect
          label={t('school.students.guardians.portal')}
          value={linkStatus ?? ''}
          active={!!linkStatus}
         
          options={[{ value: '', label: t('school.students.guardians.all') }, ...LINK_STATUSES.map((s) => ({ value: s, label: t(`guardian.link.${s}`) }))]}
          onChange={(v) => setLinkStatus((v || null) as GuardianLinkStatus | null)}
        />
      </div>

      {list.isError && guardians.length > 0 && loadFailure}

      {list.isPending ? (
        <div className="h-96 animate-pulse rounded-2xl bg-[rgb(var(--background-tertiary))]" aria-busy="true" />
      ) : guardians.length === 0 && list.isError ? (
        loadFailure
      ) : guardians.length === 0 ? (
        <EmptyState
          className="rounded-2xl border border-dashed border-[rgb(var(--border-primary)/0.5)]"
          icon={<Search className="h-6 w-6" aria-hidden="true" />}
          title={filtered ? t('school.students.guardians.noMatch') : t('school.students.guardians.none')}
          description={filtered ? undefined : t('school.students.guardians.noneBody')}
          action={filtered ? <Button variant="outline" size="sm" onClick={clear}>{t('school.students.guardians.clear')}</Button> : undefined}
        />
      ) : (
        <GuardianList guardians={guardians} t={t} />
      )}

      {guardians.length > 0 &&
        (list.hasNextPage ? (
          <p className="text-sm text-[rgb(var(--text-secondary))]" aria-live="polite">
            {t('school.students.guardians.partial', { count: guardians.length, total: total ?? guardians.length })}{' '}
            <Button variant="link" size="sm" className="h-auto px-0" onClick={() => void list.fetchNextPage()} isLoading={list.isFetchingNextPage}>
              {t('school.students.guardians.loadMore')}
            </Button>
          </p>
        ) : (
          <p className="px-1 text-sm text-[rgb(var(--text-secondary))]" aria-live="polite">{t('school.students.guardians.showing', { count: guardians.length })}</p>
        ))}
    </div>
  )
}

function GuardianList({ guardians, t }: { guardians: readonly GuardianDirectoryItemDto[]; t: Translate }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
      <Table className="w-full border-collapse text-sm" aria-label={t('school.students.guardians.list')}>
        <TableHeader>
          <TableRow className="bg-[rgb(var(--background-primary))] text-left">
            <TableHead scope="col" className={TH}>{t('school.students.guardians.col.guardian')}</TableHead>
            <TableHead scope="col" className={TH}>{t('school.students.guardians.col.children')}</TableHead>
            <TableHead scope="col" className={TH}>{t('school.students.guardians.col.portal')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {guardians.map((g) => (
            <TableRow key={g.key} className="border-t border-[rgb(var(--border-secondary))] align-top hover:bg-[rgb(var(--background-primary))]">
              <TableCell className="max-w-72 px-4 py-3">
                <span className="flex flex-col gap-1">
                  <b className="font-semibold text-[rgb(var(--text-primary))]">{g.firstName} {g.lastName}</b>
                  {g.phone || g.email ? (
                    <span className="text-xs text-[rgb(var(--text-secondary))]">{[g.phone, g.email].filter(Boolean).join(' · ')}</span>
                  ) : (
                    !g.contactMasked && <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.students.guardians.noContact')}</span>
                  )}
                  <GuardianContactMarker guardian={g} className="w-fit" />
                </span>
              </TableCell>
              <TableCell className="px-4 py-3">
                <ul className="flex flex-col gap-1.5" aria-label={t('school.students.guardians.childrenOf', { name: `${g.firstName} ${g.lastName}` })}>
                  {g.students.map((s) => (
                    <li key={`${s.studentId}-${s.guardianId ?? ''}`} className="flex flex-wrap items-center gap-2">
                      <Link to="/students/$studentId" params={{ studentId: s.studentId }} search={{ tab: 'family' }} className="font-medium text-[rgb(var(--text-primary))] hover:underline">
                        {s.firstName} {s.lastName}
                      </Link>
                      <span className={GRADE_CHIP}>{gradeName(s.currentGradeLevel, t)}</span>
                      <span className="text-xs text-[rgb(var(--text-secondary))]">{t(`school.students.relationship.${s.relationship}`, { defaultValue: s.relationship })}</span>
                    </li>
                  ))}
                </ul>
              </TableCell>
              <TableCell className="px-4 py-3"><GuardianLinkBadge status={g.linkStatus} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
