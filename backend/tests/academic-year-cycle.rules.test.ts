import { describe, expect, it } from "vitest";
import {
  buildAvailablePeriodOptions,
  computeAcademicYearBounds,
  describeCurrentAcademicPeriod,
  isDateWithinWindow,
  parseStoredAcademicYearCycle,
  resolveAnalyticsDateWindow,
  resolveStartYearForDate,
  validateAcademicYearCycleInput,
} from "../src/services/academic-year-cycle.rules";

describe("academic-year-cycle.rules", () => {
  it("validates recurring startMonth/startDay and rejects partial or out-of-range dates", () => {
    expect(validateAcademicYearCycleInput({ startMonth: 8, startDay: 1 })).toEqual({
      ok: true,
      config: { startMonth: 8, startDay: 1, isConfigured: true },
    });

    expect(validateAcademicYearCycleInput({ startMonth: null, startDay: null })).toEqual({
      ok: true,
      config: { startMonth: null, startDay: null, isConfigured: false },
    });

    expect(validateAcademicYearCycleInput({ startMonth: 2, startDay: 29 }).ok).toBe(false);
    expect(validateAcademicYearCycleInput({ startMonth: 8, startDay: null }).ok).toBe(false);
    expect(validateAcademicYearCycleInput({ startMonth: 13, startDay: 1 }).ok).toBe(false);
    expect(validateAcademicYearCycleInput({ startMonth: 4, startDay: 31 }).ok).toBe(false);
  });

  it("parses stored JSON safely and falls back to unconfigured on invalid values", () => {
    expect(parseStoredAcademicYearCycle('{"startMonth":8,"startDay":1}')).toEqual({
      startMonth: 8,
      startDay: 1,
      isConfigured: true,
    });
    expect(parseStoredAcademicYearCycle("not-json")).toEqual({
      startMonth: null,
      startDay: null,
      isConfigured: false,
    });
    expect(parseStoredAcademicYearCycle(null).isConfigured).toBe(false);
  });

  it("auto-rolls over Academic Year across Manila wall-clock boundary (Aug 1)", () => {
    const config = { startMonth: 8, startDay: 1, isConfigured: true };
    // July 31, 2026 23:30 Asia/Manila -> 2026-07-31T15:30:00Z -> still AY 2025-2026
    const beforeBoundary = new Date("2026-07-31T15:30:00.000Z");
    expect(resolveStartYearForDate(beforeBoundary, config)).toBe(2025);
    expect(describeCurrentAcademicPeriod(config, beforeBoundary).label).toBe("AY 2025–2026");

    // Aug 1, 2026 00:05 Asia/Manila -> 2026-07-31T16:05:00Z -> rolls into AY 2026-2027
    const afterBoundary = new Date("2026-07-31T16:05:00.000Z");
    expect(resolveStartYearForDate(afterBoundary, config)).toBe(2026);
    expect(describeCurrentAcademicPeriod(config, afterBoundary).label).toBe("AY 2026–2027");
  });

  it("computes inclusive AY bounds and Calendar Year fallback accurately", () => {
    const ayBounds = computeAcademicYearBounds(2026, {
      startMonth: 8,
      startDay: 1,
      isConfigured: true,
    });
    expect(ayBounds.value).toBe("AY_2026");
    expect(ayBounds.label).toBe("AY 2026–2027");
    expect(ayBounds.startDateIso).toBe("2026-08-01");
    expect(ayBounds.endDateIso).toBe("2027-07-31");

    const calBounds = computeAcademicYearBounds(2026, {
      startMonth: null,
      startDay: null,
      isConfigured: false,
    });
    expect(calBounds.value).toBe("YEAR_2026");
    expect(calBounds.label).toBe("Calendar Year 2026");
    expect(calBounds.startDateIso).toBe("2026-01-01");
    expect(calBounds.endDateIso).toBe("2026-12-31");
  });

  it("builds dynamic available period options from actual record dates without hardcoding", () => {
    const config = { startMonth: 8, startDay: 1, isConfigured: true };
    const now = new Date("2026-11-22T01:00:00.000Z");
    const options = buildAvailablePeriodOptions(
      [new Date("2025-02-10T02:00:00.000Z"), new Date("2026-09-01T02:00:00.000Z")],
      config,
      now,
    );
    expect(options.map((o) => o.value)).toEqual(["AY_2026", "AY_2024", "ALL", "CUSTOM"]);
    expect(options[0]?.isCurrent).toBe(true);
  });

  it("resolves CURRENT, ALL, AY, YEAR, and CUSTOM date windows and validates range order", () => {
    const config = { startMonth: 8, startDay: 1, isConfigured: true };
    const fixedNow = new Date("2026-11-22T01:00:00.000Z");

    const currentConfigured = resolveAnalyticsDateWindow(
      { period: "CURRENT" },
      config,
      fixedNow,
    );
    expect(currentConfigured.ok).toBe(true);
    if (currentConfigured.ok) {
      expect(currentConfigured.window.periodValue).toBe("AY_2026");
      expect(currentConfigured.window.startDateIso).toBe("2026-08-01");
      expect(currentConfigured.window.endDateIso).toBe("2027-07-31");
    }

    const currentUnconfigured = resolveAnalyticsDateWindow(
      { period: "CURRENT" },
      { startMonth: null, startDay: null, isConfigured: false },
      fixedNow,
    );
    expect(currentUnconfigured.ok).toBe(true);
    if (currentUnconfigured.ok) {
      expect(currentUnconfigured.window.periodValue).toBe("YEAR_2026");
      expect(currentUnconfigured.window.startDateIso).toBe("2026-01-01");
      expect(currentUnconfigured.window.endDateIso).toBe("2026-12-31");
    }

    const allRes = resolveAnalyticsDateWindow({ period: "ALL" }, config);
    expect(allRes.ok).toBe(true);
    if (allRes.ok) {
      expect(allRes.window.startUtc).toBeNull();
      expect(isDateWithinWindow(new Date("2024-01-01T00:00:00Z"), allRes.window)).toBe(true);
    }

    const customRes = resolveAnalyticsDateWindow(
      { period: "CUSTOM", dateFrom: "2026-10-01", dateTo: "2026-10-31" },
      config,
    );
    expect(customRes.ok).toBe(true);
    if (customRes.ok) {
      expect(isDateWithinWindow(new Date("2026-10-15T04:00:00Z"), customRes.window)).toBe(true);
      expect(isDateWithinWindow(new Date("2026-11-01T04:00:00Z"), customRes.window)).toBe(false);
    }

    const inverted = resolveAnalyticsDateWindow(
      { period: "CUSTOM", dateFrom: "2026-11-01", dateTo: "2026-10-01" },
      config,
    );
    expect(inverted.ok).toBe(false);
  });
});
