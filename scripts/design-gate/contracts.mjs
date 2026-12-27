#!/usr/bin/env node
/**
 * The rights contract (G-14): the app's KIND_RIGHTS (packages/abac/src/rights/kinds.ts, who may create,
 * act on and approve each kind of record, money included) against the locked dock contract
 * (language/dock/kinds.mjs in the private design). Run by gate part 0.
 *
 *   node scripts/design-gate/contracts.mjs [--app <dir>]      design from DESIGN_SOURCE_DIR
 *
 * Trusted side only: the design file runs here, but the app's kinds.ts is never run. It is read as
 * data with the TypeScript parser (object and array literals, its consts, spreads and its three
 * helpers each/j/quiet, whose source must stay as written here), so a pull request's code never runs
 * beside the design checkout. Anything else in KIND_RIGHTS fails closed.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

export const KIND_IDS = {
  Student: 'student', Staff: 'staff', 'Contact (family)': 'contact', Enrollment: 'enrollment', 'Section (class)': 'section',
  Course: 'course', Exam: 'exam', Score: 'score', Attendance: 'attendance', 'Absence note': 'absence-note', Leave: 'leave',
  Invoice: 'invoice', Payment: 'payment', Fee: 'fee', 'Room and bed': 'room', 'Health visit': 'health-visit', Incident: 'incident',
  Bus: 'bus', Route: 'route', Message: 'message', 'Notice and form': 'notice', Inquiry: 'inquiry', Loan: 'loan', 'School document': 'school-document',
}

export const ACTION_IDS = {
  'Take …': 'take-payment', 'Take payment': 'take-payment', 'Pay …': 'pay', Remind: 'remind', 'Send receipt': 'send-receipt',
  'Review details': 'review-details', 'Finish leaving': 'finish-leaving', 'Add a reason': 'add-absence-reason', 'Ask for leave': 'ask-for-leave',
  'Give a login': 'give-login', 'Take attendance': 'take-attendance', 'Enter scores': 'enter-scores', 'Remind the teacher': 'remind-teacher',
  Schedule: 'schedule', 'Publish results': 'publish-results', 'Put the families on the text queue': 'queue-texts',
  Approve: 'approve', Decline: 'decline', 'Give bed': 'give-bed', 'Take night attendance': 'take-night-attendance', 'Send home': 'send-home',
  'Back to class': 'back-to-class', 'Close incident': 'close-incident', 'Add the new inspection': 'add-inspection', 'Start the trip': 'start-trip',
  'Board students': 'board-students', 'Write to the office': 'write-to-office', "Remind who hasn't answered": 'remind-unanswered',
  "Tell the school I've read it": 'mark-read', 'Sign and send': 'sign-and-send', Reply: 'reply', 'Invite to visit': 'invite-to-visit', Admit: 'admit',
  'Lend a book': 'lend-book', 'Edit details': 'edit-details', 'Print report card': 'print-report-card', 'Print ID card': 'print-id-card',
  'is leaving the school': 'start-leaving', 'Record leave': 'record-leave', 'Edit contact': 'edit-contact', 'Print statement': 'print-statement',
  'Post to the class': 'post-to-class', 'Print the list': 'print-list', 'Change teacher': 'change-teacher', Edit: 'edit', 'Retire course': 'retire-course',
  'Print hall sheets': 'print-hall-sheets', 'Cancel exam': 'cancel-exam', 'Cancel my request': 'cancel-request', 'Print invoice': 'print-invoice',
  'Propose a credit note': 'propose-credit-note', 'Credit note': 'propose-credit-note', 'Ask to void this invoice': 'ask-to-void', 'Void this invoice': 'void-invoice', 'Print receipt': 'print-receipt', 'Ask to refund': 'ask-to-refund',
  'Move a student': 'move-student', 'Print room list': 'print-room-list', 'Call family': 'call-family', 'Print note': 'print-note',
  'Tell the family': 'tell-family', Print: 'print', 'Retire bus': 'retire-bus', 'Edit stops': 'edit-stops', 'Print route sheet': 'print-route-sheet',
  'New post': 'post-to-class', Message: 'message-teacher', 'Assign papers': 'assign-papers', 'Print schedule': 'print-schedule', Share: 'share',
  Mute: 'mute', 'Leave conversation': 'leave-conversation', 'Close inquiry': 'close-inquiry', Replace: 'replace', Remove: 'remove',
}

const holder = (h) => (h === '*staff in a colleague group' ? 'colleague-group' : h)
const words = (label) =>
  label
    .replace(/ \(quiet\)$/, '')
    .replace(/\$[\d,.]+/, '…')
    .replace(/^Remind Sarah$/, 'Remind')
    .replace(/^Ethan | for Ethan$/, '')
    .replace(/^Give bed N$/, 'Give bed')
    .replace(/^Message Claire Greene$/, 'Message')
    .replace(/^Assign \d+ papers?$/, 'Assign papers')
/** An unmapped label comes back as itself, so it can never match an id. */
const actionId = (label) => ACTION_IDS[words(label)] ?? `no id for "${label}"`
const state = (s) => s.replace(/ /g, '-')

