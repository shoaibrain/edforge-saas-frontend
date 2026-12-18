/**
 * New credit note, as a page: who it is for, what kind and how much, why,
 * and when it is in effect; on the right what the family gets and the
 * create action. Creating one is a concession: only the school's Principal
 * or a tenant admin may (the server answers 403 APPROVER_REQUIRED to anyone
 * else). Route: /finance/credit-notes/new.
 *
 * Review screen "Issue a credit note" (C-7): the action is a gray button
 * naming the amount, and the confirm repeats it with the balance before and
 * after, on two equal choices.
 */
import { useCarriedName } from '@edforge/config/carried-name'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, Checkbox, DateInput, Field, InlineAlert, Input, Modal, Textarea, cn } from '@edforge/ui'
import { formatSchoolDate } from '@edforge/date-utils'
import { useIsConcessionApprover } from '@edforge/abac'
import { readApiError } from '@edforge/api-client/errors'
import { useCreateCreditNote, useStudentAccounts } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings, useSchoolCurrency } from '../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { schoolDateOptions } from '../../../utils/format-date'
import { parseAmountInput, sanitizeAmountInput } from '../../../utils/amount'
import { CREDIT_NOTE_CREATE_TYPES, type NewCreditNoteSearch, type WhoToken } from '../../../lib/finance'
import { gradeLabelOf } from '../generate-invoice/labels'
import { WhoField } from '../bill/WhoField'
import { creditNoteRefusal } from './credit-note-view'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'

type CreateType = (typeof CREDIT_NOTE_CREATE_TYPES)[number]
type StudentToken = Extract<WhoToken, { kind: 'student' }>
type FormField = 'student' | 'amount' | 'description' | 'effectiveDate' | 'expiryDate'

const DESCRIPTION_MAX = 500
const FUNDING_MAX = 200
const AMOUNT_MAX = 10_000_000

const SEG = 'inline-flex h-9 items-center rounded-lg border px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const SEG_OFF = 'border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-primary))] text-[rgb(var(--text-secondary))] hover:border-[rgb(var(--border-primary)/0.8)]'
const SEG_ON = 'border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]'

