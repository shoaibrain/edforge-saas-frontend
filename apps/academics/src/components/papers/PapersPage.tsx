/**
 * A student's papers (student documents): the shelf of papers the school
 * keeps, each drawn as the paper it is, with the open paper beside it.
 * Route trace: shell academicsRoute (/academics/$) → academics
 * studentPapersRoute (/students/$studentId/papers) → this page. Leaders and
 * the office add, replace and delete; the principal and organization admin
 * also place a legal hold; a guardian reads their own child's ready papers.
 * Retention is report-only, so nothing here mentions keeping periods.
 */
import { useMemo, useState } from 'react'
import { useNavigate, useParams } from '@tanstack/react-router'
import { Download, Eye, FolderOpen, Lock, Plus, RotateCcw, ShieldX, Trash2, Upload } from 'lucide-react'
import { readApiError } from '@edforge/api-client'
import { Button, Drawer, EmptyState, ErrorState, NoAccess, PageHero, Skeleton, cn, useConfirm, useIsPhone } from '@edforge/ui'
import type { Paper } from '@edforge/api-client/school-life'
import { useStudentAtSchool } from '../../hooks/useStudents'
import { useActiveSchoolId } from '../../stores/app.store'
import { isChecking, isRefused, paperName, shelfOrder } from './papers-model'
import { PaperThumb } from './PaperThumb'
import { AddPaperSheet, HoldSheet, ReplacePaperSheet } from './PaperSheets'
import { usePaperActions, usePapers, usePapersOn, usePapersRole } from './usePapers'
import { usePapersText } from './papersText'

const LINK =
  'inline-flex h-9 items-center gap-1.5 rounded-lg border border-[rgb(var(--border-primary))] px-3 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'

