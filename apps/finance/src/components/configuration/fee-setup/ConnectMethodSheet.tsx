/**
 * Connect an online method, or change its keys. A key left blank keeps the
 * stored one (the server keeps a value sent as '' or '****'), so changing one
 * key never asks for the others again. Connecting turns the method on.
 * Save stays available: pressing it with a key missing names each one under
 * its field (announced) and moves focus to the first.
 */
import { useState } from 'react'
import { useTranslation } from '@edforge/i18n'
import type { PaymentGatewayConfig } from '@edforge/types'
import { Button, Field, Input, Modal, Switch } from '@edforge/ui'
import { GATEWAY_KEYS, type OnlineMethod } from './gateway-fields'

export function ConnectMethodSheet(p: {
  method: OnlineMethod
  name: string
  config: PaymentGatewayConfig | null
  saving: boolean
  onSave: (data: { isEnabled: boolean; isTestMode: boolean; credentials: Record<string, string> }) => void
  onClose: () => void
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`feeSetup.methods.sheet.${key}`, o)
  const connected = !!p.config && Object.keys(p.config.credentials ?? {}).length > 0
  const fields = GATEWAY_KEYS[p.method]
  const [values, setValues] = useState<Record<string, string>>({})
  const [shown, setShown] = useState<Record<string, boolean>>({})
  const [test, setTest] = useState(p.config?.isTestMode ?? true)
  const [tried, setTried] = useState(false)
  const missing = connected ? [] : fields.filter((f) => !values[f.key]?.trim()).map((f) => f.key)

  const save = () =>
    p.onSave({
      isEnabled: connected ? !!p.config?.isEnabled : true,
      isTestMode: test,
      credentials: Object.fromEntries(Object.entries(values).map(([key, v]) => [key, v.trim()]).filter(([, v]) => v)),
    })

  return (
    <Modal open presentation="auto" size="md" title={connected ? k('titleKeys', { name: p.name }) : k('title', { name: p.name })} onClose={() => !p.saving && p.onClose()} closeDisabled={p.saving}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (p.saving) return
          if (missing.length > 0) {
            setTried(true)
            document.getElementById(`gw-${missing[0]}`)?.focus()
            return
          }
          save()
        }}
      >
        <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{k('body', { name: p.name })}</p>
        {fields.map((f) => (
          <Field
            key={f.key}
            controlId={`gw-${f.key}`}
            label={t(`paymentGateways.credentials.${f.key}`)}
            helperText={connected ? k('keep') : undefined}
            error={tried && missing.includes(f.key) ? k('missing', { key: t(`paymentGateways.credentials.${f.key}`) }) : undefined}
            required={!connected}
          >
            <div className="flex gap-2">
              <Input
                id={`gw-${f.key}`}
                className="flex-1"
                autoComplete="off"
                type={f.secret && !shown[f.key] ? 'password' : 'text'}
                value={values[f.key] ?? ''}
                onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
              />
              {f.secret && (
                <Button type="button" variant="ghost" onClick={() => setShown((s) => ({ ...s, [f.key]: !s[f.key] }))}>
                  {shown[f.key] ? k('hide') : k('show')}
                </Button>
              )}
            </div>
          </Field>
        ))}
        <Switch checked={test} onChange={setTest} label={k('test')} description={k('testHelp')} />
        <div className="flex gap-2">
          <Button type="button" variant="secondary" className="flex-1" disabled={p.saving} onClick={p.onClose}>
            {k('cancel')}
          </Button>
          <Button type="submit" className="flex-1" disabled={p.saving} isLoading={p.saving}>
            {k('save')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
