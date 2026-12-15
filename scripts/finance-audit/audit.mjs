#!/usr/bin/env node
/**
 * Finance invariant audit (read-only) on the TEST tenant.
 *   node scripts/finance-audit/audit.mjs <schoolId> [--persona admin] [--out report.json]
 * Pulls every invoice, payment, account, ledger and statement, then checks that
 * they add up. Exits 1 when any invariant is violated.
 */
import { writeFileSync } from 'node:fs'
import { apiCall, loadBundle, parseFlags, personaTokens } from '../test-personas/node.mjs'

const { positional, flags } = parseFlags(process.argv.slice(2))
const schoolId = positional[0]
if (!schoolId) { console.error('usage: audit.mjs <schoolId> [--persona admin] [--out file]'); process.exit(2) }
const persona = typeof flags.persona === 'string' ? flags.persona : 'admin'
const bundle = loadBundle()
let tokens = await personaTokens(bundle, persona)
let tokenAt = Date.now()
const base = `/finance/schools/${schoolId}`

async function get(path) {
  if (Date.now() - tokenAt > 40 * 60_000) { tokens = await personaTokens(bundle, persona, { fresh: true }); tokenAt = Date.now() }
  for (let i = 0; i < 4; i++) {
    const r = await apiCall(tokens, 'GET', path)
    if (r.status === 429 || r.status >= 500) { await new Promise((s) => setTimeout(s, 800 * (i + 1))); continue }
    return r
  }
  throw new Error(`GET ${path} failed`)
}
async function pageAll(path, limit = 100) {
  const out = []
  let cursor
  for (;;) {
    const q = `${path}${path.includes('?') ? '&' : '?'}limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`
    const r = await get(q)
    if (r.status !== 200) throw new Error(`${q} -> ${r.status}`)
    out.push(...(r.body.items ?? []))
    cursor = r.body.lastEvaluatedKey
    if (!r.body.hasMore || !cursor) break
  }
  return out
}
async function pool(items, n, fn) {
  const res = new Array(items.length); let i = 0
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; res[k] = await fn(items[k]) } }))
  return res
}

const viol = []
const bad = (code, ref, msg) => viol.push({ code, ref, msg })
const eq = (a, b) => Math.abs((a ?? 0) - (b ?? 0)) < 0.005
const r2 = (n) => Math.round(n * 100) / 100

console.error('fetching invoices, payments, accounts…')
const invoices = await pageAll(`${base}/invoices`)
const payments = await pageAll(`${base}/payments`)
const accounts = await pageAll(`${base}/student-accounts`)
const [totals, dash, paySum, accSum] = (await Promise.all([
  get(`${base}/invoices/totals`), get(`${base}/dashboard/summary`), get(`${base}/payments/summary`), get(`${base}/student-accounts/summary`),
])).map((r) => r.body)
console.error(`${invoices.length} invoices, ${payments.length} payments, ${accounts.length} accounts`)

