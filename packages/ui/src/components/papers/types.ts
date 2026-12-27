/** A first-page (or any page) image the server made for a file, in the size asked for. */
export interface PageImage {
  /** The small image lists, shelves and spreads load. */
  small: string
  /** The large image the reader loads; falls back to the small one. */
  large?: string
}

/**
 * The one state a document is in. A new state is one more Face, handled in Preview only.
 * Waiting and reading may carry the page already uploaded, so it shows through the veil.
 */
export type Face =
  | { is: 'blank' }
  | { is: 'waiting'; pages?: PageImage[] }
  | { is: 'reading'; progress: number; pages?: PageImage[] }
  | { is: 'ready'; pages: PageImage[]; taken?: PageImage }
  | { is: 'unreadable'; taken: PageImage }
  | { is: 'private' }

/** One phrase, only when someone has to act. Good news is never a status. */
export interface DocStatus {
  text: string
  tone?: 'warning' | 'danger' | 'go'
}
