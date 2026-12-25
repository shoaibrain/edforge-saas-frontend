/**
 * The Families tab (/students?tab=families): one hero band (households,
 * reachable by phone, what to check), sibling suggestions that someone
 * reviews before anything links, and a card per family with its primary
 * contact and the children still at school.
 *
 * Suggestions come from a guardian the students share (phone, or name and
 * relationship, since the list leaves phones out). "Not a family" is stored
 * on the server for the school, with who and when, and is not suggested
 * again. Typing two characters searches households on the server, by
 * guardian phone or name, child name, student number or family name; a
 * matched child in no family shows as a household of one. With families off
 * the cards give way to a short notice and the suggestions still show.
 */
import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Download, Home, Phone, Search } from 'lucide-react'
import { toast } from 'sonner'
import { Button, InlineAlert, Input, cn, Avatar } from '@edforge/ui'
import { useResourcePermissions } from '@edforge/abac'
import { readApiError } from '@edforge/api-client/errors'
import type { StudentResponseDto } from '@aibrains/shared-types'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { downloadCsv } from '../../../lib/school/classrooms'
import { noGuardianPhone, siblingSuggestions, statusGroup, type SiblingSuggestion } from '../../../lib/school/students'
import { familiesToCsv, familySearchViews, familyStats, familyViews, linkPlan, matchesSize, sharedGuardian, type FamilySize } from '../../../lib/school/families'
import { useAddFamilyMember, useCreateFamily, useDismissSiblings, useFamilySearch, useSiblingDismissals } from '../../../hooks/useFamily'
import { useDebounce } from '../../../hooks/useDebounce'
import { GuardianContactMarker } from '../../students/profile/GuardianContactMarker'
import { Flag, PulseBand, PulseSection } from '@edforge/ui'
import { gradeName } from '../curriculum/labels'
import { useStudentsData } from './useStudentsData'

type Focus = 'suggest' | 'no_phone' | 'no_guardian' | null

const SIZES: readonly FamilySize[] = ['all', 'multi', 'single']
const SUGGESTIONS_SHOWN = 5

const GRADE_CHIP = 'inline-flex h-5 items-center rounded-md bg-[rgb(var(--tint-soft))] px-1.5 text-2xs font-semibold text-[rgb(var(--tint-ink))]'

function seg(on: boolean): string {
  return cn(
    'inline-flex h-8 items-center rounded-lg px-2.5 text-sm',
    on ? 'bg-[rgb(var(--background-secondary))] font-semibold text-[rgb(var(--text-primary))] shadow-sm' : 'font-medium text-[rgb(var(--text-secondary))]',
  )
}

function relationshipLabel(r: string, t: (k: string) => string): string {
  const label = t(`school.students.relationship.${r}`)
  return label === `school.students.relationship.${r}` ? r : label
}

