/**
 * What admitting creates, beside the form: the ID card, the child's face
 * dropping into the chosen section's list, the family link, the first charges
 * and what has been checked so far.
 */
import type { ReactNode } from 'react'
import { AlertTriangle, Check, Wallet } from 'lucide-react'
import { Avatar, IdCard, TaskChecks, type SchoolPaperBrand, type TaskCheck } from '@edforge/ui'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { useSectionRoster } from '../../../../hooks/useSections'
import { classCode, classTitle } from './classes'
import type { SectionResponseDto } from '@aibrains/shared-types'

export function idCardFields(t: (k: string) => string, section: SectionResponseDto | undefined, number: string | null, born: string) {
  return [
    { label: t('school.students.admit.card.class'), value: section ? classTitle(section, t) : t('school.students.admit.card.onAdmit') },
    { label: t('school.students.admit.card.studentId'), value: number ?? t('school.students.admit.card.onAdmit') },
    { label: t('school.students.admit.card.born'), value: born },
  ]
}

export function AdmitRow({ lead, title, detail }: { lead: ReactNode; title: string; detail?: string }) {
  return (
    <div className="flex items-center gap-3 border-t border-[rgb(var(--separator))] px-4 py-3 first:border-t-0">
      <span className="flex-none">{lead}</span>
      <span className="min-w-0">
        <b className="block text-sm font-semibold text-[rgb(var(--text-primary))]">{title}</b>
        {detail && <span className="block text-phone-footnote text-[rgb(var(--text-secondary))]">{detail}</span>}
      </span>
    </div>
  )
}

/** Money's blue tile, as the drawing leads the invoice row. */
export function InvoiceTile() {
  return (
    <span
      aria-hidden="true"
      // guardrail-allow style/colour-literal: white icon on the saturated finance tile in both themes
      className={
        /* allow-hardcoded-color: white icon on the saturated area tile in both themes */
        'grid h-8 w-8 place-items-center rounded-[var(--radius-md)] bg-[rgb(var(--area-finance-tile))] text-white'
      }
    >
      <Wallet className="h-4 w-4" />
    </span>
  )
}

export function AdmitPreview({
  schoolId,
  brand,
  name,
  first,
  born,
  photoUrl,
  contact,
  section,
  linkedTo,
  linkedTitle,
  phoneShown,
  checks,
  invoice,
  validity,
}: {
  schoolId: string
  brand: SchoolPaperBrand
  name: string
  first: string
  born: string
  photoUrl: string | null
  contact: string | null
  section: SectionResponseDto | undefined
  linkedTo: string | null
  linkedTitle: string | null
  phoneShown: string
  checks: TaskCheck[]
  invoice: { title: string; detail?: string }
  validity?: string
}) {
  const { t } = useAcademicsI18n()
  const { data: roster } = useSectionRoster({ sectionId: section?.sectionId ?? '', schoolId })
  const mates = roster?.students.slice(0, 4) ?? []
  const more = (roster?.students.length ?? 0) - mates.length
  return (
    <div className="flex flex-col gap-3">
      <h2 className="m-0 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">{t('school.students.admit.creates')}</h2>
      <IdCard
        brand={brand}
        kind="student"
        name={name}
        photoUrl={photoUrl}
        photoInitials
        fields={idCardFields(t, section, null, born)}
        back={[
          { label: t('school.students.admit.card.parent'), value: contact ?? '' },
          { label: t('school.students.admit.card.mobile'), value: phoneShown },
        ]}
        validity={validity}
        side="both"
        width={320}
      />
      <div className="rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4 text-phone-footnote text-[rgb(var(--text-secondary))]">
        {section ? (
          <>
            <b className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t('school.students.admit.seatTitle', { section: classCode(section) })}</b>
            <div className="mt-3 flex items-center gap-2">
              {mates.map((m) => (
                <Avatar key={m.studentId} personKind="student" personId={m.studentId} name={m.studentName} size="md" />
              ))}
              <Avatar personKind="student" name={name || first} src={photoUrl ?? undefined} size="md" className="ring-2 ring-[rgb(var(--tint))] motion-safe:animate-[seat-drop_420ms_cubic-bezier(.2,.8,.2,1)]" />
              {more > 0 && <span>{t('school.students.admit.more', { count: more })}</span>}
            </div>
            <p className="mt-2 mb-0">{t('school.students.admit.seatLine', { teacher: section.primaryTeacherName ?? t('school.students.admit.theTeacher'), name: first })}</p>
          </>
        ) : (
          t('school.students.admit.chooseSeat', { name: first })
        )}
      </div>
      <div className="overflow-hidden rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))]">
        <AdmitRow
          lead={<Avatar personKind="student" name={linkedTo ?? name} size="md" />}
          title={linkedTitle ?? t('school.students.admit.noFamily')}
          detail={linkedTo ? t('school.students.admit.linkedDetail') : t('school.students.admit.noFamilyDetail')}
        />
        <AdmitRow lead={<InvoiceTile />} title={invoice.title} detail={invoice.detail} />
      </div>
      {checks.length > 0 && <TaskChecks title={t('school.students.admit.checked')} checks={checks} />}
    </div>
  )
}

export function checkLead(bad: boolean) {
  return bad ? <AlertTriangle className="h-4 w-4 text-[rgb(var(--state-danger-fg))]" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />
}
