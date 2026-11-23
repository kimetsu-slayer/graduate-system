import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_STRIKE_AI_ADVISORY_THRESHOLD,
  DEFAULT_STRIKE_SIMILARITY_THRESHOLD,
  getFinalOptionalGates,
  loadStrikeConfigFromDb,
  resolveStrikePolicy,
} from "../../../src/services/strike-policy";
import { DEFAULT_FINAL_OPTIONAL_GATES } from "../../../src/services/defense-gates.config";
import prisma from "../../../src/config/database";

describe("resolveStrikePolicy", () => {
  beforeEach(() => {
    delete process.env.STRIKE_BEFORE_FINAL_REQUIRED;
  });

  afterEach(() => {
    delete process.env.STRIKE_BEFORE_FINAL_REQUIRED;
  });

  it("defaults to the established Final optional gates (not mandatory)", () => {
    const p = resolveStrikePolicy();
    expect(p.required).toBe(DEFAULT_FINAL_OPTIONAL_GATES.requireStrike);
    expect(p.required).toBe(false);
    expect(p.source).toBe("DEFAULT");
  });

  it("supports ops override via env", () => {
    process.env.STRIKE_BEFORE_FINAL_REQUIRED = "true";
    expect(resolveStrikePolicy()).toEqual({ required: true, source: "ENV" });
    process.env.STRIKE_BEFORE_FINAL_REQUIRED = "false";
    expect(resolveStrikePolicy()).toEqual({ required: false, source: "ENV" });
  });

  it("getFinalOptionalGates uses the same policy source", () => {
    process.env.STRIKE_BEFORE_FINAL_REQUIRED = "true";
    expect(getFinalOptionalGates().requireStrike).toBe(true);
    process.env.STRIKE_BEFORE_FINAL_REQUIRED = "false";
    expect(getFinalOptionalGates().requireStrike).toBe(false);
  });

  it("loadStrikeConfigFromDb falls back to 20% thresholds when DB rows are absent", async () => {
    const spy = vi.spyOn(prisma.systemSetting, "findMany").mockResolvedValue([] as any);
    try {
      const cfg = await loadStrikeConfigFromDb();
      expect(cfg.similarityThreshold).toBe(DEFAULT_STRIKE_SIMILARITY_THRESHOLD);
      expect(cfg.similarityThreshold).toBe(20);
      expect(cfg.aiAdvisoryThreshold).toBe(DEFAULT_STRIKE_AI_ADVISORY_THRESHOLD);
      expect(cfg.aiAdvisoryThreshold).toBe(20);
    } finally {
      spy.mockRestore();
    }
  });
});
