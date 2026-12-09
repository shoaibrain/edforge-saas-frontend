/**
 * Parents & guardians, the people view of the Families tab
 * (/students?tab=families&view=people; the old ?tab=guardians lands here).
 * One row per adult from the school's contacts (Ed-Fi Contact, #1626): their
 * children, how to reach them, and their portal link.
 *
 * - To fix: missing phone, not on the portal and possible duplicates (two
 *   contacts sharing a phone or email) are chips with the server's counts;
 *   one at a time filters the list.
 * - A row the server still projects from a student's guardians
 *   (`source: 'projection'`, before its contact is back-filled) shows like any
 *   other and is marked "Not yet a contact"; it is never an error.
 * - Contacts show as the server sends them: masked for roles that may not
 *   see them in full, with a marker. Pages of 50, with the server's total.
 */
import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Search, ShieldX } from 'lucide-react'
import { Button, EmptyState, Flag, InlineAlert, PulseBand, PulseSection, SearchPill, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@edforge/ui'
import { readApiError } from '@edforge/api-client/errors'
import type { ContactResponseDto } from '@aibrains/shared-types'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { useDebounce } from '../../../hooks/useDebounce'
import { useContactTotal, useContacts } from '../../../hooks/useStudents'
import type { ContactListQuery } from '../../../services/academics.service'
import { GuardianContactMarker } from '../../students/profile/GuardianContactMarker'
import { GuardianLinkBadge } from '../../students/profile/GuardianLinkBadge'
import { gradeName } from '../curriculum/labels'
import { contactLink, emailOf, phoneOf } from '../../../lib/school/contacts'

type Translate = (key: string, values?: Record<string, unknown>) => string
type Fix = 'noPhone' | 'unlinked' | 'duplicates'

const TH = 'px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
const GRADE_CHIP = 'inline-flex h-5 items-center rounded-md bg-[rgb(var(--tint-soft))] px-1.5 text-2xs font-semibold text-[rgb(var(--tint-ink))]'
const STAFF_ONLY = new Set(['GUARDIAN_DIRECTORY_STAFF_ONLY', 'CONTACTS_STAFF_ONLY'])

const QUERY: Record<Fix, Omit<ContactListQuery, 'cursor' | 'limit'>> = {
  noPhone: { missingPhone: true },
  unlinked: { portalLink: 'unlinked' },
  duplicates: { mode: 'candidateMatches' },
}

export function GuardiansTab() {
  const { t } = useAcademicsI18n()
  const schoolId = useActiveSchoolId() || ''
  const [text, setText] = useState('')
  const [fix, setFix] = useState<Fix | null>(null)
  const search = useDebounce(text, 300).trim()
  const query = useMemo(() => ({ ...(search && { search }), ...(fix && QUERY[fix]) }), [search, fix])
  const filtered = !!search || !!fix

  const list = useContacts(schoolId, query)
  const rows = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data])
  const total = list.data?.pages[0]?.total ?? null
  const everyone = useContactTotal(schoolId, {}, filtered)
  const noPhone = useContactTotal(schoolId, { missingPhone: true })
  const unlinked = useContactTotal(schoolId, { portalLink: 'unlinked' })
  // Possible duplicates: the groups the server pairs by phone or email.
  const matches = useContacts(schoolId, QUERY.duplicates, fix !== 'duplicates')
  const groups = (fix === 'duplicates' ? list.data : matches.data)?.pages[0]?.candidateMatches ?? null
  // Under "possible duplicates", the contacts the server paired, side by side.
  const contacts = useMemo(() => {
    if (fix !== 'duplicates' || !groups) return rows
    const order = groups.flatMap((g) => g.keys)
    const at = new Map(order.map((k, i) => [k, i]))
    return rows.filter((c) => at.has(c.key)).sort((x, y) => at.get(x.key)! - at.get(y.key)!)
  }, [fix, groups, rows])
  const allTotal = filtered ? everyone.data ?? null : total
  const { code, status } = readApiError(list.error)

  if (list.isError && (STAFF_ONLY.has(code ?? '') || status === 403)) {
    return <EmptyState size="page" icon={<ShieldX className="h-6 w-6" aria-hidden="true" />} title={t('school.students.guardians.staffOnly')} description={t('school.students.guardians.staffOnlyBody')} />
  }

  const flags = [
    { fix: 'noPhone' as const, count: noPhone.data ?? 0, tone: 'gold' as const },
    { fix: 'unlinked' as const, count: unlinked.data ?? 0, tone: 'orange' as const },
    { fix: 'duplicates' as const, count: groups?.length ?? 0, tone: 'red' as const },
  ].filter((f) => f.count > 0 || fix === f.fix)

  const clear = () => {
    setText('')
    setFix(null)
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
          value={allTotal === null ? '—' : String(allTotal)}
          unit={t('school.students.guardians.hero.unit')}
          caption={t('school.students.guardians.hero.how')}
        />
        <PulseSection tone="orange" label={t('school.students.guardians.toFix')} caption={flags.length ? t('school.students.guardians.hero.pick') : t('school.students.hero.nothingToCheck')}>
          {flags.length > 0 && (
            <div role="group" aria-label={t('school.students.guardians.toFix')} className="flex flex-wrap gap-2">
              {flags.map((f) => (
                <Flag key={f.fix} tone={f.tone} count={f.count} label={t(`school.students.guardians.fix.${f.fix}`, { count: f.count })} pressed={fix === f.fix} onClick={() => setFix(fix === f.fix ? null : f.fix)} />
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
      </div>

      {list.isError && contacts.length > 0 && loadFailure}

      {list.isPending ? (
        <div className="h-96 animate-pulse rounded-2xl bg-[rgb(var(--background-tertiary))]" aria-busy="true" />
      ) : contacts.length === 0 && list.isError ? (
        loadFailure
      ) : contacts.length === 0 ? (
        <EmptyState
          className="rounded-2xl border border-dashed border-[rgb(var(--border-primary)/0.5)]"
          icon={<Search className="h-6 w-6" aria-hidden="true" />}
          title={filtered ? t('school.students.guardians.noMatch') : t('school.students.guardians.none')}
          description={filtered ? undefined : t('school.students.guardians.noneBody')}
          action={filtered ? <Button variant="outline" size="sm" onClick={clear}>{t('school.students.guardians.clear')}</Button> : undefined}
        />
      ) : (
        <ContactList contacts={contacts} t={t} />
      )}

      {contacts.length > 0 &&
        (list.hasNextPage ? (
          <p className="text-sm text-[rgb(var(--text-secondary))]" aria-live="polite">
            {t('school.students.guardians.partial', { count: contacts.length, total: total ?? contacts.length })}{' '}
            <Button variant="link" size="sm" className="h-auto px-0" onClick={() => void list.fetchNextPage()} isLoading={list.isFetchingNextPage}>
              {t('school.students.guardians.loadMore')}
            </Button>
          </p>
        ) : (
          <p className="px-1 text-sm text-[rgb(var(--text-secondary))]" aria-live="polite">{t('school.students.guardians.showing', { count: contacts.length })}</p>
        ))}
    </div>
  )
}

function ContactList({ contacts, t }: { contacts: readonly ContactResponseDto[]; t: Translate }) {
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
          {contacts.map((c) => {
            const name = `${c.firstName} ${c.lastSurname}`
            const phone = phoneOf(c)
            const email = emailOf(c)
            const restricted = c.studentAssociations.some((a) => a.contactRestricted)
            return (
              <TableRow key={c.key} data-source={c.source} className="border-t border-[rgb(var(--border-secondary))] align-top hover:bg-[rgb(var(--background-primary))]">
                <TableCell className="max-w-72 px-4 py-3">
                  <span className="flex flex-col gap-1">
                    <b className="font-semibold text-[rgb(var(--text-primary))]">{name}</b>
                    {phone || email ? (
                      <span className="text-xs text-[rgb(var(--text-secondary))]">{[phone, email].filter(Boolean).join(' · ')}</span>
                    ) : (
                      !c.contactMasked && <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.students.guardians.noContact')}</span>
                    )}
                    <GuardianContactMarker guardian={{ contactMasked: c.contactMasked, contactRestricted: restricted, phone, email }} className="w-fit" />
                    {c.source === 'projection' && <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.students.guardians.projection')}</span>}
                  </span>
                </TableCell>
                <TableCell className="px-4 py-3">
                  <ul className="flex flex-col gap-1.5" aria-label={t('school.students.guardians.childrenOf', { name })}>
                    {c.studentAssociations.map((s) => (
                      <li key={`${s.studentId}-${s.guardianId}`} className="flex flex-wrap items-center gap-2">
                        <Link to="/students/$studentId" params={{ studentId: s.studentId }} search={{ tab: 'family' }} className="font-medium text-[rgb(var(--text-primary))] hover:underline">
                          {s.studentName}
                        </Link>
                        {s.gradeLevel && <span className={GRADE_CHIP}>{gradeName(s.gradeLevel, t)}</span>}
                        <span className="text-xs text-[rgb(var(--text-secondary))]">{t(`school.students.relationship.${s.relation}`, { defaultValue: s.relation })}</span>
                      </li>
                    ))}
                  </ul>
                </TableCell>
                <TableCell className="px-4 py-3"><GuardianLinkBadge status={contactLink(c)} /></TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