// ---- invoice-level
const invById = new Map(invoices.map((i) => [i.id, i]))
const dupNo = new Map()
for (const inv of invoices) {
  dupNo.set(inv.invoiceNumber, (dupNo.get(inv.invoiceNumber) ?? 0) + 1)
  const lines = inv.lineItems ?? []
  let sub = 0, tax = 0, disc = 0
  for (const l of lines) {
    const gross = l.amount * (l.quantity ?? 1)
    if (!eq(l.total, gross - (l.discount ?? 0) + (l.taxAmount ?? 0))) bad('INV_LINE_TOTAL', inv.invoiceNumber, `line ${l.description}: total ${l.total} != ${gross}-${l.discount}+${l.taxAmount}`)
    sub += gross; tax += l.taxAmount ?? 0; disc += l.discount ?? 0
  }
  if (!eq(inv.subtotal, sub)) bad('INV_SUBTOTAL', inv.invoiceNumber, `subtotal ${inv.subtotal} != lines ${sub}`)
  if (!eq(inv.grandTotal, sub - disc - (inv.invoiceDiscount ?? 0) + tax) && !eq(inv.grandTotal, inv.subtotal - inv.discountTotal + inv.taxTotal)) bad('INV_GRAND', inv.invoiceNumber, `grand ${inv.grandTotal} != ${inv.subtotal}-${inv.discountTotal}+${inv.taxTotal}`)
  if (!['cancelled', 'written_off', 'draft'].includes(inv.status)) {
    const due = r2(inv.grandTotal - (inv.amountPaid ?? 0) - (inv.amountCredited ?? 0))
    if (!eq(inv.amountDue, due)) bad('INV_DUE', inv.invoiceNumber, `amountDue ${inv.amountDue} != ${due} (status ${inv.status})`)
    if (inv.amountDue < 0) bad('INV_NEG_DUE', inv.invoiceNumber, `negative due ${inv.amountDue}`)
    const exp = inv.amountDue <= 0.005 ? 'paid' : (inv.amountPaid > 0 || inv.amountCredited > 0) ? (inv.isOverdue ? 'overdue' : 'partially_paid') : (inv.isOverdue ? 'overdue' : 'issued')
    if (inv.status !== exp && !(['overdue','partially_paid'].includes(inv.status) && ['overdue','partially_paid'].includes(exp))) bad('INV_STATUS', inv.invoiceNumber, `status ${inv.status} expected ${exp} (paid ${inv.amountPaid}, due ${inv.amountDue})`)
  }
  if (inv.status === 'paid' && inv.amountDue > 0.005) bad('INV_PAID_BUT_DUE', inv.invoiceNumber, `paid with due ${inv.amountDue}`)
  if (inv.amountPaid + (inv.amountCredited ?? 0) > inv.grandTotal + 0.005) bad('INV_OVERPAID', inv.invoiceNumber, `paid+credited ${inv.amountPaid + (inv.amountCredited ?? 0)} > ${inv.grandTotal}`)
}
for (const [no, n] of dupNo) if (n > 1) bad('INV_DUP_NUMBER', no, `invoice number used ${n}x`)
// one live invoice per student+period+fee set
const periodKey = new Map()
for (const inv of invoices) {
  if (['cancelled', 'draft'].includes(inv.status)) continue
  const k = `${inv.studentId}|${inv.billingPeriod}|${(inv.lineItems ?? []).map((l) => l.feeStructureId).sort().join(',')}`
  periodKey.set(k, [...(periodKey.get(k) ?? []), inv.invoiceNumber])
}
for (const [k, v] of periodKey) if (v.length > 1) bad('INV_DUP_PERIOD', k.split('|').slice(0, 2).join('|'), `duplicate billing: ${v.join(', ')}`)

