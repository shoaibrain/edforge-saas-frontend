import type { DetailsProps } from './Details'

/** What a screen reader hears for a tile: the name, its line and its status, in one sentence each. */
export function spoken({ name, line, status }: DetailsProps): string {
  return [name, line, status?.text].filter(Boolean).join('. ')
}
