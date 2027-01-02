/**
 * Add a paper: one panel (a sheet on a phone) over a staff member's papers.
 * The file is already chosen; what is left is what it is and, for a paper
 * that runs out, its number and its end date.
 */
import { useEffect, useId, useState } from 'react'
import { CalendarCheck, Lock, ShieldCheck, Upload } from 'lucide-react'
import { DOCUMENT_TYPE_CATALOG } from '@aibrains/shared-types'
import { Trans, useTranslation } from '@edforge/i18n'
import { useSchoolDate } from '@edforge/date-utils'
import { DateInput, Drawer, Preview, megabytes, useDevice } from '@edforge/ui'
import { ChoiceChips, Field, Input } from '@edforge/ui/forms'
import { drawnAs, type PaperKind, type StaffPaper } from '../../lib/people'
import { useNoDock } from './useNoDock'

const FLD = 'mb-4 flex flex-col gap-1.5'
/** The kit's field corner; and focus line; the shared date box has its own. */
const DATE =
  '[&_:is(input,button)]:rounded-[var(--radius-sm)] touch:[&_input]:min-h-11 touch:[&_input]:text-base [&_input:focus]:border-transparent! [&_input:focus]:ring-0! [&_input:focus]:outline-2! [&_input:focus]:outline-offset-0! [&_input:focus]:outline-[rgb(var(--tint))]! [&_input:focus]:outline-solid!'
const LABEL = 'ef-fld-label'

export interface PaperDraft {
  kind: PaperKind
  number?: string
  expiresOn?: string
}

export interface AddPaperProps {
  first: string
  /** The person's gender, for "his license" and "her license". */
  context?: string
  file: File
  kinds: readonly PaperKind[]
  /** What the file most likely is: the paper running out. */
  likely?: PaperKind
  /** The paper on file each kind would renew. */
  renewing: (kind: PaperKind) => StaffPaper | undefined
  onChangeFile: () => void
  onClose: () => void
  onAdd: (draft: PaperDraft) => void
}

