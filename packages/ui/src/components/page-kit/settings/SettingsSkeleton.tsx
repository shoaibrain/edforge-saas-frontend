/**
 * A settings page while it loads (M-14): each section's label as a bar over
 * three rows, in the sections' final shape, after the 400ms quiet.
 */
import { useTranslation } from "react-i18next";
import { Skeleton, SkeletonRows } from "../../Skeleton";

export function SettingsSkeleton({ sections = 3 }: { sections?: number }) {
  const { t } = useTranslation("common");
  return (
    <>
      <p className="sr-only" role="status">
        {t("loading", { defaultValue: "Loading…" })}
      </p>
      {Array.from({ length: sections }, (_, i) => (
        <section key={i} className="mb-6">
          <div className="mx-1 mb-2">
            <Skeleton className="h-4.5 w-40" />
          </div>
          <SkeletonRows
            rows={3}
            kind="today"
            lead="tile"
            className="rounded-[var(--radius-lg)]"
          />
        </section>
      ))}
    </>
  );
}
