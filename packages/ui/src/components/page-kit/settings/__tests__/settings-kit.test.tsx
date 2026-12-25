/// <reference types="@testing-library/jest-dom/vitest" />
import { beforeAll, describe, expect, it, vi } from "vitest";
import { initI18n } from "@edforge/i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import { Timer } from "lucide-react";
import {
  SettingValue,
  SettingsRule,
  SettingsRules,
  SettingsScope,
  SettingsSection,
  SettingsSkeleton,
} from "..";

beforeAll(async () => {
  await initI18n().changeLanguage("en");
});

describe("SettingValue", () => {
  it("is a button inside the sentence, outlined and described when changed", () => {
    const onPress = vi.fn();
    render(
      <>
        <span id="why">A student is late after 9:45 AM</span>
        <SettingsRules>
          <SettingsRule icon={Timer}>
            A student who arrives after{" "}
            <SettingValue changed describedBy="why" onPress={onPress}>
              9:45 AM
            </SettingValue>{" "}
            is late
          </SettingsRule>
        </SettingsRules>
      </>,
    );
    const value = screen.getByRole("button", { name: "9:45 AM" });
    expect(value).toHaveAttribute("aria-describedby", "why");
    expect(value).toHaveAttribute("data-changed");
    fireEvent.click(value);
    expect(onPress).toHaveBeenCalledOnce();
    expect(screen.getByRole("listitem")).toHaveTextContent(
      "A student who arrives after 9:45 AM is late",
    );
  });

  it("is bold words with no control for a read-only reader", () => {
    render(<SettingValue readOnly>9:40 AM</SettingValue>);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("9:40 AM").tagName).toBe("B");
  });
});

describe("SettingsSection", () => {
  it("labels its region with the group's heading and draws the footnote", () => {
    render(
      <SettingsSection title="The bell" foot="Today’s bell uses these times.">
        <SettingsRules>
          <SettingsRule icon={Timer}>School runs</SettingsRule>
        </SettingsRules>
      </SettingsSection>,
    );
    expect(screen.getByRole("region", { name: "The bell" })).toBeVisible();
    expect(screen.getByText("Today’s bell uses these times.")).toBeVisible();
  });
});

describe("SettingsScope", () => {
  it("says the organization set it and how many schools share it", () => {
    render(<SettingsScope by="organization" schools={300} />);
    expect(
      screen.getByText(
        "Set by your organization · the same at all 300 schools",
      ),
    ).toBeVisible();
  });

  it("says this school changed it, what, and offers the organization's", () => {
    const onUse = vi.fn();
    render(
      <SettingsScope
        by="school"
        what="the late time"
        onUseOrganization={onUse}
      />,
    );
    expect(screen.getByText(/Changed by this school/)).toHaveTextContent(
      "Changed by this school · the late time",
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Use the organization’s" }),
    );
    expect(onUse).toHaveBeenCalledOnce();
  });
});

describe("SettingsSkeleton", () => {
  it("says it is loading once and draws a section per group", () => {
    const { container } = render(<SettingsSkeleton sections={3} />);
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(container.querySelectorAll("section")).toHaveLength(3);
  });
});
