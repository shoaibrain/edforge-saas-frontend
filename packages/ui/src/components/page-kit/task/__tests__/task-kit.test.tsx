/// <reference types="@testing-library/jest-dom/vitest" />
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  resetViewport,
  setDesktop,
  setPhone,
} from "../../../../../../../test-utils/phone";
import { TaskCommit, TaskStep, TaskPreview, TaskChecks, TaskOutcome } from "..";

afterEach(() => resetViewport());

describe("TaskCommit", () => {
  it("names its outcome, keeps the quiet choice plain, and commits once", () => {
    const onCommit = vi.fn();
    render(
      <TaskCommit
        outcome="34 invoices · $164,970 in total"
        wayOut={{ label: "Cancel", onPress: vi.fn() }}
        quiet={{
          label: "Keep as draft",
          shortLabel: "Draft",
          onPress: vi.fn(),
        }}
        commit={{ label: "Issue 34 invoices", onPress: onCommit }}
      />,
    );
    expect(
      screen.getByText("34 invoices · $164,970 in total"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Issue 34 invoices" }));
    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  it("says why the commit is held, and ties the reason to the button", () => {
    render(
      <TaskCommit
        blocked="Issuing needs a connection."
        commit={{
          label: "Issue when back online",
          onPress: vi.fn(),
          enabled: false,
        }}
      />,
    );
    const button = screen.getByRole("button", {
      name: "Issue when back online",
    });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-describedby", "task-commit-blocked");
    expect(screen.getByText("Issuing needs a connection.")).toHaveAttribute(
      "id",
      "task-commit-blocked",
    );
  });

  it("draws no foot on a desktop once the task is finished", () => {
    setDesktop();
    const { container } = render(
      <TaskCommit
        finished
        outcome="ignored"
        wayOut={{ label: "Cancel", onPress: vi.fn() }}
        quiet={{ label: "Done", onPress: vi.fn() }}
        commit={{ label: "See the invoices", onPress: vi.fn() }}
      />,
    );
    expect(container).toBeEmptyDOMElement();
    expect(
      screen.queryByRole("button", { name: "Cancel" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("ignored")).not.toBeInTheDocument();
  });

  it("waits while saving, then says the failure beside the button and offers Try again (FR-4)", () => {
    setDesktop();
    const onPress = vi.fn();
    const { rerender } = render(
      <TaskCommit
        outcome="14 here"
        commit={{ label: "Save attendance", onPress }}
        busy="Saving…"
      />,
    );
    const saving = screen.getByRole("button", { name: "Saving…" });
    expect(saving).toBeDisabled();
    expect(saving).toHaveAttribute("aria-busy", "true");
    rerender(
      <TaskCommit
        outcome="14 here"
        commit={{ label: "Save attendance", onPress }}
        failed="Not saved: the connection dropped."
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Not saved: the connection dropped.",
    );
    expect(screen.queryByText("14 here")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onPress).toHaveBeenCalledOnce();
  });

  it("lays the drawn two-layer edge behind the foot, and a footnote name on a computer when asked", () => {
    setDesktop();
    const { container } = render(
      <TaskCommit footnote="always" outcome="Elena Cooper" commit={{ label: "Assign", onPress: vi.fn() }} />,
    );
    expect(container.querySelector("[data-task-foot]")?.className).toContain(
      "linear-gradient(var(--scroll-edge-bg),var(--scroll-edge-bg))",
    );
    expect(screen.getByText("Elena Cooper")).toHaveClass("text-phone-footnote");
    expect(screen.getByText("Elena Cooper")).not.toHaveClass("tabular-nums");
  });

  it("is the way out alone while there is nothing to commit", () => {
    setPhone();
    render(<TaskCommit wayOut={{ label: "Cancel", onPress: vi.fn() }} />);
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(document.querySelector("[data-task-commit]")).toBeNull();
  });
});

describe("TaskOutcome", () => {
  it("keeps the filled next step on a desktop and leaves it to the foot on a phone", () => {
    const actions = [
      { label: "See the invoices", filled: true, onPress: vi.fn() },
      { label: "Print 2", onPress: vi.fn() },
    ];
    setDesktop();
    const { unmount } = render(
      <TaskOutcome title="34 invoices issued" detail="d" actions={actions} />,
    );
    expect(
      screen.getByRole("button", { name: "See the invoices" }),
    ).toBeInTheDocument();
    unmount();
    setPhone();
    render(
      <TaskOutcome title="34 invoices issued" detail="d" actions={actions} />,
    );
    expect(
      screen.queryByRole("button", { name: "See the invoices" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Print 2" })).toBeInTheDocument();
  });

  it("on a phone, a finished foot keeps Done and the next step, with no way out", () => {
    setPhone();
    render(
      <TaskCommit
        finished
        wayOut={{ label: "Cancel", onPress: vi.fn() }}
        quiet={{ label: "Done", onPress: vi.fn() }}
        commit={{ label: "See the invoices", onPress: vi.fn() }}
      />,
    );
    expect(screen.getByRole("button", { name: "Done" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "See the invoices" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Cancel" }),
    ).not.toBeInTheDocument();
  });
});

describe("TaskStep", () => {
  it("numbers an open step and ticks a done one, with its value at the end", () => {
    const { rerender } = render(
      <TaskStep id="fees" n={3} title="Fees" value="4,500 to 7,350 each">
        x
      </TaskStep>,
    );
    expect(
      screen.getByRole("heading", { level: 3, name: "Fees" }),
    ).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("4,500 to 7,350 each")).toBeInTheDocument();
    rerender(
      <TaskStep id="fees" n={3} done title="Fees">
        x
      </TaskStep>,
    );
    expect(screen.queryByText("3")).not.toBeInTheDocument();
  });

  it("folds an answered step to its answer and the way back in", () => {
    const onChange = vi.fn();
    const onEnter = vi.fn();
    render(
      <TaskStep
        id="who"
        n={1}
        title="Who is joining"
        onEnter={onEnter}
        folded={{ answer: "Joanna Bailey · joins Feb 10", change: "Change", changeLabel: "Change Who is joining", onChange }}
      >
        fields
      </TaskStep>,
    );
    expect(screen.getByText("Joanna Bailey · joins Feb 10")).toBeInTheDocument();
    expect(screen.queryByText("fields")).not.toBeInTheDocument();
    expect(screen.queryByText("1")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Change Who is joining" }));
    expect(onChange).toHaveBeenCalledTimes(1);
    fireEvent.pointerDown(screen.getByRole("heading", { name: "Who is joining" }));
    expect(onEnter).toHaveBeenCalled();
  });
});

describe("TaskPreview", () => {
  it("pages through what each person receives", () => {
    const onNext = vi.fn();
    const onPrevious = vi.fn();
    render(
      <TaskPreview
        label="What Sarah Carter receives"
        pager={{
          label: "1 of 34 · Ethan Carter",
          previousLabel: "Previous family",
          nextLabel: "Next family",
          onNext,
          onPrevious,
        }}
      >
        <p>paper</p>
      </TaskPreview>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Next family" }));
    fireEvent.click(screen.getByRole("button", { name: "Previous family" }));
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onPrevious).toHaveBeenCalledTimes(1);
    expect(screen.getByText("1 of 34 · Ethan Carter")).toBeInTheDocument();
  });
});

describe("TaskChecks", () => {
  it("lists each check under its heading", () => {
    render(
      <TaskChecks
        title="Before it goes out"
        checks={[
          {
            id: "a",
            title: "3 boarders",
            detail: "The residence fee is on their invoices.",
          },
        ]}
      />,
    );
    expect(
      screen.getByRole("heading", { level: 3, name: "Before it goes out" }),
    ).toBeInTheDocument();
    expect(screen.getByText("3 boarders")).toBeInTheDocument();
  });
});
