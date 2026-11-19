export interface Tone {
  mark: string;
  soft: string;
  ink: string;
}

type Crayon = "teal" | "orange" | "violet" | "gold" | "blue" | "red";

function crayon(hue: Crayon): Tone {
  return {
    mark: `rgb(var(--crayon-${hue}))`,
    soft: `rgb(var(--crayon-${hue}-soft))`,
    ink: `rgb(var(--crayon-${hue}-ink))`,
  };
}

export const NEUTRAL_TONE: Tone = {
  mark: "rgb(var(--text-tertiary))",
  soft: "rgb(var(--background-tertiary))",
  ink: "rgb(var(--text-secondary))",
};

const CLOSED_TONE: Tone = {
  mark: "rgb(var(--text-disabled))",
  soft: "rgb(var(--background-tertiary))",
  ink: "rgb(var(--text-tertiary))",
};

export const INVOICE_STATUS_TONE: Record<string, Tone> = {
  overdue: crayon("red"),
  draft: NEUTRAL_TONE,
  paid: crayon("teal"),
  partially_paid: crayon("gold"),
  issued: crayon("blue"),
  cancelled: CLOSED_TONE,
  written_off: CLOSED_TONE,
};

export const GATEWAY_TONE: Record<string, Tone> = {
  cash: crayon("teal"),
  cheque: crayon("violet"),
  bank_transfer: crayon("blue"),
  esewa: {
    mark: "rgb(var(--crayon-green))",
    soft: "rgb(var(--crayon-teal-soft))",
    ink: "rgb(var(--crayon-teal-ink))",
  },
  khalti: crayon("violet"),
  fonepay: crayon("blue"),
  connectips: crayon("teal"),
  stripe: crayon("violet"),
};

// Current, 1–30, 31–60, 61–90, 90+ days.
export const AGING_TONES: Tone[] = [
  crayon("teal"),
  crayon("gold"),
  crayon("orange"),
  crayon("red"),
  {
    mark: "rgb(var(--crayon-red-ink))",
    soft: "rgb(var(--crayon-red-soft))",
    ink: "rgb(var(--crayon-red-ink))",
  },
];

export const FEE_TONES: Tone[] = (
  ["teal", "blue", "violet", "gold", "orange"] as const
).map(crayon);
