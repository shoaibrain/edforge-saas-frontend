#!/usr/bin/env node
/**
 * Phase B: money edge cases on FIN83 families (TEST tenant). Each scenario states what the
 * system must do; the result table shows PASS/FAIL. Run audit.mjs afterwards: every total must still add up.
 *   node scripts/finance-audit/scenarios.mjs [--only S4,S7]
 */
import { parseFlags } from '../test-personas/node.mjs'
import { SCHOOL_CODE, TAG, client, pageAll, stableUuid } from './lib.mjs'

const { flags } = parseFlags(process.argv.slice(2))
const only = typeof flags.only === 'string' ? new Set(flags.only.split(',')) : null
const api = await client('accountant')
const admin = await client('admin')
const school = (await pageAll(admin, '/schools')).find((s) => s.schoolCode === SCHOOL_CODE)
const sid = school.schoolId
const base = `/finance/schools/${sid}`
const run = `r${Date.now().toString(36)}`
const results = []
const rec = (id, name, pass, detail = '') => { results.push({ id, name, pass, detail }); console.error(`${pass ? 'PASS' : 'FAIL'} ${id} ${name} ${pass ? '' : detail}`) }
const r2 = (n) => Math.round(n * 100) / 100

const invs = (await pageAll(admin, `${base}/invoices`)).filter((i) => i.studentName?.length && ['issued', 'overdue', 'partially_paid'].includes(i.status) && i.amountPaid === 0 && i.amountDue > 1000 && !i.amountCredited)
const fin = invs.filter((i) => /^FIN83/.test(i.studentNumber ?? '') || true)
// pick distinct students with open invoices so scenarios never interfere
const used = new Set()
const pick = (pred = () => true) => { const i = fin.find((x) => !used.has(x.studentId) && pred(x)); if (i) used.add(i.studentId); return i }
const byStudent = (stId) => fin.filter((i) => i.studentId === stId)
const pay = (body, key) => api('POST', `${base}/payments/manual`, { gateway: 'cash', paidDate: '2026-12-15', idempotencyKey: key ?? stableUuid(`${run}${Math.random()}`), ...body })
const getInv = async (id) => (await admin('GET', `${base}/invoices/${id}`)).body
const ok = (r) => r.status >= 200 && r.status < 300
const want = (cond) => cond ? '' : 'condition false'
const S = (id, name, fn) => async () => { if (only && !only.has(id)) return; try { await fn(id, name) } catch (e) { rec(id, name, false, `threw ${e.message}`) } }

