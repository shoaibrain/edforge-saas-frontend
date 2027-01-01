/**
 * The checks beside a task ("Before it goes out"): each line a lead (an icon or
 * the faces it reaches), a short fact and its sentence. A problem shows at the
 * step it belongs to; here it is one line among the others.
 */
import type { ReactNode } from "react";

export interface TaskCheck {
  id: string;
  lead: ReactNode;
  title: ReactNode;
  detail?: ReactNode;
}

export function TaskChecks({
  title,
  checks,
}: {
  title: ReactNode;
  checks: TaskCheck[];
}) {
  return (
    <section
      data-task-checks=""
      className="rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-5 shadow-raised dark:shadow-none dark:ring-[0.5px] dark:ring-separator"
    >
      <h3 className="m-0 mb-3 text-lg leading-6.5 font-semibold text-[rgb(var(--text-primary))]">
        {title}
      </h3>
      {checks.map((c) => (
        <div
          key={c.id}
          className="flex items-start gap-2.5 border-t border-[rgb(var(--separator))] py-2.5 text-sm leading-5 text-[rgb(var(--text-primary))]"
        >
          <span className="mt-0.5 flex flex-none text-[rgb(var(--text-secondary))]">
            {c.lead}
          </span>
          <span className="min-w-0">
            <b className="font-medium">{c.title}</b>
            {c.detail ? (
              <small className="block text-phone-footnote text-[rgb(var(--text-secondary))]">
                {c.detail}
              </small>
            ) : null}
          </span>
        </div>
      ))}
    </section>
  );
}
