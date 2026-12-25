/**
 * The design's Timetable place (/academics/timetable). The server scopes what
 * each role reads; a leader can also act on what is wrong.
 */
import { NoAccess } from "@edforge/ui";
import { useFramePage } from "@edforge/config/dock-place";
import { useAppStore } from "../../../stores/app.store";
import { useAuthStore } from "../../../stores/auth.store";
import { v2Role } from "../../../config/nav-v2";
import { roles } from "./roles";
import { WholeSchool } from "./school/WholeSchool";

export default function TimetableV2() {
  const user = useAuthStore((s) => s.user);
  const schoolId = useAppStore((s) => s.activeSchoolId);
  const role = v2Role(user, schoolId);
  useFramePage();
  if (!schoolId || !role) return null;
  if (!roles.includes(role))
    return (
      <NoAccess
        title="The timetable is for staff"
        who="Families see their child’s day on Today."
      />
    );
  return (
    <WholeSchool
      schoolId={schoolId}
      teacher={role === "teacher"}
      leader={role !== "teacher"}
    />
  );
}
