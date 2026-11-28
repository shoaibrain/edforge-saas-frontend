/**
 * TabErrorBoundary — isolates one staff-profile tab so a render crash in it
 * (e.g. a partial record the API returned) shows an inline notice with a
 * retry instead of blanking the whole profile. Same shape as
 * `WidgetErrorBoundaryV2` in `@edforge/ui`, with translated copy.
 *
 * Key it by the tab so switching tabs clears a caught error.
 */

import { Component, Fragment, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button } from '@edforge/ui'

interface Props {
  children: ReactNode
  /** Extra work on retry, e.g. refetching the tab's queries. */
  onRetry?: () => void
}

interface State {
  error: Error | null
  attempt: number
}

function TabErrorNotice({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation('people')
  return (
    <section
      role="alert"
      className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[rgb(var(--border-primary)/0.6)] bg-[rgb(var(--background-secondary))] px-6 py-10 text-center"
    >
      <AlertTriangle className="h-6 w-6 text-[rgb(var(--state-warning-fg))]" aria-hidden="true" />
      <div>
        <p className="font-semibold text-[rgb(var(--text-primary))]">{t('profile.tabError.title')}</p>
        <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">{t('profile.tabError.hint')}</p>
      </div>
      <Button size="sm" variant="outline" onClick={onRetry}>
        <RotateCcw className="h-4 w-4" aria-hidden="true" />
        {t('profile.tabError.retry')}
      </Button>
    </section>
  )
}

class Boundary extends Component<Props, State> {
  state: State = { error: null, attempt: 0 }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[TabErrorBoundary]', error, info.componentStack)
  }

  private retry = () => {
    this.props.onRetry?.()
    // Bump the key so the tab remounts from scratch.
    this.setState((s) => ({ error: null, attempt: s.attempt + 1 }))
  }

  render() {
    if (this.state.error) return <TabErrorNotice onRetry={this.retry} />
    return <Fragment key={this.state.attempt}>{this.props.children}</Fragment>
  }
}

/** Function wrapper so this module only exports components (react-refresh). */
export function TabErrorBoundary(props: Props) {
  return <Boundary {...props} />
}
