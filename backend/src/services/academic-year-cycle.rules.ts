/**
 * Pure domain rules for the Recurring Academic Year Cycle (no I/O).
 *
 * Administrators configure a single recurring Start Month + Start Day
 * (e.g., Month 8, Day 1) once in System Settings. All academic year labels
 * and date windows roll over automatically each year in Asia/Manila time.
 *
 * When unconfigured (startMonth === null || startDay === null), period
 * helpers fall back cleanly to standard Calendar Years (Jan 1 – Dec 31).
 */

export const ACADEMIC_YEAR_CYCLE_SETTING_KEY = "academic_year_cycle";

export const MANILA_TIMEZONE = "Asia/Manila";
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

export const MONTH_LABELS: readonly string[] = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** Maximum safe recurring start day per month (Feb capped at 28 to avoid leap-year drift). */
export const MAX_RECURRING_DAY_BY_MONTH: Record<number, number> = {
  1: 31,
  2: 28,
  3: 31,
  4: 30,
  5: 31,
  6: 30,
  7: 31,
  8: 31,
  9: 30,
  10: 31,
  11: 30,
  12: 31,
};

export interface AcademicYearCycleConfig {
  startMonth: number | null;
  startDay: number | null;
  isConfigured: boolean;
}

export interface ManilaDateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export interface AcademicPeriodOption {
  value: string; // "ALL" | "AY_2026" | "YEAR_2026" | "CUSTOM"
  label: string;
  startDateIso: string | null; // YYYY-MM-DD (Manila)
  endDateIso: string | null; // YYYY-MM-DD (Manila, inclusive)
  isCurrent?: boolean;
}

export interface ResolvedDateWindow {
  periodValue: string;
  periodLabel: string;
  startUtc: Date | null; // inclusive
  endUtc: Date | null; // inclusive
  startDateIso: string | null;
  endDateIso: string | null;
}

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function formatIsoDate(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function formatHumanDate(year: number, month: number, day: number): string {
  const shortMonth = MONTH_LABELS[month - 1]?.slice(0, 3) ?? String(month);
  return `${shortMonth} ${day}, ${year}`;
}

/** Convert a UTC Date into Asia/Manila wall-clock calendar parts (UTC+8, no DST). */
export function toManilaDateParts(date: Date): ManilaDateParts {
  const shifted = new Date(date.getTime() + MANILA_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

/** Start of an Asia/Manila calendar day as a UTC Date (`YYYY-MM-DDT00:00:00.000+08:00`). */
export function manilaDayStartUtc(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0) - MANILA_OFFSET_MS);
}

/** End of an Asia/Manila calendar day as a UTC Date (`YYYY-MM-DDT23:59:59.999+08:00`). */
export function manilaDayEndUtc(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999) - MANILA_OFFSET_MS);
}