/** Each guardian once, with the relationship: the same person can be listed as father and as guardian. */
function guardianList(s: StudentResponseDto, t: (k: string) => string): string {
  const seen = new Set<string>()
  const out: string[] = []
  for (const g of s.guardians ?? []) {
    const name = `${g.firstName} ${g.lastName}`
    const key = `${name.toLowerCase()}|${g.relationship}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(`${name} (${relationshipLabel(g.relationship, t)})`)
  }
  return out.join(' · ')
}

function parentNames(s: StudentResponseDto | undefined, t: (k: string, v?: Record<string, unknown>) => string): string {
  const names = [...new Set((s?.guardians ?? []).filter((g) => g.relationship === 'father' || g.relationship === 'mother').map((g) => `${g.firstName} ${g.lastName}`))]
  return names.join(t('school.students.families.and'))
}

/** A refused family read or write in plain words; unknown codes keep the server's message. */
function familyRefusal(err: unknown, t: (k: string) => string): string {
  const { code, message } = readApiError(err)
  if (code === 'SIBLING_DISMISSAL_NEEDS_TWO') return t('school.students.families.refusal.needsTwo')
  if (code === 'STUDENT_NOT_FOUND') return t('school.students.families.refusal.studentGone')
  if (code === 'FAMILIES_STAFF_ONLY' || code === 'FAMILY_SEARCH_STAFF_ONLY') return t('school.students.families.refusal.staffOnly')
  if (code === 'FAMILY_CONTACT_REQUIRED') return t('family.contactRequired')
  return message
}

export function FamiliesTab() {
  const { t } = useAcademicsI18n()
  const schoolId = useActiveSchoolId() || ''
  const perms = useResourcePermissions('students')
  const data = useStudentsData(schoolId)
  const [query, setQuery] = useState('')
  const [size, setSize] = useState<FamilySize>('all')
  const [focus, setFocus] = useState<Focus>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [linking, setLinking] = useState<string | null>(null)
  const [allSuggestions, setAllSuggestions] = useState(false)
  const createFamily = useCreateFamily(schoolId)
  const addMember = useAddFamilyMember(schoolId)
  const dismissals = useSiblingDismissals(schoolId)
  const dismiss = useDismissSiblings(schoolId)
  const term = useDebounce(query, 300).trim()
  const searching = data.familiesOn && term.length >= 2
  const found = useFamilySearch(schoolId, term, { enabled: searching })
  const dismissed = useMemo(() => new Set((dismissals.data?.items ?? []).map((d) => d.key)), [dismissals.data])

  const byId = useMemo(() => new Map(data.students.map((s) => [s.studentId, s])), [data.students])
  const views = useMemo(() => (data.familiesOn ? familyViews(data.families, data.students) : []), [data.familiesOn, data.families, data.students])
  const stats = useMemo(() => familyStats(views, data.students), [views, data.students])
  // Wait for the stored "not a family" choices, so a dismissed suggestion never flashes up.
  const suggestions = useMemo(
    () => (dismissals.isLoading ? [] : siblingSuggestions(data.students, data.familyOf, data.duplicates, dismissed)),
    [dismissals.isLoading, data.students, data.familyOf, data.duplicates, dismissed],
  )
  const hits = useMemo(() => familySearchViews(found.data?.pages.flatMap((p) => p.items) ?? []), [found.data])
  const shown = (searching ? hits : views).filter((f) => matchesSize(f, size))
  const current = data.students.filter((s) => statusGroup(s.status) !== 'left')
  const toCheck = focus === 'no_guardian' ? current.filter((s) => (s.guardians ?? []).length === 0) : focus === 'no_phone' ? current.filter((s) => noGuardianPhone(s) === true) : []

  const notFamily = (sug: SiblingSuggestion) =>
    dismiss.mutate(sug.studentIds, {
      onSuccess: () => {
        setOpen(null)
        toast.success(t('school.students.families.dismissed'))
      },
      onError: (err) => toast.error(familyRefusal(err, t)),
    })

  const link = async (sug: SiblingSuggestion, key: string) => {
    const plan = linkPlan(sug.studentIds, data.familyOf)
    if (plan.kind === 'conflict' || linking) return
    setLinking(key)
    try {
      let familyId: string
      if (plan.kind === 'add') {
        familyId = plan.familyId
      } else {
        const kids = sug.studentIds.map((id) => byId.get(id)).filter((s): s is StudentResponseDto => !!s)
        const g = sharedGuardian(kids)
        const fam = await createFamily.mutateAsync({
          schoolId,
          name: t('school.students.add.familyOf', { name: kids[0]?.lastName ?? '' }),
          primaryContact: { name: g ? `${g.firstName} ${g.lastName}` : kids[0]?.lastName ?? '', phone: g?.phone || undefined },
        })
        familyId = fam.id
      }
      for (const id of plan.studentIds) await addMember.mutateAsync({ familyId, data: { studentId: id } })
      setOpen(null)
    } catch {
      // The hooks toast the error; whatever linked stays linked and shows on reload.
    } finally {
      setLinking(null)
    }
  }

  const exportContacts = () =>
    downloadCsv(
      familiesToCsv(shown, {
        headers: [t('school.students.families.csv.family'), t('school.students.families.csv.contact'), t('school.students.families.csv.phone'), t('school.students.families.csv.student'), t('school.students.csv.grade')],
        grade: (g) => gradeName(g, t),
      }),
      'family-contacts.csv',
    )

  const flags: { key: Exclude<Focus, null>; count: number; tone: 'gold' | 'red' }[] = [
    { key: 'suggest' as const, count: suggestions.length, tone: 'gold' as const },
    ...(stats.noPhone !== null ? [{ key: 'no_phone' as const, count: stats.noPhone, tone: 'gold' as const }] : []),
    { key: 'no_guardian' as const, count: stats.noGuardian, tone: 'red' as const },
  ].filter((f) => f.count > 0)

  const loading = data.loading.roster || data.loading.families || (searching && found.isLoading)

  return (
    <div className="flex flex-col gap-4">
      <PulseBand label={t('school.students.families.heroLabel')}>
        <PulseSection
          tone="teal"
          label={t('school.students.families.hero.families')}
          value={loading ? '…' : data.familiesOn ? String(stats.households) : '—'}
          unit={data.familiesOn ? t('school.students.families.hero.households', { count: stats.households, students: stats.inFamilies }) : t('school.students.families.hero.off')}
          caption={data.familiesOn ? t('school.students.families.hero.multi', { count: stats.multi }) : undefined}
        />
        <PulseSection
          tone="blue"
          label={t('school.students.families.hero.reachable')}
          value={stats.reachable === null ? '—' : `${stats.reachable}%`}
          unit={t('school.students.families.hero.reachableUnit')}
          caption={stats.reachable === null ? undefined : t('school.students.families.hero.reachableHow')}
        />
        <PulseSection tone="orange" label={t('school.students.hero.toCheck')} caption={flags.length ? t('school.students.families.hero.pick') : t('school.students.hero.nothingToCheck')}>
          {flags.length > 0 && (
            <div role="group" aria-label={t('school.students.hero.checkFlags')} className="flex flex-wrap gap-2">
              {flags.map((f) => (
                <Flag key={f.key} tone={f.tone} count={f.count} label={t(`school.students.families.check.${f.key}`, { count: f.count })} pressed={focus === f.key} onClick={() => setFocus(focus === f.key ? null : f.key)} />
              ))}
            </div>
          )}
        </PulseSection>
      </PulseBand>

      {focus !== 'no_phone' && focus !== 'no_guardian' && (
        <>
          <div className="flex flex-wrap items-center gap-2.5">
            <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('school.students.families.searchPlaceholder')} aria-label={t('school.students.families.searchLabel')} prefix={<Search className="h-4 w-4" aria-hidden="true" />} className="w-96" />
            <div role="group" aria-label={t('school.students.families.sizeLabel')} className="inline-flex gap-0.5 rounded-xl bg-[rgb(var(--background-tertiary))] p-1">
              {SIZES.map((v) => (
                <button key={v} type="button" aria-pressed={size === v} onClick={() => setSize(v)} className={seg(size === v)}>
                  {t(`school.students.families.size.${v}`)}
                </button>
              ))}
            </div>
            <span className="flex-1" />
            <Button variant="outline" onClick={exportContacts} disabled={shown.length === 0}>
              <Download className="h-4 w-4" aria-hidden="true" />
              {t('school.students.families.export')}
            </Button>
          </div>

          {suggestions.length > 0 && (
            <section aria-labelledby="fam-sug-h" className="flex flex-col gap-2 rounded-2xl bg-[rgb(var(--state-warning-bg)/0.5)] p-4">
              <div className="flex flex-wrap items-baseline gap-2">
                <h2 id="fam-sug-h" className="text-sm font-bold text-[rgb(var(--state-warning-fg))]">{t('school.students.families.suggestTitle')}</h2>
                <span className="text-xs text-[rgb(var(--text-secondary))]">{t('school.students.families.suggestSub')}</span>
              </div>
              {(allSuggestions ? suggestions : suggestions.slice(0, SUGGESTIONS_SHOWN)).map((sug) => {
                const key = sug.studentIds.join(',')
                const kids = sug.studentIds.map((id) => byId.get(id)).filter((s): s is StudentResponseDto => !!s)
                const g = sharedGuardian(kids)
                const plan = linkPlan(sug.studentIds, data.familyOf)
                const names = kids.map((k) => `${k.firstName} ${k.lastName} (${gradeName(k.currentGradeLevel, t)})`)
                return (
                  <div key={key} className="flex flex-col gap-3 rounded-xl bg-[rgb(var(--background-secondary))] px-4 py-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="flex -space-x-2" aria-hidden="true">
                        {kids.slice(0, 3).map((k) => (
                          <span key={k.studentId} className="rounded-full ring-2 ring-[rgb(var(--background-secondary))]">
                            <Avatar personKind="student" personId={k.studentId} name={`${k.firstName} ${k.lastName}`} size="xs" />
                          </span>
                        ))}
                      </span>
                      <span className="min-w-0 flex-1 text-sm text-[rgb(var(--text-primary))]">
                        {t(sug.reason === 'phone' ? 'school.students.families.sharePhone' : 'school.students.families.shareGuardian', {
                          names: names.length > 1 ? `${names.slice(0, -1).join(', ')}${t('school.students.families.and')}${names[names.length - 1]}` : names.join(''),
                          guardian: sug.reason === 'phone' ? (g ? `${g.firstName} ${g.lastName}` : '') : parentNames(kids[0], t),
                        })}
                      </span>
                      <span className="flex gap-1.5">
                        <Button size="sm" variant="outline" aria-expanded={open === key} onClick={() => setOpen(open === key ? null : key)}>
                          {open === key ? t('school.students.add.hide') : t('school.students.families.review')}
                        </Button>
                        {perms.edit && data.familiesOn && (
                          <Button size="sm" variant="ghost" disabled={dismiss.isPending} onClick={() => notFamily(sug)}>{t('school.students.families.notFamily')}</Button>
                        )}
                      </span>
                    </div>
                    {open === key && (
                      <div className="flex flex-col gap-3 border-t border-[rgb(var(--border-secondary))] pt-3" role="region" aria-label={t('school.students.families.review')}>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                          {kids.map((k) => (
                            <div key={k.studentId} className="flex flex-col gap-1 rounded-xl bg-[rgb(var(--background-primary))] p-3 text-sm">
                              <span className="flex items-center gap-2">
                                <Link to="/students/$studentId" params={{ studentId: k.studentId }} search={{ tab: 'family' }} className="font-semibold text-[rgb(var(--text-primary))] hover:underline">
                                  {k.firstName} {k.lastName}
                                </Link>
                                <span className={GRADE_CHIP}>{gradeName(k.currentGradeLevel, t)}</span>
                              </span>
                              <span className="text-xs text-[rgb(var(--text-tertiary))]">{k.studentNumber}{data.familyOf.get(k.studentId) ? ` · ${data.familyOf.get(k.studentId)?.name}` : ''}</span>
                              <span className="text-xs text-[rgb(var(--text-secondary))]">{guardianList(k, t) || t('school.students.ql.noGuardian')}</span>
                            </div>
                          ))}
                        </div>
                        {!data.familiesOn ? (
                          <span className="text-sm text-[rgb(var(--text-secondary))]">{t('school.students.families.offLink')}</span>
                        ) : plan.kind === 'conflict' ? (
                          <span className="text-sm text-[rgb(var(--text-secondary))]">{t('school.students.families.conflict', { families: plan.families.join(t('school.students.families.and')) })}</span>
                        ) : (
                          perms.edit && (
                            <Button size="sm" className="self-start" disabled={linking !== null} onClick={() => link(sug, key)}>
                              {plan.kind === 'add' ? t('school.students.families.addTo', { family: plan.familyName }) : t('school.students.families.link')}
                            </Button>
                          )
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
              {suggestions.length > SUGGESTIONS_SHOWN && (
                <Button size="sm" variant="ghost" className="self-start" aria-expanded={allSuggestions} onClick={() => setAllSuggestions(!allSuggestions)}>
                  {allSuggestions ? t('school.students.families.showFewer') : t('school.students.families.showAll', { count: suggestions.length })}
                </Button>
              )}
            </section>
          )}

          {focus !== 'suggest' &&
            (!data.familiesOn ? (
              <p role="note" className="rounded-2xl bg-[rgb(var(--background-secondary))] px-5 py-4 text-sm text-[rgb(var(--text-secondary))]">
                <b className="text-[rgb(var(--text-primary))]">{t('school.students.families.offTitle')}</b> {t('school.students.families.offBody')}
              </p>
            ) : searching && found.isError ? (
              <InlineAlert variant="danger">
                <span className="flex flex-wrap items-center justify-between gap-3">
                  {t('school.students.families.searchFailed', { reason: familyRefusal(found.error, t) })}
                  <Button variant="outline" size="sm" onClick={() => void found.refetch()}>{t('school.students.families.retry')}</Button>
                </span>
              </InlineAlert>
            ) : loading ? (
              <p className="text-sm text-[rgb(var(--text-tertiary))]">{t(searching ? 'school.students.families.searching' : 'school.students.families.loading')}</p>
            ) : shown.length === 0 ? (
              <p className="rounded-2xl bg-[rgb(var(--background-secondary))] px-5 py-6 text-center text-sm text-[rgb(var(--text-secondary))]">
                {searching ? t('school.students.families.noMatch') : views.length === 0 ? t('school.students.families.none') : t('school.students.families.noneOfSize')}
              </p>
            ) : (
              <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label={t('school.students.families.list')}>
                {shown.map((f) => (
                  <li key={f.familyId} className="flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-4">
                    <div className="flex items-center gap-2.5">
                      <span className="grid h-9 w-9 place-items-center rounded-xl bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]" aria-hidden="true"><Home className="h-4 w-4" /></span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <b className="truncate font-bold text-[rgb(var(--text-primary))]">{f.name}</b>
                        <span className="text-xs text-[rgb(var(--text-secondary))]">
                          {f.inFamily === false ? t('school.students.families.notInFamily') : t('school.students.families.children', { count: f.children.length })}
                          {f.inFamily !== false && f.children.length > 1 && ` · ${t('school.students.families.billedTogether')}`}
                        </span>
                      </span>
                    </div>
                    {f.matchedOn && f.matchedOn.length > 0 && (
                      <span className="text-xs font-semibold text-[rgb(var(--tint-ink))]">{t('school.students.families.matchedOn', { what: f.matchedOn.map((m) => t(`school.students.families.match.${m}`)).join(', ') })}</span>
                    )}
                    <div className="flex items-center gap-2.5 rounded-xl bg-[rgb(var(--tint-soft)/0.6)] px-3 py-2 text-sm">
                      <span className="flex min-w-0 flex-1 flex-col">
                        <b className="truncate font-semibold text-[rgb(var(--text-primary))]">{f.contact.name}</b>
                        <span className="text-xs text-[rgb(var(--text-secondary))]">{t('school.students.families.primaryContact')}</span>
                      </span>
                      {f.contact.masked || f.contact.restricted ? (
                        <GuardianContactMarker guardian={f.contact.restricted ?? { contactMasked: true }} />
                      ) : f.contact.phone ? (
                        <a href={`tel:${f.contact.phone}`} className="inline-flex items-center gap-1.5 font-semibold text-[rgb(var(--tint-ink))] hover:underline">
                          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                          {f.contact.phone}
                        </a>
                      ) : (
                        <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.students.ql.noPhone')}</span>
                      )}
                    </div>
                    <ul className="flex flex-col gap-1.5" aria-label={t('school.students.families.childrenOf', { family: f.name })}>
                      {f.children.map((c) => (
                        <li key={c.studentId} className="flex items-center gap-2.5 text-sm">
                          <Avatar personKind="student" personId={c.studentId} name={`${c.firstName} ${c.lastName}`} size="xs" />
                          <Link to="/students/$studentId" params={{ studentId: c.studentId }} search={{ tab: 'family' }} className="min-w-0 flex-1 truncate font-medium text-[rgb(var(--text-primary))] hover:underline">
                            {c.firstName} {c.lastName}
                          </Link>
                          <span className={GRADE_CHIP}>{gradeName(c.currentGradeLevel, t)}</span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            ))}
          {focus !== 'suggest' && searching && found.hasNextPage && (
            <p className="text-sm text-[rgb(var(--text-secondary))]" aria-live="polite">
              {t('school.students.families.partial', { count: hits.length, total: found.data?.pages[0]?.total ?? hits.length })}{' '}
              <Button variant="link" size="sm" className="h-auto px-0" onClick={() => void found.fetchNextPage()} isLoading={found.isFetchingNextPage}>
                {t('school.students.families.loadMore')}
              </Button>
            </p>
          )}
        </>
      )}

      {(focus === 'no_phone' || focus === 'no_guardian') && (
        <section aria-labelledby="fam-check-h" className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <h2 id="fam-check-h" className="text-sm font-bold text-[rgb(var(--text-primary))]">{t(`school.students.families.check.${focus}`, { count: toCheck.length })}</h2>
            <span className="flex-1" />
            <Button size="sm" variant="ghost" onClick={() => setFocus(null)}>{t('school.students.families.backToFamilies')}</Button>
          </div>
          <ul className="flex flex-col divide-y divide-[rgb(var(--border-secondary))] rounded-2xl bg-[rgb(var(--background-secondary))]">
            {toCheck.map((s) => (
              <li key={s.studentId} className="flex items-center gap-2.5 px-4 py-2.5 text-sm">
                <Avatar personKind="student" personId={s.studentId} name={`${s.firstName} ${s.lastName}`} size="xs" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <b className="truncate font-semibold text-[rgb(var(--text-primary))]">{s.firstName} {s.lastName}</b>
                  <span className="text-xs text-[rgb(var(--text-tertiary))]">{s.studentNumber}</span>
                </span>
                <span className={GRADE_CHIP}>{gradeName(s.currentGradeLevel, t)}</span>
                <Link to="/students/$studentId" params={{ studentId: s.studentId }} search={{ tab: 'family' }} className="text-sm font-semibold text-[rgb(var(--tint-ink))] hover:underline">
                  {t('school.students.families.addGuardian')}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
