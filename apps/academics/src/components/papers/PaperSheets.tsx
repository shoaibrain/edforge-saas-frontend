/** The three drawers on the papers screen: add a paper, replace one, put one on legal hold. */
import { useState } from 'react'
import { Lock, Upload } from 'lucide-react'
import { Button, Drawer, Field, Input, Select, Textarea } from '@edforge/ui'
import type { Paper, PaperKind } from '@edforge/api-client/school-life'
import { fileProblem } from '../../lib/presigned-upload'
import { FilePickButton } from '../common/UploadList'
import { ADDABLE_KINDS, NUMBERED_KINDS, PAPER_MAX_BYTES, PAPER_TYPES, PHOTO_TYPES, paperName } from './papers-model'
import { PaperThumb } from './PaperThumb'
import { usePaperActions } from './usePapers'
import { usePapersText } from './papersText'

interface Common {
  studentId: string
  schoolId: string
  onClose: () => void
}

function usePick(kind: PaperKind) {
  const { p } = usePapersText()
  const [file, setFile] = useState<File | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const types = kind === 'photo' ? PHOTO_TYPES : PAPER_TYPES
  const pick = (f: File | undefined) => {
    if (!f) return
    const bad = fileProblem(f, types, PAPER_MAX_BYTES)
    setProblem(bad === 'size' ? p('tooBig') : bad ? p('wrongType') : null)
    setFile(bad ? null : f)
  }
  return { file, problem, pick, types }
}

