/**
 * A paper drawn as the paper it is: its own proportions, a few ruled marks,
 * the file's picture for a photo. A paper that replaced an earlier copy shows
 * that copy's edge behind it. While a new file is checked a line sweeps down
 * it; a refused one is drawn plain with a struck shield.
 */
import { Lock, ShieldX } from 'lucide-react'
import { cn } from '@edforge/ui'
import type { Paper } from '@edforge/api-client/school-life'
import { isChecking, isRefused, paperRatio } from './papers-model'

const LINES = [14, 22, 30, 38, 46, 54, 62, 70]

export function PaperThumb({ paper, height, held, label }: { paper: Paper; height: number; held?: string; label?: string }) {
  const w = Math.round(height * paperRatio(paper.documentType))
  const photo = paper.documentType === 'photo' && paper.status === 'ready' && !!paper.downloadUrl
  const stacked = !!paper.replacesDocumentId
  return (
    <span className="relative inline-block flex-none" style={{ width: w + (stacked ? 8 : 0), height }} aria-hidden="true" data-clarity-mask="true">
      {stacked && <span className="absolute right-0 top-1 rounded-sm border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-tertiary))]" style={{ width: w, height: height - 4 }} />}
      <span
        className={cn(
          'absolute left-0 top-0 block overflow-hidden rounded-sm border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] shadow-sm',
          isRefused(paper) && 'border-dashed',
        )}
        style={{ width: w, height }}
      >
        {photo ? (
          <img src={paper.downloadUrl} alt="" className="h-full w-full object-cover" />
        ) : isRefused(paper) ? (
          <span className="grid h-full w-full place-items-center text-[rgb(var(--state-danger-fg))]"><ShieldX className="h-6 w-6" /></span>
        ) : (
          <>
            <span className="absolute left-[14%] top-[6%] h-[3%] w-[50%] rounded-full bg-[rgb(var(--text-primary)/0.55)]" />
            {LINES.map((top, i) => (
              <span key={top} className="absolute left-[12%] h-[1.6%] rounded-full bg-[rgb(var(--border-primary))]" style={{ top: `${top}%`, width: `${[70, 52, 64, 40, 60, 48, 66, 36][i]}%` }} />
            ))}
          </>
        )}
        {isChecking(paper) && <span className="absolute inset-x-0 top-1/2 h-0.5 animate-pulse bg-[rgb(var(--tint-ink))]" />}
      </span>
      {held && (
        <span className="absolute -bottom-1 left-1 inline-flex items-center gap-1 rounded-full bg-[rgb(var(--background-secondary))] px-1.5 py-0.5 text-xs font-semibold text-[rgb(var(--text-primary))] shadow-sm">
          <Lock className="h-3 w-3" />
          {held}
        </span>
      )}
      {label && <span className="sr-only">{label}</span>}
    </span>
  )
}
