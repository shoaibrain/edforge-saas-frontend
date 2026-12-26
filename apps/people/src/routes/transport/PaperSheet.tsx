/** One bus paper, opened: see the one on file, or add the new one with its end date. */
import { useState } from 'react'
import { useTranslation } from '@edforge/i18n'
import { useAddSchoolDocument } from '@edforge/api-client/hooks'
import { LiveNotice, Sheet } from '@edforge/ui'
import { Field, Input } from '@edforge/ui/forms'
import type { PaperLine } from '../../lib/care-transport/papers'
import { usePaperWords } from './parts'

interface Props {
  schoolId: string
  vehicleId: string
  bus: string
  line: PaperLine
  manage: boolean
  onClose: () => void
  onAdded: (expiresOn: string) => void
}

export default function PaperSheet({ schoolId, vehicleId, bus, line, manage, onClose, onAdded }: Props) {
  const { t } = useTranslation('people')
  const words = usePaperWords()
  const add = useAddSchoolDocument(schoolId, { vehicleId })
  const [file, setFile] = useState<File | null>(null)
  const [expiresOn, setExpiresOn] = useState('')
  const save = async () => {
    if (!file || !expiresOn) return
    try {
      await add.mutateAsync({ file, details: { documentType: line.kind, expiresOn } })
      onAdded(expiresOn)
    } catch {
      /* the failed line below says so; what was chosen stays */
    }
  }
  return (
    <Sheet open onClose={onClose} title={t('papers.sheet', { bus, paper: words.name(line) })} closeLabel={t('buses.cancel')}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <p className="m-0 text-sm text-text-secondary">{words.end(line)}</p>
        {line.doc?.downloadUrl && (
          <a className="ef-btn plain touch self-start" href={line.doc.downloadUrl} target="_blank" rel="noreferrer">
            {t('papers.see')}
          </a>
        )}
        {manage && (
          <>
            <Field label={t('papers.photo')} controlId="paper-file" optionalText={null}>
              <input id="paper-file" type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </Field>
            <Field label={t('papers.until')} controlId="paper-until" optionalText={null}>
              <Input id="paper-until" type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} />
            </Field>
            {line.doc && <p className="m-0 text-xs text-text-tertiary">{t('papers.oldStays')}</p>}
            {add.isError && <LiveNotice tone="error">{t('buses.saveFailed')}</LiveNotice>}
            <button type="submit" className="ef-btn filled touch" disabled={!file || !expiresOn || add.isPending}>
              {t('papers.save')}
            </button>
          </>
        )}
      </form>
    </Sheet>
  )
}
