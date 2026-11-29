/**
 * Bill students: one page for one child, a family, grades or any mix.
 * 1 Who, 2 For (the billing calendar), 3 Fees on the left; what goes out on
 * the right; the due date and Issue in the dock. Route: /finance/invoices/generate.
 */
import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { CalendarDays, FilePlus2, PencilLine } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, Modal, ModalFooter } from '@edforge/ui'
import { useDashboardSummary, useSchoolPaymentHistory, useStudentFamily } from '@edforge/finance-services'
import { readPaymentTargets } from '@edforge/types'
import { useSchoolTimeZone } from '../../../hooks/useSchoolToday'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { adShort, copyVerdicts, daysPastDue, dayLabel, isReceived, monthName, paymentDay, tokenKey, type WhoToken } from '../../../lib/finance'
import { gradeLabelOf } from '../generate-invoice/labels'
import { AccountCard } from './AccountCard'
import { BillDock } from './BillDock'
import { BillDone } from './BillDone'
import { DiscountDialog, OneOffDialog } from './BillDialogs'
import { DraftNotice, RepeatedFeeNotice } from './BillNotices'
import { BillingCalendar } from './BillingCalendar'
import { GuardianNote, Paper, Stack } from './BillPreview'
import { FeeList } from './FeeList'
import { useBillPage } from './useBillPage'
import { useCalendarSlots } from './useCalendarSlots'
import { WhoField } from './WhoField'
import { AgreementActiveDialog } from '../AgreementActiveDialog'
import { useIsConcessionApprover } from '@edforge/abac'
import { looksLikeTest } from '../../../lib/finance'

function Step({ n, title, sub, children, aside }: { n: number; title: string; sub?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="flex flex-col gap-3" aria-labelledby={`bill-step-${n}`}>
      <div className="flex items-center gap-3">
        <span className="grid h-7 w-7 place-items-center rounded-full bg-[rgb(var(--crayon-teal-ink))] text-sm font-bold text-[rgb(var(--background-primary))]">{n}</span>
        <h2 id={`bill-step-${n}`} className="text-lg font-bold text-[rgb(var(--text-primary))]">{title}</h2>
        {sub && <span className="text-sm text-[rgb(var(--text-secondary))]">{sub}</span>}
        <span className="h-px flex-1 bg-[rgb(var(--border-primary)/0.4)]" />
        {aside}
      </div>
      {children}
    </section>
  )
}

