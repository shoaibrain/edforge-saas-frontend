/**
 * Beside the Join form: the person's own Monday as the school's papers made it
 * (design 2.0.2, join/invited.html, ob.css .ob-made). On a desktop the paper
 * it was read from stands cropped beside the hours; an iPad stacks them and a
 * phone shows only the hours, after the form. A teacher also sees their class
 * as empty seats: the faces show once they're in.
 */
import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { Hours, Preview, Stops, useDayDevice } from "@edforge/ui";
import { DOOR_DAYS, DRIVER_STOPS } from "./days";
import type { Persona } from "./people";

const ROW_IN: Keyframe[] = [
  { opacity: 0, transform: "translateX(-14px)" },
  { opacity: 1, transform: "none" },
];
const INK_IN: Keyframe[] = [
  { opacity: 0, transform: "translateY(4px)" },
  { opacity: 1, transform: "none" },
];

/** The kit's arrival: rows slide in one after another, the paper and seats ink in. */
function useArrival() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    const root = ref.current;
    if (!root || reduce || typeof root.animate !== "function") return;
    const ease =
      getComputedStyle(root).getPropertyValue("--ease-out").trim() ||
      "ease-out";
    const run = (
      els: Element[],
      frames: Keyframe[],
      ms: number,
      delay: (i: number) => number,
    ) =>
      els.map((el, i) =>
        el.animate(frames, {
          duration: ms,
          easing: ease,
          fill: "both",
          delay: delay(i),
        }),
      );
    const all = [
      ...run(
        [...root.querySelectorAll("[data-made-paper] .ed-leaf")],
        INK_IN,
        320,
        () => 0,
      ),
      ...run(
        [...root.querySelectorAll(".ed-hours li, .ed-stops li")],
        ROW_IN,
        320,
        (i) => 240 + (i + 1) * 110,
      ),
      ...run(
        [...root.querySelectorAll("[data-made-pair]")],
        INK_IN,
        240,
        (i) => 1000 + i * 18,
      ),
    ];
    return () => all.forEach((a) => a.cancel());
  }, [reduce]);
  return ref;
}

const CROP_WIDTH: Record<string, number> = {
  timetable: 640,
  staff: 600,
  tuition: 440,
  year: 640,
};

/** Grade 8 B's 17 seats in pairs, behind a line for the front of the room. */
function HollowSeats() {
  const pairs = [];
  for (let i = 0; i < 18; i += 2) {
    pairs.push(
      <span key={i} data-made-pair="" className="flex gap-0.5">
        <i>{i + 1}</i>
        {i + 1 < 17 ? <i>{i + 2}</i> : null}
      </span>,
    );
  }
  return (
    <div className="mt-7 md:touch:hidden">
      <b className="block text-[0.9375rem] leading-5.25 font-semibold">
        Grade 8 B, 17 students
      </b>
      <span className="block text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
        Their faces show once you’re in.
      </span>
      <div
        aria-hidden="true"
        className="mt-3.5 grid grid-cols-[repeat(3,auto)] justify-start gap-x-5 gap-y-2.5 [&_i]:block [&_i]:h-6 [&_i]:w-8.5 [&_i]:rounded-[5px] [&_i]:bg-[rgb(var(--background-secondary))] [&_i]:text-center [&_i]:text-[0.625rem] [&_i]:leading-6 [&_i]:not-italic [&_i]:text-[rgb(var(--text-tertiary))] [&_i]:tabular-nums [&_i]:ring-[0.5px] [&_i]:ring-[rgb(var(--border-primary))] [&_i]:ring-inset"
      >
        <span className="col-span-full mb-1 h-0.75 rounded-xs bg-[rgb(var(--separator))]" />
        {pairs}
      </div>
    </div>
  );
}

export function Made({ persona }: { persona: Persona }) {
  const ref = useArrival();
  const device = useDayDevice();
  const phone = device === "phone";
  const hoursPhone = "phone:[&_.ed-hours_li]:py-2!";

  if (persona === "driver") {
    return (
      <div
        ref={ref}
        className={`grid w-full max-w-160 grid-cols-[minmax(0,26.25rem)] items-start md:touch:max-w-85 ${hoursPhone}`}
      >
        <div>
          <section className="ed-hours">
            <h2>{DRIVER_STOPS.title}</h2>
            <p>{DRIVER_STOPS.sub}</p>
          </section>
          <Stops stops={DRIVER_STOPS.stops} />
        </div>
      </div>
    );
  }

  const day = DOOR_DAYS[persona];
  if (!day) return null;
  return (
    <div
      ref={ref}
      className={`grid w-full max-w-160 grid-cols-[17.5rem_minmax(0,18.75rem)] items-start gap-9 md:touch:max-w-85 md:touch:grid-cols-1 md:touch:gap-6 phone:block ${hoursPhone}`}
    >
      {phone ? null : (
        <figure
          data-made-paper=""
          className="m-0 grid justify-items-start gap-2.5"
        >
          <span className="block h-85 w-70 overflow-hidden rounded-[10px] ring-[0.5px] ring-[rgb(var(--separator))] md:touch:h-45 md:touch:w-85 dark:[&_.ed-leaf]:brightness-[.78] dark:[&_.ed-leaf]:saturate-[.8]">
            <Preview
              kind={day.src}
              face={{ is: "ready", pages: [] }}
              size={{ w: CROP_WIDTH[day.src] ?? 600 }}
            />
          </span>
          <figcaption className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
            {day.from}
          </figcaption>
        </figure>
      )}
      <div>
        <Hours
          id="mhrs"
          title={day.title}
          sub={day.sub}
          rows={phone ? day.rows.slice(0, 3) : day.rows}
        />
        {persona === "teacher" ? <HollowSeats /> : null}
      </div>
    </div>
  );
}