export function CreditNoteFormPage({ search }: { search: NewCreditNoteSearch }) {
  const { t, i18n } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`creditNotes.form.${key}`, vals(o))
  const navigate = useNavigate()
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const settings = useFinanceSettings()
  const currency = useSchoolCurrency()
  const today = useSchoolToday()
  const dates = schoolDateOptions(settings, i18n.language)
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const approver = useIsConcessionApprover(schoolId)
  const carried = useCarriedName()
  const create = useCreateCreditNote(schoolId)
  const gradeLabel = (g: string) => gradeLabelOf(g, t)

  const [student, setStudent] = useState<StudentToken | null>(() =>
    search.studentId ? { kind: 'student', studentId: search.studentId, name: carried ?? '' } : null,
  )
  const [type, setType] = useState<CreateType>('scholarship')
  const [amountText, setAmountText] = useState('')
  const [description, setDescription] = useState('')
  const [fundingSource, setFundingSource] = useState('')
  const [effectiveDate, setEffectiveDate] = useState(today)
  const [expires, setExpires] = useState(false)
  const [expiryDate, setExpiryDate] = useState('')
  const [touched, setTouched] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const accounts = useStudentAccounts(student ? schoolId : '', { studentId: student?.studentId })
  const balance = accounts.data?.find((a) => a.studentId === student?.studentId)?.balance

  const amount = parseAmountInput(amountText)
  const errors: Partial<Record<FormField, string>> = {}
  if (!student) errors.student = k('errors.student')
  if (amount <= 0) errors.amount = k('errors.amount')
  else if (amount > AMOUNT_MAX) errors.amount = k('errors.amountMax', { amount: formatWhole(AMOUNT_MAX) })
  if (!description.trim()) errors.description = k('errors.description')
  if (!effectiveDate) errors.effectiveDate = k('errors.effectiveDate')
  if (expires && !expiryDate) errors.expiryDate = k('errors.expiryDate')
  else if (expires && expiryDate < effectiveDate) errors.expiryDate = k('errors.expiryBefore')
  const shown = (f: FormField) => (touched ? errors[f] : undefined)
  const day = (iso: string) => formatSchoolDate(iso, 'medium', dates)

  const ask = () => {
    setTouched(true)
    setRefused(null)
    if (Object.keys(errors).length > 0 || !student) return
    setConfirming(true)
  }

  const save = async () => {
    if (Object.keys(errors).length > 0 || !student || create.isPending) return
    try {
      const note = await create.mutateAsync({
        studentId: student.studentId,
        amount,
        ...(currency && { currency }),
        type,
        description: description.trim(),
        ...(fundingSource.trim() && { fundingSource: fundingSource.trim() }),
        effectiveDate,
        ...(expires && { expiryDate }),
      })
      toast.success(k('created', { amount: formatWhole(amount), name: student.name }))
      void navigate({ to: '/credit-notes', search: { sel: note.id } })
    } catch (err) {
      setConfirming(false)
      const { status, message } = readApiError(err)
      setRefused(creditNoteRefusal(err, t) ?? (status === 404 ? k('noAccount') : status === 400 ? message : k('failed')))
    }
  }

  return (
    <div className="flex flex-col gap-5 p-6">
      <header>
        <h1 className="text-2xl font-bold text-[rgb(var(--text-primary))]">{k('title')}</h1>
        <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">{k('sub')}</p>
      </header>
      {!approver && <InlineAlert variant="warning">{t('creditNotes.approverOnly')}</InlineAlert>}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-4">
          <Section title={k('who')}>
            <WhoField
              schoolId={schoolId}
              tokens={student ? [student] : []}
              onChange={(next) => setStudent((next.filter((tk) => tk.kind === 'student').at(-1) as StudentToken | undefined) ?? null)}
              families={[]}
              grades={[]}
              gradeLabel={gradeLabel}
              quick={[]}
              placeholder={k('findStudent')}
            />
            {shown('student') && <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">{shown('student')}</p>}
          </Section>

          <Section title={k('what')}>
            <Field label={k('type')} helperText={k(`typeHelp.${type}`)}>
              <span role="group" aria-label={k('type')} className="flex flex-wrap gap-2">
                {CREDIT_NOTE_CREATE_TYPES.map((ty) => (
                  <button key={ty} type="button" aria-pressed={type === ty} className={cn(SEG, type === ty ? SEG_ON : SEG_OFF)} onClick={() => setType(ty)}>
                    {t(`creditNotes.types.${ty}`)}
                  </button>
                ))}
              </span>
            </Field>
            <div className="grid gap-4 md:grid-cols-2">
              <Field controlId="credit-note-amount" label={k('amount')} required error={shown('amount')}>
                <Input inputMode="decimal" value={amountText} onChange={(e) => setAmountText(sanitizeAmountInput(e.target.value, amountText))} />
              </Field>
              <Field controlId="credit-note-funding" label={k('funding')} optionalText={k('optional')} helperText={k('fundingHelp')}>
                <Input value={fundingSource} maxLength={FUNDING_MAX} onChange={(e) => setFundingSource(e.target.value)} />
              </Field>
            </div>
            <Field controlId="credit-note-description" label={k('description')} required error={shown('description')}>
              <Textarea rows={3} value={description} maxLength={DESCRIPTION_MAX} showCharacterCount placeholder={k('descriptionPlaceholder')} onChange={(e) => setDescription(e.target.value)} />
            </Field>
          </Section>

          <Section title={k('when')}>
            <div className="grid gap-4 md:grid-cols-2">
              <DateInput id="credit-note-from" label={k('from')} value={effectiveDate} onChange={setEffectiveDate} calendarSystem={settings.calendarSystem} today={today} error={shown('effectiveDate')} />
              {expires && (
                <DateInput id="credit-note-until" label={k('until')} value={expiryDate} onChange={setExpiryDate} calendarSystem={settings.calendarSystem} today={effectiveDate || today} error={shown('expiryDate')} />
              )}
            </div>
            <Checkbox label={k('expires')} description={k('expiresHelp')} checked={expires} onChange={(e) => setExpires(e.target.checked)} />
          </Section>
        </div>

        <aside className="flex flex-col gap-4 xl:sticky xl:top-4" aria-label={k('preview')}>
          <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] shadow-sm">
            <div className="flex justify-between bg-[rgb(var(--state-warning-bg))] px-4 py-3 text-sm font-bold text-[rgb(var(--state-warning-fg))]">
              <span>{k('preview')}</span>
              <span>{t(`creditNotes.types.${type}`)}</span>
            </div>
            <div className="flex flex-col gap-3 px-4 py-4">
              <span className="flex items-baseline gap-2">
                <b className="text-2xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{formatWhole(amount)}</b>
                <span className="text-sm text-[rgb(var(--text-secondary))]">{student?.name ? k('forStudent', { name: student.name }) : k('noStudent')}</span>
              </span>
              <dl className="flex flex-col gap-1.5 text-sm">
                <Row a={k('from')} b={effectiveDate ? day(effectiveDate) : '—'} />
                <Row a={k('until')} b={expires && expiryDate ? day(expiryDate) : t('creditNotes.table.noEnd')} />
                {balance !== undefined && (
                  <>
                    <Row a={k('balanceNow')} b={formatWhole(balance)} />
                    <Row a={k('balanceAfter')} b={formatWhole(balance - amount)} />
                  </>
                )}
              </dl>
              <p className="text-sm text-[rgb(var(--text-secondary))]">{k('consequence')}</p>
            </div>
          </div>
          {refused && <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">{refused}</p>}
          {touched && Object.keys(errors).length > 0 && <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">{k('fix')}</p>}
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" className="flex-1" disabled={create.isPending || !approver} onClick={ask}>
              {amount > 0 ? k('issueFor', { amount: formatWhole(amount) }) : k('create')}
            </Button>
            <Link to="/credit-notes" className="inline-flex h-10 items-center rounded-lg border border-[rgb(var(--border-primary))] px-4 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]">{k('cancel')}</Link>
          </div>
        </aside>
      </div>
      {confirming && student && (
        <Modal open presentation="auto" size="sm" onClose={() => !create.isPending && setConfirming(false)} closeDisabled={create.isPending} title={k('confirmTitle', { amount: formatWhole(amount), name: student.name })}>
          <p className="m-0 mb-4 text-[rgb(var(--text-secondary))]">
            {balance !== undefined ? k('confirmBody', { before: formatWhole(balance), after: formatWhole(balance - amount) }) : k('consequence')}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" disabled={create.isPending} onClick={() => setConfirming(false)}>
              {k('goBack')}
            </Button>
            <Button variant="secondary" className="flex-1" disabled={create.isPending} onClick={() => void save()}>
              {create.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
              {k('confirm')}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-5 py-4">
      <h2 className="text-base font-bold text-[rgb(var(--text-primary))]">{title}</h2>
      {children}
    </section>
  )
}

function Row({ a, b }: { a: string; b: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-[rgb(var(--text-secondary))]">{a}</dt>
      <dd className="text-right font-semibold text-[rgb(var(--text-primary))]">{b}</dd>
    </div>
  )
}
