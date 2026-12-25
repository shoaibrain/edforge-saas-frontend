/** A week in full, days down and periods across: a class's, or the teacher's own. */
import { Fragment, useEffect, useMemo } from "react";
import { ErrorState, Skeleton } from "@edforge/ui";
import { useTimetableRange } from "../../../../hooks/useTimetableRange";
import { plural } from "../../today/model/words";
import { className, type DayPlan } from "./model";
import { PeriodHead } from "./Wall";
import { shortDay, type SchoolDay } from "./days";

export function Week({
  schoolId,
  days,
  shape,
  cls,
}: {
  schoolId: string;
  days: readonly SchoolDay[];
  /** The day on screen, for the periods and lunch the columns follow. */
  shape: DayPlan;
  /** A class's week; without it, the signed-in teacher's. */
  cls?: string;
}) {
  const range = useTimetableRange(schoolId, {
    from: days[0].date,
    to: days[days.length - 1].date,
    scope: cls ? "school" : "me",
  });
  const { hasNextPage, isFetchingNextPage, isError, fetchNextPage } = range;
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && !isError) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, isError, fetchNextPage]);
  const byDay = useMemo(() => {
    const items = range.data?.pages.flatMap((p) => p.items) ?? [];
    return days.map((d) =>
      items.filter(
        (p) => p.date === d.date && (!cls || className(p.sectionName) === cls),
      ),
    );
  }, [range.data, days, cls]);

  if (isError && !range.data)
    return (
      <ErrorState
        title="The timetable couldn’t load"
        onRetry={() => void range.refetch()}
      />
    );
  if (range.isPending || hasNextPage)
    return <Skeleton className="h-96 rounded-2xl" />;

  const lessons = byDay.flat();
  const classes = [
    ...new Set(lessons.map((p) => className(p.sectionName))),
  ].join(", ");
  const rooms = [...new Set(lessons.map((p) => p.room).filter(Boolean))];
  const summary = cls
    ? [cls, rooms.length === 1 ? rooms[0] : ""].filter(Boolean).join(", ") +
      ` · ${plural(lessons.length, "lesson")} a week${lessons.every((p) => p.staff.length) ? ", all with a teacher" : ""}.`
    : `${plural(lessons.length, "lesson")} this week${classes ? ` across ${classes}` : ""}.`;
  return (
    <>
      <p className="mx-1 mb-4 mt-0 text-footnote text-text-secondary">
        {summary}
      </p>
      <section
        aria-label={cls ? `${cls}’s week` : "Your week"}
        className="rounded-2xl bg-background-secondary pb-2 pt-1"
      >
        <PeriodHead plan={shape} />
        {days.map((day, d) => {
          const columns = shape.periods.map((p, i) => ({
            period: p,
            lesson: byDay[d].find((x) => x.classPeriodId === p.id),
            lunch: shape.lunch?.after === i,
          }));
          return (
            <div
              key={day.date}
              style={{
                gridTemplateColumns: `56px ${columns.map((c) => (c.lunch ? "minmax(0,1fr) 48px" : "minmax(0,1fr)")).join(" ")}`,
              }}
              className="grid min-h-13 items-center gap-x-1 border-t-[0.5px] border-separator px-3 first-of-type:border-t-0"
            >
              <span className="text-footnote font-semibold">
                {shortDay(day.date)}
              </span>
              {columns.map(({ period, lesson, lunch }) => (
                <Fragment key={period.id}>
                  {lesson ? (
                    <span className="min-w-0 px-2 py-1.5 text-xs leading-4.5">
                      {cls
                        ? (lesson.courseName ?? cls)
                        : `${lesson.courseName ?? ""} · ${className(lesson.sectionName)}`}
                      <small className="block text-xs leading-4 text-text-tertiary">
                        {cls
                          ? lesson.staff
                              .map((s) => s.name)
                              .filter(Boolean)
                              .join(", ")
                          : lesson.room}
                      </small>
                    </span>
                  ) : (
                    <span className="px-2 text-xs text-text-tertiary">
                      Free
                    </span>
                  )}
                  {lunch && <span aria-hidden="true" />}
                </Fragment>
              ))}
            </div>
          );
        })}
      </section>
    </>
  );
}
