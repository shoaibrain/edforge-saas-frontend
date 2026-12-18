/**
 * Bill students: one page for one child, a family, grades or any mix.
 * 1 Who, 2 For (the billing calendar), 3 Fees on the left; what goes out on
 * the right; the due date and Issue in the dock. Route: /finance/invoices/generate.
 */
import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { Check, PencilLine, Receipt, Settings } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, EmptyState, Modal, ModalFooter, PageHero, cn, useTaskFrame } from '@edforge/ui'
import { useDashboardSummary, useStudentFamily } from '@edforge/finance-services'
import { schoolDayOf } from '@edforge/date-utils'
import { useSchoolTimeZone } from '../../../hooks/useSchoolToday'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { adShort, copyVerdicts, dayLabel, dueDateOf, monthName, tokenKey, type WhoToken } from '../../../lib/finance'
import { gradeLabelOf } from '../generate-invoice/labels'
import { AccountCard } from './AccountCard'
import { BillDock, BillDue } from './BillDock'
import { BillDone } from './BillDone'
import { DiscountDialog, OneOffDialog } from './BillDialogs'
import { DraftNotice, RepeatedFeeNotice } from './BillNotices'
import { BillingCalendar } from './BillingCalendar'
import { BillFlip, GuardianNote, Stack, type BillSample } from './BillPreview'
import { BillIssuing } from './BillIssuing'
import { FeeList } from './FeeList'
import { useBillPage } from './useBillPage'
import { useCalendarSlots } from './useCalendarSlots'
import { WhoField } from './WhoField'
import { AgreementActiveDialog } from '../AgreementActiveDialog'
import { useIsConcessionApprover, usePermission } from '@edforge/abac'
import { looksLikeTest } from '../../../lib/finance'

