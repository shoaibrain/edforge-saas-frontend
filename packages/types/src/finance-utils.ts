/**
 * Finance Utilities
 *
 * Shared formatters for finance data display across modules.
 */

// ============================================================================
// FEE TYPE FORMATTING
// ============================================================================

const FEE_TYPE_LABELS: Record<string, string> = {
  admission: "Admission fees",
  tuition: "Tuition fees",
  exam: "Exam fees",
  transport: "Transport fees",
  library: "Library fees",
  lab: "Lab fees",
  hostel: "Hostel fees",
  uniform: "Uniform fees",
  miscellaneous: "Miscellaneous fees",
  custom: "Custom fees",
};

/**
 * Format a fee type key into a human-readable label.
 *
 * Examples:
 *   formatFeeType('admission')  → "Admission fees"
 *   formatFeeType('lab')        → "Lab fees"
 *   formatFeeType('custom_fee') → "Custom Fee fees"
 */
export function formatFeeType(type: string): string {
  return (
    FEE_TYPE_LABELS[type] ??
    type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) + " fees"
  );
}

// ============================================================================
// GATEWAY LABEL FORMATTING
// ============================================================================

const GATEWAY_LABELS: Record<string, string> = {
  cash: "Cash",
  cheque: "Cheque",
  bank_transfer: "Bank transfer",
  esewa: "eSewa",
  khalti: "Khalti",
  fonepay: "FonePay QR",
  connectips: "ConnectIPS",
  stripe: "Stripe",
};

/**
 * Format a payment gateway key into a display label.
 */
export function formatGatewayLabel(gateway: string): string {
  return (
    GATEWAY_LABELS[gateway] ??
    gateway.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

// ============================================================================
// INVOICE STATUS FORMATTING
// ============================================================================

const INVOICE_STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  issued: "Issued",
  partially_paid: "Partially paid",
  paid: "Paid",
  overdue: "Overdue",
  cancelled: "Cancelled",
  written_off: "Written off",
};

/**
 * Format an invoice status key into a display label.
 */
export function formatInvoiceStatus(status: string): string {
  return (
    INVOICE_STATUS_LABELS[status] ??
    status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

// ============================================================================
// RELATIVE DATE FORMATTING
// ============================================================================

/**
 * Format an ISO datetime string as a relative date.
 *
 * Examples:
 *   formatRelativeDate('2026-03-19T13:54:00Z') → "Today · 1:54 PM"
 *   formatRelativeDate('2026-03-18T10:00:00Z') → "Yesterday · 10:00 AM"
 *   formatRelativeDate('2026-03-15T09:30:00Z') → "Mar 15 · 9:30 AM"
 */
export interface RelativeDateFormatOptions {
  locale?: string;
  today?: string;
  yesterday?: string;
  daysAgo?: (days: number) => string;
  /** The tenant's IANA time zone. "Today" and the clock time are read there, not on the device. */
  timeZone?: string;
  /** The tenant's clock. Defaults to 12h. */
  timeFormat?: "12h" | "24h";
}

/** A zone the runtime accepts, or undefined (device zone) for a missing or unknown one. */
function usableZone(timeZone: string | undefined): string | undefined {
  if (!timeZone) return undefined;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return timeZone;
  } catch {
    return undefined;
  }
}

/** The calendar day of an instant in a zone, as days since the epoch. */
function epochDayIn(date: Date, timeZone: string | undefined): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    ...(timeZone ? { timeZone } : {}),
  }).formatToParts(date);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(part("year"), part("month") - 1, part("day")) / 86_400_000;
}

export function formatRelativeDate(
  dateString: string,
  options: RelativeDateFormatOptions = {},
): string {
  // A date-only value names a calendar day. It has no clock time, so none is
  // shown, and it is never moved to another day by a time zone (#349).
  //
  // The zone test is anchored on `T`: `/[Z+-]\d{0,2}:?\d{0,2}$/` matched the
  // date's own "-06", so "2026-09-06" was treated as already zoned.
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(dateString);
  const hasZone = /T.*(?:Z|[+-]\d{2}:?\d{2})$/.test(dateString);
  const zone = usableZone(options.timeZone);

  const date = isDateOnly
    ? new Date(`${dateString}T00:00:00Z`)
    : new Date(hasZone ? dateString : dateString + "Z");
  const today = epochDayIn(new Date(), zone);
  const eventDay = isDateOnly
    ? Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86_400_000
    : epochDayIn(date, zone);
  const diffDays = Math.round(today - eventDay);

  const locale = options.locale?.startsWith("ne") ? "ne-NP" : "en-US";
  const twelveHour = options.timeFormat !== "24h";
  const time = date.toLocaleTimeString(locale, {
    hour: twelveHour ? "numeric" : "2-digit",
    minute: "2-digit",
    hour12: twelveHour,
    ...(zone ? { timeZone: zone } : {}),
  });

  // A date-only value carries no time, so none is shown.
  const withTime = (label: string) => (isDateOnly ? label : `${label} · ${time}`);

  if (diffDays === 0) return withTime(options.today ?? "Today");
  if (diffDays === 1) return withTime(options.yesterday ?? "Yesterday");
  if (diffDays < 7)
    return withTime(options.daysAgo?.(diffDays) ?? `${diffDays} days ago`);

  const monthDay = date.toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    timeZone: isDateOnly ? "UTC" : zone,
  });
  return withTime(monthDay);
}

/**
 * What a bill charges, as the server counts it: net of what was taken off. A
 * written-off bill charges only what was paid on it; a cancelled or draft bill
 * charges nothing.
 */
export function billedChargeOf(bill: {
  status: string
  grandTotal?: number
  amountPaid?: number
  amountCredited?: number
}): number {
  if (bill.status === 'cancelled' || bill.status === 'draft') return 0
  if (bill.status === 'written_off') return bill.amountPaid ?? 0
  return Math.round(((bill.grandTotal ?? 0) - (bill.amountCredited ?? 0)) * 100) / 100
}

/** Whether a bill counts among a family's bills: issued and charging something, a written-off one only if something was paid. */
export function isBilled(bill: { status: string; amountPaid?: number }): boolean {
  if (bill.status === 'cancelled' || bill.status === 'draft') return false
  return bill.status !== 'written_off' || (bill.amountPaid ?? 0) > 0
}
