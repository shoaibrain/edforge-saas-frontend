/**
 * The transfer certificate as it will print, in the school's own paper: the
 * brand band, the fields filled from the record and the form, the number and
 * date, and the foot (SP-1..SP-6). It stays white with near-black ink in every
 * theme. Fees owed are never drawn on it.
 */
import type { CSSProperties } from 'react'
import { SchoolPaperPreview, monogramOf, paperColors, type LocalizedText, type PaperLanguage, type SchoolPaperBrand } from '@edforge/ui'

/** White paper and near-black ink, so it prints on any printer (SP-3). */
const PAPER = { paper: '#ffffff', ink: '#1c1a17', inkSoft: '#4a4640', inkMuted: '#5b564e', rule: '#8c867c' } as const

const pick = (text: LocalizedText | undefined, lang: PaperLanguage) => text?.[lang] ?? text?.en ?? text?.ne ?? ''

export interface CertificateFields {
  name: string
  dateOfBirth: string
  studentNumber: string
  lastGrade: string
  lastDay: string
  reason: string
  number: string
  issued: string
}

type Tr = (key: string, values?: Record<string, unknown>) => string

export function TransferCertificate({ brand, lang, fields, t, issuedStamp, note }: { brand: SchoolPaperBrand; lang: PaperLanguage; fields: CertificateFields; t: Tr; issuedStamp?: string; note?: string }) {
  const colors = paperColors(brand)
  const vars = {
    '--sp-brand': colors.fill,
    '--sp-on': colors.onFill,
    '--sp-ink': colors.ink,
    '--sp-rule': colors.rule,
    '--sp-paper': PAPER.paper,
    '--sp-text': PAPER.ink,
    '--sp-text-soft': PAPER.inkSoft,
    '--sp-text-muted': PAPER.inkMuted,
    '--sp-rule-soft': PAPER.rule,
  } as CSSProperties
  const row = (label: string, value: string, live?: boolean) => (
    <div className="flex gap-3 border-b border-dotted border-[var(--sp-rule-soft)] py-1" key={label}>
      <dt className="w-28 flex-none text-[var(--sp-text-muted)]">{label}</dt>
      <dd className="m-0 min-w-0 rounded px-1 font-semibold text-[var(--sp-text)]" style={live ? { background: 'color-mix(in srgb, var(--sp-brand) 14%, transparent)' } : undefined}>{value.trim() || '—'}</dd>
    </div>
  )
  const letters = monogramOf(brand)
  return (
    <SchoolPaperPreview title={t('leaving.side')} note={note} className="print:contents">
      <div
        role="img"
        aria-label={t('leaving.cert.aria', { name: fields.name })}
        data-surface
        data-clarity-mask="true"
        className="relative w-full max-w-md overflow-hidden rounded-[10px] bg-[var(--sp-paper)] text-left text-xs leading-5 text-[var(--sp-text)] shadow-[0_0_0_0.5px_rgb(0_0_0/0.14),0_6px_18px_rgb(0_0_0/0.08)] print:max-w-none print:shadow-none"
        style={{ ...vars, aspectRatio: '1 / 1.414' }}
      >
        <div className="sp-head">
          <span className="sp-plate" style={{ width: 42, height: 42 }}>
            {brand.logoUrl ? <img className="sp-logo" src={brand.logoUrl} alt="" width={34} height={34} /> : <b className="text-base text-[var(--sp-brand)]">{letters}</b>}
          </span>
          <span className="sp-sch"><b>{pick(brand.name, lang)}</b>{brand.motto && <small>{pick(brand.motto, lang)}</small>}</span>
        </div>
        <div className="flex flex-col gap-2 px-5 py-3">
          {brand.address && <p className="m-0 text-center text-[var(--sp-text-muted)]">{pick(brand.address, lang)}</p>}
          <h3 className="m-0 text-center text-lg font-semibold text-[var(--sp-ink)]">{t('leaving.cert.title')}</h3>
          <div className="flex justify-between">
            <span>{t('leaving.cert.no')} <b data-raw={fields.number}>{fields.number || '—'}</b></span>
            <span>{t('leaving.cert.issued')} <b>{fields.issued}</b></span>
          </div>
          <dl className="m-0 flex flex-col">
            {row(t('leaving.cert.name'), fields.name)}
            {row(t('leaving.cert.dob'), fields.dateOfBirth)}
            {row(t('leaving.cert.id'), fields.studentNumber)}
            {row(t('leaving.cert.lastClass'), fields.lastGrade)}
            {row(t('leaving.cert.lastDay'), fields.lastDay)}
            {row(t('leaving.cert.reason'), fields.reason, true)}
          </dl>
          <p className="m-0 mt-2">{t('leaving.cert.studied', { name: fields.name, grade: fields.lastGrade })}</p>
          <div className="mt-6 flex items-end justify-between text-[var(--sp-text-soft)]">
            <span className="flex w-28 flex-col border-t border-[var(--sp-rule-soft)] pt-1">{t('leaving.cert.teacher')}</span>
            <span className="text-[var(--sp-text-muted)]">{t('leaving.cert.seal')}</span>
            <span className="flex w-28 flex-col border-t border-[var(--sp-rule-soft)] pt-1">{t('leaving.cert.principal')}</span>
          </div>
        </div>
        <div className="sp-foot absolute inset-x-0 bottom-0"><span>{t('leaving.cert.title')}</span><span>{fields.number}</span></div>
        {issuedStamp && <span className="absolute bottom-14 right-5 -rotate-6 rounded border border-[var(--sp-ink)] px-2 py-0.5 text-xs font-semibold text-[var(--sp-ink)]">{issuedStamp}</span>}
      </div>
    </SchoolPaperPreview>
  )
}