function Step({ n, title, sub, done, children, aside }: { n: number; title: string; sub?: string; done?: boolean; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-[rgb(var(--background-secondary))] px-5 py-4 phone:px-4" aria-labelledby={`bill-step-${n}`}>
      <div className="flex items-center gap-2.5">
        <span
          data-done={done ? 'true' : undefined}
          className={cn('grid h-7 w-7 flex-none place-items-center rounded-full text-sm font-bold', done ? 'bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]' : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]')}
        >
          {done ? <Check className="h-4 w-4" strokeWidth={2.6} aria-hidden="true" /> : n}
        </span>
        <h2 id={`bill-step-${n}`} className="text-lg font-semibold text-[rgb(var(--text-primary))]">{title}</h2>
        {aside}
        {sub && <span className="ml-auto text-right text-sm text-[rgb(var(--text-secondary))]">{sub}</span>}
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
  const canSetUpFees = usePermission('manage', 'billing', schoolId)
  const family = useStudentFamily(schoolId, p.one?.studentId ?? null)
  const summary = useDashboardSummary(schoolId, { academicYear: p.year?.name }, { enabled: !!p.year?.name })
  const timeZone = useSchoolTimeZone()
  // The child's account says when they last paid (S4-07): no school payment list is read.
  const lastPaidDay = p.one && p.oneSide.lastPaymentDate ? schoolDayOf(p.oneSide.lastPaymentDate, timeZone) : undefined
  const [discountFor, setDiscountFor] = useState<string | null>(null)
  const [oneOffOpen, setOneOffOpen] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const gradeLabel = (g: string) => gradeLabelOf(g, t)
  const many = !p.one
  const firstLabel = p.labels[0] ?? ''

  // Phone and a tablet in the hand: the shell's task bar carries the title and Cancel (FS-8).
  const shellBar = useTaskFrame({ title: k('title'), onCancel: () => void navigate({ to: '/invoices' }) })

  if (p.outcome) {
    return (
      <div className="p-6">
        <BillDone outcome={p.outcome.result} issue={p.outcome.issue} onAnother={p.reset} onOpenOne={(invoiceId) => void navigate({ to: '/invoices/$invoiceId', params: { invoiceId } })} onOpen={() => void navigate({ to: '/invoices', search: (p.outcome!.issue ? {} : { status: 'draft' }) as never })} />
      </div>
    )
  }

  // A summary without draft totals opens with no drafts link instead of crashing (#976 QA P1-3).
  const draftCount = summary.data?.draftTotals?.count ?? 0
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
  const studentsBilled = p.manySide.grades.reduce((n, g) => n + g.invoices, 0)
  const dueDay = dayLabel(p.dueDate, p.calendar, lang)
  const guardian = family.data?.family?.primaryContact?.name?.trim() || undefined
  const samples: BillSample[] = p.one
    ? [{ key: p.one.studentId, student: p.one.name, guardian, number: existingDraft?.invoiceNumber, who: k('preview.for', { name: p.one.name, grade: gradeLabel(p.one.grade || p.oneSide.gradeLevel || '') }), lines: p.oneSide.lines, total: p.oneSide.total }]
    : p.manySide.billable.map((b) => ({
        key: b.studentId,
        student: b.name,
        who: b.grade ? k('preview.for', { name: b.name, grade: gradeLabel(b.grade) }) : b.name,
        lines: b.lines.map((l, i) => ({ key: `${i}-${l.name}`, name: l.name, amount: l.amount, note: l.discount > 0 ? k('preview.less', { amount: money(l.discount) }) : undefined })),
        total: b.total,
      }))
  // Nothing the school charges applies to who is picked: the class has no fees set up yet.
  const noFees = p.who.resolved.count > 0 && !p.feesLoading && !p.side.loading && p.side.rows.every((r) => r.group === 'not_applicable')
  const emptyGrades = p.one ? [p.one.grade || p.oneSide.gradeLevel || ''].filter(Boolean) : [...p.who.resolved.byGrade.keys()]
  const emptyGrade = emptyGrades.length === 1 ? gradeLabel(emptyGrades[0]!) : null
  const runCount = many ? studentsBilled * Math.max(1, p.labels.length) : p.labels.length
  const draftsLink =
    draftCount > 0 ? (
      <Link
        to="/invoices"
        search={{ flag: 'drafts' }}
        className="inline-flex h-9 items-center gap-2 rounded-full bg-[rgb(var(--background-tertiary))] px-3 text-sm font-medium text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-secondary))]"
        title={k('draftsSub')}
      >
        <PencilLine className="h-4 w-4 text-[rgb(var(--state-warning-fg))]" aria-hidden="true" />
        {k('drafts', { count: draftCount })}
      </Link>
    ) : null
  // Many students are drafted first and then issued; one student's invoice is issued as it is made.
  const runTitle = !p.running
    ? null
    : p.running.phase === 'issuing'
      ? k('issuing.title', { count: p.running.total ?? 0 })
      : p.running.issue && !many
        ? k('issuing.title', { count: p.labels.length })
        : k('issuing.drafting', { count: many ? runCount : p.labels.length })
  const go = (issue: boolean) => {
    if (p.blocked || p.running) return
    if (issue && many) return setConfirm(true)
    void p.run(issue)
  }

  return (
    <div className="flex flex-col gap-5 px-6 pt-6">
      {shellBar ? (
        (firstLabel || draftsLink) && (
          <div className="flex min-w-0 items-center justify-between gap-3 text-sm tabular-nums text-[rgb(var(--text-secondary))]">
            {firstLabel ? (
              <span className="min-w-0">
                <b className="font-semibold text-[rgb(var(--text-primary))]">{p.labels.length > 1 ? k('labelsCount', { count: p.labels.length }) : firstLabel}</b>
                {' · '}
                {k('dueOn', { date: dueDay })}
              </span>
            ) : (
              <span />
            )}
            {draftsLink}
          </div>
        )
      ) : (
        <PageHero
          variant="page"
          back={{ label: t('invoices.title'), href: '/invoices', onClick: () => void navigate({ to: '/invoices' }), everyWidth: true }}
          title={k('title')}
          description={
            firstLabel ? (
              <>
                <b className="font-semibold text-[rgb(var(--text-primary))]">{p.labels.length > 1 ? k('labelsCount', { count: p.labels.length }) : firstLabel}</b>
                {' · '}
                {k('dueOn', { date: dayLabel(p.dueDate, p.calendar, lang) })}
              </>
            ) : undefined
          }
          menu={draftsLink}
        />
      )}

      {noFees ? (
        <EmptyState
          size="page"
          icon={<Receipt className="h-6 w-6" aria-hidden="true" />}
          title={emptyGrade ? k('empty.title', { grade: emptyGrade }) : k('empty.titleMany')}
          description={
            <>
              {emptyGrade ? k('empty.body', { grade: emptyGrade }) : k('empty.bodyMany')}
              {!canSetUpFees && <span className="mt-3 block">{k('empty.ask')}</span>}
            </>
          }
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {canSetUpFees && (
                <Button onClick={() => void navigate({ to: '/configuration/fee-structures' })}>
                  <Settings className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  {emptyGrade ? k('empty.setUp', { grade: emptyGrade }) : k('empty.setUpMany')}
                </Button>
              )}
              <Button variant="secondary" onClick={() => p.who.setTokens([])}>
                {k('empty.another')}
              </Button>
            </div>
          }
        />
      ) : (
      <>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="flex min-w-0 flex-col gap-3">
          <Step n={1} done={p.who.resolved.count > 0} title={k('who.title')} sub={p.who.resolved.count === 0 ? undefined : p.one ? k('who.one') : k('who.many', { count: p.who.resolved.count })}>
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
            {many && !!p.manySide.draftStudents && <p role="note" className="rounded-2xl bg-[rgb(var(--area-finance-soft))] px-4 py-3 text-sm text-[rgb(var(--area-finance-ink))]">{k('notice.draftsMany', { count: p.manySide.draftStudents, label: firstLabel })}</p>}
            {existingDraft && <DraftNotice text={k('notice.draftOne', { label: firstLabel, invoice: existingDraft.invoiceNumber, amount: money(existingDraft.grandTotal) })} invoice={existingDraft} />}
            {p.repeats.map((r) => (
              <RepeatedFeeNotice key={r.feeStructureId + r.keep.id} schoolId={schoolId} repeat={r} verdicts={verdicts} who={p.one?.name ?? ''} canCancel={approver} money={money} />
            ))}
          </Step>

          <Step n={2} done={p.labels.length > 0} title={k('period.title')} sub={p.labels.length > 0 ? p.labels.join(', ') : k('period.sub')}>
            <div className="grid grid-cols-2 gap-x-3 gap-y-3 phone:grid-cols-1">
              <BillingCalendar year={slots.year} terms={slots.terms} months={slots.months} pick={p.pick} onPick={p.setPick} />
              <BillDue
                dates={{ in15: dayLabel(dueDateOf('in15', p.today, p.calendar, p.periods), p.calendar, lang), in30: dayLabel(dueDateOf('in30', p.today, p.calendar, p.periods), p.calendar, lang), monthEnd: dayLabel(dueDateOf('monthEnd', p.today, p.calendar, p.periods), p.calendar, lang) }}
                dueAd={adShort(p.dueDate, lang)}
                preset={p.preset}
                onPreset={p.setPreset}
                monthName={monthName(p.dueMonth, p.calendar, lang)}
                showEarlier={p.showEarlier}
                onShowEarlier={p.setShowEarlier}
              />
            </div>
            {firstLabel && (
              <p className="text-sm text-[rgb(var(--text-secondary))]">{k(`period.note.${p.labels.length > 1 ? 'months' : p.periodKind}`, { count: p.labels.length })}</p>
            )}
          </Step>

          <Step n={3} done={p.choices.ticked.size + p.choices.oneOffs.length > 0} title={k('fees.title')} sub={k('fees.ticked', { count: p.choices.ticked.size })}>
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
                  <li key={o.id} className="flex items-center gap-2 rounded-full bg-[rgb(var(--state-warning-bg))] px-3 py-1 text-[rgb(var(--state-warning-fg))]">
                    {o.name} · {money(Number(o.amount) || 0)}
                    <button type="button" aria-label={k('oneOff.remove', { name: o.name })} onClick={() => p.setOneOffs((all) => all.filter((x) => x.id !== o.id))} className="font-bold">×</button>
                  </li>
                ))}
              </ul>
            )}
          </Step>
        </div>

        <aside className="flex flex-col gap-4 xl:sticky xl:top-4" aria-label={many ? k('preview.many') : k('preview.one')}>
          {p.who.resolved.count === 0 ? (
            <p className="rounded-2xl bg-[rgb(var(--background-secondary))] px-5 py-10 text-center text-sm text-[rgb(var(--text-secondary))]">{k('preview.empty')}</p>
          ) : (
            <>
              {samples.length > 0 && (
                <BillFlip
                  samples={samples}
                  label={p.labels[0] ?? ''}
                  due={k('preview.dueOn', { date: dueDay })}
                  dueOther={adShort(p.dueDate, lang)}
                  dueWords={dueDay}
                  earlier={p.one && p.showEarlier ? p.oneSide.earlier : null}
                  duplicateWarning={p.one && p.showEarlier && extraDup > 0 ? k('preview.dupWarning', { amount: money(extraDup) }) : undefined}
                  checking={p.one ? p.oneSide.checking : p.manySide.checking}
                  money={money}
                />
              )}
              {many && (
                <section aria-labelledby="bill-before" className="flex flex-col gap-2">
                  <h2 id="bill-before" className="text-sm font-semibold text-[rgb(var(--text-secondary))]">{k('preview.before')}</h2>
                  <Stack
                    head={k('preview.stackHead', { count: studentsBilled })}
                    sub={k('preview.stackSub', { label: p.labels.join(', ') })}
                    total={p.manySide.total}
                    grades={p.manySide.grades.map((g) => ({ grade: g.grade, name: gradeLabel(g.grade), sub: [k('preview.gradeNew', { count: g.invoices }), g.eachAmount !== undefined ? (g.agreementPriced > 0 ? k('preview.eachSome', { count: g.invoices - g.agreementPriced, amount: money(g.eachAmount) }) : k('preview.each', { amount: money(g.eachAmount) })) : '', g.agreementPriced > 0 ? k('preview.byAgreement', { count: g.agreementPriced }) : '', g.duplicates > 0 ? k('preview.already', { count: g.duplicates }) : '', optInTicked ? k('preview.optInMatched') : ''].filter(Boolean).join(' · '), total: g.total }))}
                    warnings={[...(p.manySide.unavailable > 0 ? [k('preview.unavailable', { count: p.manySide.unavailable })] : []), ...(p.labels.length > 1 ? [k('preview.perMonth', { count: p.labels.length })] : [])]}
                    checking={p.manySide.checking}
                    money={money}
                  />
                </section>
              )}
            </>
          )}
          <GuardianNote value={p.notes} onChange={p.setNotes} many={many} />
        </aside>
      </div>

      <BillDock
        total={money(total)}
        sub={many ? k('dock.subMany', { label: p.labels.join(', '), count: p.who.resolved.count }) : existingDraft ? k('dock.subDraft', { label: firstLabel, invoice: existingDraft.invoiceNumber }) : k('dock.subOne', { label: p.labels.join(', ') })}
        draftLabel={many ? k('dock.drafts') : k('dock.draft')}
        issueLabel={many ? (studentsBilled > 0 ? k('dock.issueMany', { count: runCount }) : k('dock.issue')) : p.labels.length > 1 ? k('dock.issueN', { count: p.labels.length }) : k('dock.issue')}
        blocked={p.blocked}
        busy={runTitle && p.running ? (many ? `${runTitle} · ${k('issuing.progress', { done: Math.min(p.running.done, p.running.total ?? runCount), count: p.running.total ?? runCount })}` : `${runTitle}…`) : null}
        onDraft={() => go(false)}
        onIssue={() => go(true)}
      />
      </>
      )}

      {p.running && many && runTitle && <BillIssuing title={runTitle} done={p.running.done} count={p.running.total ?? runCount} />}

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
      <Modal presentation="auto" open={confirm} onClose={() => setConfirm(false)} title={k('confirm.title', { count: studentsBilled * Math.max(1, p.labels.length) })} description={k('confirm.body', { labels: p.labels.join(', ') })}>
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
