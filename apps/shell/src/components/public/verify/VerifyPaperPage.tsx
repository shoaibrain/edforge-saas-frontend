/**
 * Public page a printed paper's QR code opens (/verify/<token>): no sign-in,
 * no navigation, no school chrome. It answers one question about one paper
 * and shows nothing about a person. A 404 reads the same whatever failed.
 */

import { useCallback, useEffect, useState } from 'react'
import { CircleAlert, CircleCheck, CircleHelp, WifiOff, type LucideIcon } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { BrandMark } from '../../auth/BrandMark'
import { checkPaper, documentTypeLabel, type PaperCheck } from './paper-check'

type Phase = { kind: 'loading' } | PaperCheck

const TONES = {
  success: { icon: CircleCheck, wrap: 'bg-[rgb(var(--state-success-bg)/0.18)] text-[rgb(var(--state-success-fg))]' },
  danger: { icon: CircleAlert, wrap: 'bg-[rgb(var(--state-danger-bg)/0.18)] text-[rgb(var(--state-danger-fg))]' },
  neutral: { icon: CircleHelp, wrap: 'bg-muted text-muted-foreground' },
  offline: { icon: WifiOff, wrap: 'bg-muted text-muted-foreground' },
} satisfies Record<string, { icon: LucideIcon; wrap: string }>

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

  let tone: keyof typeof TONES = 'neutral'
  let title = ''
  let note: string | null = null
  let retryable = false
  if (phase.kind === 'valid') {
    tone = 'success'
    title = t('verify.validTitle', 'This paper is genuine')
  } else if (phase.kind === 'revoked') {
    tone = 'danger'
    title = t('verify.revokedTitle', 'This paper is no longer valid')
    note = t('verify.revokedNote', 'The school has withdrawn it. Do not accept it. Ask the school office.')
  } else if (phase.kind === 'unverified') {
    title = t('verify.unverifiedTitle', 'Could not verify this paper')
    note = t('verify.unverifiedNote', 'It may be changed, damaged or not issued through EdForge. Ask the school office.')
  } else if (phase.kind === 'unavailable') {
    title = t('verify.unavailableTitle', 'Try again later')
    note = t('verify.unavailableNote', 'The check could not run right now. This does not mean the paper is false.')
    retryable = true
  } else if (phase.kind === 'offline') {
    tone = 'offline'
    title = t('verify.offlineTitle', 'No connection')
    note = t('verify.offlineNote', 'Connect to the internet to check this paper.')
    retryable = true
  }

  const { icon: Icon, wrap } = TONES[tone]
  const found = phase.kind === 'valid' || phase.kind === 'revoked' ? phase : null

  return (
    <main
      id="main-content"
      className="min-h-dvh bg-background text-foreground flex flex-col items-center justify-center px-6 py-10"
      lang={language}
    >
      <section
        className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 text-center"
        aria-live="polite"
        aria-busy={phase.kind === 'loading'}
      >
        {phase.kind === 'loading' ? (
          <p className="py-10 text-sm text-muted-foreground">{t('verify.checking', 'Checking this paper')}</p>
        ) : (
          <>
            <div className={`mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl ${wrap}`}>
              <Icon className="size-7" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-semibold">{title}</h1>
            {found ? (
              <dl className="mt-5 space-y-3 text-left">
                <div>
                  <dt className="text-xs text-muted-foreground">{t('verify.school', 'School')}</dt>
                  <dd className="text-base font-medium">{found.schoolName}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t('verify.paper', 'Paper')}</dt>
                  <dd className="text-base font-medium">
                    {documentTypeLabel(found.documentType)}
                    {found.duplicateNumber ? (
                      <span className="font-normal text-muted-foreground">
                        {' · '}
                        {t('verify.duplicate', 'Duplicate copy {{n}}', { n: found.duplicateNumber })}
                      </span>
                    ) : null}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t('verify.issued', 'Issued')}</dt>
                  <dd className="text-base font-medium">{formatIssued(found.issuedOn, language)}</dd>
                </div>
              </dl>
            ) : null}
            {note ? <p className="mt-3 text-sm text-muted-foreground">{note}</p> : null}
            {retryable ? (
              <button
                type="button"
                onClick={retry}
                className="mt-5 inline-flex h-11 items-center rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground"
              >
                {t('verify.retry', 'Try again')}
              </button>
            ) : null}
          </>
        )}
      </section>
      <footer className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
        <span className="size-5 [&>svg]:size-full">
          <BrandMark />
        </span>
        {t('verify.checkedBy', 'Checked by EdForge')}
      </footer>
    </main>
  )
}