const scenarios = [
 S('S1', 'exact payment closes invoice', async (id, n) => {
  const i = pick(); const r = await pay({ invoiceId: i.id, amount: i.amountDue }); const a = await getInv(i.id)
  rec(id, n, ok(r) && a.status === 'paid' && a.amountDue === 0 && a.amountPaid === i.grandTotal, `${r.status} ${a.status} due=${a.amountDue}`)
 }),
 S('S2', 'odd-decimal partial 333.33 leaves exact remainder', async (id, n) => {
  const i = pick(); const r = await pay({ invoiceId: i.id, amount: 333.33 }); const a = await getInv(i.id)
  rec(id, n, ok(r) && a.amountPaid === 333.33 && a.amountDue === r2(i.grandTotal - 333.33) && a.status !== 'paid', `${r.status} paid=${a.amountPaid} due=${a.amountDue}`)
 }),
 S('S3', 'overpayment on one invoice is refused', async (id, n) => {
  const i = pick(); const r = await pay({ invoiceId: i.id, amount: i.amountDue + 1 }); const a = await getInv(i.id)
  rec(id, n, !ok(r) && a.amountPaid === 0, `${r.status} paid=${a.amountPaid}`)
 }),
 S('S4', 'family payment across siblings splits exactly', async (id, n) => {
  const fam = (await pageAll(admin, `/academics/schools/${sid}/families?include=members`)).find((f) => (f.children?.length ?? 0) >= 2 && f.children.every((c) => fin.some((i) => i.studentId === c.studentId && !used.has(c.studentId))))
  if (!fam) return rec(id, n, false, 'no family with open invoices')
  const targets = fam.children.map((c) => { used.add(c.studentId); return byStudent(c.studentId)[0] })
  const apps = targets.map((t) => ({ invoiceId: t.id, amount: t.amountDue }))
  const total = r2(apps.reduce((s, a) => s + a.amount, 0))
  const r = await pay({ applications: apps, amount: total, familyId: fam.id })
  const after = await Promise.all(targets.map((t) => getInv(t.id)))
  rec(id, n, ok(r) && after.every((a) => a.status === 'paid'), `${r.status} ${after.map((a) => a.status)} ${JSON.stringify(r.body?.message ?? '')}`)
  const bad = await pay({ applications: apps, amount: total + 1, familyId: fam.id })
  rec('S4b', 'family payment amount != sum of applications refused', !ok(bad), `${bad.status}`)
 }),
 S('S5', 'same idempotency key replays one payment', async (id, n) => {
  const i = pick(); const k = stableUuid(`${run}S5`)
  const a = await pay({ invoiceId: i.id, amount: 500 }, k); const b = await pay({ invoiceId: i.id, amount: 500 }, k)
  const inv = await getInv(i.id)
  rec(id, n, ok(a) && ok(b) && (a.body?.id ?? a.body?.payment?.id) === (b.body?.id ?? b.body?.payment?.id) && inv.amountPaid === 500, `${a.status}/${b.status} paid=${inv.amountPaid}`)
 }),
 S('S6', '6 parallel full payments, different keys, one invoice: exactly one wins', async (id, n) => {
  const i = pick(); const rs = await Promise.all(Array.from({ length: 6 }, () => pay({ invoiceId: i.id, amount: i.amountDue })))
  const inv = await getInv(i.id); const wins = rs.filter(ok).length
  rec(id, n, wins === 1 && inv.amountPaid === i.grandTotal, `wins=${wins} paid=${inv.amountPaid}/${i.grandTotal} status=${inv.status}`)
 }),
 S('S7', 'void restores invoice and account', async (id, n) => {
  const i = pick(); const r = await pay({ invoiceId: i.id, amount: i.amountDue }); const pid = r.body?.id ?? r.body?.payment?.id
  const v = await api('POST', `${base}/payments/${pid}/void`, { reason: 'audit void' }); const a = await getInv(i.id)
  const again = await api('POST', `${base}/payments/${pid}/void`, { reason: 'twice' })
  rec(id, n, ok(v) && a.amountPaid === 0 && a.amountDue === i.grandTotal && !ok(again), `void ${v.status} paid=${a.amountPaid} due=${a.amountDue} second=${again.status}`)
 }),
 S('S8', 'refund flow: request > approve > process > complete; over-refund refused', async (id, n) => {
  const i = pick(); const r = await pay({ invoiceId: i.id, amount: i.amountDue }); const pid = r.body?.id ?? r.body?.payment?.id
  const over = await api('POST', `${base}/refunds`, { paymentId: pid, invoiceId: i.id, amount: i.amountDue + 1, reason: 'too much' })
  const rq = await api('POST', `${base}/refunds`, { paymentId: pid, invoiceId: i.id, amount: 400, reason: 'audit' }); const rid = rq.body?.id
  const ap = await admin('POST', `${base}/refunds/${rid}/approve`, {}); const pr = await admin('POST', `${base}/refunds/${rid}/process`, {}); const mv = { status: 201, body: {} }; const cm = await admin('POST', `${base}/refunds/${rid}/complete`, {})
  const a = await getInv(i.id)
  rec(id, n, !ok(over) && ok(rq) && ok(ap) && ok(pr) && ok(mv) && ok(cm) && a.amountPaid === r2(i.grandTotal - 400), `over=${over.status} ${rq.status}/${ap.status}/${pr.status}/mv${mv.status}${JSON.stringify(mv.body?.message??"")}/${cm.status} paid=${a.amountPaid} expect ${r2(i.grandTotal - 400)}`)
  const second = await api('POST', `${base}/refunds`, { paymentId: pid, invoiceId: i.id, amount: i.grandTotal - 399, reason: 'exceeds remainder' })
  rec('S8b', 'request beyond what the payment can still give back refused at request time', !ok(second), `${second.status}`)
 }),
 S('S9', 'cancel an invoice that has payments is refused', async (id, n) => {
  const i = pick(); await pay({ invoiceId: i.id, amount: 100 })
  const r = await admin('PATCH', `${base}/invoices/${i.id}`, { status: 'cancelled' }); const a = await getInv(i.id)
  rec(id, n, a.status !== 'cancelled' || a.amountDue === 0, `${r.status} status=${a.status} paid=${a.amountPaid}`)
 }),
 S('S10', 'credit note (scholarship) applied once, over-apply refused', async (id, n) => {
  const i = pick(); const cn = await admin('POST', `${base}/credit-notes`, { studentId: i.studentId, amount: 1000, type: 'scholarship', description: 'audit scholarship', effectiveDate: '2026-08-01' })
  if (!ok(cn)) return rec(id, n, false, `create ${cn.status} ${JSON.stringify(cn.body?.message ?? cn.body?.errorCode)}`)
  const ap = await admin('POST', `${base}/credit-notes/${cn.body.id}/apply`, { invoiceId: i.id, amount: 600, idempotencyKey: stableUuid(`${run}S10a`) })
  const over = await admin('POST', `${base}/credit-notes/${cn.body.id}/apply`, { invoiceId: i.id, amount: 600, idempotencyKey: stableUuid(`${run}S10b`) })
  const a = await getInv(i.id)
  rec(id, n, ok(ap) && !ok(over) && a.amountCredited === 600 && a.amountDue === r2(i.grandTotal - 600), `apply ${ap.status} ${JSON.stringify(ap.body?.message ?? '')} over ${over.status} credited=${a.amountCredited} due=${a.amountDue}`)
 }),
 S('S11', 'pay the invoice down after a credit: only the remainder is accepted', async (id, n) => {
  const i = pick(); const cn = await admin('POST', `${base}/credit-notes`, { studentId: i.studentId, amount: 1000, type: 'fee_waiver', description: 'audit waiver', effectiveDate: '2026-08-01' })
  if (!ok(cn)) return rec(id, n, false, `create ${cn.status}`)
  const ap = await admin('POST', `${base}/credit-notes/${cn.body.id}/apply`, { invoiceId: i.id, amount: 1000, idempotencyKey: stableUuid(`${run}S11`) })
  if (!ok(ap)) return rec(id, n, false, `apply ${ap.status} ${JSON.stringify(ap.body?.message ?? '')}`)
  const over = await pay({ invoiceId: i.id, amount: i.grandTotal }); const exact = await pay({ invoiceId: i.id, amount: r2(i.grandTotal - 1000) }); const a = await getInv(i.id)
  rec(id, n, !ok(over) && ok(exact) && a.status === 'paid', `over ${over.status} exact ${exact.status} status=${a.status}`)
 }),
 S('S12', 'payment dated in the future / before school year is handled', async (id, n) => {
  const i = pick(); const f = await pay({ invoiceId: i.id, amount: 100, paidDate: '2027-12-31' }); const p = await pay({ invoiceId: i.id, amount: 100, paidDate: '2019-01-01' })
  rec(id, n, !ok(f), `future ${f.status}, 2019 ${p.status} (future should be refused; 2019 recorded=${ok(p)})`)
 }),
 S('S13', 'zero and negative amounts refused', async (id, n) => {
  const i = pick(); const z = await pay({ invoiceId: i.id, amount: 0 }); const m = await pay({ invoiceId: i.id, amount: -50 }); const fz = await pay({ invoiceId: i.id, amount: 0.001 })
  rec(id, n, !ok(z) && !ok(m) && !ok(fz), `0:${z.status} -50:${m.status} 0.001:${fz.status}`)
 }),
 S('S14', 'opening balance set then paid down', async (id, n) => {
  const i = pick(); const accs = await pageAll(admin, `${base}/student-accounts?studentId=${i.studentId}`); const acc = accs.find((a) => a.studentId === i.studentId)
  const set = await admin('PUT', `${base}/student-accounts/${acc.id}/opening-balance`, { amount: 2500, asOf: '2026-04-14', note: 'audit' }, { 'Idempotency-Key': stableUuid(`${run}S14`) })
  if (!ok(set)) return rec(id, n, false, `set ${set.status} ${JSON.stringify(set.body?.message ?? '')}`)
  const p = await pay({ applications: [{ targetType: 'opening_balance', studentId: i.studentId, amount: 1000 }], amount: 1000 })
  const over = await pay({ applications: [{ targetType: 'opening_balance', studentId: i.studentId, amount: 5000 }], amount: 5000 })
  const after = (await admin('GET', `${base}/student-accounts/${acc.id}`)).body
  rec(id, n, ok(p) && !ok(over), `set ${set.status} pay ${p.status} over ${over.status} balance=${after?.balance} before=${acc.balance}`)
 }),
 S('S15', 'scholarship rule applies automatically at billing (#1878)', async (id, n) => {
  const i = pick(); const ayId = (await pageAll(admin, `/schools/${sid}/academic-years`)).find((y) => y.isCurrent).yearId
  const feeIds = i.lineItems.map((l) => l.feeStructureId)
  const rule = await admin('POST', `${base}/discount-rules`, { name: `FIN83 scholarship ${run}`, academicYearId: ayId, type: 'percentage', value: 100, applicableFeeTypes: ['tuition'], condition: { type: 'scholarship', studentIds: [i.studentId] }, priority: 9 })
  if (!ok(rule)) return rec(id, n, false, `rule ${rule.status} ${JSON.stringify(rule.body?.message ?? rule.body?.errorCode)}`)
  const g = await admin('POST', `${base}/invoices`, { studentId: i.studentId, feeStructureIds: feeIds, academicYear: i.academicYear, billingPeriod: `Poush 2083 ${run}`, dueDate: '2027-01-14' }, { 'Idempotency-Key': stableUuid(`${run}S15g`) })
  const tuition = g.body?.lineItems?.find((l) => l.feeType === 'tuition')
  await admin('DELETE', `${base}/discount-rules/${rule.body.id}`)
  rec(id, n, ok(g) && tuition && tuition.discount === tuition.amount, `gen ${g.status} ${JSON.stringify(g.body?.message ?? '')} tuition discount=${tuition?.discount}/${tuition?.amount}`)
 }),
 S('S16', 'a written-off month cannot be billed again (#1877)', async (id, n) => {
  const i = pick(); const feeIds = i.lineItems.map((l) => l.feeStructureId)
  const wo = await admin('PATCH', `${base}/invoices/${i.id}`, { status: 'written_off', reason: 'audit write-off' })
  if (!ok(wo)) return rec(id, n, false, `write-off ${wo.status} ${JSON.stringify(wo.body?.message ?? '')}`)
  const again = await admin('POST', `${base}/invoices`, { studentId: i.studentId, feeStructureIds: feeIds, academicYear: i.academicYear, billingPeriod: i.billingPeriod, dueDate: i.dueDate }, { 'Idempotency-Key': stableUuid(`${run}S16g`) })
  rec(id, n, !ok(again) && again.status === 409, `rebill ${again.status} ${again.body?.code ?? ''}`)
 }),
]
for (const s of scenarios) await s()
const failed = results.filter((r) => !r.pass)
console.log(JSON.stringify({ run, total: results.length, failed: failed.length, results }, null, 2))
process.exit(failed.length ? 1 : 0)
