/**
 * What the Join door shows beside the form for each staff role (design 2.0.2,
 * modules/onboarding/join/invited.html): which of the school’s papers it
 * came from, and the person’s own Monday from it. No child’s name or
 * face shows before the password is set.
 */
import type { HourRow, Stop } from "@edforge/ui";
import type { Persona } from "./people";

export interface DoorDay {
  /** The school paper it was read from (a papers kind), and the line under it. */
  src: string;
  from: string;
  title: string;
  sub: string;
  rows: HourRow[];
}

const row = (
  time: string,
  what: string,
  where = "",
  idle = false,
): HourRow => ({
  time,
  what,
  where: where || undefined,
  idle: idle || undefined,
});

export const DOOR_DAYS: Partial<Record<Persona, DoorDay>> = {
  teacher: {
    src: "timetable",
    from: "From Grade 8 B’s timetable",
    title: "Your Monday",
    sub: "August 24",
    rows: [
      row("9:30 AM", "Grade 8 B", "Attendance, then Math · Room 203"),
      row("10:15 AM", "Free", "", true),
      row("11:00 AM", "Grade 10 A", "Science · Science lab"),
      row("11:45 AM", "Lunch", "", true),
      row("1:00 PM", "Grade 9 B", "Math · Room 206"),
      row("2:30 PM", "Grade 11 A", "Math · Room 302"),
    ],
  },
  principal: {
    src: "staff",
    from: "From the staff list",
    title: "Your Monday",
    sub: "August 24",
    rows: [
      row("8:30 AM", "Staff meeting", "Library"),
      row(
        "9:30 AM",
        "First attendance",
        "26 classes. You see each one come in",
      ),
      row("10:15 AM", "Anyone not in", "Parents hear from the school"),
      row("4:00 PM", "School ends", "", true),
    ],
  },
  "vice-principal": {
    src: "year",
    from: "From the school calendar",
    title: "Your Monday",
    sub: "August 24",
    rows: [
      row("8:30 AM", "Staff meeting", "Library"),
      row("9:30 AM", "First attendance", "26 classes"),
      row("1:00 PM", "Free to visit classes", "", true),
    ],
  },
  accountant: {
    src: "tuition",
    from: "From the tuition sheet",
    title: "Your Monday",
    sub: "August 24",
    rows: [
      row("8:30 AM", "Staff meeting", "Library"),
      row(
        "9:00 AM",
        "The office opens",
        "Payments by check, card, Apple Pay or cash",
      ),
      row("4:00 PM", "Close the day", "Count the cash, once"),
    ],
  },
  staff: {
    src: "staff",
    from: "From the staff list",
    title: "Your Monday",
    sub: "August 24",
    rows: [
      row("8:30 AM", "Front office", "Until 11:45 AM"),
      row("9:40 AM", "Late arrivals sign in with you", "Each one takes a tap"),
      row("11:45 AM", "Lunch", "", true),
      row("12:15 PM", "Front office", "Until 4:30 PM"),
    ],
  },
  nurse: {
    src: "staff",
    from: "From the staff list",
    title: "Your Monday",
    sub: "August 24",
    rows: [
      row("8:45 AM", "Medicines come in", "From five families"),
      row("11:35 AM", "A check before lunch", "One student"),
      row("11:45 AM", "Lunch", "Two food allergies in the first sitting"),
    ],
  },
  counselor: {
    src: "staff",
    from: "From the staff list",
    title: "Your Monday",
    sub: "August 24",
    rows: [
      row("8:30 AM", "Staff meeting", "Library"),
      row("10:15 AM", "A first meeting", "A student new to Grade 8"),
      row("11:45 AM", "Open door", "Lunch, every day"),
      row("2:30 PM", "Free", "", true),
    ],
  },
  librarian: {
    src: "timetable",
    from: "From the school timetable",
    title: "Your Monday",
    sub: "August 24",
    rows: [
      row("8:30 AM", "Staff meeting", "In the library"),
      row("11:00 AM", "Grade 3 A", "16 children, with Monica Jenkins"),
      row("1:45 PM", "Grade 5 A", "17 children, with Laura Patterson"),
    ],
  },
  warden: {
    src: "staff",
    from: "From the staff list",
    title: "Your Sunday",
    sub: "August 23",
    rows: [
      row("1:00 PM", "Families arrive", "Tap each girl as she comes in"),
      row("5:30 PM", "Dinner", "", true),
      row("9:00 PM", "First evening attendance", "36 girls, 10 rooms"),
    ],
  },
  helper: {
    src: "staff",
    from: "From the staff list",
    title: "Your Monday",
    sub: "August 24",
    rows: [
      row("8:10 AM", "Leave the yard", "With Robert Turner"),
      row("8:20 AM", "First stop", "Mill Creek bus stop · 9 children"),
      row("9:14 AM", "School", "Everyone off, then check every seat"),
      row(
        "4:08 PM",
        "Leave school",
        "Children go only to the person on their card",
      ),
    ],
  },
  caretaker: {
    src: "staff",
    from: "From the staff list",
    title: "Your Monday",
    sub: "August 24",
    rows: [
      row("7:15 AM", "Before-school care", "Rainbow room"),
      row("4:00 PM", "After-school care", "6 children, Rainbow room"),
      row("4:15 PM", "Snack", "One egg allergy"),
      row("6:00 PM", "Last pickup"),
    ],
  },
};

/** The driver's door shows the route's stops in place of a paper. */
export const DRIVER_STOPS: { title: string; sub: string; stops: Stop[] } = {
  title: "Your Monday",
  sub: "August 24, Mill Creek route",
  stops: [
    { time: "8:20 AM", name: "Mill Creek bus stop", note: "9 get on" },
    { time: "8:31 AM", name: "Maple Avenue", note: "8 get on" },
    { time: "8:44 AM", name: "Mill Creek plaza", note: "7 get on" },
    { time: "8:53 AM", name: "Cedar Street", note: "6 get on" },
    { time: "9:02 AM", name: "Dogwood Drive", note: "8 get on" },
    { time: "9:14 AM", name: "School, Linden Street gate", note: "38 get off" },
  ],
};

/** The phone's one line before the welcome: the first thing on their Monday. */
export function peekOf(
  persona: Persona,
): { time: string; line: string } | null {
  const day = DOOR_DAYS[persona];
  const first = day?.rows.find((r) => !r.idle);
  if (persona === "driver")
    return {
      time: "7:50 AM",
      line: "Check the bus · Tires, lights, first aid kit",
    };
  if (!first) return null;
  return {
    time: first.time,
    line: [first.what, first.where].filter(Boolean).join(" · "),
  };
}