const HELPERS = {
  each: ['(holders, value)', (holders, value) => Object.fromEntries(holders.map((h) => [h, value]))],
  j: ['(...actions)', (...actions) => ({ actions })],
  quiet: ['(action)', (action) => ({ actions: [action], quiet: true })],
}
const HELPER_SOURCE = {
  each: 'Object.fromEntries(holders.map((h) => [h, value]))',
  j: '({ actions })',
  quiet: '({ actions: [action], quiet: true })',
}

/** KIND_RIGHTS from kinds.ts source, read as data. Throws on anything it does not read. */
export function readKindRights(source) {
  const sf = ts.createSourceFile('kinds.ts', source, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS)
  const consts = new Map()
  let rights = null
  for (const st of sf.statements) {
    if (!ts.isVariableStatement(st)) continue
    for (const d of st.declarationList.declarations) {
      const name = d.name.getText(sf)
      if (HELPERS[name]) {
        const body = d.initializer && ts.isArrowFunction(d.initializer) ? d.initializer.body : null
        let text = body ? body.getText(sf) : ''
        text = text.replace(/\s+as\s+Partial<[^]*$/, '')
        if (text.replace(/\s+/g, ' ') !== HELPER_SOURCE[name]) throw new Error(`kinds.ts: helper ${name} changed; KIND_RIGHTS must stay plain data (update scripts/design-gate/contracts.mjs with it)`)
        continue
      }
      if (name === 'KIND_RIGHTS') rights = d.initializer
      else if (d.initializer) consts.set(name, d.initializer)
    }
  }
  if (!rights) throw new Error('kinds.ts: no KIND_RIGHTS')
  const value = (n) => {
    while (ts.isAsExpression(n) || ts.isSatisfiesExpression?.(n) || ts.isParenthesizedExpression(n) || ts.isTypeAssertionExpression?.(n)) n = n.expression
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return n.text
    if (ts.isNumericLiteral(n)) return Number(n.text)
    if (n.kind === ts.SyntaxKind.TrueKeyword) return true
    if (n.kind === ts.SyntaxKind.FalseKeyword) return false
    if (ts.isIdentifier(n) && consts.has(n.text)) return value(consts.get(n.text))
    if (ts.isArrayLiteralExpression(n)) return n.elements.flatMap((e) => (ts.isSpreadElement(e) ? value(e.expression) : [value(e)]))
    if (ts.isObjectLiteralExpression(n)) {
      const o = {}
      for (const p of n.properties) {
        if (ts.isSpreadAssignment(p)) Object.assign(o, value(p.expression))
        else if (ts.isPropertyAssignment(p)) o[ts.isStringLiteral(p.name) ? p.name.text : p.name.getText(sf)] = value(p.initializer)
        else throw new Error(`kinds.ts: ${p.getText(sf).slice(0, 60)} is not plain data`)
      }
      return o
    }
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && HELPERS[n.expression.text]) {
      return HELPERS[n.expression.text][1](...n.arguments.flatMap((a) => (ts.isSpreadElement(a) ? value(a.expression) : [value(a)])))
    }
    throw new Error(`kinds.ts: ${n.getText(sf).slice(0, 60)} is not plain data`)
  }
  return value(rights)
}

