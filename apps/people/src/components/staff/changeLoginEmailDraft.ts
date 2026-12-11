import { IdempotencyKeys } from '@edforge/api-client/idempotency'

/**
 * The open Change login email dialog, kept outside React. The staff profile
 * renders a different tree on a phone than on a wider screen, so crossing
 * that width (an iPad turning, a window resized) unmounts the dialog; the
 * new tree reopens it from here with what was typed and the same keys.
 */
export interface LoginEmailDraft {
  step: 'form' | 'confirm'
  email: string
  reason: string
  touched: boolean
  keys: IdempotencyKeys
}

const drafts = new Map<string, LoginEmailDraft>()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export const loginEmailDrafts = {
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  },
  isOpen: (staffId: string) => drafts.has(staffId),
  open(staffId: string) {
    if (drafts.has(staffId)) return
    drafts.set(staffId, { step: 'form', email: '', reason: '', touched: false, keys: new IdempotencyKeys() })
    emit()
  },
  close(staffId: string) {
    if (drafts.delete(staffId)) emit()
  },
  get: (staffId: string) => drafts.get(staffId),
  save(staffId: string, patch: Partial<Omit<LoginEmailDraft, 'keys'>>) {
    const draft = drafts.get(staffId)
    if (draft) Object.assign(draft, patch)
  },
  clear() {
    drafts.clear()
    emit()
  },
}
