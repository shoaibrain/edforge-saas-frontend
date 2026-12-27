/**
 * Every change to one score, newest first (rulebook 5.8 history): the figure
 * (a changed one shows the old one struck through), what happened and who,
 * and when and from where. Nothing here is ever deleted.
 */
import type { ReactNode } from "react";

export interface ScoreHistoryEntry {
  key: string;
  value: ReactNode;
  what: string;
  when: string;
}

export function ScoreHistory({ entries }: { entries: readonly ScoreHistoryEntry[] }) {
  return (
    <ul className="m-0 list-none p-0">
      {entries.map((e) => (
        <li
          key={e.key}
          className="grid grid-cols-[3.5rem_1fr] gap-3 border-t-[0.5px] border-[rgb(var(--separator))] py-3 first:border-t-0"
        >
          <span className="text-phone-body leading-5.5 font-semibold tabular-nums [&_s]:font-normal [&_s]:text-[rgb(var(--text-tertiary))]">
            {e.value}
          </span>
          <span className="flex flex-col gap-1">
            <span className="text-phone-footnote leading-4.5">{e.what}</span>
            <span className="text-xs leading-4 text-[rgb(var(--text-tertiary))]">
              {e.when}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