// ---- payment-level
const rcpt = new Map()
const paidByInv = new Map()
for (const p of payments) {
  if (p.receiptNumber) rcpt.set(p.receiptNumber, (rcpt.get(p.receiptNumber) ?? 0) + 1)
  const apps = p.applications ?? [], tg = p.targets ?? []
  const sa = r2(apps.reduce((s, a) => s + a.amount, 0)), st = r2(tg.reduce((s, a) => s + a.amount, 0))
  if (apps.length && !eq(sa, p.amount)) bad('PAY_APPLICATIONS', p.receiptNumber, `applications ${sa} != amount ${p.amount}`)
  if (tg.length && !eq(st, p.amount)) bad('PAY_TARGETS', p.receiptNumber, `targets ${st} != amount ${p.amount}`)
  const refunded = r2((p.refunds ?? []).filter((r) => ['completed', 'processing', 'approved'].includes(r.status)).reduce((s, r) => s + r.amount, 0))
  if (refunded > p.amount + 0.005) bad('PAY_OVER_REFUND', p.receiptNumber, `refunded ${refunded} > ${p.amount}`)
  if (p.status === 'refunded' && !eq(refunded, p.amount)) bad('PAY_REFUND_STATUS', p.receiptNumber, `status refunded but refunds ${refunded}/${p.amount}`)
  if (p.status === 'partially_refunded' && !(refunded > 0 && refunded < p.amount)) bad('PAY_PREFUND_STATUS', p.receiptNumber, `partially_refunded but refunds ${refunded}/${p.amount}`)
  if (['completed', 'partially_refunded'].includes(p.status)) {
    for (const a of apps) if (a.invoiceId) paidByInv.set(a.invoiceId, r2((paidByInv.get(a.invoiceId) ?? 0) + a.amount))
  }
  if (p.amount <= 0) bad('PAY_NONPOSITIVE', p.receiptNumber, `amount ${p.amount}`)
}
for (const [no, n] of rcpt) if (n > 1) bad('PAY_DUP_RECEIPT', no, `receipt number used ${n}x`)
for (const inv of invoices) {
  if (inv.status === 'cancelled') continue
  const sum = paidByInv.get(inv.id) ?? 0
  // refunds reduce amountPaid (refund of an invoice payment re-opens it)
  const refundOnInv = payments.filter((p) => (p.applications ?? []).some((a) => a.invoiceId === inv.id)).reduce((s, p) => {
    const share = (p.applications ?? []).filter((a) => a.invoiceId === inv.id).reduce((x, a) => x + a.amount, 0) / p.amount
    return s + share * (p.refunds ?? []).filter((r) => r.status === 'completed').reduce((x, r) => x + r.amount, 0)
  }, 0)
  if (!eq(r2(sum - refundOnInv), inv.amountPaid) && !eq(sum, inv.amountPaid)) bad('INV_PAID_VS_PAYMENTS', inv.invoiceNumber, `invoice.amountPaid ${inv.amountPaid} vs payments ${sum} (refunded ${r2(refundOnInv)})`)
}

// ---- account / ledger / statement
const accRes = await pool(accounts, 8, async (a) => {
  const [led, st] = await Promise.all([pageAll(`${base}/student-accounts/${a.id}/ledger`, 100), get(`${base}/student-accounts/${a.id}/statement`)])
  return { a, led, st: st.body, stStatus: st.status }
})
const invByAcc = new Map()
for (const i of invoices) invByAcc.set(i.studentAccountId, [...(invByAcc.get(i.studentAccountId) ?? []), i])
for (const { a, led, st, stStatus } of accRes) {
  const ref = a.studentNumber ?? a.studentFullName ?? a.id
  let run = 0
  for (const e of [...led].sort((x, y) => (x.createdAt < y.createdAt ? -1 : 1))) {
    run = r2(run + e.debit - e.credit)
    if (!eq(run, e.balance)) { bad('LEDGER_RUNNING', ref, `entry ${e.entryType} balance ${e.balance} != running ${run}`); break }
  }
  if (led.length && !eq(run, a.balance)) bad('ACC_BALANCE_VS_LEDGER', ref, `account.balance ${a.balance} != ledger ${run}`)
  const open = (invByAcc.get(a.id) ?? []).filter((i) => !['cancelled', 'draft', 'written_off', 'paid'].includes(i.status)).reduce((s, i) => s + i.amountDue, 0)
  if (!eq(open, a.balance)) bad('ACC_BALANCE_VS_INVOICES', ref, `account.balance ${a.balance} != open invoice dues ${r2(open)}`)
  const issuedDebits = led.filter((e) => e.entryType === 'invoice').reduce((s, e) => s + e.debit, 0)
  const issued = (invByAcc.get(a.id) ?? []).filter((i) => !['cancelled', 'draft'].includes(i.status)).reduce((s, i) => s + i.grandTotal, 0)
  if (led.length && !eq(issuedDebits, issued) && !led.some((e) => e.entryType !== 'invoice' && e.entryType !== 'payment')) bad('LEDGER_INVOICE_DEBITS', ref, `ledger invoice debits ${issuedDebits} != issued invoices ${r2(issued)}`)
  if (stStatus !== 200) bad('STMT_HTTP', ref, `statement ${stStatus}`)
  else {
    if (!eq(st.closingBalance, a.balance)) bad('STMT_CLOSING', ref, `statement closing ${st.closingBalance} != account ${a.balance}`)
    const calc = r2(st.previousBalance + (st.periodCharges ?? 0) - (st.periodPayments ?? 0))
    if (!eq(calc, st.closingBalance)) bad('STMT_ARITH', ref, `prev ${st.previousBalance}+charges ${st.periodCharges}-payments ${st.periodPayments} = ${calc} != closing ${st.closingBalance}`)
  }
}

