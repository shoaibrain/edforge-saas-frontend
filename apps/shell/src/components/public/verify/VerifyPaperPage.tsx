/**
 * Public page a printed paper's QR code opens (/verify/<token>): no sign-in,
 * no navigation, no school chrome. The verdict leads as a mark plus a word, the
 * paper follows as its own head, and the person compares it with the paper in
 * their hand. It shows nothing about a person, and a 404 reads the same
 * whatever failed.
 *
 * It shows only what the owner ruled (edforge#2200, 23 Dec): genuine or not,
 * the school, the kind of paper, the paper number and the holder's shortened
 * name, which the server shortens. Nothing is delivered and then hidden. Until
 * the response carries paperNumber and holderName the two compare rows are
 * left out and the instruction compares the school and the kind of paper.
 */

import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Check, CircleHelp, RotateCw, WifiOff, X } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, PAPER } from '@edforge/ui'
import './verify.css'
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

/** Turns <b>…</b> in a translated line into bold text; the values are plain text, never markup. */
function bold(line: string): ReactNode {
  return line.split(/<b>(.*?)<\/b>/).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))
}

function holderLetters(short: string): { given: string; family: string | null } | null {
  const parts = short.trim().split(/\s+/)
  const given = Array.from(parts[0] ?? '')[0]
  if (!given) return null
  const family = parts.length > 1 ? Array.from(parts[parts.length - 1])[0] : null
  return { given, family }
}

const PAPER_BODY: CSSProperties = { background: PAPER.paper, color: PAPER.ink }
const INK_SOFT: CSSProperties = { color: PAPER.inkSoft }
const INK_MUTED: CSSProperties = { color: PAPER.inkMuted }
const COMPARE: CSSProperties = { boxShadow: `inset 0 -2px 0 ${PAPER.ink}` }
const RULE: CSSProperties = { borderColor: PAPER.ink, color: PAPER.inkSoft }

const SEAL = 'grid size-14 shrink-0 place-items-center rounded-full'