export function AddPaper({ first, context, file, kinds, likely, renewing, onChangeFile, onClose, onAdd }: AddPaperProps) {
  const { t } = useTranslation('people')
  const date = useSchoolDate()
  const device = useDevice()
  const ids = useId()
  const [picked, setPicked] = useState<PaperKind | undefined>(likely)
  const image = file.type.startsWith('image/')
  const kind = picked
  // A photo is always a picture.
  const notPicture = !!kind && DOCUMENT_TYPE_CATALOG[kind].imageOnly && !image
  const old = kind && renewing(kind)
  const [typed, setTyped] = useState<string>()
  const [expiresOn, setExpiresOn] = useState('')
  const number = typed ?? old?.issuerDocumentIdentificationCode ?? ''
  const rule = kind && DOCUMENT_TYPE_CATALOG[kind]
  // A renewed paper that ends no later than the one it replaces is the old one again.
  const tooEarly = !!old?.expiresOn && !!expiresOn && expiresOn <= old.expiresOn.slice(0, 10)
  const ready = !!kind && !notPicture && !tooEarly && (!old || !!expiresOn)

  const [picture, setPicture] = useState<string>()
  useEffect(() => {
    if (!image) return setPicture(undefined)
    const url = URL.createObjectURL(file)
    setPicture(url)
    return () => URL.revokeObjectURL(url)
  }, [file, image])

  useNoDock(true)

  const nameOf = (k: PaperKind) => renewing(k)?.documentTitle ?? t(`staffProfile.paperKinds.${k}`)
  const size = t('staffPapers.add.fileLine', { type: (file.name.split('.').pop() ?? '').toUpperCase(), mb: megabytes(file.size), from: t(`staffPapers.add.from.${device === 'desktop' ? 'computer' : device}`) })
  const lasts = old && expiresOn && !tooEarly

  return (
    <Drawer
      open
      onClose={onClose}
      title={t('staffPapers.add.title', { first })}
      closeLabel={t('staffPapers.add.close')}
      presentation="auto"
      sheetHeight="auto"
      footer={
        <>
          {lasts && (
            <p className="ef-foot-sum" aria-live="polite">
              <Trans t={t} i18nKey="staffPapers.add.next" values={{ first, date: date.format(expiresOn, 'medium') }} components={{ b: <b /> }} />
            </p>
          )}
          <button type="button" className="ef-btn filled w-full" disabled={!ready} onClick={() => kind && onAdd({ kind, number: rule?.hasNumber ? number.trim() || undefined : undefined, expiresOn: rule?.expires ? expiresOn || undefined : undefined })}>
            <Upload aria-hidden="true" />
            {old?.documentType === 'licence' ? t('staffPapers.add.renewed') : t('staffPapers.addPaper')}
          </button>
        </>
      }
    >
      <div className={FLD}>
        <span id={`${ids}-kind`} className={LABEL}>{t('staffPapers.add.what')}</span>
        <ChoiceChips
          aria-labelledby={`${ids}-kind`}
          value={kind}
          onChange={(v) => setPicked(v as PaperKind)}
          options={kinds.map((k) => ({ value: k, label: nameOf(k) }))}
        />
      </div>
      <div className={FLD}>
        <span className={LABEL}>{t('staffPapers.add.file')}</span>
        <div className="flex items-center gap-3 rounded-xl px-3.5 py-3 shadow-[inset_0_0_0_1px_rgb(var(--border-primary))]">
          <Preview kind={drawnAs(kind ?? 'staff_other')} face={{ is: 'ready', pages: picture ? [{ small: picture }] : [] }} size={{ w: 92 }} />
          <span className="min-w-0 flex-1">
            <b className="block break-words text-phone-subhead font-semibold leading-5">{file.name.replace(/\.[^.]+$/, '')}</b>
            <small className="mt-0.5 block text-phone-footnote leading-4.5 text-text-secondary">{size}</small>
          </span>
          <button type="button" className="ef-btn plain touch:min-h-11 touch:text-base touch:leading-[1.4]" aria-label={t('staffPapers.add.changeFile')} onClick={onChangeFile}>
            {t('staffPapers.add.change')}
          </button>
        </div>
        {notPicture && <p role="alert" className="m-0 text-phone-footnote leading-4.5 text-[rgb(var(--state-danger-fg))]">{t('staffPapers.add.notPicture')}</p>}
      </div>
      {rule?.hasNumber && (
        <Field
          className={FLD}
          controlId={`${ids}-no`}
          label={kind === 'licence' ? t('staffPapers.add.number') : t('staffPapers.facts.number')}
          optionalText={old?.issuerDocumentIdentificationCode && typed === undefined ? t('staffPapers.add.kept', { context, first }) : old ? null : t('addStaff.optional')}
        >
          <Input id={`${ids}-no`} value={number} maxLength={60} autoComplete="off" data-clarity-mask="true" onChange={(e) => setTyped(e.target.value)} />
        </Field>
      )}
      {rule?.expires && (
        <Field
          className={FLD}
          controlId={`${ids}-end`}
          label={t('staffPapers.facts.runsOut')}
          optionalText={old ? null : t('addStaff.optional')}
          helperText={t(old ? 'staffPapers.add.printedNew' : 'staffPapers.add.printed')}
          error={tooEarly ? t('staffPapers.add.tooEarly', { date: date.format(old.expiresOn!, 'medium') }) : undefined}
        >
          <DateInput id={`${ids}-end`} value={expiresOn} onChange={setExpiresOn} calendarSystem={date.calendar} today={date.today} className={DATE} />
        </Field>
      )}
      <ul className="m-0 mt-4 flex list-none flex-col gap-2 p-0 text-sm leading-5 [&_li]:flex [&_li]:items-start [&_li]:gap-2.5 [&_svg]:mt-px [&_svg]:size-4.5 [&_svg]:flex-none [&_svg]:stroke-[1.75] [&_svg]:text-text-secondary">
        <li><ShieldCheck aria-hidden="true" /><span>{t('staffPapers.add.checked')}</span></li>
        {old?.expiresOn && <li><CalendarCheck aria-hidden="true" /><span>{t('staffPapers.add.comesOff', { first, paper: kind === 'licence' ? t('staffPapers.license') : t('staffPapers.copy'), date: date.format(old.expiresOn, 'medium') })}</span></li>}
        {/* Teachers and staff see a colleague's photo, so nothing is promised about it. */}
        {kind !== 'staff_photo' && <li><Lock aria-hidden="true" /><span>{t(kind === 'appointment_letter' ? 'staffPapers.add.letterSeen' : 'staffPapers.add.seen', { first })}</span></li>}
      </ul>
    </Drawer>
  )
}