// ---- reports vs source rows
const live = invoices.filter((i) => i.status !== 'cancelled' && i.status !== 'draft')
const billed = r2(live.reduce((s, i) => s + (i.status === 'written_off' ? i.amountPaid : i.grandTotal - (i.amountCredited ?? 0)), 0))
const collectedInv = r2(live.reduce((s, i) => s + (i.amountPaid ?? 0), 0))
const owed = r2(live.filter((i) => !['written_off', 'paid'].includes(i.status)).reduce((s, i) => s + i.amountDue, 0))
if (!eq(totals.billed, billed)) bad('TOTALS_BILLED', 'invoices/totals', `${totals.billed} != sum ${billed}`)
if (!eq(totals.collected, collectedInv)) bad('TOTALS_COLLECTED', 'invoices/totals', `${totals.collected} != sum(invoice.amountPaid) ${collectedInv}`)
if (!eq(totals.owed, owed)) bad('TOTALS_OWED', 'invoices/totals', `${totals.owed} != sum(open dues) ${owed}`)
const bsS = r2(totals.byStatus.reduce((s, x) => s + x.collected, 0))
if (!eq(bsS, totals.collected)) bad('TOTALS_BYSTATUS_COLLECTED', 'invoices/totals', `sum(byStatus.collected) ${bsS} != collected ${totals.collected}`)
const bmS = r2(totals.byMonth.reduce((s, x) => s + x.billed, 0))
if (!eq(bmS, totals.billed)) bad('TOTALS_BYMONTH_BILLED', 'invoices/totals', `sum(byMonth.billed) ${bmS} != billed ${totals.billed}`)
const netPay = r2(payments.filter((p) => ['completed', 'partially_refunded'].includes(p.status)).reduce((s, p) => s + p.amount - (p.refunds ?? []).filter((r) => r.status === 'completed').reduce((x, r) => x + r.amount, 0), 0))
if (!eq(paySum.netCollected, netPay)) bad('PAYSUM_NET', 'payments/summary', `${paySum.netCollected} != sum ${netPay}`)
if (!eq(dash.totalCollected, paySum.netCollected)) bad('DASH_COLLECTED_VS_PAYSUM', 'dashboard', `dashboard ${dash.totalCollected} != payments summary ${paySum.netCollected}`)
if (!eq(dash.totalInvoiced, billed)) bad('DASH_INVOICED', 'dashboard', `${dash.totalInvoiced} != ${billed}`)
if (!eq(dash.outstanding, owed)) bad('DASH_OUTSTANDING', 'dashboard', `${dash.outstanding} != ${owed}`)
const gwS = r2(Object.values(dash.paymentsByGatewayAmount ?? {}).reduce((s, x) => s + x, 0))
const grossPay = r2(payments.filter((p) => ['completed', 'partially_refunded'].includes(p.status)).reduce((s, p) => s + p.amount, 0))
if (!eq(gwS, grossPay) && !eq(gwS, netPay)) bad('DASH_GATEWAY_SUM', 'dashboard', `byGateway ${gwS} != payments gross ${grossPay} / net ${netPay}`)
const bucketSum = Object.values(dash.invoicesByStatus ?? {}).reduce((a, b) => a + b, 0)
if (bucketSum !== invoices.length) bad('DASH_STATUS_BUCKETS', 'dashboard.invoicesByStatus', `buckets sum ${bucketSum} != ${invoices.length} invoices`)
const lateOpen = invoices.filter((i) => ['issued', 'partially_paid', 'overdue'].includes(i.status) && i.amountDue > 0 && i.dueDate.slice(0, 10) < dash.cashToday.date).length
if ((dash.invoicesByStatus?.overdue ?? 0) !== lateOpen) bad('DASH_OVERDUE_COUNT', 'dashboard', `overdue count ${dash.invoicesByStatus?.overdue} != late open invoices ${lateOpen}`)
const gradeInv = r2((dash.byGradeLevel ?? []).reduce((s, x) => s + x.totalInvoiced, 0))
if (!eq(gradeInv, dash.totalInvoiced)) bad('DASH_GRADE_INVOICED', 'dashboard.byGradeLevel', `sum ${gradeInv} != totalInvoiced ${dash.totalInvoiced}`)
const gradeOut = r2((dash.byGradeLevel ?? []).reduce((s, x) => s + x.outstanding, 0))
if (!eq(gradeOut, dash.outstanding)) bad('DASH_GRADE_OUTSTANDING', 'dashboard.byGradeLevel', `sum ${gradeOut} != outstanding ${dash.outstanding}`)
const accBal = r2(accounts.reduce((s, a) => s + Math.max(a.balance, 0), 0))
if (!eq(accSum.owed?.total, accBal)) bad('ACCSUM_OWED', 'student-accounts/summary', `${accSum.owed?.total} != sum(account.balance>0) ${accBal}`)
const ageS = r2(['notDue', 'd1_30', 'd31_60', 'd61_90', 'd90plus'].reduce((s, k) => s + (accSum.owed?.[k] ?? 0), 0))
if (!eq(ageS, accSum.owed?.total)) bad('ACCSUM_AGE_BUCKETS', 'student-accounts/summary', `buckets ${ageS} != total ${accSum.owed?.total}`)
const gradeOwed = r2((accSum.byGrade ?? []).reduce((s, x) => s + x.owed, 0))
if (!eq(gradeOwed, accSum.owed?.total)) bad('ACCSUM_BYGRADE', 'student-accounts/summary', `byGrade ${gradeOwed} != total ${accSum.owed?.total}`)
// receipts
const sample = payments.filter((_, i) => i % Math.max(1, Math.floor(payments.length / 150)) === 0)
await pool(sample, 8, async (p) => {
  const r = await get(`/finance/payments/${p.id}/receipt?schoolId=${schoolId}`)
  if (r.status !== 200) return bad('RECEIPT_HTTP', p.receiptNumber, `receipt ${r.status}`)
  const rb = r.body, amt = rb.amount ?? rb.totalAmount ?? rb.total
  if (amt !== undefined && !eq(amt, p.amount)) bad('RECEIPT_AMOUNT', p.receiptNumber, `receipt ${amt} != payment ${p.amount}`)
  if (rb.receiptNumber && rb.receiptNumber !== p.receiptNumber) bad('RECEIPT_NUMBER', p.receiptNumber, `receipt shows ${rb.receiptNumber}`)
})

const byCode = {}
for (const v of viol) (byCode[v.code] ??= []).push(v)
const report = { schoolId, counts: { invoices: invoices.length, payments: payments.length, accounts: accounts.length, receiptsChecked: sample.length }, billed, collectedInv, owed, netPay, violations: Object.fromEntries(Object.entries(byCode).map(([k, v]) => [k, { count: v.length, examples: v.slice(0, 5) }])) }
if (typeof flags.out === 'string') writeFileSync(flags.out, JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))
process.exit(viol.length ? 1 : 0)