/** Each place the app's rights differ from the design's dock contract. */
export function compareRights(KINDS, KIND_RIGHTS) {
  const out = []
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  const sortKeys = (v) => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v)
  const ids = KINDS.map((k) => KIND_IDS[k.kind] ?? `no id for kind "${k.kind}"`)
  if (!same([...ids].sort(), Object.keys(KIND_RIGHTS).sort())) out.push(`kinds: the design has ${[...ids].sort().join(', ')}; the app has ${Object.keys(KIND_RIGHTS).sort().join(', ')}`)
  for (const k of KINDS) {
    const id = KIND_IDS[k.kind]
    const ours = KIND_RIGHTS[id]
    if (!ours) continue
    if (!same([...ours.create].sort(), [...(k.create?.roles ?? [])].sort())) out.push(`${k.kind}: who creates is ${JSON.stringify([...ours.create].sort())}, the design gives ${JSON.stringify([...(k.create?.roles ?? [])].sort())}`)
    const jobs = Object.fromEntries(Object.entries(k.job).map(([h, by]) => [holder(h), Object.fromEntries(Object.entries(by).map(([s, labels]) => [state(s), { actions: labels.map(actionId), quiet: labels.length === 1 && / \(quiet\)$/.test(labels[0]) }]))]))
    const mine = Object.fromEntries(Object.entries(ours.job).map(([h, by]) => [h, Object.fromEntries(Object.entries(by ?? {}).map(([s, job]) => [s, { actions: job.actions, quiet: Boolean(job.quiet) }]))]))
    if (!same(sortKeys(mine), sortKeys(jobs))) out.push(`${k.kind}: the jobs differ from the design (app ${JSON.stringify(mine)}, design ${JSON.stringify(jobs)})`)
    const more = Object.fromEntries(Object.entries(k.more).map(([h, items]) => [holder(h), items.map(actionId)]))
    if (!same(sortKeys(ours.more), sortKeys(more))) out.push(`${k.kind}: More differs from the design (app ${JSON.stringify(ours.more)}, design ${JSON.stringify(more)})`)
  }
  return out
}

async function main() {
  const argv = process.argv.slice(2)
  const app = resolve(argv.includes('--app') ? argv[argv.indexOf('--app') + 1] : process.env.DESIGN_GATE_APP ?? fileURLToPath(new URL('../..', import.meta.url)))
  const design = process.env.DESIGN_SOURCE_DIR
  const kindsTs = join(app, 'packages/abac/src/rights/kinds.ts')
  if (!existsSync(kindsTs)) {
    console.log('rights contract: the app has no KIND_RIGHTS yet; nothing to check')
    return 0
  }
  if (!design) {
    console.log('rights contract: not checked here (no design checkout); design-gate checks it')
    return 0
  }
  const file = join(design, 'language/dock/kinds.mjs')
  if (!existsSync(file)) {
    console.error(`rights contract: ${file} is missing from the design checkout`)
    return 1
  }
  const KINDS = new Function(`${readFileSync(file, 'utf8').replace(/^export const /gm, 'const ')}\nreturn KINDS`)()
  let rights
  try {
    rights = readKindRights(readFileSync(kindsTs, 'utf8'))
  } catch (e) {
    console.error(`rights contract: ${e.message}`)
    return 1
  }
  const problems = compareRights(KINDS, rights)
  if (problems.length) {
    console.error(`rights contract: KIND_RIGHTS differs from the locked dock contract in ${problems.length} place(s):\n  ${problems.join('\n  ')}`)
    return 1
  }
  console.log(`rights contract: KIND_RIGHTS matches the locked dock contract for all ${KINDS.length} kinds`)
  return 0
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(await main())
