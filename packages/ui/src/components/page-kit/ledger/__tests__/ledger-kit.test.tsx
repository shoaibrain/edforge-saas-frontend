import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  ChoiceMenu,
  LedgerGrid,
  LedgerPartCell,
  LedgerRow,
  LedgerShape,
  LedgerStudent,
  PaperStages,
  ScoreInput,
} from "..";

describe("ledger kit", () => {
  it("heads each part with what it is out of and who enters it", () => {
    render(
      <LedgerGrid
        studentLabel="Student"
        parts={[
          { id: "theory", label: "Theory", outOf: 75 },
          { id: "practical", label: "Practical", outOf: 25, by: "Ryan" },
        ]}
        total={{ label: "Total", outOf: 100 }}
        moreLabel="More"
      >
        <LedgerRow rowId="0" current>
          <LedgerStudent name="Dylan Brooks" line="Exam no. 1001" />
          <LedgerPartCell>
            <ScoreInput aria-label="Theory for Dylan Brooks" defaultValue="45" />
          </LedgerPartCell>
        </LedgerRow>
      </LedgerGrid>,
    );
    expect(screen.getByRole("columnheader", { name: /Practical\s*\/25\s*Ryan/ })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "More" })).toBeTruthy();
    expect(document.querySelector("tr[data-current]")).toBeTruthy();
  });

  it("marks a score that can't be right as invalid", () => {
    render(<ScoreInput aria-label="Theory" tone="bad" defaultValue="80" />);
    expect(screen.getByRole("textbox", { name: "Theory" }).getAttribute("aria-invalid")).toBe("true");
  });

  it("shows the paper's stage as the current step", () => {
    render(<PaperStages label="Stage" current={1} steps={["Scoring", "Sent for checking", "Checked"]} />);
    expect(screen.getByText("Sent for checking").getAttribute("aria-current")).toBe("step");
    expect(screen.getByText("Scoring").getAttribute("data-state")).toBe("done");
  });

  it("drops each score into its bin and names the shape", () => {
    render(
      <LedgerShape
        dots={[
          { key: "a", value: 7, low: true, title: "Elena 7" },
          { key: "b", value: 70, title: "Zoe 70" },
        ]}
        outOf={75}
        pass={45}
        passLabel="Passing 45"
        last={60}
        lastLabel="Last term"
        label="2 scores"
        caption="Middle score 70"
      />,
    );
    expect(screen.getByRole("img", { name: "2 scores" }).querySelectorAll("i")).toHaveLength(2);
  });

  it("chooses with the checked radio and closes on Escape", () => {
    const onChoose = vi.fn();
    const onClose = vi.fn();
    const anchor = document.createElement("button");
    document.body.appendChild(anchor);
    render(
      <ChoiceMenu
        anchor={anchor}
        label="Victor Collins"
        checked=""
        onChoose={onChoose}
        onClose={onClose}
        items={[
          { id: "", label: "Has a score", line: "Type the score" },
          { id: "leave", label: "On leave" },
          { id: "history", label: "History", divider: true, action: true },
        ]}
      />,
    );
    expect(screen.getAllByRole("menuitemradio")).toHaveLength(2);
    expect(screen.getByRole("menuitemradio", { name: /Has a score/ }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("menuitem", { name: "History" })).toBeTruthy();
    fireEvent.click(screen.getByRole("menuitemradio", { name: "On leave" }));
    expect(onChoose).toHaveBeenCalledWith("leave");
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });
});
