/**
 * The two panels over the school's papers (a sheet on a phone): adding the
 * files just chosen or dropped, one line each, and adding the renewed copy of
 * one paper, which takes the old one off once it has passed the check.
 */
import { useEffect, useId, useState } from 'react'
import { CalendarCheck, ShieldCheck, Upload, X } from 'lucide-react'
import { DOCUMENT_TYPE_CATALOG } from '@aibrains/shared-types'
import { Trans, useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { DateInput, Drawer, Preview, megabytes, ratioOf, refused, useDevice } from '@edforge/ui'
import { Field, Input, NativeSelect } from '@edforge/ui/forms'
import { paperDrawnAs, yearOn, ENDS_NEEDED, type SchoolKind, type SchoolPaper } from '../../lib/people/school-papers'
import { useNoDock } from '../staff-papers/useNoDock'

const FLD = 'mb-4 flex flex-col gap-1.5'
const BOXED = 'flex items-center gap-3 rounded-xl px-3.5 py-3 shadow-[inset_0_0_0_1px_rgb(var(--border-primary))]'
const DATE =
  '[&_:is(input,button)]:rounded-[var(--radius-sm)] touch:[&_input]:min-h-11 touch:[&_input]:text-base [&_input:focus]:border-transparent! [&_input:focus]:ring-0! [&_input:focus]:outline-2! [&_input:focus]:outline-offset-0! [&_input:focus]:outline-[rgb(var(--tint))]! [&_input:focus]:outline-solid!'
const MEANS = 'm-0 mt-4 flex list-none flex-col gap-2 p-0 text-sm leading-5 [&_li]:flex [&_li]:items-start [&_li]:gap-2.5 [&_svg]:mt-px [&_svg]:size-4.5 [&_svg]:flex-none [&_svg]:stroke-[1.75] [&_svg]:text-text-secondary'

/** A picture of the file itself, when it is one. */
function useOwnPicture(file: File) {
  const [picture, setPicture] = useState<string>()
  useEffect(() => {
    if (!file.type.startsWith('image/')) return setPicture(undefined)
    const url = URL.createObjectURL(file)
    setPicture(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  return picture
}

function FilePreview({ file, kind, size }: { file: File; kind: string; size: { h: number } | { w: number } }) {
  const picture = useOwnPicture(file)
  return <Preview kind={kind} face={{ is: 'ready', pages: picture ? [{ small: picture }] : [] }} size={size} />
}

function useFileLine() {
  const { t } = useTranslation('people')
  const device = useDevice()
  return (file: File) =>
    t('staffPapers.add.fileLine', { type: (file.name.split('.').pop() ?? '').toUpperCase(), mb: megabytes(file.size), from: t(`staffPapers.add.from.${device === 'desktop' ? 'computer' : device}`) })
}

export interface NewSchoolPaper {
  file: File
  kind: SchoolKind
  expiresOn?: string
}

interface Line {
  id: number
  file: File
  kind?: SchoolKind
  ends: string
}

export function AddSchoolPapers({ files, kinds, onClose, onAdd }: { files: readonly File[]; kinds: readonly SchoolKind[]; onClose: () => void; onAdd: (papers: NewSchoolPaper[]) => void }) {
  const { t, i18n } = useTranslation('people')
  const { t: common } = useTranslation('common')
  const date = useSchoolDate()
  const id = useId()
  const [lines, setLines] = useState<Line[]>(() => files.map((file, i) => ({ id: i, file, ends: '' })))
  useNoDock(true)

  const change = (line: number, to: Partial<Line>) => setLines((all) => all.map((l) => (l.id === line ? { ...l, ...to } : l)))
  const out = (line: number) => {
    const rest = lines.filter((l) => l.id !== line)
    if (rest.length === 0) return onClose()
    setLines(rest)
  }
  const fine = lines.filter((l) => !refused(l.file, common))
  const need = fine.filter((l) => !l.kind || (ENDS_NEEDED.includes(l.kind) && !l.ends)).length

  return (
    <Drawer
      open
      onClose={onClose}
      title={t('schoolPapers.adding.title')}
      closeLabel={t('staffPapers.add.close')}
      presentation="auto"
      sheetHeight="auto"
      footer={
        <>
          <p className="ef-foot-sum" aria-live="polite">
            {need ? t('schoolPapers.adding.need', { count: need, n: localDigits(need, i18n.language) }) : t('schoolPapers.adding.checked')}
          </p>
          <button
            type="button"
            className="ef-btn filled w-full"
            disabled={!fine.length || need > 0}
            onClick={() => onAdd(fine.map((l) => ({ file: l.file, kind: l.kind!, ...(DOCUMENT_TYPE_CATALOG[l.kind!].expires && l.ends && { expiresOn: l.ends }) })))}
          >
            <Upload aria-hidden="true" />
            {fine.length > 1 ? t('schoolPapers.adding.addMany', { count: fine.length, n: localDigits(fine.length, i18n.language) }) : t('schoolPapers.adding.addOne')}
          </button>
        </>
      }
    >
      <ul className="m-0 flex list-none flex-col gap-4 p-0">
        {lines.map((line) => {
          const no = refused(line.file, common)
          const kind = paperDrawnAs(line.kind ?? 'school_other')
          return (
            <li key={line.id} className="flex items-start gap-3">
              <span className="grid w-14 flex-none justify-center">
                <FilePreview file={line.file} kind={kind} size={ratioOf(kind) > 1 ? { w: 56 } : { h: 60 }} />
              </span>
              <span className="min-w-0 flex-1">
                <b className="block break-words text-phone-subhead font-semibold leading-5">{line.file.name}</b>
                <small role={no ? 'alert' : undefined} className={no ? 'mt-0.5 block text-phone-footnote leading-4.5 text-[rgb(var(--state-danger-fg))]' : 'mt-0.5 block text-phone-footnote leading-4.5 text-text-secondary'}>
                  {no || t('schoolPapers.adding.size', { mb: megabytes(line.file.size) })}
                </small>
                {!no && (
                  <span className="mt-2 flex flex-col gap-2">
                    <NativeSelect
                      aria-label={t('schoolPapers.adding.what', { name: line.file.name })}
                      placeholder={t('schoolPapers.adding.choose')}
                      value={line.kind ?? null}
                      options={kinds.map((k) => ({ value: k, label: t(`schoolPapers.kinds.${k === 'school_other' ? 'other' : k}`) }))}
                      onChange={(kind) => change(line.id, { kind: (kind ?? undefined) as SchoolKind | undefined })}
                    />
                    {line.kind && DOCUMENT_TYPE_CATALOG[line.kind].expires && (
                      <Field
                        controlId={`${id}-${line.id}`}
                        label={t('staffPapers.facts.runsOut')}
                        optionalText={ENDS_NEEDED.includes(line.kind) ? null : t('addStaff.optional')}
                      >
                        <DateInput id={`${id}-${line.id}`} value={line.ends} onChange={(ends) => change(line.id, { ends })} calendarSystem={date.calendar} today={date.today} className={DATE} />
                      </Field>
                    )}
                  </span>
                )}
              </span>
              <button type="button" className="grid size-9 flex-none cursor-pointer place-items-center rounded-full border-0 bg-background-tertiary text-text-primary touch:size-11" aria-label={t('schoolPapers.adding.takeOut', { name: line.file.name })} onClick={() => out(line.id)}>
                <X aria-hidden="true" className="size-4" />
              </button>
            </li>
          )
        })}
      </ul>
    </Drawer>
  )
}

export interface RenewedDraft {
  number?: string
  expiresOn: string
}

export function RenewSchoolPaper({ old, name, file, onChangeFile, onClose, onAdd }: { old: SchoolPaper; name: string; file: File; onChangeFile: () => void; onClose: () => void; onAdd: (draft: RenewedDraft) => void }) {
  const { t } = useTranslation('people')
  const date = useSchoolDate()
  const fileLine = useFileLine()
  const id = useId()
  const rule = DOCUMENT_TYPE_CATALOG[old.documentType as SchoolKind]
  const was = old.expiresOn!.slice(0, 10)
  const [number, setNumber] = useState(old.issuerDocumentIdentificationCode ?? '')
  const [expiresOn, setExpiresOn] = useState(() => yearOn(was))
  const registration = old.documentType === 'school_registration'
  const certificate = paperDrawnAs(old.documentType) === 'certificate'
  // A renewed paper that ends no later than the one it replaces is the old one again.
  const tooEarly = !!expiresOn && expiresOn <= was
  const ready = !!expiresOn && !tooEarly
  const lasting = was < date.today ? 'swapRanOut' : 'swap'
  useNoDock(true)
  // The end date is the one thing to look over, so the sheet opens on it. After a frame: the dialog places its own focus first.
  useEffect(() => {
    const frame = requestAnimationFrame(() => document.getElementById(`${id}-end`)?.focus())
    return () => cancelAnimationFrame(frame)
  }, [id])

  return (
    <Drawer
      open
      onClose={onClose}
      title={t(registration ? 'schoolPapers.renew.titleRegistration' : 'schoolPapers.renew.title')}
      closeLabel={t('staffPapers.add.close')}
      presentation="auto"
      sheetHeight="auto"
      footer={
        <>
          {ready && (
            <p className="ef-foot-sum" aria-live="polite">
              <Trans t={t} i18nKey="schoolPapers.renew.next" values={{ date: date.format(expiresOn, 'medium') }} components={{ b: <b /> }} />
            </p>
          )}
          <button type="button" className="ef-btn filled w-full" disabled={!ready} onClick={() => onAdd({ expiresOn, ...(rule.hasNumber && number.trim() && { number: number.trim() }) })}>
            <Upload aria-hidden="true" />
            {t(registration ? 'schoolPapers.renew.addRegistration' : 'schoolPapers.renew.add')}
          </button>
        </>
      }
    >
      <div className="mb-4 flex items-center gap-4 rounded-xl bg-background-primary p-4">
        <Preview kind={paperDrawnAs(old.documentType)} face={{ is: 'ready', pages: [] }} size={{ h: 80 }} count={2} />
        <span className="min-w-0 flex-1">
          <b className="block text-phone-subhead font-semibold leading-5">{t(`schoolPapers.renew.${lasting}`, { date: date.format(was, 'medium') })}</b>
          <small className="mt-0.5 block text-phone-footnote leading-4.5 text-text-secondary">
            {t(`schoolPapers.renew.same${certificate ? 'Certificate' : 'Paper'}${rule.hasNumber ? '' : 'NoNumber'}`)}
          </small>
        </span>
      </div>
      <div className={FLD}>
        <span className="ef-fld-label">{t('schoolPapers.renew.newFile')}</span>
        <div className={BOXED}>
          <FilePreview file={file} kind={paperDrawnAs(old.documentType)} size={{ h: 56 }} />
          <span className="min-w-0 flex-1">
            <b className="block break-words text-phone-subhead font-semibold leading-5">{t('staffPapers.renewedName', { paper: name })}</b>
            <small className="mt-0.5 block text-phone-footnote leading-4.5 text-text-secondary">{fileLine(file)}</small>
          </span>
          <button type="button" className="ef-btn plain touch:min-h-11 touch:text-base touch:leading-[1.4]" aria-label={t('staffPapers.add.changeFile')} onClick={onChangeFile}>
            {t('staffPapers.add.change')}
          </button>
        </div>
      </div>
      {rule.hasNumber && (
        <Field className={FLD} controlId={`${id}-no`} label={t('staffPapers.facts.number')} optionalText={old.issuerDocumentIdentificationCode ? t('schoolPapers.renew.kept') : t('addStaff.optional')}>
          <Input id={`${id}-no`} value={number} maxLength={60} autoComplete="off" data-clarity-mask="true" onChange={(e) => setNumber(e.target.value)} />
        </Field>
      )}
      <Field
        className={FLD}
        controlId={`${id}-end`}
        label={t('staffPapers.facts.runsOut')}
        optionalText={null}
        helperText={t('schoolPapers.renew.yearOn', { date: date.format(was, 'medium') })}
        error={tooEarly ? t('staffPapers.add.tooEarly', { date: date.format(was, 'medium') }) : undefined}
      >
        <DateInput id={`${id}-end`} value={expiresOn} onChange={setExpiresOn} calendarSystem={date.calendar} today={date.today} className={DATE} />
      </Field>
      <ul className={MEANS}>
        <li>
          <ShieldCheck aria-hidden="true" />
          <span>{t('schoolPapers.renew.checked')}</span>
        </li>
        <li>
          <CalendarCheck aria-hidden="true" />
          <span>{t(registration ? 'schoolPapers.renew.comesOffRegistration' : 'schoolPapers.renew.comesOff')}</span>
        </li>
      </ul>
    </Drawer>
  )
}