export function PapersPage() {
  const { studentId } = useParams({ strict: false }) as { studentId: string }
  const schoolId = useActiveSchoolId() || ''
  const navigate = useNavigate()
  const isPhone = useIsPhone()
  const { p, kind, date, error } = usePapersText()
  const on = usePapersOn()
  const role = usePapersRole(schoolId)
  const student = useStudentAtSchool(studentId, schoolId).data
  const given = student && 'firstName' in student ? student.firstName : ''
  const first = given || p('student')
  const papers = usePapers(studentId, schoolId, role.guardian, role.guardian || on)
  const actions = usePaperActions(studentId, schoolId)
  const { confirm, sheet } = useConfirm()

  const [pickedId, setPickedId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [replacing, setReplacing] = useState<Paper | null>(null)
  const [holding, setHolding] = useState<{ paper: Paper; release: boolean } | null>(null)
  const [removed, setRemoved] = useState<Paper[]>([])
  const [problem, setProblem] = useState<string | null>(null)

  const shelf = useMemo(() => shelfOrder(papers.data?.items ?? []), [papers.data])
  const open = shelf.find((x) => x.documentId === pickedId) ?? (isPhone ? null : (shelf[0] ?? null))
  const removedHere = removed.filter((r) => !shelf.some((x) => x.documentId === r.documentId))
  const write = on && role.manager
  const name = (x: Paper) => paperName(x, kind)

  const frame = (body: React.ReactNode, primary?: React.ComponentProps<typeof PageHero>['primary']) => (
    <div data-page="academics-papers" className={cn('flex min-h-full flex-col gap-4', isPhone ? 'px-4 pb-28 pt-2' : 'p-4 lg:p-5')}>
      <PageHero
        variant="page"
        title={p('title')}
        description={given || undefined}
        back={{ label: given || p('title'), onClick: () => void navigate({ to: '/students/$studentId', params: { studentId }, search: {} as never }) }}
        primary={primary}
      />
      {body}
    </div>
  )

  const code = papers.isError ? readApiError(papers.error).code : undefined
  if ((!role.guardian && !on) || code === 'GUARDIAN_DOCUMENTS_DISABLED') {
    const parent = role.guardian
    return frame(<EmptyState size="page" icon={<FolderOpen />} title={p(parent ? 'off.parentTitle' : 'off.title', { name: first })} description={p(parent ? 'off.parentBody' : 'off.body')} />)
  }
  if (code === 'FORBIDDEN' || (papers.isError && readApiError(papers.error).status === 403)) return frame(<NoAccess title={p('denied.title')} />)
  if (papers.isError) return frame(<ErrorState title={p('failed', { name: first })} action={<Button variant="secondary" size="sm" onClick={() => void papers.refetch()}>{p('retry')}</Button>} />)
  if (papers.isLoading) return frame(<div aria-busy="true" className="flex gap-4"><Skeleton className="h-48 w-36" /><Skeleton className="h-48 w-36" /><Skeleton className="h-48 w-36" /></div>)

  const add = write ? { label: p('add'), icon: <Plus className="h-5 w-5" />, onClick: () => setAdding(true) } : undefined
  const fail = (e: unknown) => setProblem(error(e))

  const newer = shelf.find((x) => x.replacesDocumentId && x.status === 'ready')
  const heldOne = shelf.find((x) => x.legalHold)
  const refused = shelf.find(isRefused)
  const checking = shelf.some(isChecking)
  const lead = role.guardian
    ? p('lead.parent', { count: shelf.length, name: first })
    : checking
      ? p('lead.scanning', { name: first })
      : refused
        ? p('lead.quarantined', { kind: name(refused) })
        : heldOne
          ? `${p('lead.count', { count: shelf.length })} ${p('lead.held', { kind: name(heldOne) })}`
          : newer
            ? `${p('lead.count', { count: shelf.length })} ${p('lead.newer', { kind: name(newer) })}`
            : removedHere.length
              ? `${p('lead.count', { count: shelf.length })} ${p('lead.deleted', { count: removedHere.length })}`
              : p('lead.count', { count: shelf.length })

  const dialogs = (
    <>
      {adding && <AddPaperSheet studentId={studentId} schoolId={schoolId} onClose={() => setAdding(false)} onAdded={() => setProblem(null)} />}
      {replacing && <ReplacePaperSheet studentId={studentId} schoolId={schoolId} paper={replacing} onClose={() => setReplacing(null)} />}
      {holding && <HoldSheet studentId={studentId} schoolId={schoolId} paper={holding.paper} release={holding.release} onClose={() => setHolding(null)} />}
      {sheet}
    </>
  )

  if (shelf.length === 0 && removedHere.length === 0) {
    return frame(
      <>
        <div className="flex max-w-xl flex-col gap-3">
          <p className="m-0 text-lg font-semibold leading-7">{p('empty.title', { name: first })}</p>
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{p('empty.lead')}</p>
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{role.guardian ? p('parentAsk') : p('empty.line', { name: first })}</p>
        </div>
        {dialogs}
      </>,
      add,
    )
  }

  const removeIt = async (x: Paper) => {
    const ok = await confirm({ tier: 2, title: p('delete.title', { kind: name(x) }), body: p('delete.body', { name: first }), confirmLabel: p('delete.go'), icon: Trash2 })
    if (!ok) return
    setProblem(null)
    actions.remove.mutate(x, { onSuccess: () => { setRemoved((r) => [...r, x]); setPickedId(null) }, onError: fail })
  }

  const look = (x: Paper) => (
    <div className="flex flex-col gap-4">
      <div className="flex justify-center py-2"><PaperThumb paper={x} height={220} held={x.legalHold ? p('hold.title') : undefined} /></div>
      <div>
        <h2 className="m-0 text-lg font-semibold">{name(x)}</h2>
        <p className="m-0 mt-1 text-sm text-[rgb(var(--text-secondary))]">
          {[x.issuerDocumentIdentificationCode && p('look.number', { number: x.issuerDocumentIdentificationCode }), p('look.added', { date: date(x.uploadedAt.slice(0, 10)) })].filter(Boolean).join(' · ')}
        </p>
        {x.replacesDocumentId && <p className="m-0 mt-1 text-sm text-[rgb(var(--text-secondary))]">{p('status.replaced')}</p>}
      </div>
      {isChecking(x) && (
        <div role="status" className="rounded-xl bg-[rgb(var(--background-tertiary))] p-3 text-sm">
          <b>{p('checking.title')}</b>
          <p className="m-0 mt-1 text-[rgb(var(--text-secondary))]">{p('checking.body')}</p>
        </div>
      )}
      {isRefused(x) && (
        <div role="alert" className="rounded-xl bg-[rgb(var(--state-danger-bg))] p-3 text-sm text-[rgb(var(--state-danger-fg))]">{p('bad.body')}</div>
      )}
      {x.status === 'ready' && x.downloadUrl && (
        <div className="flex flex-wrap gap-2">
          <a href={x.downloadUrl} target="_blank" rel="noopener noreferrer" className={LINK}><Eye className="h-4 w-4" aria-hidden="true" />{p('look.open')}</a>
          <a href={x.downloadUrl} download={x.fileName} rel="noopener" className={LINK}><Download className="h-4 w-4" aria-hidden="true" />{p('look.download')}</a>
        </div>
      )}
      {!role.guardian && x.legalHold && (
        <div className="rounded-xl bg-[rgb(var(--background-tertiary))] p-3 text-sm">
          <b className="inline-flex items-center gap-1.5"><Lock className="h-4 w-4" aria-hidden="true" />{p('hold.title')}</b>
          <p className="m-0 mt-1 text-[rgb(var(--text-secondary))]">{p('hold.body')}</p>
        </div>
      )}
      {write && (
        <div className="flex flex-col items-start gap-2">
          {isRefused(x) && <Button variant="secondary" size="sm" onClick={() => setReplacing(x)}><Upload className="h-4 w-4" aria-hidden="true" />{p('bad.upload')}</Button>}
          {x.status === 'ready' && !x.legalHold && <Button variant="ghost" size="sm" onClick={() => setReplacing(x)}><Upload className="h-4 w-4" aria-hidden="true" />{p('replace.action')}</Button>}
          {x.status === 'ready' && !x.legalHold && role.hold && <Button variant="ghost" size="sm" onClick={() => setHolding({ paper: x, release: false })}><Lock className="h-4 w-4" aria-hidden="true" />{p('hold.put')}</Button>}
          {x.legalHold && role.hold && <Button variant="ghost" size="sm" onClick={() => setHolding({ paper: x, release: true })}><Lock className="h-4 w-4" aria-hidden="true" />{p('hold.release')}</Button>}
          {x.status === 'ready' && !role.hold && !x.legalHold && <p className="m-0 text-xs text-[rgb(var(--text-secondary))]">{p('hold.onlyLeaders')}</p>}
          {x.legalHold ? <p className="m-0 text-xs text-[rgb(var(--text-secondary))]">{p('hold.locked')}</p> : (
            <Button variant="ghost" size="sm" className="text-[rgb(var(--state-danger-fg))]" onClick={() => void removeIt(x)}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />{isRefused(x) ? p('bad.delete') : p('delete.action')}
            </Button>
          )}
        </div>
      )}
    </div>
  )

  const card = (x: Paper) => {
    const on = open?.documentId === x.documentId
    return (
      <button
        key={x.documentId}
        type="button"
        role="listitem"
        aria-current={on || undefined}
        onClick={() => setPickedId(x.documentId)}
        className={cn(
          'flex gap-3 rounded-2xl p-3 text-left transition-colors hover:bg-[rgb(var(--background-tertiary))]',
          isPhone ? 'w-full flex-row items-center' : 'w-40 flex-col items-start',
          on && 'bg-[rgb(var(--background-tertiary))]',
        )}
      >
        <PaperThumb paper={x} height={isPhone ? 56 : 150} held={!isPhone && x.legalHold ? p('hold.title') : undefined} />
        <span className="flex min-w-0 flex-col gap-0.5 text-sm">
          <b className="font-semibold text-[rgb(var(--text-primary))]">{name(x)}</b>
          <span className="text-xs text-[rgb(var(--text-secondary))]">{date(x.uploadedAt.slice(0, 10))}</span>
          {isChecking(x) && <span className="text-xs text-[rgb(var(--text-secondary))]">{p('status.checking')}</span>}
          {isRefused(x) && <span className="inline-flex items-center gap-1 text-xs text-[rgb(var(--state-danger-fg))]"><ShieldX className="h-3 w-3" aria-hidden="true" />{p('status.bad')}</span>}
          {!isChecking(x) && !isRefused(x) && x.replacesDocumentId && !role.guardian && <span className="text-xs text-[rgb(var(--text-secondary))]">{p('status.replaced')}</span>}
          {isPhone && x.legalHold && <span className="inline-flex items-center gap-1 text-xs"><Lock className="h-3 w-3" aria-hidden="true" />{p('hold.title')}</span>}
        </span>
      </button>
    )
  }

  const gone = removedHere.length > 0 && write && (
    <section className="flex flex-col gap-2">
      <h2 className="m-0 text-phone-subhead font-semibold">{p('deleted.title')}</h2>
      {removedHere.map((x) => (
        <div key={x.documentId} className="flex items-center gap-3 rounded-2xl p-3">
          <PaperThumb paper={x} height={54} />
          <span className="flex min-w-0 flex-1 flex-col text-sm"><b>{name(x)}</b><span className="text-xs text-[rgb(var(--text-secondary))]">{p('deleted.when')}</span></span>
          <Button variant="ghost" size="sm" isLoading={actions.restore.isPending} onClick={() => { setProblem(null); actions.restore.mutate(x, { onSuccess: () => setRemoved((r) => r.filter((y) => y.documentId !== x.documentId)), onError: fail }) }}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />{p('restore.action')}
          </Button>
        </div>
      ))}
      <p className="m-0 text-xs text-[rgb(var(--text-secondary))]">{p('restore.body', { name: first })}</p>
    </section>
  )

  return frame(
    <>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <p className="m-0 max-w-[46ch] text-lg font-semibold leading-7 md:text-phone-title3 md:leading-8">{lead}</p>
          {role.guardian && <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{p('parentAsk')}</p>}
          {problem && <p role="alert" className="m-0 text-sm font-medium text-[rgb(var(--state-danger-fg))]">{problem}</p>}
          <div role="list" aria-label={p('onFile')} className={cn(isPhone ? 'flex flex-col' : 'flex flex-wrap gap-2')}>{shelf.map(card)}</div>
          {gone}
        </div>
        {!isPhone && open && <aside aria-label={name(open)} className="rounded-3xl bg-[rgb(var(--background-secondary))] p-5 shadow-sm lg:sticky lg:top-4 lg:self-start">{look(open)}</aside>}
      </div>
      {isPhone && open && (
        <Drawer open onClose={() => setPickedId(null)} title={name(open)} presentation="auto" size="md">
          {look(open)}
        </Drawer>
      )}
      {dialogs}
    </>,
    add,
  )
}
