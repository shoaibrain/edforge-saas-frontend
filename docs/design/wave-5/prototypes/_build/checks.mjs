// Figure checks: run `node checks.mjs` before publishing. Every figure that
// appears on more than one board is derived from F (shared.mjs); these
// assertions keep the parts adding up to their wholes.
import assert from 'node:assert/strict'
import { F, GRADE_COUNTS, MONTH_LAKH, TEACHER_DAY, STAFF, METHODS, TODAY_PAY, STAGES } from './shared.mjs'

const lakh = (s) => parseFloat(s) * (s.includes('crore') ? 100 : 1)
const eq = (a, b, what, tol = 0.05) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} ≠ ${b}`)

eq(GRADE_COUNTS.reduce((a, [, n]) => a + n, 0), F.enrolled, 'grades add up to enrolled')
eq(lakh(F.notDue) + lakh(F.overdue), lakh(F.owed), 'owed = not due + late (crore shown to 2 places)', 0.5)
eq(lakh(F.late1) + lakh(F.late31) + lakh(F.late60), lakh(F.overdue), 'late ages add up to late')
eq(MONTH_LAKH.reduce((a, b) => a + b, 0), lakh(F.collectedYear), 'month strip adds up to paid so far')
eq(MONTH_LAKH[7], Math.round(F.monthCollected / 10000) / 10, 'Mangsir bar = Mangsir collected, to 0.1 lakh')
eq(Math.round((lakh(F.collectedYear) / lakh(F.billed)) * 100), F.paidPct, 'paid % by value')
eq(F.owes + F.nothingOwed, F.enrolled, 'owes + nothing owed = enrolled')
eq(F.cashToday + F.bankToday, F.collectedToday, 'cash + bank = collected today')
eq(F.staffIn + F.away, F.staff, 'working + away = on staff')
eq(STAFF.length, F.staff, 'staff list length')
eq(TEACHER_DAY.filter((r) => r.title.startsWith('Grade')).length, 5, 'teacher has 5 classes')
eq(METHODS.reduce((a, [, v]) => a + v, 0), F.monthCollected, 'month methods add up to month collected', 0)
eq(METHODS.reduce((a, [, , n]) => a + n, 0), F.monthPayments, 'month method counts add up to month payments', 0)
eq(TODAY_PAY.length, F.paymentsToday, 'today payments list length', 0)
eq(STAGES.reduce((a, [, n]) => a + n, 0), F.enrolled, 'stages add up to enrolled', 0)
eq(TODAY_PAY.filter((r) => r[2] === 'Cash').reduce((a, r) => a + r[4], 0), F.cashToday, 'today cash rows = cash today', 0)
eq(TODAY_PAY.filter((r) => r[2] === 'Bank').reduce((a, r) => a + r[4], 0), F.bankToday, 'today bank rows = bank today', 0)
console.log('figure checks passed')
