/**
 * Turn on two-step sign-in: what it takes first, then scan the QR code (or
 * type the key) into an authenticator app, enter the first code it shows,
 * done. The secret is asked for only after the intro, so no QR shows until the
 * person is ready. Cognito turns TOTP on only once that first code checks out.
 */

import { useMemo, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { mfaCodeErrorOf } from '@edforge/auth'
import { useTranslation } from '@edforge/i18n'
import { Button, Field, InlineAlert, Input, Modal, ModalFooter } from '@edforge/ui'
import { useConfirmTotp, useTotpSetup } from '@/hooks/useMfa'
import { qrModules } from '@/lib/qr-code'

type Step = 'intro' | 'scan' | 'confirm' | 'done'

const QUIET_ZONE = 4

function QrCode({ value, label }: { value: string; label: string }) {
  const path = useMemo(() => {
    const grid = qrModules(value)
    if (!grid) return null
    const cells = grid.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x + QUIET_ZONE} ${y + QUIET_ZONE}h1v1h-1z`] : [])))
    return { d: cells.join(''), size: grid.length + QUIET_ZONE * 2 }
  }, [value])
  if (!path) return null
  // Black on white in both themes: phone cameras do not reliably read an inverted code.
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${path.size} ${path.size}`} className="h-48 w-48 rounded-lg" shapeRendering="crispEdges">
      <rect width={path.size} height={path.size} fill="#ffffff" />
      <path d={path.d} fill="#000000" />
    </svg>
  )
}

export function TwoStepSetupModal({ accountName, onClose }: { accountName: string; onClose: () => void }) {
  const { t } = useTranslation('settings')
  const [step, setStep] = useState<Step>('intro')
  const [code, setCode] = useState('')
  const [copied, setCopied] = useState(false)
  const setup = useTotpSetup(accountName, step !== 'intro')
  const confirm = useConfirmTotp()

  const secret = setup.data?.secret ?? ''
  const copySecret = async () => {
    await navigator.clipboard.writeText(secret)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (code.length !== 6) return
    confirm.mutate(code, {
      onSuccess: () => setStep('done'),
      onError: () => setCode(''),
    })
  }
  const failure = confirm.isError ? t(`security.twoStep.errors.${mfaCodeErrorOf(confirm.error) ?? 'failed'}`) : null

  return (
    <Modal presentation="auto" open onClose={onClose} title={t('security.twoStep.setup.title')} description={t(`security.twoStep.setup.${step}Description`)} size="md">
      {step === 'intro' && (
        <ol className="m-0 flex list-none flex-col gap-2.5 p-0 text-sm">
          {(['app', 'scan', 'code'] as const).map((key, i) => (
            <li key={key} className="grid grid-cols-[24px_minmax(0,1fr)] gap-2.5">
              <span
                aria-hidden="true"
                className="grid h-5.5 w-5.5 place-items-center rounded-full bg-[rgb(var(--tint-soft))] text-xs font-bold text-[rgb(var(--tint-ink))]"
              >
                {i + 1}
              </span>
              <span>
                <b className="font-semibold">{t(`security.page.intro.${key}Title`)}</b> {t(`security.page.intro.${key}Body`)}
              </span>
            </li>
          ))}
        </ol>
      )}

      {step === 'scan' &&
        (setup.isPending ? (
          <div className="mx-auto h-48 w-48 animate-pulse rounded-lg bg-[rgb(var(--background-tertiary))]" aria-busy="true" />
        ) : setup.isError ? (
          <InlineAlert variant="danger">
            <span className="flex flex-wrap items-center justify-between gap-3">
              {t('security.twoStep.setup.startFailed')}
              <Button variant="outline" size="sm" onClick={() => void setup.refetch()}>{t('security.retry')}</Button>
            </span>
          </InlineAlert>
        ) : (
          <div className="flex flex-col items-center gap-4">
            <QrCode value={setup.data.setupUri} label={t('security.twoStep.setup.qrLabel')} />
            <div className="flex w-full flex-col gap-1.5">
              <p className="text-sm text-[rgb(var(--text-secondary))]">{t('security.twoStep.setup.manual')}</p>
              <div className="flex items-center gap-2 rounded-lg bg-[rgb(var(--background-tertiary))] px-3 py-2">
                <code className="flex-1 break-all font-mono text-sm text-[rgb(var(--text-primary))]">{secret.replace(/(.{4})/g, '$1 ').trim()}</code>
                <Button variant="ghost" size="sm" onClick={() => void copySecret()}>
                  {copied ? <Check className="h-4 w-4 text-[rgb(var(--state-success-fg))]" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                  {copied ? t('security.twoStep.setup.copied') : t('security.twoStep.setup.copy')}
                </Button>
              </div>
            </div>
          </div>
        ))}

      {step === 'confirm' && (
        <form id="two-step-confirm" onSubmit={submit} className="flex flex-col gap-3">
          <Field label={t('security.twoStep.setup.code')} helperText={t('security.twoStep.setup.codeHelp')} error={failure ?? undefined} required>
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              autoFocus
              className="tracking-widest"
            />
          </Field>
        </form>
      )}

      {step === 'done' && <InlineAlert variant="success">{t('security.twoStep.setup.doneBody')}</InlineAlert>}

      <ModalFooter>
        {step === 'intro' && (
          <>
            <Button variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
            <Button onClick={() => setStep('scan')}>{t('security.page.intro.start')}</Button>
          </>
        )}
        {step === 'scan' && (
          <>
            <Button variant="outline" onClick={() => setStep('intro')}>{t('security.twoStep.setup.back')}</Button>
            <Button onClick={() => setStep('confirm')} disabled={!setup.isSuccess}>{t('security.twoStep.setup.next')}</Button>
          </>
        )}
        {step === 'confirm' && (
          <>
            <Button variant="outline" onClick={() => setStep('scan')} disabled={confirm.isPending}>{t('security.twoStep.setup.back')}</Button>
            <Button type="submit" form="two-step-confirm" isLoading={confirm.isPending} disabled={code.length !== 6}>
              {t('security.twoStep.turnOn')}
            </Button>
          </>
        )}
        {step === 'done' && <Button onClick={onClose}>{t('security.twoStep.setup.done')}</Button>}
      </ModalFooter>
    </Modal>
  )
}
