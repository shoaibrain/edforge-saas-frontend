/**
 * Ways to pay (review screen "Fee setup", Ways to pay): every method by its
 * name, never a glyph. Counter methods are recorded by whoever takes the
 * payment; an online method shows whether it is connected and on, with
 * Connect for one that still needs its merchant keys.
 */
import { useTranslation } from '@edforge/i18n'
import type { PaymentGatewayConfig } from '@edforge/types'
import { Button, GroupedList, ListRow, Switch } from '@edforge/ui'
import { useFinanceFlag } from '@edforge/abac'
import { methodName } from '../../../lib/finance-words'
import { OFFLINE_METHODS } from '../../../lib/finance'
import { ONLINE_METHODS, merchantOf, type OnlineMethod } from './gateway-fields'

/** A row's line wraps: "Not connected. Families can't choose it yet." is a sentence, not a label (a row's own subtitle keeps to one line). */
function Line({ children }: { children: string }) {
  return <span className="block whitespace-normal">{children}</span>
}

function isConnected(config: PaymentGatewayConfig | null | undefined): config is PaymentGatewayConfig {
  return !!config && Object.keys(config.credentials ?? {}).length > 0
}

export function WaysToPayPanel(p: {
  configs: readonly PaymentGatewayConfig[]
  busy: OnlineMethod | null
  disabled: boolean
  onToggle: (method: OnlineMethod, on: boolean) => void
  onConnect: (method: OnlineMethod) => void
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`feeSetup.methods.${key}`, o)
  const chequesClear = useFinanceFlag('finCheques')
  return (
    <div className="flex flex-col gap-6">
      <GroupedList header={k('counter')} footer={k('counterNote')}>
        {OFFLINE_METHODS.map((m) => (
          <ListRow key={m} title={methodName(m, t)} subtitle={<Line>{m === 'cheque' && chequesClear ? k('chequeClears') : k(m)}</Line>} accessory="none" />
        ))}
      </GroupedList>
      <GroupedList header={k('online')} footer={k('onlineNote')}>
        {ONLINE_METHODS.map((m) => {
          const config = p.configs.find((c) => c.gateway === m) ?? null
          const name = methodName(m, t)
          if (!isConnected(config)) {
            return (
              <ListRow
                key={m}
                title={name}
                subtitle={<Line>{k('notConnected')}</Line>}
                control={
                  <Button variant="secondary" size="sm" disabled={p.disabled} onClick={() => p.onConnect(m)}>
                    {k('connect')}
                  </Button>
                }
              />
            )
          }
          const merchant = merchantOf(m, config)
          return (
            <ListRow
              key={m}
              title={name}
              subtitle={<Line>{[merchant && k('merchant', { code: merchant }), config.isEnabled ? (config.isTestMode ? k('onTest') : k('on')) : k('off')].filter(Boolean).join(' · ')}</Line>}
              control={
                <span className="flex items-center gap-3">
                  <Button variant="ghost" size="sm" disabled={p.disabled} onClick={() => p.onConnect(m)}>
                    {k('keys')}
                  </Button>
                  <Switch checked={config.isEnabled} disabled={p.disabled || p.busy === m} aria-label={k('turnOn', { name })} onChange={(on) => p.onToggle(m, on)} />
                </span>
              }
            />
          )
        })}
      </GroupedList>
    </div>
  )
}
