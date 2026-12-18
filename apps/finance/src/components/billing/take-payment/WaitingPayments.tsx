/**
 * Payments taken offline that are still on this device (F-5b,
 * payments.html `queued`): "Waiting to send · 2", each with who paid, the
 * method and time, "number comes when sent", and the amount. A payment the
 * server refused says why in words, with Send again and Discard.
 */
import { useTranslation } from "@edforge/i18n";
import { Avatar, GroupedList, WaitingNote } from "@edforge/ui";
import { personPicture } from "@edforge/ui/avatar";
import { discardSave, retrySave } from "@edforge/api-client/save-queue";
import { useWaitingSaves } from "@edforge/config/waiting-saves";
import { localDigits } from "@edforge/date-utils";
import { manualMethodLabel, type ManualMethod } from "../../../lib/finance";
import { OFFLINE_PAYMENT_KIND } from "./offline-payments";

interface WaitingPaymentsProps {
  schoolId: string;
  money: (n: number) => string;
  time: (iso: string) => string;
  timeZone?: string;
}

export function WaitingPayments({
  schoolId,
  money,
  time,
  timeZone,
}: WaitingPaymentsProps) {
  const { t, i18n } = useTranslation("payments");
  const c = (key: string, o?: Record<string, unknown>) =>
    t(`takePayment.counter.${key}`, o);
  const saves = useWaitingSaves().filter(
    (s) =>
      s.kind === OFFLINE_PAYMENT_KIND &&
      s.subject?.schoolId === schoolId &&
      s.status !== "sent",
  );
  if (saves.length === 0) return null;
  const heading = c("waiting", { n: localDigits(saves.length, i18n.language) });
  return (
    <GroupedList header={heading} className="mb-4">
      {saves.map((s) => {
        const subject = s.subject ?? {};
        const method = manualMethodLabel(
          t,
          (subject.method ?? "cash") as ManualMethod,
        );
        return (
          <li key={s.id} className="flex flex-col gap-1 px-4 py-2.5">
            <div className="flex min-h-11 items-center gap-3">
              <Avatar
                decorative
                name={s.label || "?"}
                size="md"
                src={
                  subject.studentId
                    ? personPicture("student", subject.studentId)
                    : undefined
                }
              />
              <span className="min-w-0 flex-1">
                <span
                  className="block truncate text-base font-medium leading-5.5 text-[rgb(var(--text-primary))]"
                  data-clarity-mask="true"
                >
                  {s.label}
                </span>
                <span className="block text-phone-footnote text-[rgb(var(--text-secondary))]">
                  {c("waitingRow", {
                    method,
                    time: subject.takenAt ? time(subject.takenAt) : "",
                  })}
                </span>
              </span>
              <span className="flex-none text-sm font-semibold tabular-nums text-[rgb(var(--text-primary))]">
                {money(Number(subject.amount) || 0)}
              </span>
            </div>
            {s.status === "parked" && (
              <WaitingNote
                save={s}
                timeZone={timeZone}
                onRetry={() => void retrySave(s.id)}
                onDiscard={() => discardSave(s.id)}
              />
            )}
          </li>
        );
      })}
    </GroupedList>
  );
}
