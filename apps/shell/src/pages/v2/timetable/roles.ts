import type { V2Role } from "../../../config/nav-v2";

/** The design roles of the Timetable place. A role joins once its captures are mapped and pass. */
export const roles: V2Role[] = [
  "admin",
  "principal",
  "vice-principal",
  "teacher",
];
export const units = {
  "academics-timetable-whole-school": [
    "admin",
    "principal",
    "vice-principal",
    "teacher",
  ],
};
