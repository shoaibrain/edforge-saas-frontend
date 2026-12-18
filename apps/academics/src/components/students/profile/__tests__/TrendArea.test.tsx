/// <reference types="@testing-library/jest-dom" />
/**
 * The student attendance trend, drawn without a chart library: the curve
 * keeps to the data (no overshoot past a flat run), the axis always names the
 * first and last day, and a tap shows that day's figures.
 */
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { TrendArea, labelIndexes, monotonePath } from "../TrendArea";

const point = (i: number, rate: number) => ({
  date: `2026-11-${String(10 + i).padStart(2, "0")}`,
  displayDate: `Nov ${10 + i}`,
  rate,
});

describe("monotonePath", () => {
  it("passes through every point and stays flat on a flat run", () => {
    const d = monotonePath([0, 10, 20, 30], [50, 50, 50, 20]);
    expect(d.startsWith("M0,50")).toBe(true);
    expect(d).toContain("10,50");
    expect(d).toContain("20,50");
    // Between equal points every control point stays at 50: no bump above the data.
    const [, first, second] = d.split("C");
    for (const segment of [first, second]) {
      const [, y1, , y2, , y3] = segment.split(",").map(Number);
      expect([y1, y2, y3]).toEqual([50, 50, 50]);
    }
  });
});

describe("labelIndexes", () => {
  it("keeps the first and last day and spaces the rest to fit", () => {
    expect(labelIndexes(2, 300)).toEqual([0, 1]);
    const many = labelIndexes(30, 280);
    expect(many[0]).toBe(0);
    expect(many[many.length - 1]).toBe(29);
    expect(many.length).toBe(5);
  });
});

describe("TrendArea", () => {
  it("names the days on the axis and shows a day on tap", () => {
    const data = [point(0, 100), point(1, 50), point(2, 66.7)];
    const { container } = render(
      <TrendArea
        data={data}
        gradientId="g"
        tooltip={(p) => <span>{`${p.displayDate}: ${p.rate}%`}</span>}
      />,
    );
    expect(
      [...screen.getByTestId("trend-axis").querySelectorAll("text")].map(
        (t) => t.textContent,
      ),
    ).toEqual(["Nov 10", "Nov 11", "Nov 12"]);
    const svg = container.querySelector("svg")!;
    fireEvent.pointerDown(svg, { clientX: 10_000 });
    expect(screen.getByText("Nov 12: 66.7%")).toBeInTheDocument();
    fireEvent.pointerLeave(svg);
    expect(screen.queryByText("Nov 12: 66.7%")).not.toBeInTheDocument();
  });
});
