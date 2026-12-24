/**
 * Who set a section's values, under its label (SC-16). With one school there
 * is no line at all (SC-1): render nothing. With two or more, either "Set by
 * your organization", with how many schools share it, or "Changed by this
 * school" with what changed and the way back to the organization's values.
 */
import type { ReactNode } from "react";
import { Link, Pencil } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "../../../utils";

export type SettingsScopeProps =
  | {
      by: "organization";
      /** How many schools there are. */
      schools: number;
      className?: string;
    }
  | {
      by: "school";
      /** What this school changed, e.g. "the late time". */
      what?: ReactNode;
      /** Use the organization's values again. */
      onUseOrganization?: () => void;
      className?: string;
    };

export function SettingsScope(props: SettingsScopeProps) {
  const { t } = useTranslation("common");
  const base =
    "-mt-1 mx-1 mb-2.5 flex flex-wrap items-center gap-1.5 text-phone-footnote leading-4.5";
  if (props.by === "organization") {
    const count = props.schools.toLocaleString("en-US");
    return (
      <p
        data-settings-scope="organization"
        className={cn(
          base,
          "text-[rgb(var(--text-secondary))]",
          props.className,
        )}
      >
        <Link
          aria-hidden="true"
          strokeWidth={1.75}
          className="h-4.5 w-4.5 flex-none text-[rgb(var(--text-tertiary))]"
        />
        {t("settingsKit.setByOrganization", {
          schools: count,
          defaultValue:
            "Set by your organization · the same at all {{schools}} schools",
        })}
      </p>
    );
  }
  return (
    <p
      data-settings-scope="school"
      className={cn(base, "text-[rgb(var(--text-primary))]", props.className)}
    >
      <Pencil
        aria-hidden="true"
        strokeWidth={1.75}
        className="h-4.5 w-4.5 flex-none text-[rgb(var(--tint-ink))]"
      />
      {t("settingsKit.changedBySchool", {
        defaultValue: "Changed by this school",
      })}
      {props.what ? <> · {props.what}</> : null}{" "}
      <button
        type="button"
        className="ef-tlink -my-1! mx-0! px-0! py-1!"
        onClick={props.onUseOrganization}
      >
        {t("settingsKit.useOrganization", {
          defaultValue: "Use the organization’s",
        })}
      </button>
    </p>
  );
}
