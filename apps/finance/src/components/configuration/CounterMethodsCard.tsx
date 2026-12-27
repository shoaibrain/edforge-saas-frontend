/**
 * Ways to pay at the counter: which of cash, cheque and bank transfer the
 * office takes. Shown only where the server keeps the choice (`switchOn`);
 * until then every method is taken and there is nothing to set.
 */
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { Switch } from '@edforge/ui'
import { useCounterMethods, useSaveCounterMethods, type CounterMethod } from '@edforge/finance-services'

const METHODS: readonly CounterMethod[] = ['cash', 'cheque', 'bank_transfer']

export function CounterMethodsCard({ schoolId }: { schoolId: string }) {
  const { t } = useTranslation('payments')
  const read = useCounterMethods(schoolId, { canRead: true })
  const save = useSaveCounterMethods(schoolId)
  const data = read.data
  if (!data?.switchOn) return null
  const on = METHODS.filter((m) => data.methods[m])
  const set = async (method: CounterMethod, value: boolean) => {
    try {
      await save.mutateAsync({ methods: { ...data.methods, [method]: value }, version: data.version })
      toast.success(t('paymentGateways.saved'))
    } catch {
      toast.error(t('paymentGateways.saveFailed'))
      void read.refetch()
    }
  }
  return (
    <section aria-labelledby="counter-methods" className="rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] px-4 py-2">
      <h2 id="counter-methods" className="m-0 py-2 text-base font-semibold text-[rgb(var(--text-primary))]">{t('paymentGateways.counter.title')}</h2>
      {METHODS.map((m) => (
        <div key={m} className="flex min-h-12 items-center justify-between gap-3 border-t border-[rgb(var(--separator))] py-2">
          <Switch
            checked={data.methods[m]}
            onChange={(value) => void set(m, value)}
            // The office must be able to take money some way: the last method stays on.
            disabled={save.isPending || (on.length === 1 && data.methods[m])}
            label={t(`paymentGateways.counter.${m}`)}
          />
        </div>
      ))}
    </section>
  )
}