function Verdict({ seal, title, note }: { seal: ReactNode; title: string; note: string }) {
  return (
    <div className="mb-6 flex items-start gap-3.5">
      {seal}
      <div>
        <h1 className="ef-ltitle vf-title">{title}</h1>
        <p className="vf-note mt-1 text-[rgb(var(--text-secondary))]">{note}</p>
      </div>
    </div>
  )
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
  const by = (
    <p className="mt-7 text-xs text-[rgb(var(--text-secondary))]">
      {t('verify.checkedBy', 'Checked by EdForge, which keeps records for the schools that use it.')}
    </p>
  )

  let body: ReactNode
  if (phase.kind === 'loading') {
    body = (
      <div aria-busy="true">
        <div className="mb-6 flex items-start gap-3.5">
          <span className={`${SEAL} animate-pulse bg-[rgb(var(--separator))]`} />
          <span className="flex flex-1 flex-col gap-2 pt-1">
            <span className="h-7 w-3/5 animate-pulse rounded bg-[rgb(var(--separator))]" />
            <span className="h-3.5 w-5/6 animate-pulse rounded bg-[rgb(var(--separator))]" />
          </span>
        </div>
        <span className="block h-64 w-full animate-pulse rounded-[10px] bg-[rgb(var(--separator))]" />
        <p className="mt-4 text-sm text-[rgb(var(--text-secondary))]">{t('verify.checking', 'Checking with the school’s records…')}</p>
      </div>
    )
  } else if (phase.kind === 'valid' || phase.kind === 'revoked' || phase.kind === 'expired') {
    const runOut = phase.kind === 'expired'
    const withdrawn = phase.kind === 'revoked' || runOut
    const name = phase.holderName ? holderLetters(phase.holderName) : null
    const copy = !withdrawn && phase.duplicateNumber !== undefined
    const strike = withdrawn ? 'line-through decoration-2 decoration-[rgb(var(--state-danger-mark))]' : ''
    body = (
      <>
        <Verdict
          seal={
            <span
              className={`${SEAL} ${withdrawn ? 'bg-[rgb(var(--state-danger-mark))]' : 'bg-[rgb(var(--state-success-mark))]'} text-[rgb(var(--text-on-accent))]`}
              aria-hidden="true"
            >
              {withdrawn ? <X className="size-7" strokeWidth={2.4} /> : <Check className="size-7" strokeWidth={2.4} />}
            </span>
          }
          title={runOut ? t('verify.statusExpired', 'Run out') : withdrawn ? t('verify.statusRevoked', 'Withdrawn') : t('verify.statusValid', 'Genuine paper')}
          note={
            runOut
              ? t('verify.expiredNote', '{{school}} issued this paper and its last valid day has passed. Don’t accept it; ask the school for the current one.', {
                  school: phase.schoolName,
                })
              : withdrawn
              ? t('verify.revokedNote', '{{school}} issued this paper and has since withdrawn it. Don’t accept it; ask the school for the current one.', {
                  school: phase.schoolName,
                })
              : copy
                ? t(
                    'verify.copyNote',
                    '{{school}} issued this paper. It is copy {{n}}: the school replaced an earlier one, and only this latest copy counts.',
                    { school: phase.schoolName, n: phase.duplicateNumber },
                  )
                : t('verify.validNote', '{{school}} issued this paper and it is still valid.', { school: phase.schoolName })
          }
        />
        <figure
          className="m-0 overflow-hidden rounded-[10px] shadow-[var(--paper-lift)] dark:shadow-[var(--paper-lift-night)] dark:[filter:var(--paper-night)]"
          style={PAPER_BODY}
          role="group"
          aria-label={t('verify.paperLabel', 'The paper, as the school issued it')}
        >
          <div className="px-4 py-3">
            <b className="block text-base">{phase.schoolName}</b>
          </div>
          <div className={`flex flex-wrap items-baseline justify-between gap-3 px-4 pb-1.5 pt-4 ${strike}`}>
            <b className="title-2">{documentTypeLabel(phase.documentType)}</b>
            {copy ? (
              <span className="text-sm" style={INK_SOFT}>
                {t('verify.copyTag', 'Copy {{n}}', { n: phase.duplicateNumber })}
              </span>
            ) : null}
          </div>
          <dl className={`m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 px-4 pb-3.5 pt-1.5 ${strike}`}>
            {phase.holderName ? (
              <>
                <dt className="text-sm" style={INK_MUTED}>
                  {t('verify.issuedTo', 'Issued to')}
                </dt>
                <dd className="m-0 justify-self-start font-semibold" style={COMPARE}>
                  {phase.holderName}
                </dd>
              </>
            ) : null}
            {phase.paperNumber ? (
              <>
                <dt className="text-sm" style={INK_MUTED}>
                  {t('verify.paperNumber', 'Paper number')}
                </dt>
                <dd className="m-0 justify-self-start font-semibold tabular-nums" style={COMPARE}>
                  {phase.paperNumber}
                </dd>
              </>
            ) : null}
          </dl>
          <div className="mx-4 flex items-center justify-between gap-2 border-t-2 py-2 text-xs" style={RULE}>
            <span>{t('verify.checkedNow', 'Checked just now')}</span>
          </div>
        </figure>
        {withdrawn ? null : (
          <section className="mt-6" aria-labelledby="vf-compare">
            <h2 id="vf-compare" className="mb-2 text-base font-semibold">
              {t('verify.compareTitle', 'Compare with the paper in your hand')}
            </h2>
            <ol className="m-0 flex list-decimal flex-col gap-1.5 pl-5 text-sm text-[rgb(var(--text-secondary))] [&_b]:font-semibold [&_b]:text-[rgb(var(--text-primary))]">
              {name ? (
                <li>
                  {name.family
                    ? bold(t('verify.compareName', 'The name on it starts with <b>{{given}}</b> and the family name with <b>{{family}}</b>.', name))
                    : bold(t('verify.compareGiven', 'The name on it starts with <b>{{given}}</b>.', name))}
                </li>
              ) : null}
              {phase.paperNumber ? (
                <li>{bold(t('verify.compareNumber', 'Its number is <b>{{number}}</b>.', { number: phase.paperNumber }))}</li>
              ) : null}
              {!name && !phase.paperNumber ? (
                <>
                  <li>{t('verify.compare1', 'It names {{school}}.', { school: phase.schoolName })}</li>
                  <li>{t('verify.compare2', 'It is a paper of this kind: {{kind}}.', { kind: documentTypeLabel(phase.documentType).toLowerCase() })}</li>
                </>
              ) : null}
              <li>
                {name && phase.paperNumber
                  ? t('verify.compareEither', 'If either differs, the code was copied from another paper. Ask the school.')
                  : t('verify.compare4', 'If any differs, the code was copied from another paper. Ask the school.')}
              </li>
            </ol>
          </section>
        )}
        {by}
      </>
    )
  } else {
    const nv = phase.kind === 'unverified'
    body = (
      <>
        <Verdict
          seal={
            <span className={`${SEAL} text-[rgb(var(--text-secondary))] shadow-[inset_0_0_0_2px_rgb(var(--text-secondary))]`} aria-hidden="true">
              {nv ? (
                <CircleHelp className="size-7" strokeWidth={2.4} />
              ) : phase.kind === 'offline' ? (
                <WifiOff className="size-7" strokeWidth={2.4} />
              ) : (
                <CircleHelp className="size-7" strokeWidth={2.4} />
              )}
            </span>
          }
          title={nv ? t('verify.unverifiedTitle', 'This paper couldn’t be verified') : t('verify.unavailableTitle', 'The check didn’t run')}
          note={
            nv
              ? t('verify.unverifiedNote', 'The code may have been mistyped, changed, or not made by a school on EdForge. This page can’t tell which.')
              : phase.kind === 'offline'
                ? t('verify.offlineNote', 'Connect to the internet, then try again.')
                : t('verify.unavailableNote', 'EdForge stopped before the check finished. This says nothing about the paper. Try again in a minute.')
          }
        />
        <div className="flex flex-col items-start gap-2.5 rounded-[10px] border-[1.5px] border-dashed border-[rgb(var(--separator))] px-5 py-7">
          {nv ? (
            <>
              <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
                <b className="text-[rgb(var(--text-primary))]">{t('verify.askSchool', 'Ask the school that issued it.')}</b>{' '}
                {t('verify.askSchoolHow', 'Use the phone number you already know for the school, not one printed on the paper.')}
              </p>
              <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
                {t('verify.typed', 'If you typed the address, check it against the paper once more.')}
              </p>
            </>
          ) : (
            <Button size="lg" onClick={retry}>
              <RotateCw className="size-5" aria-hidden="true" />
              {t('verify.retry', 'Check again')}
            </Button>
          )}
        </div>
        {by}
      </>
    )
  }

  return (
    <div className="min-h-dvh bg-[rgb(var(--background-primary))] text-[rgb(var(--text-primary))]" lang={language}>
      <header className="px-4 pt-4 md:px-6 md:pt-5">
        <span className="text-lg font-bold tracking-tight">EdForge</span>
      </header>
      <main id="main-content" className="vf-col" aria-live="polite">
        {body}
      </main>
    </div>
  )
}
