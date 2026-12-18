/**
 * Public page a printed paper's QR code opens (/verify/<token>): no sign-in,
 * no navigation, no school chrome. One idea: who issued this paper. It names
 * the school first, as the paper does, then says whether the paper is genuine.
 * It shows nothing about a person, and a 404 reads the same whatever failed.
 */

import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from '@edforge/i18n'
import { Button } from '@edforge/ui'
import { BrandMark } from '../../auth/BrandMark'
import { checkPaper, documentTypeLabel, type PaperCheck } from './paper-check'

type Phase = { kind: 'loading' } | PaperCheck

function useNoIndex() {
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])
}

function formatIssued(issuedOn: string, language: string): string {
  const date = new Date(issuedOn.length === 10 ? `${issuedOn}T00:00:00Z` : issuedOn)
  if (Number.isNaN(date.getTime())) return issuedOn
  const locale = language.startsWith('ne') ? 'ne-NP' : 'en-US'
  return new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(date)
}

export function VerifyPaperPage({ token }: { token: string }) {
  const { t, i18n } = useTranslation('auth')
  const language = i18n.language || 'en'
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useNoIndex()

  useEffect(() => {
    const controller = new AbortController()
    setPhase({ kind: 'loading' })
    checkPaper(token, controller.signal).then(setPhase, () => undefined)
    return () => controller.abort()
  }, [token, attempt])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  const found = phase.kind === 'valid' || phase.kind === 'revoked' ? phase : null
  let title = ''
  let note: string | null = null
  let retryable = false
  if (phase.kind === 'unverified') {
    title = t('verify.unverifiedTitle', 'Could not verify this paper')
    note = t('verify.unverifiedNote', 'It may be changed, damaged or not issued through EdForge. Ask the school office.')
  } else if (phase.kind === 'unavailable') {
    title = t('verify.unavailableTitle', 'Try again later')
    note = t('verify.unavailableNote', 'The check could not run right now. This does not mean the paper is false.')
    retryable = true
  } else if (phase.kind === 'offline') {
    title = t('verify.offlineTitle', 'No connection')
    note = t('verify.offlineNote', 'Connect to the internet to check this paper.')
    retryable = true
  }

  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-[rgb(var(--background-primary))] px-6 pb-10 pt-16 text-[rgb(var(--text-primary))]"
      lang={language}
      aria-live="polite"
      aria-busy={phase.kind === 'loading'}
    >
      {phase.kind === 'loading' ? (
        <p className="text-base text-[rgb(var(--text-secondary))]">{t('verify.checking', 'Checking this paper')}</p>
      ) : found ? (
        <>
          <p className={`text-base font-semibold ${found.kind === 'valid' ? 'text-[rgb(var(--state-success-fg))]' : 'text-[rgb(var(--state-danger-fg))]'}`}>
            {found.kind === 'valid' ? t('verify.statusValid', 'Genuine paper') : t('verify.statusRevoked', 'No longer valid')}
          </p>
          <h1 className="large-title mt-3">{found.schoolName}</h1>
          <p className="mt-6 text-lg">
            {documentTypeLabel(found.documentType)}
            {found.duplicateNumber ? ` · ${t('verify.duplicate', 'Duplicate copy {{n}}', { n: found.duplicateNumber })}` : ''}
          </p>
          <p className="mt-1 text-base text-[rgb(var(--text-secondary))]">
            {t('verify.issued', 'Issued')} {formatIssued(found.issuedOn, language)}
          </p>
          {found.kind === 'revoked' ? (
            <p className="mt-6 text-base">{t('verify.revokedNote', 'The school has withdrawn it. Do not accept it. Ask the school office.')}</p>
          ) : null}
        </>
      ) : (
        <>
          <h1 className="large-title">{title}</h1>
          {note ? <p className="mt-3 text-base text-[rgb(var(--text-secondary))]">{note}</p> : null}
          {retryable ? (
            <Button size="lg" className="mt-8 w-full" onClick={retry}>
              {t('verify.retry', 'Try again')}
            </Button>
          ) : null}
        </>
      )}
      <footer className="mt-auto flex items-center gap-2 pt-16 text-sm text-[rgb(var(--text-secondary))]">
        <span className="size-5 [&>svg]:size-full">
          <BrandMark />
        </span>
        {t('verify.checkedBy', 'Checked by EdForge')}
      </footer>
    </main>
  )
}
