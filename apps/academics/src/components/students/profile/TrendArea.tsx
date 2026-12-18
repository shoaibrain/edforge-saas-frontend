/**
 * The student Overview's attendance trend, drawn in plain SVG.
 *
 * It replaced a charting library that cost about 60 KB gzipped for this one
 * chart, a lot on the slow, metered mobile links many schools use. It draws
 * what the library drew: a smooth (monotone) area of the running rate on a
 * 0–100 % scale, ticks at 0, 50, 90 and 100, the dashed 90 % line, the first
 * and last day under the axis with as many between as fit, and the day's
 * figures under the pointer or a tap.
 */
import {
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";

export interface TrendPoint {
  date: string;
  displayDate: string;
  rate: number;
}

const HEIGHT = 160;
const TOP = 8;
const BOTTOM = 20;
const LEFT = 36;
const RIGHT = 28;
const Y_TICKS = [0, 50, 90, 100] as const;
const THRESHOLD = 90;
const LABEL_GAP = 56;
const STROKE = "#005f73";
const THRESHOLD_COLOR = "#f59e0b";
const TICK = {
  fontSize: 10,
  fill: "var(--color-text-tertiary, #9ca3af)",
} as const;

/** Monotone cubic through the points (Fritsch–Carlson), as d3's curveMonotoneX draws it. */
export function monotonePath(
  xs: readonly number[],
  ys: readonly number[],
): string {
  const n = xs.length;
  if (n === 0) return "";
  if (n === 1) return `M${xs[0]},${ys[0]}`;
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++)
    slope.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i] || 1));
  const tangent: number[] = [slope[0]];
  for (let i = 1; i < n - 1; i++) {
    const a = slope[i - 1];
    const b = slope[i];
    tangent.push(
      a * b <= 0 ? 0 : (3 * (a + b)) / ((2 * b + a) / a + (b + 2 * a) / b),
    );
  }
  tangent.push(slope[n - 2]);
  let d = `M${xs[0]},${ys[0]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = (xs[i + 1] - xs[i]) / 3;
    d += `C${xs[i] + h},${ys[i] + h * tangent[i]},${xs[i + 1] - h},${ys[i + 1] - h * tangent[i + 1]},${xs[i + 1]},${ys[i + 1]}`;
  }
  return d;
}

/** Which day labels fit under the axis: always the first and the last. */
export function labelIndexes(count: number, width: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [0];
  const fit = Math.max(2, Math.floor(width / LABEL_GAP));
  if (count <= fit) return Array.from({ length: count }, (_, i) => i);
  const step = (count - 1) / (fit - 1);
  return [
    ...new Set(Array.from({ length: fit }, (_, i) => Math.round(i * step))),
  ];
}

export function TrendArea<T extends TrendPoint>({
  data,
  gradientId,
  tooltip,
}: {
  data: readonly T[];
  gradientId: string;
  tooltip: (point: T) => ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  const [active, setActive] = useState<number | null>(null);

  // Measured before paint; 320 until then (and where layout is not measured, as in tests).
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    if (el.clientWidth) setWidth(el.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width) setWidth(entry.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const plotW = Math.max(width - LEFT - RIGHT, 1);
  const plotH = HEIGHT - TOP - BOTTOM;
  const x = (i: number) =>
    LEFT + (data.length > 1 ? (i * plotW) / (data.length - 1) : plotW / 2);
  const y = (rate: number) =>
    TOP + plotH - (Math.max(0, Math.min(100, rate)) / 100) * plotH;
  const xs = data.map((_, i) => x(i));
  const ys = data.map((p) => y(p.rate));
  const line = monotonePath(xs, ys);
  const area = data.length
    ? `${line}L${xs[xs.length - 1]},${TOP + plotH}L${xs[0]},${TOP + plotH}Z`
    : "";

  const pick = (event: PointerEvent<SVGSVGElement>) => {
    if (!data.length) return;
    const left = event.currentTarget.getBoundingClientRect().left;
    const at = event.clientX - left;
    let best = 0;
    for (let i = 1; i < xs.length; i++)
      if (Math.abs(xs[i] - at) < Math.abs(xs[best] - at)) best = i;
    setActive(best);
  };

  const point = active != null ? data[active] : undefined;

  return (
    <div ref={box} className="relative h-40 w-full">
      <svg
        width={width}
        height={HEIGHT}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={() => setActive(null)}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={STROKE} stopOpacity={0.3} />
            <stop offset="95%" stopColor={STROKE} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        {Y_TICKS.map((tick) => (
          <text
            key={tick}
            x={LEFT - 6}
            y={y(tick)}
            textAnchor="end"
            dominantBaseline="middle"
            {...TICK}
          >
            {`${tick}%`}
          </text>
        ))}
        <line
          x1={LEFT}
          x2={LEFT + plotW}
          y1={y(THRESHOLD)}
          y2={y(THRESHOLD)}
          stroke={THRESHOLD_COLOR}
          strokeDasharray="6 3"
          strokeOpacity={0.5}
        />
        <text
          x={LEFT + plotW + 4}
          y={y(THRESHOLD)}
          dominantBaseline="middle"
          fontSize={10}
          fill={THRESHOLD_COLOR}
          opacity={0.7}
        >
          90%
        </text>
        <path d={area} fill={`url(#${gradientId})`} />
        <path d={line} fill="none" stroke={STROKE} strokeWidth={2} />
        <g data-testid="trend-axis">
          {labelIndexes(data.length, plotW).map((i) => (
            <text
              key={data[i].date}
              x={x(i)}
              y={HEIGHT - 4}
              textAnchor={
                i === 0 && data.length > 1
                  ? "start"
                  : i === data.length - 1 && data.length > 1
                    ? "end"
                    : "middle"
              }
              {...TICK}
            >
              {data[i].displayDate}
            </text>
          ))}
        </g>
        {active != null && (
          <circle
            cx={xs[active]}
            cy={ys[active]}
            r={4}
            fill={STROKE}
            stroke="#fff"
            strokeWidth={2}
          />
        )}
      </svg>
      {point && active != null && (
        <div
          className="pointer-events-none absolute z-10"
          // allow-presentation-style: follows the pointer
          style={{
            left: Math.min(
              Math.max(xs[active] - 60, 0),
              Math.max(width - 150, 0),
            ),
            top: Math.max(ys[active] - 72, 0),
          }}
        >
          {tooltip(point)}
        </div>
      )}
    </div>
  );
}
