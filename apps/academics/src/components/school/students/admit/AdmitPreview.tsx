import { Wallet } from 'lucide-react'
import { AreaTile, Avatar, IdCard, cn, type IdCardField } from '@edforge/ui'
import { useCurrency } from '@edforge/types/use-currency'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { ageFits, usualAges } from '../../../../lib/school/admission'
import { ageOn } from '../../../../lib/school/students'
import { usePhotoUrl, useSchoolBrand } from './usePaper'
import { CARD, CheckMark, Group, GroupHead, Row } from './AdmitParts'
import type { Admission } from './useAdmission'
import type { AdmitWords } from './words'

export type Device = 'phone' | 'ipad' | 'desktop'

/** The student ID card as it will print, from what the form holds so far. */
export function AdmitIdCard({ a, w, device, studentNumber, schoolId }: { a: Admission; w: AdmitWords; device: Device; studentNumber?: string; schoolId: string }) {
  const brand = useSchoolBrand(schoolId)
  const photo = usePhotoUrl(a.papersOn ? a.papers.photo : undefined)
  if (!brand) return null
  const d = a.draft
  const single = (a.sections?.length ?? 0) === 1
  const onAdmit = w.t('admit.preview.onAdmit')
  const fields: IdCardField[] = [
    { label: w.t('admit.preview.class'), value: a.section ? w.className(d.gradeLevel, a.section.letter, single) : d.gradeLevel && studentNumber ? w.grade(d.gradeLevel) : onAdmit },
    { label: w.t('admit.preview.studentId'), value: studentNumber ?? onAdmit },
    { label: w.t('admit.preview.born'), value: d.dateOfBirth ? w.date(d.dateOfBirth) : '' },
  ]
  const g = a.linked && a.match ? { name: `${a.match.guardian.firstName} ${a.match.guardian.lastName}`, rel: a.match.guardian.relationship } : d.guardianName.trim() ? { name: d.guardianName.trim(), rel: d.guardianRelationship } : null
  const back: IdCardField[] = [
    { label: w.t('admit.preview.guardian'), value: g ? (g.rel ? `${g.name}, ${w.relLower(g.rel)}` : g.name) : '—' },
    { label: w.t('admit.preview.mobile'), value: d.guardianPhone ? w.phone(d.guardianPhone) : '—' },
  ]
  return (
    <IdCard
      brand={brand}
      kind="student"
      name={`${d.firstName} ${d.lastName}`.trim()}
      photoUrl={photo}
      fields={fields}
      back={back}
      side={device === 'phone' ? 'front' : 'both'}
      width={device === 'phone' ? 320 : device === 'ipad' ? 300 : 340}
    />
  )
}

export function AdmitPreview({ a, w, device, schoolId }: { a: Admission; w: AdmitWords; device: Device; schoolId: string }) {
  const { formatWhole } = useCurrency({ ...SYSTEM_DEFAULTS, ...getSchoolContext().resolvedSettings })
  const d = a.draft
  const first = d.firstName.trim() || w.t('admit.preview.theChild')
  const name = `${d.firstName.trim()} ${d.lastName.trim()}`.trim()
  const single = (a.sections?.length ?? 0) === 1
  const roster = a.roster ?? []
  const shownMates = roster.slice(0, 4)
  const more = Math.max(0, (a.rosterTotal ?? roster.length) - shownMates.length)
  const fees = a.admissionFees
  const sib = a.match?.sibling
  return (
    <div className="flex flex-col gap-3">
      <GroupHead>{w.t('admit.preview.title')}</GroupHead>
      <AdmitIdCard a={a} w={w} device={device} schoolId={schoolId} />
      <div className={cn(CARD, 'p-4')}>
        {a.section ? (
          <>
            <div className="text-phone-subhead font-semibold text-text-primary">{w.t('admit.preview.attendance', { cls: w.classCode(d.gradeLevel, a.section.letter, single) })}</div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {shownMates.map((m) => (
                <Avatar key={m.studentId} name={m.studentName ?? ''} personId={m.studentId} personKind="student" size="md" decorative />
              ))}
              <span className="rounded-full ring-2 ring-tint ring-offset-2 ring-offset-background-secondary animate-slide-up">
                <Avatar name={name || first} personKind="student" size="md" decorative />
              </span>
              {more > 0 && <span className="text-phone-footnote text-text-secondary">{w.t('admit.preview.more', { n: w.digits(more) })}</span>}
            </div>
            {a.section.teacherName && <p className="m-0 mt-2 text-phone-footnote leading-4.5 text-text-secondary">{w.t('admit.preview.teacherSees', { teacher: a.section.teacherName, name: first })}</p>}
          </>
        ) : (
          <p className="m-0 text-phone-subhead leading-5 text-text-secondary">{w.t('admit.preview.chooseSection', { name: first })}</p>
        )}
      </div>
      <Group>
        <Row
          lead={<Avatar name={a.linked && sib ? `${sib.firstName} ${sib.lastName}` : ''} personId={a.linked && sib ? sib.studentId : undefined} personKind="student" size="md" decorative />}
          title={a.linked && sib ? w.t('admit.preview.linked', { name: `${sib.firstName} ${sib.lastName}`, grade: sib.gradeLevel ? w.grade(sib.gradeLevel) : '' }) : d.familyAnswer === 'different' || (a.lookup === 'done' && !a.match) ? w.t('admit.preview.newFamily') : w.t('admit.preview.noFamily')}
          sub={a.linked ? w.t('admit.preview.linkedSub') : d.familyAnswer === 'different' || (a.lookup === 'done' && !a.match) ? w.t('admit.preview.newFamilySub') : w.t('admit.preview.noFamilySub')}
        />
        <div className="border-b border-separator px-4 py-2.5 last:border-b-0">
          <AreaTile area="finance" icon={Wallet}>
            <span className="block text-phone-subhead font-semibold leading-5 text-text-primary">{fees && fees.lines.length > 0 ? w.t('admit.preview.fees', { amount: formatWhole(fees.total) }) : w.t('admit.preview.feesLater')}</span>
            {fees && fees.lines.length > 0 && <span className="block text-phone-footnote leading-4.5 text-text-secondary">{w.t('admit.preview.feesSub')}</span>}
          </AreaTile>
        </div>
      </Group>
      {device !== 'phone' && a.phase === 'form' && <Checks a={a} w={w} />}
    </div>
  )
}

