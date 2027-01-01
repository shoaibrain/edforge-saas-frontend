/**
 * Bill students: one page for one child, a family, grades or any mix.
 * 1 Who, 2 For (the billing calendar), 3 Fees on the left; what goes out on
 * the right; the due date and Issue in the dock. Route: /finance/invoices/generate.
 */
import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { PencilLine } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, Modal, ModalFooter, PageHead, Skeleton, TaskCommit, TaskPage, TaskStep, useIsPhone, useMediaQuery, useTaskFrame } from '@edforge/ui'
import { useDashboardSummary, useStudentFamily } from '@edforge/finance-services'
import { schoolDayOf } from '@edforge/date-utils'
import { useSchoolTimeZone } from '../../../hooks/useSchoolToday'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { adShort, copyVerdicts, daysPastDue, dayLabel, monthName, tokenKey, type WhoToken } from '../../../lib/finance'
import { gradeLabelOf } from '../generate-invoice/labels'
import { AccountCard } from './AccountCard'
import { DueChoice } from './DueChoice'
import { ManyPreview } from './ManyPreview'
import { ReadFailed } from '../../shared/ReadFailed'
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
  const summary = useDashboardSummary(schoolId, { academicYear: p.year?.name }, { enabled: !!p.year?.name })
  const timeZone = useSchoolTimeZone()
  // The child's account says when they last paid (S4-07): no school payment list is read.
  const lastPaidDay = p.one && p.oneSide.lastPaymentDate ? schoolDayOf(p.oneSide.lastPaymentDate, timeZone) : undefined
  const [discountFor, setDiscountFor] = useState<string | null>(null)
  const [oneOffOpen, setOneOffOpen] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const gradeLabel = (g: string) => gradeLabelOf(g, t)
  const many = !p.one
  const phone = useIsPhone()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const firstLabel = p.labels[0] ?? ''
  const leave = () => void navigate({ to: '/accounts', search: { view: 'bills' } as never })
  // On a phone and a tablet in the hand the shell's task bar names the task and holds Cancel (FS-8): one title, one Cancel.
  const shellBar = useTaskFrame({ title: k('title'), onCancel: leave })

  if (p.outcome) {
    return (
      <div className="p-6">
        <BillDone outcome={p.outcome.result} issue={p.outcome.issue} onAnother={p.reset} onIssueRest={() => void p.issueRest()} issuing={p.issuingRest} onOpenOne={(invoiceId) => void navigate({ to: '/invoices/$invoiceId', params: { invoiceId } })} onOpen={() => void navigate({ to: '/accounts', search: { view: 'bills', preset: p.outcome!.issue ? 'all' : 'draft' } as never })} />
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
  const dueText = k('preview.due', { date: dayLabel(p.dueDate, p.calendar, lang), ad: adShort(p.dueDate, lang), days: -daysPastDue(p.dueDate, p.today) })
  const studentsBilled = p.manySide.grades.reduce((n, g) => n + g.invoices, 0)
  const go = (issue: boolean) => {
    if (p.blocked || p.running) return
    if (issue && many) return setConfirm(true)
    void p.run(issue)
  }

  const issueCount = many ? studentsBilled * Math.max(1, p.labels.length) : p.labels.length
  const issueLabel = many ? (studentsBilled > 0 ? k('dock.issueMany', { count: issueCount }) : k('dock.issue')) : p.labels.length > 1 ? k('dock.issueN', { count: issueCount }) : k('dock.issue')
  const draftLabel = many ? k('dock.drafts') : k('dock.draft')
  const outcomeLine = [
    money(total),
    many ? k('dock.subMany', { label: p.labels.join(', '), count: p.who.resolved.count }) : existingDraft ? k('dock.subDraft', { label: firstLabel, invoice: existingDraft.invoiceNumber }) : k('dock.subOne', { label: p.labels.join(', ') }),
  ].join(' · ')
  const already = p.manySide.grades.reduce((n, g) => n + g.duplicates, 0)
  const checks =
    many && p.who.resolved.count > 0 && !p.manySide.checking && p.manySide.grades.length > 0
      ? [
          k('checks.gets', { count: studentsBilled }),
          already > 0 ? k('preview.already', { count: already }) : '',
          p.manySide.unavailable > 0 ? k('preview.unavailable', { count: p.manySide.unavailable }) : '',
          p.manySide.owing ? k(p.showEarlier ? 'checks.owingShown' : 'checks.owing', { count: p.manySide.owing }) : '',
          p.labels.length > 1 ? k('preview.perMonth', { count: p.labels.length }) : '',
        ].filter(Boolean)
      : []
  const names = new Map(p.who.resolved.students.map((st) => [st.studentId, st.name]))

  const description = (
    <>
      <b className="font-semibold text-[rgb(var(--text-primary))]">{p.labels.length > 1 ? k('labelsCount', { count: p.labels.length }) : firstLabel}</b>
      {' · '}
      {k('dueOn', { date: dayLabel(p.dueDate, p.calendar, lang) })}
    </>
  )
  const draftsLink = draftCount > 0 && (
    <Link
      to="/invoices"
      search={{ flag: 'drafts' }}
      className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full bg-[rgb(var(--background-tertiary))] px-3 text-sm font-medium text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-secondary))]"
      title={k('draftsSub')}
    >
      <PencilLine className="h-4 w-4 text-[rgb(var(--state-warning-fg))]" aria-hidden="true" />
      {k('drafts', { count: draftCount })}
    </Link>
  )

  return (
    <TaskPage>
      {!phone && !touch && !shellBar && <PageHead back={{ label: k('back'), onPress: () => void navigate({ to: '/accounts' }) }} title={k('title')} sub={k('sub')} />}
      {(firstLabel || draftCount > 0) && (
        <div className="mb-3 flex min-w-0 flex-wrap items-center justify-between gap-3 text-sm tabular-nums text-[rgb(var(--text-secondary))]">
          {firstLabel ? <span className="min-w-0">{description}</span> : <span />}
          {draftsLink}
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,42%)]">
        <div className="flex min-w-0 flex-col">
          <TaskStep id="bill-who" n={1} title={k('who.title')} done={p.who.resolved.count > 0} value={p.who.resolved.count === 0 ? undefined : p.one ? k('who.one') : k('who.many', { count: p.who.resolved.count })}>
            <div className="flex flex-col gap-3">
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
                <Link to="/accounts" className="shrink-0 whitespace-nowrap font-semibold text-[rgb(var(--text-primary))] underline">{k('who.seeAll')}</Link>
              </p>
            )}
            {many && !!p.manySide.draftStudents && <p role="note" className="rounded-2xl bg-[rgb(var(--area-finance-soft))] px-4 py-3 text-sm text-[rgb(var(--area-finance-ink))]">{k('notice.draftsMany', { count: p.manySide.draftStudents, label: firstLabel })}</p>}
            {existingDraft && <DraftNotice text={k('notice.draftOne', { label: firstLabel, invoice: existingDraft.invoiceNumber, amount: money(existingDraft.grandTotal) })} invoice={existingDraft} />}
            {p.repeats.map((r) => (
              <RepeatedFeeNotice key={r.feeStructureId + r.keep.id} schoolId={schoolId} repeat={r} verdicts={verdicts} who={p.one?.name ?? ''} canCancel={approver} money={money} />
            ))}
            </div>
          </TaskStep>

          <TaskStep id="bill-for" n={2} title={k('period.title')} done={!!firstLabel} value={firstLabel ? (p.labels.length > 1 ? k('labelsCount', { count: p.labels.length }) : firstLabel) : undefined}>
            <div className="flex flex-col gap-3">
            {p.year ? (
              <BillingCalendar year={slots.year} terms={slots.terms} months={slots.months} pick={p.pick} onPick={p.setPick} />
            ) : p.yearsFailed ? (
              <p role="alert" className="m-0 flex flex-wrap items-center gap-x-3 text-sm text-[rgb(var(--text-secondary))]">
                {k('period.readFailed')}
                <button type="button" className="min-h-11 font-semibold text-[rgb(var(--text-primary))] underline" onClick={p.readYears}>{k('period.retry')}</button>
              </p>
            ) : (
              p.yearsLoading && <p role="status" className="m-0 text-sm text-[rgb(var(--text-secondary))]">{k('blocked.loading')}</p>
            )}
            {firstLabel && <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{k(`period.note.${p.labels.length > 1 ? 'months' : p.periodKind}`, { count: p.labels.length })}</p>}
            <DueChoice
              due={dayLabel(p.dueDate, p.calendar, lang)}
              dueAd={adShort(p.dueDate, lang)}
              preset={p.preset}
              onPreset={p.setPreset}
              monthName={monthName(p.dueMonth, p.calendar, lang)}
              showEarlier={p.showEarlier}
              onShowEarlier={p.setShowEarlier}
            />
            </div>
          </TaskStep>

          <TaskStep id="bill-fees" n={3} title={k('fees.title')} done={p.choices.ticked.size > 0} value={k('fees.ticked', { count: p.choices.ticked.size })}>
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
          </TaskStep>

          <TaskStep id="bill-how" n={4} title={k('how.title')} done={!!firstLabel && p.who.resolved.count > 0}>
            <GuardianNote value={p.notes} onChange={p.setNotes} many={many} />
          </TaskStep>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-4" aria-label={many ? k('preview.many') : k('preview.one')}>
          <h2 className="m-0 text-sm font-semibold text-[rgb(var(--text-secondary))]">{many ? k('preview.many') : k('preview.one')}</h2>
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
          ) : p.manySide.failed ? (
            <ReadFailed reads={[{ data: undefined, isError: true, error: undefined, refetch: p.manySide.retry }]} title={k('preview.failed')} />
          ) : p.awaitingCheck ? (
            <div aria-busy="true"><Skeleton className="h-[32.5rem] rounded-lg" /></div>
          ) : (
            <>
            <ManyPreview samples={p.manySide.samples} nameOf={(id) => names.get(id)} gradeLabel={gradeLabel} label={firstLabel} due={dueText} checking={p.manySide.checking} money={money} />
            <Stack
              head={k('preview.stackHead', { count: studentsBilled })}
              sub={k('preview.stackSub', { label: p.labels.join(', ') })}
              total={p.manySide.total}
              grades={p.manySide.grades.map((g) => ({ grade: g.grade, name: gradeLabel(g.grade), sub: [k('preview.gradeNew', { count: g.invoices }), g.eachAmount !== undefined ? (g.agreementPriced > 0 ? k('preview.eachSome', { count: g.invoices - g.agreementPriced, amount: money(g.eachAmount) }) : k('preview.each', { amount: money(g.eachAmount) })) : '', g.agreementPriced > 0 ? k('preview.byAgreement', { count: g.agreementPriced }) : '', g.duplicates > 0 ? k('preview.already', { count: g.duplicates }) : '', optInTicked ? k('preview.optInMatched') : ''].filter(Boolean).join(' · '), total: g.total }))}
              warnings={[]}
              checking={p.manySide.checking}
              money={money}
            />
            </>
          )}
          {checks.length > 0 && (
            <section aria-labelledby="bill-checks" className="rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4">
              <h3 id="bill-checks" className="m-0 mb-1 text-base font-semibold text-[rgb(var(--text-primary))]">{k('checks.title')}</h3>
              <ul className="m-0 list-none p-0 text-sm text-[rgb(var(--text-primary))]">
                {checks.map((line) => (
                  <li key={line} className="border-t border-[rgb(var(--separator))] py-2 first:border-t-0">{line}</li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>

      <TaskCommit
        outcome={outcomeLine}
        blocked={p.blocked ?? undefined}
        busy={p.running ? k('dock.working') : undefined}
        // The shell's task bar already holds Cancel on a phone and a tablet in the hand: one Cancel per screen.
        wayOut={shellBar ? undefined : { label: k('cancel'), onPress: leave }}
        quiet={{ label: draftLabel, shortLabel: k('dock.draftShort'), onPress: () => go(false), enabled: !p.running && !p.blocked }}
        commit={{ label: issueLabel, onPress: () => go(true), enabled: !p.running }}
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
    </TaskPage>
  )
}