export function BillStudentsPage({ schoolId, initial }: { schoolId: string; initial?: { studentId: string; studentName?: string } }) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`bill.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const settings = useFinanceSettings()
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const money = (n: number) => formatWhole(n)
  const p = useBillPage(schoolId, initial)
  const slots = useCalendarSlots(p, lang)
  const approver = useIsConcessionApprover(schoolId)
  const family = useStudentFamily(schoolId, p.one?.studentId ?? null)
  const history = useSchoolPaymentHistory(schoolId)
  const summary = useDashboardSummary(schoolId, { academicYear: p.year?.name }, { enabled: !!p.year?.name })
  const timeZone = useSchoolTimeZone()
  const lastPaidDay = p.one
    ? (history.data ?? [])
        .filter((pay) => isReceived(pay) && (readPaymentTargets(pay) ?? []).some((target) => target.studentId === p.one!.studentId))
        .map((pay) => paymentDay(pay, timeZone))
        .sort()
        .at(-1)
    : undefined
  const [discountFor, setDiscountFor] = useState<string | null>(null)
  const [oneOffOpen, setOneOffOpen] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const gradeLabel = (g: string) => gradeLabelOf(g, t)
  const many = !p.one
  const firstLabel = p.labels[0] ?? ''

  if (p.outcome) {
    return (
      <div className="p-6">
        <BillDone outcome={p.outcome.result} issue={p.outcome.issue} onAnother={p.reset} onOpenOne={(invoiceId) => void navigate({ to: '/invoices/$invoiceId', params: { invoiceId } })} onOpen={() => void navigate({ to: '/invoices', search: (p.outcome!.issue ? {} : { status: 'draft' }) as never })} />
      </div>
    )
  }

  const draftCount = summary.data?.draftTotals.count ?? 0
  const quick: { token: WhoToken; label: string }[] = [
    ...(p.who.grades.length > 1 ? p.who.grades.map((g) => ({ token: { kind: 'grade', grade: g.grade, count: g.count } as WhoToken, label: `${gradeLabel(g.grade)} · ${g.count}` })).filter((o) => p.one?.grade === (o.token as { grade: string }).grade) : []),
    ...(family.data?.family ? [{ token: { kind: 'family', familyId: family.data.family.id, name: family.data.family.name } as WhoToken, label: k('who.familyOf', { name: family.data.family.name, count: family.data.siblings.length }) }] : []),
  ]
  const allGrades = p.who.grades.reduce((n, g) => n + g.count, 0)
  if (allGrades > 0) quick.unshift({ token: { kind: 'grade', grade: '*', count: allGrades }, label: k('who.allGrades', { count: allGrades }) })
  const onWho = (tokens: WhoToken[]) =>
    p.who.setTokens(tokens.flatMap((tk) => (tk.kind === 'grade' && tk.grade === '*' ? p.who.grades.map((g) => ({ kind: 'grade', grade: g.grade, count: g.count }) as WhoToken) : [tk])).filter((tk, i, all) => all.findIndex((o) => tokenKey(o) === tokenKey(tk)) === i))

  const rows = p.side.rows.map((r) => ({
    key: r.row.key,
    name: r.row.fee.name,
    cycle: t(`bill.cycle.${r.row.fee.frequency}`),
    amount: Number(r.row.fee.amount) || 0,
    group: r.group,
    reach: r.reach,
    blocked: r.blocked,
    checked: p.choices.ticked.has(r.row.key),
    testLike: looksLikeTest(r.row.fee.name),
    discount: Number(p.choices.discounts[r.row.key]?.amount) || undefined,
  }))
  // Opt-in fees are matched to each student's assignments by the server, never by grade.
  const optInTicked = p.side.rows.some((r) => r.row.fee.assignmentMode === 'opt_in' && p.choices.ticked.has(r.row.key))
  const discountRow = discountFor ? rows.find((r) => r.key === discountFor) : undefined
  const extraDup = p.repeats.reduce((n, r) => n + r.extraAmount, 0)
  const verdicts = copyVerdicts(p.repeats, approver)
  const existingDraft = p.one && firstLabel ? p.drafts.find((d) => d.studentId === p.one!.studentId) : undefined
  const perInvoice = p.side.total
  const total = many ? perInvoice * Math.max(1, p.labels.length) : perInvoice * Math.max(1, p.labels.length)
  const dueText = k('preview.due', { date: dayLabel(p.dueDate, p.calendar, lang), ad: adShort(p.dueDate, lang), days: -daysPastDue(p.dueDate, p.today) })
  const studentsBilled = p.manySide.grades.reduce((n, g) => n + g.invoices, 0)
  const go = (issue: boolean) => {
    if (p.blocked || p.running) return
    if (issue && many) return setConfirm(true)
    void p.run(issue)
  }

  return (
    <div className="flex flex-col gap-6 px-6 pt-6">
      <header className="flex flex-wrap items-center gap-4 rounded-2xl bg-[rgb(var(--crayon-gold-soft)/0.6)] px-5 py-4">
        <span className="grid h-12 w-12 place-items-center rounded-xl bg-[rgb(var(--crayon-gold-ink))] text-[rgb(var(--background-primary))]">
          <FilePlus2 className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold text-[rgb(var(--text-primary))]">{k('title')}</h1>
          <p className="text-sm text-[rgb(var(--text-secondary))]">{k('subtitle')}</p>
        </div>
        {firstLabel && (
          <span className="flex items-center gap-3 rounded-xl border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-primary))] px-3 py-2 text-sm">
            <CalendarDays className="h-4 w-4 text-[rgb(var(--crayon-violet-ink))]" aria-hidden="true" />
            <span>
              <b className="block text-[rgb(var(--text-primary))]">{p.labels.length > 1 ? k('labelsCount', { count: p.labels.length }) : firstLabel}</b>
              <span className="text-xs text-[rgb(var(--text-secondary))]">{k('dueOn', { date: dayLabel(p.dueDate, p.calendar, lang) })}</span>
            </span>
          </span>
        )}
        {draftCount > 0 && (
          <Link to="/invoices" search={{ flag: 'drafts' }} className="flex items-center gap-3 rounded-xl border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-primary))] px-3 py-2 text-sm hover:border-[rgb(var(--crayon-gold-ink))]">
            <PencilLine className="h-4 w-4 text-[rgb(var(--crayon-gold-ink))]" aria-hidden="true" />
            <span>
              <b className="block text-[rgb(var(--text-primary))]">{k('drafts', { count: draftCount })}</b>
              <span className="text-xs text-[rgb(var(--text-secondary))]">{k('draftsSub')}</span>
            </span>
          </Link>
        )}
        <Button variant="secondary" onClick={() => void navigate({ to: '/invoices' })}>
          {k('cancel')}
        </Button>
      </header>

      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,44%)]">
        <div className="flex min-w-0 flex-col gap-7">
          <Step n={1} title={k('who.title')} sub={p.who.resolved.count === 0 ? undefined : p.one ? k('who.one') : k('who.many', { count: p.who.resolved.count })}>
            <WhoField schoolId={schoolId} tokens={p.who.tokens} onChange={onWho} families={p.who.families} grades={p.who.grades} gradeLabel={gradeLabel} quick={quick} />
            {p.one && (
              <AccountCard
                studentId={p.one.studentId}
                name={p.one.name}
                sub={[p.one.grade || p.oneSide.gradeLevel ? gradeLabel(p.one.grade || p.oneSide.gradeLevel || '') : '', family.data?.family ? family.data.family.name : k('account.noFamily')].filter(Boolean).join(' · ')}
                owes={p.oneSide.owes}
                late={p.oneSide.lateCount}
                lastPaid={lastPaidDay ? dayLabel(lastPaidDay, p.calendar, lang).replace(/,? [0-9०-९]{4}$/, '') : null}
                money={money}
              />
            )}
            {many && p.who.resolved.count > 0 && (
              <p className="flex justify-between gap-3 text-sm text-[rgb(var(--text-secondary))]">
                <span>{[k('who.students', { count: p.who.resolved.count }), ...[...p.who.resolved.byGrade].map(([g, n]) => `${gradeLabel(g)} ${n}`)].join(' · ')}</span>
                <Link to="/accounts" className="font-semibold text-[rgb(var(--text-primary))] underline">{k('who.seeAll')}</Link>
              </p>
            )}
            {existingDraft && <DraftNotice text={k('notice.draftOne', { label: firstLabel, invoice: existingDraft.invoiceNumber, amount: money(existingDraft.grandTotal) })} invoice={existingDraft} />}
            {many && p.drafts.length > 0 && <p role="note" className="rounded-2xl bg-[rgb(var(--crayon-blue-soft))] px-4 py-3 text-sm text-[rgb(var(--crayon-blue-ink))]">{k('notice.draftsMany', { count: new Set(p.drafts.map((d) => d.studentId)).size, label: firstLabel })}</p>}
            {p.repeats.map((r) => (
              <RepeatedFeeNotice key={r.feeStructureId + r.keep.id} schoolId={schoolId} repeat={r} verdicts={verdicts} who={p.one?.name ?? ''} canCancel={approver} money={money} />
            ))}
          </Step>

          <Step n={2} title={k('period.title')} sub={k('period.sub')}>
            <BillingCalendar year={slots.year} terms={slots.terms} months={slots.months} pick={p.pick} onPick={p.setPick} />
            {firstLabel && (
              <div className="flex flex-col gap-1 text-sm text-[rgb(var(--text-secondary))]">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">{k('period.label')}</span>
                  {p.labels.map((l) => (
                    <code key={l} className="rounded-md bg-[rgb(var(--crayon-teal-soft))] px-2 py-0.5 font-mono font-semibold text-[rgb(var(--text-primary))]">{l}</code>
                  ))}
                </p>
                <p>{k(`period.note.${p.labels.length > 1 ? 'months' : p.periodKind}`, { count: p.labels.length })}</p>
              </div>
            )}
          </Step>

          <Step n={3} title={k('fees.title')} sub={k('fees.ticked', { count: p.choices.ticked.size })}>
            {p.feesLoading ? (
              <p role="status" className="text-sm text-[rgb(var(--text-secondary))]">{k('fees.loading')}</p>
            ) : (
              <FeeList
                rows={rows}
                periodName={firstLabel}
                whoName={p.one?.name ?? ''}
                many={many}
                onToggle={p.toggle}
                onToggleMany={p.toggleMany}
                onDiscount={many ? undefined : setDiscountFor}
                money={money}
                matchNote={p.one ? k('fees.matchOne', { name: p.one.name }) : k('fees.matchMany')}
                onOneOff={() => setOneOffOpen(true)}
              />
            )}
            {p.choices.oneOffs.length > 0 && (
              <ul className="flex flex-wrap gap-2 text-sm">
                {p.choices.oneOffs.map((o) => (
                  <li key={o.id} className="flex items-center gap-2 rounded-full bg-[rgb(var(--crayon-orange-soft))] px-3 py-1 text-[rgb(var(--crayon-orange-ink))]">
                    {o.name} · {money(Number(o.amount) || 0)}
                    <button type="button" aria-label={k('oneOff.remove', { name: o.name })} onClick={() => p.setOneOffs((all) => all.filter((x) => x.id !== o.id))} className="font-bold">×</button>
                  </li>
                ))}
              </ul>
            )}
          </Step>
        </div>

        <aside className="flex flex-col gap-4 xl:sticky xl:top-4" aria-label={many ? k('preview.many') : k('preview.one')}>
          <h2 className="text-xs font-bold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">{many ? k('preview.many') : k('preview.one')}</h2>
          {p.who.resolved.count === 0 ? (
            <p className="rounded-2xl border border-dashed border-[rgb(var(--border-primary))] px-5 py-10 text-center text-sm text-[rgb(var(--text-tertiary))]">{k('preview.empty')}</p>
          ) : p.one ? (
            <Paper
              label={firstLabel}
              number={existingDraft?.invoiceNumber ?? k('preview.newNumber')}
              who={k('preview.for', { name: p.one.name, grade: gradeLabel(p.one.grade || p.oneSide.gradeLevel || '') })}
              lines={p.oneSide.lines}
              total={p.oneSide.total}
              earlier={p.showEarlier ? p.oneSide.earlier : null}
              duplicateWarning={p.showEarlier && extraDup > 0 ? k('preview.dupWarning', { amount: money(extraDup) }) : undefined}
              due={dueText}
              checking={p.oneSide.checking}
              money={money}
            />
          ) : (
            <Stack
              head={k('preview.stackHead', { count: studentsBilled })}
              sub={k('preview.stackSub', { label: p.labels.join(', ') })}
              total={p.manySide.total}
              grades={p.manySide.grades.map((g) => ({ grade: g.grade, name: gradeLabel(g.grade), sub: [k('preview.gradeNew', { count: g.invoices }), g.eachAmount !== undefined ? (g.agreementPriced > 0 ? k('preview.eachSome', { count: g.invoices - g.agreementPriced, amount: money(g.eachAmount) }) : k('preview.each', { amount: money(g.eachAmount) })) : '', g.agreementPriced > 0 ? k('preview.byAgreement', { count: g.agreementPriced }) : '', g.duplicates > 0 ? k('preview.already', { count: g.duplicates }) : '', optInTicked ? k('preview.optInMatched') : ''].filter(Boolean).join(' · '), total: g.total }))}
              warnings={[...(p.manySide.unavailable > 0 ? [k('preview.unavailable', { count: p.manySide.unavailable })] : []), ...(p.labels.length > 1 ? [k('preview.perMonth', { count: p.labels.length })] : [])]}
              checking={p.manySide.checking}
              money={money}
            />
          )}
          <GuardianNote value={p.notes} onChange={p.setNotes} many={many} />
        </aside>
      </div>

      <BillDock
        due={dayLabel(p.dueDate, p.calendar, lang)}
        dueAd={adShort(p.dueDate, lang)}
        preset={p.preset}
        onPreset={p.setPreset}
        monthName={monthName(p.todayMonth, p.calendar, lang)}
        showEarlier={p.showEarlier}
        onShowEarlier={p.setShowEarlier}
        total={money(total)}
        sub={many ? k('dock.subMany', { label: p.labels.join(', '), count: p.who.resolved.count }) : existingDraft ? k('dock.subDraft', { label: firstLabel, invoice: existingDraft.invoiceNumber }) : k('dock.subOne', { label: p.labels.join(', ') })}
        draftLabel={many ? k('dock.drafts') : k('dock.draft')}
        issueLabel={many ? (studentsBilled > 0 ? k('dock.issueMany', { count: studentsBilled * Math.max(1, p.labels.length) }) : k('dock.issue')) : p.labels.length > 1 ? k('dock.issueN', { count: p.labels.length }) : k('dock.issue')}
        blocked={p.blocked}
        busy={!!p.running}
        onDraft={() => go(false)}
        onIssue={() => go(true)}
      />

      {p.conflict && (
        <AgreementActiveDialog
          schoolId={schoolId}
          agreementId={p.conflict.error.agreementId}
          existingInvoiceId={p.conflict.error.existingInvoiceId}
          coveredFeeTypes={p.conflict.error.coveredFeeTypes ?? []}
          onOverride={p.overrideAgreement}
          isOverriding={!!p.running}
          onClose={p.closeConflict}
        />
      )}
      {discountRow && <DiscountDialog fee={discountRow.name} max={discountRow.amount} initial={p.choices.discounts[discountRow.key]} onSave={(v) => p.setDiscounts((d) => ({ ...d, [discountRow.key]: v }))} onClose={() => setDiscountFor(null)} />}
      {oneOffOpen && <OneOffDialog onAdd={(line) => p.setOneOffs((all) => [...all, line])} onClose={() => setOneOffOpen(false)} />}
      <Modal open={confirm} onClose={() => setConfirm(false)} title={k('confirm.title', { count: studentsBilled * Math.max(1, p.labels.length) })} description={k('confirm.body', { labels: p.labels.join(', ') })}>
        <ul className="text-sm text-[rgb(var(--text-primary))]">
          {p.manySide.grades.map((g) => (
            <li key={g.grade} className="flex justify-between border-t border-[rgb(var(--border-primary)/0.35)] py-1.5">
              <span>{k('confirm.grade', { grade: gradeLabel(g.grade), count: g.invoices })}</span>
              <span className="tabular-nums">{money(g.total)}</span>
            </li>
          ))}
        </ul>
        <ModalFooter>
          <Button variant="secondary" onClick={() => setConfirm(false)}>{k('confirm.back')}</Button>
          <Button onClick={() => { setConfirm(false); void p.run(true) }}>{k('confirm.go')}</Button>
        </ModalFooter>
      </Modal>
    </div>
  )
}
