import type { TFunction } from 'i18next'
import type { DocStatus, Face, PageImage } from './types'

/** One step of a paper on its way in, said the same way on every page (kit EdDoc.Sending, design 2.0.2). */
export type SendStep = 'sending' | 'waiting' | 'checking' | 'slow' | 'failed'
/** What the person can do at that step: stop it, or send it again. */
export type SendAct = 'stop' | 'again'

export interface SendingSay {
  /** What a Tile, Row or Preview shows for it. */
  face: Face
  /** The veil keeps moving: EdForge has the file and is checking it. */
  run?: boolean
  status: DocStatus
  lead: string
  title: string
  text: string
  acts: [SendAct, string][]
}

export interface SendingOptions {
  /** How much has gone, 0 to 100. */
  pct?: number
  /** Whose papers it joins, for "It joins … by itself". */
  who?: string
  /** Where the file still is when it fails. */
  at?: 'computer' | 'phone' | 'ipad'
  /** The page already sent, shown through the veil. */
  pages?: PageImage[]
}

/** Sending, waiting for the internet, checking, still checking after a minute, or not sent with the file still here. */
export function sending(step: SendStep, o: SendingOptions, t: TFunction): SendingSay {
  const pct = o.pct ?? 0
  const k = (x: string, v?: Record<string, unknown>) => t(`papers.send.${x}`, v)
  switch (step) {
    case 'sending':
      return { face: { is: 'reading', progress: pct, pages: o.pages }, status: { text: k('sending', { pct }) }, lead: k('sendingLead'), title: k('sending', { pct }), text: k('sendingText'), acts: [['stop', k('stop')]] }
    case 'waiting':
      return { face: { is: 'waiting', pages: o.pages }, status: { text: k('waiting'), tone: 'warning' }, lead: k('waitingLead'), title: k('waiting'), text: k('waitingText'), acts: [['stop', k('dontSend')]] }
    case 'checking':
      return { face: { is: 'reading', progress: 40, pages: o.pages }, run: true, status: { text: k('checking') }, lead: k('checkingLead'), title: k('checking'), text: k('checkingText'), acts: [] }
    case 'slow':
      return { face: { is: 'waiting', pages: o.pages }, status: { text: k('slow') }, lead: k('slowLead'), title: k('slow'), text: k('slowText', { who: o.who ?? '' }), acts: [] }
    case 'failed':
      return { face: { is: 'waiting', pages: o.pages }, status: { text: k('failed'), tone: 'danger' }, lead: k('failedLead'), title: k('failedTitle'), text: k('failedText', { at: k(`at.${o.at ?? 'computer'}`) }), acts: [['again', k('again')], ['stop', k('dontSend')]] }
  }
}

/** The kinds of file EdForge takes, and the most one may weigh. */
export const TAKES = ['pdf', 'jpg', 'jpeg', 'png'] as const
export const MOST_MB = 10

/** A file's size as the kit says it: megabytes to one place, never under 0.1. */
export function megabytes(bytes: number) {
  return Math.max(0.1, Math.round(bytes / 104857.6) / 10)
}

/** Why a file can't be added, before anything is sent, or '' when it can (kit EdDoc.Refused). */
export function refused(file: { name: string; size: number }, t: TFunction): string {
  const x = file.name.split('.').pop()?.toLowerCase() ?? ''
  const mb = megabytes(file.size)
  if (!(TAKES as readonly string[]).includes(x)) return t('papers.send.refusedType')
  if (mb > MOST_MB) return t('papers.send.refusedSize', { mb, most: MOST_MB })
  return ''
}