export function AddPaperSheet({ studentId, schoolId, onClose, onAdded }: Common & { onAdded: (kind: PaperKind) => void }) {
  const { p, kind: kindLabel, error } = usePapersText()
  const actions = usePaperActions(studentId, schoolId)
  const [kind, setKind] = useState<PaperKind>('birth_certificate')
  const [number, setNumber] = useState('')
  const [title, setTitle] = useState('')
  const { file, problem, pick, types } = usePick(kind)
  const busy = actions.add.isPending

  const submit = () => {
    if (!file) return
    actions.add.mutate(
      {
        file,
        body: {
          documentType: kind,
          ...(NUMBERED_KINDS.includes(kind) && number.trim() && { issuerDocumentIdentificationCode: number.trim() }),
          ...(kind === 'other' && title.trim() && { documentTitle: title.trim() }),
        },
      },
      { onSuccess: () => { onAdded(kind); onClose() } },
    )
  }

  return (
    <Drawer
      open
      onClose={busy ? () => undefined : onClose}
      title={p('addTitle')}
      description={p('addBody')}
      presentation="auto"
      size="md"
      footer={
        <div className="flex flex-col gap-3">
          {actions.add.isError && <p role="alert" className="m-0 text-sm font-medium text-[rgb(var(--state-danger-fg))]">{error(actions.add.error)}</p>}
          <Button type="button" onClick={submit} disabled={!file} isLoading={busy} className="w-full">
            <Upload className="h-5 w-5" aria-hidden="true" />
            {p('upload')}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <Select label={p('kindField')} required value={kind} disabled={busy} onChange={(v) => v && setKind(v as PaperKind)} options={ADDABLE_KINDS.map((k) => ({ value: k, label: kindLabel(k) }))} />
        {NUMBERED_KINDS.includes(kind) && (
          <Field label={p('number')} helperText={p('numberHelp')}>
            <Input value={number} onChange={(e) => setNumber(e.target.value)} maxLength={60} disabled={busy} />
          </Field>
        )}
        {kind === 'other' && (
          <Field label={p('name')} helperText={p('nameHelp')}>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={255} disabled={busy} />
          </Field>
        )}
        <Field label={p('file')} required helperText={problem ?? p('fileHelp')} error={problem ?? undefined}>
          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[rgb(var(--background-tertiary))] px-4 py-3">
            <span className="min-w-0 flex-1 truncate text-sm text-[rgb(var(--text-secondary))]">{file?.name ?? ''}</span>
            <FilePickButton accept={types} label={p('choose')} disabled={busy} onPick={(files) => pick(files[0])}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              {file ? p('chooseAnother') : p('choose')}
            </FilePickButton>
          </div>
        </Field>
      </div>
    </Drawer>
  )
}

export function ReplacePaperSheet({ studentId, schoolId, paper, onClose }: Common & { paper: Paper }) {
  const { p, kind, error } = usePapersText()
  const actions = usePaperActions(studentId, schoolId)
  const { file, problem, pick, types } = usePick(paper.documentType)
  const name = paperName(paper, kind)
  const busy = actions.replace.isPending
  return (
    <Drawer
      open
      onClose={busy ? () => undefined : onClose}
      title={p('replace.title', { kind: name })}
      presentation="auto"
      size="md"
      footer={
        <div className="flex flex-col gap-3">
          {actions.replace.isError && <p role="alert" className="m-0 text-sm font-medium text-[rgb(var(--state-danger-fg))]">{error(actions.replace.error)}</p>}
          <Button type="button" onClick={() => file && actions.replace.mutate({ paper, file }, { onSuccess: onClose })} disabled={!file} isLoading={busy} className="w-full">
            <Upload className="h-5 w-5" aria-hidden="true" />
            {p('replace.go')}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-4">
          <PaperThumb paper={{ ...paper, replacesDocumentId: paper.documentId }} height={76} />
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{p('replace.stays')}</p>
        </div>
        <Field label={p('file')} required helperText={problem ?? p('fileHelp')} error={problem ?? undefined}>
          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[rgb(var(--background-tertiary))] px-4 py-3">
            <span className="min-w-0 flex-1 truncate text-sm text-[rgb(var(--text-secondary))]">{file?.name ?? ''}</span>
            <FilePickButton accept={types} label={p('choose')} disabled={busy} onPick={(files) => pick(files[0])}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              {file ? p('chooseAnother') : p('choose')}
            </FilePickButton>
          </div>
        </Field>
        <p className="m-0 text-xs text-[rgb(var(--text-secondary))]">{p('replace.hint')}</p>
      </div>
    </Drawer>
  )
}

export function HoldSheet({ studentId, schoolId, paper, release, onClose }: Common & { paper: Paper; release: boolean }) {
  const { p, kind, error } = usePapersText()
  const actions = usePaperActions(studentId, schoolId)
  const [reason, setReason] = useState('')
  const name = paperName(paper, kind)
  const ready = release || reason.trim().length > 0
  return (
    <Drawer
      open
      onClose={onClose}
      title={release ? p('hold.releaseTitle') : p('hold.sheetTitle')}
      presentation="auto"
      size="md"
      footer={
        <div className="flex flex-col gap-3">
          {!release && <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{p('hold.record')}</p>}
          {actions.hold.isError && <p role="alert" className="m-0 text-sm font-medium text-[rgb(var(--state-danger-fg))]">{error(actions.hold.error)}</p>}
          <Button type="button" onClick={() => actions.hold.mutate({ paper, hold: !release, reason: reason.trim() }, { onSuccess: onClose })} disabled={!ready} isLoading={actions.hold.isPending} className="w-full">
            <Lock className="h-5 w-5" aria-hidden="true" />
            {release ? p('hold.releaseGo') : p('hold.go', { kind: name })}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-4">
          <PaperThumb paper={paper} height={76} />
          <b className="text-base">{name}</b>
        </div>
        {release ? (
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{p('hold.releaseBody')}</p>
        ) : (
          <>
            <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm text-[rgb(var(--text-secondary))]">
              <li>{p('hold.means1')}</li>
              <li>{p('hold.means2')}</li>
            </ul>
            <Field label={p('hold.why')} required helperText={p('hold.whyHelp')}>
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={4} />
            </Field>
          </>
        )}
      </div>
    </Drawer>
  )
}
