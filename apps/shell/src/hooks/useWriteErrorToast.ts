import { type ExtraConfig } from '@edforge/api-client'

/** For writes whose refusal `useWriteErrorToast` explains, so the shell's generic 403 toast stays quiet. */
export const REFUSAL_SHOWN: ExtraConfig = { meta: { gracefulDegradation: true } }