/** Parse a `YYYY-MM-DD` calendar date string strictly. */
export function parseIsoDateStrict(value: string | null | undefined): ManilaDateParts | null {
  if (!value || typeof value !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() + 1 !== month ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

/** Validate and normalize incoming Academic Year Cycle configuration. */
export function validateAcademicYearCycleInput(input: {
  startMonth?: number | string | null;
  startDay?: number | string | null;
}): { ok: true; config: AcademicYearCycleConfig } | { ok: false; error: string } {
  const rawMonth = input.startMonth;
  const rawDay = input.startDay;

  const isMonthEmpty = rawMonth === null || rawMonth === undefined || String(rawMonth).trim() === "";
  const isDayEmpty = rawDay === null || rawDay === undefined || String(rawDay).trim() === "";

  if (isMonthEmpty && isDayEmpty) {
    return {
      ok: true,
      config: { startMonth: null, startDay: null, isConfigured: false },
    };
  }

  if (isMonthEmpty || isDayEmpty) {
    return {
      ok: false,
      error: "Provide both a start month and a start day, or leave both empty to use Calendar Year.",
    };
  }

  const startMonth = Number(rawMonth);
  const startDay = Number(rawDay);

  if (!Number.isInteger(startMonth) || startMonth < 1 || startMonth > 12) {
    return { ok: false, error: "Start month must be an integer between 1 (January) and 12 (December)." };
  }

  const maxDay = MAX_RECURRING_DAY_BY_MONTH[startMonth] ?? 31;
  if (!Number.isInteger(startDay) || startDay < 1 || startDay > maxDay) {
    const monthName = MONTH_LABELS[startMonth - 1];
    return {
      ok: false,
      error: `Start day for ${monthName} must be between 1 and ${maxDay}.`,
    };
  }

  return {
    ok: true,
    config: { startMonth, startDay, isConfigured: true },
  };
}

/** Parse persisted JSON from `SystemSetting.settingValue`. Invalid/empty returns unconfigured fallback. */
export function parseStoredAcademicYearCycle(raw: string | null | undefined): AcademicYearCycleConfig {
  if (!raw || typeof raw !== "string") {
    return { startMonth: null, startDay: null, isConfigured: false };
  }
  try {
    const parsed = JSON.parse(raw) as { startMonth?: unknown; startDay?: unknown };
    const validated = validateAcademicYearCycleInput({
      startMonth: parsed.startMonth as number | string | null | undefined,
      startDay: parsed.startDay as number | string | null | undefined,
    });
    return validated.ok
      ? validated.config
      : { startMonth: null, startDay: null, isConfigured: false };
  } catch {
    return { startMonth: null, startDay: null, isConfigured: false };
  }
}

/** Compute the inclusive start and end calendar dates for an Academic Year starting in `startYear`. */
export function computeAcademicYearBounds(
  startYear: number,
  config: AcademicYearCycleConfig,
): {
  value: string;
  label: string;
  rangeLabel: string;
  startUtc: Date;
  endUtc: Date;
  startDateIso: string;
  endDateIso: string;
} {
  if (!config.isConfigured || !config.startMonth || !config.startDay) {
    const startUtc = manilaDayStartUtc(startYear, 1, 1);
    const endUtc = manilaDayEndUtc(startYear, 12, 31);
    return {
      value: `YEAR_${startYear}`,
      label: `Calendar Year ${startYear}`,
      rangeLabel: `Jan 1, ${startYear} – Dec 31, ${startYear}`,
      startUtc,
      endUtc,
      startDateIso: formatIsoDate(startYear, 1, 1),
      endDateIso: formatIsoDate(startYear, 12, 31),
    };
  }

  const { startMonth, startDay } = config;
  const startUtc = manilaDayStartUtc(startYear, startMonth, startDay);
  const nextStartUtc = manilaDayStartUtc(startYear + 1, startMonth, startDay);
  const endUtc = new Date(nextStartUtc.getTime() - 1);
  const endParts = toManilaDateParts(endUtc);

  const isJanFirst = startMonth === 1 && startDay === 1;
  const label = isJanFirst ? `AY ${startYear}` : `AY ${startYear}–${startYear + 1}`;
  const rangeLabel = `${formatHumanDate(startYear, startMonth, startDay)} – ${formatHumanDate(
    endParts.year,
    endParts.month,
    endParts.day,
  )}`;

  return {
    value: `AY_${startYear}`,
    label,
    rangeLabel,
    startUtc,
    endUtc,
    startDateIso: formatIsoDate(startYear, startMonth, startDay),
    endDateIso: formatIsoDate(endParts.year, endParts.month, endParts.day),
  };
}

/** Determine the startYear (Academic Year or Calendar Year) that contains `date` in Asia/Manila. */
export function resolveStartYearForDate(date: Date, config: AcademicYearCycleConfig): number {
  const parts = toManilaDateParts(date);
  if (!config.isConfigured || !config.startMonth || !config.startDay) {
    return parts.year;
  }
  const onOrAfterStart =
    parts.month > config.startMonth ||
    (parts.month === config.startMonth && parts.day >= config.startDay);
  return onOrAfterStart ? parts.year : parts.year - 1;
}

/** Build the active Academic Year preview for System Settings and Analytics meta. */
export function describeCurrentAcademicPeriod(
  config: AcademicYearCycleConfig,
  now: Date = new Date(),
) {
  const startYear = resolveStartYearForDate(now, config);
  return computeAcademicYearBounds(startYear, config);
}

/** Build dynamic selectable period options from actual record dates + current Manila date. */
export function buildAvailablePeriodOptions(
  recordDates: Date[],
  config: AcademicYearCycleConfig,
  now: Date = new Date(),
): AcademicPeriodOption[] {
  const currentStartYear = resolveStartYearForDate(now, config);
  const years = new Set<number>([currentStartYear]);

  for (const d of recordDates) {
    if (d instanceof Date && Number.isFinite(d.getTime())) {
      years.add(resolveStartYearForDate(d, config));
    }
  }

  const sortedYears = Array.from(years).sort((a, b) => b - a);
  const periodOptions: AcademicPeriodOption[] = [];

  for (const year of sortedYears) {
    const bounds = computeAcademicYearBounds(year, config);
    const isCurrent = year === currentStartYear;
    periodOptions.push({
      value: bounds.value,
      label: isCurrent ? `${bounds.label} (Current)` : bounds.label,
      startDateIso: bounds.startDateIso,
      endDateIso: bounds.endDateIso,
      isCurrent,
    });
  }

  periodOptions.push(
    {
      value: "ALL",
      label: config.isConfigured ? "All Academic Years" : "All Time",
      startDateIso: null,
      endDateIso: null,
    },
    {
      value: "CUSTOM",
      label: "Custom Date Range",
      startDateIso: null,
      endDateIso: null,
    },
  );

  return periodOptions;
}

/** Resolve query parameters into an exact UTC date window (Asia/Manila boundaries). */
export function resolveAnalyticsDateWindow(
  params: {
    period?: string | null;
    dateFrom?: string | null;
    dateTo?: string | null;
  },
  config: AcademicYearCycleConfig,
  now: Date = new Date(),
): { ok: true; window: ResolvedDateWindow } | { ok: false; error: string } {
  const rawPeriod = String(params.period ?? "ALL").trim().toUpperCase() || "ALL";

  if (rawPeriod === "CURRENT") {
    const bounds = describeCurrentAcademicPeriod(config, now);
    return {
      ok: true,
      window: {
        periodValue: bounds.value,
        periodLabel: `${bounds.label} (${bounds.rangeLabel})`,
        startUtc: bounds.startUtc,
        endUtc: bounds.endUtc,
        startDateIso: bounds.startDateIso,
        endDateIso: bounds.endDateIso,
      },
    };
  }

  if (rawPeriod === "ALL") {
    return {
      ok: true,
      window: {
        periodValue: "ALL",
        periodLabel: config.isConfigured ? "All Academic Years" : "All Time",
        startUtc: null,
        endUtc: null,
        startDateIso: null,
        endDateIso: null,
      },
    };
  }

  if (rawPeriod === "CUSTOM") {
    const fromParts = parseIsoDateStrict(params.dateFrom);
    const toParts = parseIsoDateStrict(params.dateTo);
    if (!fromParts && !toParts) {
      return {
        ok: true,
        window: {
          periodValue: "CUSTOM",
          periodLabel: "Custom Date Range (All Dates)",
          startUtc: null,
          endUtc: null,
          startDateIso: null,
          endDateIso: null,
        },
      };
    }
    if (params.dateFrom && !fromParts) {
      return { ok: false, error: "Invalid start date format. Use YYYY-MM-DD." };
    }
    if (params.dateTo && !toParts) {
      return { ok: false, error: "Invalid end date format. Use YYYY-MM-DD." };
    }

    const startUtc = fromParts
      ? manilaDayStartUtc(fromParts.year, fromParts.month, fromParts.day)
      : null;
    const endUtc = toParts
      ? manilaDayEndUtc(toParts.year, toParts.month, toParts.day)
      : null;

    if (startUtc && endUtc && startUtc.getTime() > endUtc.getTime()) {
      return { ok: false, error: "Start date must be on or before end date." };
    }

    const fromLabel = fromParts
      ? formatHumanDate(fromParts.year, fromParts.month, fromParts.day)
      : "Beginning";
    const toLabel = toParts
      ? formatHumanDate(toParts.year, toParts.month, toParts.day)
      : "Present";

    return {
      ok: true,
      window: {
        periodValue: "CUSTOM",
        periodLabel: `${fromLabel} – ${toLabel}`,
        startUtc,
        endUtc,
        startDateIso: fromParts ? formatIsoDate(fromParts.year, fromParts.month, fromParts.day) : null,
        endDateIso: toParts ? formatIsoDate(toParts.year, toParts.month, toParts.day) : null,
      },
    };
  }

  const ayMatch = /^AY_(\d{4})$/.exec(rawPeriod);
  if (ayMatch) {
    const startYear = Number(ayMatch[1]);
    if (startYear < 2000 || startYear > 2100) {
      return { ok: false, error: "Academic year out of valid range." };
    }
    const bounds = computeAcademicYearBounds(startYear, config);
    return {
      ok: true,
      window: {
        periodValue: bounds.value,
        periodLabel: `${bounds.label} (${bounds.rangeLabel})`,
        startUtc: bounds.startUtc,
        endUtc: bounds.endUtc,
        startDateIso: bounds.startDateIso,
        endDateIso: bounds.endDateIso,
      },
    };
  }

  const yearMatch = /^YEAR_(\d{4})$/.exec(rawPeriod);
  if (yearMatch) {
    const year = Number(yearMatch[1]);
    if (year < 2000 || year > 2100) {
      return { ok: false, error: "Calendar year out of valid range." };
    }
    const bounds = computeAcademicYearBounds(year, {
      startMonth: null,
      startDay: null,
      isConfigured: false,
    });
    return {
      ok: true,
      window: {
        periodValue: bounds.value,
        periodLabel: `${bounds.label} (${bounds.rangeLabel})`,
        startUtc: bounds.startUtc,
        endUtc: bounds.endUtc,
        startDateIso: bounds.startDateIso,
        endDateIso: bounds.endDateIso,
      },
    };
  }

  return { ok: false, error: `Unsupported period filter "${params.period}".` };
}

/** Check whether a date falls inside a resolved UTC window. */
export function isDateWithinWindow(
  date: Date | null | undefined,
  window: ResolvedDateWindow,
): boolean {
  if (!window.startUtc && !window.endUtc) return true;
  if (!date || !(date instanceof Date) || !Number.isFinite(date.getTime())) return false;
  const ts = date.getTime();
  if (window.startUtc && ts < window.startUtc.getTime()) return false;
  if (window.endUtc && ts > window.endUtc.getTime()) return false;
  return true;
}

/** Format a Date into a sortable `YYYY-MM` key and human `Mon YYYY` label in Asia/Manila. */
export function toManilaMonthBucket(date: Date): { monthKey: string; label: string } {
  const parts = toManilaDateParts(date);
  const monthKey = `${parts.year}-${pad2(parts.month)}`;
  const shortMonth = MONTH_LABELS[parts.month - 1]?.slice(0, 3) ?? pad2(parts.month);
  return { monthKey, label: `${shortMonth} ${parts.year}` };
}
