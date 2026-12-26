/// <reference types="@testing-library/jest-dom/vitest" />
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  Door,
  DoorActions,
  DoorCrest,
  DoorField,
  DoorLede,
  DoorLink,
  DoorTitle,
} from "..";

describe("Public door", () => {
  it("is one column with the mark, the crest above the title and the foot", () => {
    const { container } = render(
      <Door
        crest={<DoorCrest crest={<span>AR</span>} name="Alder Ridge School" />}
        foot="You can close this page."
      >
        <DoorTitle>This link is closed</DoorTitle>
        <DoorLede>Nothing was opened.</DoorLede>
      </Door>,
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "This link is closed",
    );
    expect(screen.getByText("EdForge")).toBeInTheDocument();
    expect(screen.getByText("Alder Ridge School")).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toHaveTextContent(
      "You can close this page.",
    );
    expect(container.querySelector("[data-door-side]")).toBeNull();
    expect(container.querySelector("[data-door]")).toHaveClass("grid-cols-1");
  });

  it("puts the one real thing beside the column", () => {
    const { container } = render(
      <Door side={<figure>The letter</figure>} sideOn="letter">
        <DoorTitle>Type the code</DoorTitle>
      </Door>,
    );
    expect(container.querySelector("[data-door]")).toHaveClass("grid-cols-2");
    expect(container.querySelector("[data-door-side]")).toHaveTextContent(
      "The letter",
    );
  });

  it("labels a field, ties its hint to it and reports what is typed", () => {
    const onChange = vi.fn();
    render(
      <DoorField
        label="Choose a password"
        type="password"
        hint="12 characters or more"
        value=""
        onChange={onChange}
      />,
    );
    const input = screen.getByLabelText("Choose a password");
    expect(input).toHaveAttribute("type", "password");
    expect(input).toHaveAccessibleDescription("12 characters or more");
    fireEvent.change(input, { target: { value: "alder" } });
    expect(onChange).toHaveBeenCalledWith("alder");
  });

  it("presses the foot link and the way on", () => {
    const onClose = vi.fn();
    render(
      <>
        <DoorActions>
          <button type="button" className="ef-btn filled">
            Join
          </button>
        </DoorActions>
        <DoorLink onPress={onClose}>Close this link</DoorLink>
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Close this link" }));
    expect(onClose).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Join" })).toBeVisible();
  });
});
