/**
 * Import a framework's standards from a CSV file: pick the framework and the
 * file, see what the server's dry run would create, change and keep, then
 * import. The dry run is always allowed; importing waits for `acadStandards`,
 * so while it is off the preview ends with a note instead of the Import
 * button. A file with a wrong row imports nothing, so its rows are listed.
 */
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { readApiError } from '@edforge/api-client/errors'
import { Upload } from 'lucide-react'
import { Button, InlineAlert, Modal, ModalFooter, PreviewApply, Select, type PreviewLine } from '@edforge/ui'
import { useImportPreview, useImportStandards } from '../../../hooks/useStandards'
import { standardsRefusalText } from '../../../lib/standards-refusals'
import { LEARNING_STANDARD_IMPORT_MAX_ROWS, type ContentStandard, type LearningStandardImportResult } from '../../../types/wave1'
import { frameworkLabel, type Translate } from './labels'

/** The server reads at most this many characters of CSV. */
const MAX_CSV_CHARS = 2_000_000
/** Rows that can't be imported, listed one by one up to this many. */
const MAX_ERROR_LINES = 10

export interface StandardsImportDialogProps {
  schoolId: string
  frameworks: readonly ContentStandard[]
  initialFrameworkId: string | null
  writes: boolean
  t: Translate
  onClose: () => void
}

export function StandardsImportDialog({ schoolId, frameworks, initialFrameworkId, writes, t, onClose }: StandardsImportDialogProps) {
  const k = (key: string, values?: Record<string, unknown>) => t(`school.curriculum.standards.import.${key}`, values)
  const fileInput = useRef<HTMLInputElement>(null)
  const preview = useImportPreview(schoolId)
  const apply = useImportStandards(schoolId)
  const [step, setStep] = useState<'choose' | 'preview'>('choose')
  const [frameworkId, setFrameworkId] = useState(initialFrameworkId ?? (frameworks.length === 1 ? frameworks[0].contentStandardId : ''))
  const [file, setFile] = useState<{ name: string; csv: string } | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)
  const [previewRefusal, setPreviewRefusal] = useState<string | null>(null)
  const framework = frameworks.find((f) => f.contentStandardId === frameworkId)
  const plan = step === 'preview' ? preview.data : undefined

  const onFile = async (picked: File | undefined) => {
    if (!picked) return
    setReading(true)
    setFileError(null)
    try {
      const csv = await picked.text()
      if (csv.length > MAX_CSV_CHARS) setFileError(k('tooBig'))
      else setFile({ name: picked.name, csv })
    } catch {
      setFileError(k('unreadable'))
    } finally {
      setReading(false)
    }
  }

  const runPreview = () => {
    if (!file || !framework) return
    setRefusal(null)
    setPreviewRefusal(null)
    setStep('preview')
    preview.mutate({ contentStandardId: framework.contentStandardId, csv: file.csv }, { onError: (err) => setPreviewRefusal(standardsRefusalText(err, t)) })
  }

  const runImport = () => {
    if (!file || !framework) return
    setRefusal(null)
    apply.mutate(
      { contentStandardId: framework.contentStandardId, csv: file.csv },
      {
        onSuccess: (result) => {
          toast.success(k('done', { created: result.created, updated: result.updated }))
          onClose()
        },
        onError: (err) => setRefusal(standardsRefusalText(err, t) ?? readApiError(err).message),
      },
    )
  }

  const errors = plan?.errors.length ?? 0
  const offNote = !writes && plan ? <InlineAlert variant="info">{k('off')}</InlineAlert> : undefined

  return (
    <Modal open onClose={() => !apply.isPending && onClose()} title={writes ? k('title') : k('previewTitle')} description={k('body')} size="lg">
      {step === 'choose' ? (
        <>
          <div className="flex flex-col gap-4">
            <Select
              label={k('framework')}
              required
              value={frameworkId}
              onChange={(v) => setFrameworkId(v ?? '')}
              placeholder={k('frameworkPlaceholder')}
              options={frameworks.map((f) => ({ value: f.contentStandardId, label: frameworkLabel(f, t) }))}
            />
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium text-[rgb(var(--text-secondary))]">{k('file')}</span>
              <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[rgb(var(--background-tertiary))] px-4 py-3">
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[rgb(var(--text-primary))]">{file?.name ?? k('noFile')}</span>
                <input ref={fileInput} type="file" hidden accept=".csv,text/csv" onChange={(e) => void onFile(e.target.files?.[0])} aria-label={k('chooseFile')} data-testid="standards-file" />
                <Button variant="outline" onClick={() => fileInput.current?.click()} disabled={reading}>
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  {reading ? k('reading') : file ? k('chooseAnother') : k('chooseFile')}
                </Button>
              </div>
              <p className="text-xs text-[rgb(var(--text-tertiary))]">{k('columns', { max: LEARNING_STANDARD_IMPORT_MAX_ROWS })}</p>
              {fileError && <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">{fileError}</p>}
            </div>
          </div>
          <ModalFooter>
            <Button variant="outline" onClick={onClose}>{k('cancel')}</Button>
            <Button onClick={runPreview} disabled={!file || !framework || reading}>{k('preview')}</Button>
          </ModalFooter>
        </>
      ) : (
        <PreviewApply
          title={k('planTitle')}
          summary={file && framework ? k('summary', { file: file.name, framework: frameworkLabel(framework, t) }) : undefined}
          state={preview.isPending ? 'loading' : plan ? 'ready' : 'failed'}
          loadingLabel={k('loading')}
          failed={previewRefusal ? { message: previewRefusal } : { message: k('failed'), retryLabel: k('retry'), onRetry: runPreview }}
          lines={plan ? planLines(plan, k) : []}
          empty={k('empty')}
          warnings={errors > 0 ? [k('fixRows')] : []}
          refusal={refusal ? <InlineAlert variant="danger">{refusal}</InlineAlert> : offNote}
          back={{ label: k('chooseAnother'), onClick: () => setStep('choose') }}
          primary={
            writes
              ? { label: k('apply'), onClick: runImport, busy: apply.isPending, disabled: !plan || errors > 0 || plan.rows === 0 }
              : undefined
          }
        />
      )}
    </Modal>
  )
}

function planLines(plan: LearningStandardImportResult, k: Translate): PreviewLine[] {
  const lines: PreviewLine[] = []
  if (plan.created) lines.push({ id: 'created', tone: 'teal', label: k('created', { count: plan.created }) })
  if (plan.updated) lines.push({ id: 'updated', tone: 'gold', label: k('updated', { count: plan.updated }) })
  if (plan.unchanged) lines.push({ id: 'unchanged', tone: 'muted', label: k('unchanged', { count: plan.unchanged }) })
  if (plan.notInFile) lines.push({ id: 'notInFile', tone: 'muted', label: k('notInFile', { count: plan.notInFile }) })
  plan.errors.slice(0, MAX_ERROR_LINES).forEach((e, i) => {
    const key = e.code === 'invalid_row' && !e.field ? 'invalid_rowNoField' : e.code
    lines.push({ id: `error-${i}`, tone: 'red', label: k(`error.${key}`, { row: e.row, field: e.field, max: LEARNING_STANDARD_IMPORT_MAX_ROWS }) })
  })
  if (plan.errors.length > MAX_ERROR_LINES) lines.push({ id: 'moreErrors', tone: 'red', label: k('moreErrors', { count: plan.errors.length - MAX_ERROR_LINES }) })
  return lines
}
