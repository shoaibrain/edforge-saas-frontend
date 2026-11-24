/**
 * Add a framework (one version of a published curriculum framework). Shown
 * only while `acadStandards` is on. The server names the framework by title
 * and version, so adding the same pair again answers CONTENT_STANDARD_EXISTS
 * instead of creating a second one.
 */
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { readApiError } from '@edforge/api-client/errors'
import { Button, Field, InlineAlert, Input, Modal, ModalFooter } from '@edforge/ui'
import { useCreateContentStandard } from '../../../hooks/useStandards'
import { standardsRefusalText } from '../../../lib/standards-refusals'
import type { ContentStandard, CreateContentStandardBody } from '../../../types/wave1'
import { frameworkLabel, type Translate } from './labels'

export interface AddFrameworkDialogProps {
  schoolId: string
  t: Translate
  onClose: () => void
  onAdded: (framework: ContentStandard) => void
}

export function AddFrameworkDialog({ schoolId, t, onClose, onAdded }: AddFrameworkDialogProps) {
  const k = (key: string, values?: Record<string, unknown>) => t(`school.curriculum.standards.newFramework.${key}`, values)
  const create = useCreateContentStandard(schoolId)
  const [title, setTitle] = useState('')
  const [version, setVersion] = useState('')
  const [publisher, setPublisher] = useState('')
  const [year, setYear] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)

  const yearNumber = year.trim() ? Number(year) : undefined
  const yearInvalid = yearNumber !== undefined && (!Number.isInteger(yearNumber) || yearNumber < 1900 || yearNumber > 2200)
  const missing = !title.trim() || !version.trim()

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    setRefusal(null)
    if (missing || yearInvalid) return
    const body: CreateContentStandardBody = {
      title: title.trim(),
      version: version.trim(),
      ...(publisher.trim() && { publisher: publisher.trim() }),
      ...(yearNumber !== undefined && { publicationYear: yearNumber }),
    }
    create.mutate(body, {
      onSuccess: (framework) => {
        toast.success(k('done', { name: frameworkLabel(framework, t) }))
        onAdded(framework)
      },
      onError: (err) => setRefusal(standardsRefusalText(err, t) ?? readApiError(err).message),
    })
  }

  return (
    <Modal open onClose={() => !create.isPending && onClose()} title={k('title')} description={k('body')}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <Field label={k('name')} required error={submitted && !title.trim() ? k('required') : undefined}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder={k('namePlaceholder')} />
        </Field>
        <Field label={k('version')} required error={submitted && !version.trim() ? k('required') : undefined}>
          <Input value={version} onChange={(e) => setVersion(e.target.value)} maxLength={40} placeholder={k('versionPlaceholder')} />
        </Field>
        <Field label={k('publisher')} optionalText={k('optional')}>
          <Input value={publisher} onChange={(e) => setPublisher(e.target.value)} maxLength={200} />
        </Field>
        <Field label={k('year')} optionalText={k('optional')} error={submitted && yearInvalid ? k('yearInvalid') : undefined}>
          <Input value={year} onChange={(e) => setYear(e.target.value)} inputMode="numeric" maxLength={4} />
        </Field>
        {refusal && <InlineAlert variant="danger">{refusal}</InlineAlert>}
        <ModalFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={create.isPending}>{k('cancel')}</Button>
          <Button type="submit" isLoading={create.isPending}>{k('save')}</Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