/** The checks the form runs, beside it on wide screens. */
function Checks({ a, w }: { a: Admission; w: AdmitWords }) {
  const d = a.draft
  const rows: { key: string; title: string; sub?: string; bad?: boolean }[] = []
  const g = a.match?.guardian
  if (a.lookup === 'failed') rows.push({ key: 'fam', title: w.t('admit.checks.familyFailed'), sub: w.t('admit.checks.familyFailedSub'), bad: true })
  else if (a.lookup === 'done' && g) rows.push({ key: 'fam', title: w.t('admit.checks.familyFound'), sub: w.t('admit.checks.familyFoundSub', { name: `${g.firstName} ${g.lastName}`, count: (a.match?.otherChildren ?? 0) + 1, n: w.digits((a.match?.otherChildren ?? 0) + 1) }) })
  else if (a.lookup === 'done') rows.push({ key: 'fam', title: w.t('admit.checks.familyNone'), sub: w.t('admit.checks.familyNoneSub') })
  else rows.push({ key: 'fam', title: w.t('admit.checks.familyLookup'), sub: w.t('admit.checks.familyLookupSub') })

  const childNeed = a.shown('child') ? a.needs('child').find((n) => n !== 'duplicate') : undefined
  if (childNeed) rows.push({ key: 'child', title: w.t(`admit.fix.${childNeed}`), bad: true })
  if (d.firstName.trim() && d.lastName.trim() && d.dateOfBirth) {
    const name = `${d.firstName.trim()} ${d.lastName.trim()}`
    rows.push(
      a.duplicates.length > 0
        ? { key: 'dup', title: w.t('admit.checks.dupFound', { count: a.duplicates.length, n: w.digits(a.duplicates.length) }), sub: d.duplicateReason ? w.t(`admit.child.${d.duplicateReason === 'twin' ? 'twin' : 'sameName'}`) : w.t('admit.checks.dupFoundSub'), bad: !d.duplicateReason }
        : { key: 'dup', title: w.t('admit.checks.dupNone', { name, date: w.date(d.dateOfBirth) }), sub: w.t('admit.checks.dupNoneSub') },
    )
  }
  const age = ageOn(d.dateOfBirth, a.today)
  const fits = d.gradeLevel ? ageFits(age, d.gradeLevel) : null
  if (age !== null && fits !== null) {
    const r = usualAges(d.gradeLevel)!
    rows.push({ key: 'age', title: w.t('admit.child.age', { count: age, n: w.digits(age) }), sub: fits ? w.t('admit.checks.ageFits', { grade: w.grade(d.gradeLevel) }) : w.t('admit.checks.ageUsual', { grade: w.grade(d.gradeLevel), from: w.digits(r[0]), to: w.digits(r[1]) }), bad: !fits })
  }
  return (
    <>
      <GroupHead>{w.t('admit.checks.title')}</GroupHead>
      <Group>
        {rows.map((r) => (
          <Row key={r.key} lead={<CheckMark bad={r.bad} />} title={r.title} sub={r.sub} />
        ))}
      </Group>
    </>
  )
}
