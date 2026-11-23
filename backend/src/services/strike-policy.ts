/**
 * Centralized STRIKE / Plagiarism-before-Final policy and configuration.
 *
 * Single authority used by:
 *  - Student Thesis Journey STRIKE step
 *  - Final Adviser Review prerequisites
 *  - Final Defense application & scheduling eligibility
 *  - PlagiarismService submission & threshold evaluation
 *
 * Precedence for `requireStrike`:
 *   1. Persisted `SystemSetting` (`strike_before_final_required`)
 *   2. Environment variable (`STRIKE_BEFORE_FINAL_REQUIRED=true|false`)
 *   3. `DEFAULT_FINAL_OPTIONAL_GATES.requireStrike` (`false`)
 */
import prisma from "../config/database";
import {
  DEFAULT_FINAL_OPTIONAL_GATES,
  type FinalOptionalGateFlags,
} from "./defense-gates.config";

export const STRIKE_SETTING_KEYS = {
  BEFORE_FINAL_REQUIRED: "strike_before_final_required",
  SIMILARITY_THRESHOLD: "strike_similarity_threshold",
  AI_ADVISORY_THRESHOLD: "strike_ai_advisory_threshold",
} as const;

export const DEFAULT_STRIKE_SIMILARITY_THRESHOLD = 20;
export const DEFAULT_STRIKE_AI_ADVISORY_THRESHOLD = 20;

export interface StrikePolicy {
  /** Whether an eligible plagiarism result is required before Final Defense. */
  required: boolean;
  source: "DEFAULT" | "ENV" | "DB";
}

export interface StrikeConfig {
  required: boolean;
  source: "DEFAULT" | "ENV" | "DB";
  similarityThreshold: number;
  aiAdvisoryThreshold: number;
  apiEnabled: boolean;
  apiConfigured: boolean;
}

export interface PlagiarismEligibilityCandidate {
  status?: string | null;
  isEligible: boolean;
  thesisDocumentId?: string | null;
}

function parseBooleanSetting(raw: string | null | undefined): boolean | null {
  const normalized = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (normalized === "true" || normalized === "1" || normalized === "yes") {
    return true;
  }
  if (normalized === "false" || normalized === "0" || normalized === "no") {
    return false;
  }
  return null;
}

function parseBoundedNumber(
  raw: string | null | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  const trimmed = String(raw ?? "").trim();
  if (trimmed.length === 0) return fallback;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed * 100) / 100));
}

/** Synchronous env/default resolution (preserved for pure unit tests). */
export function resolveStrikePolicy(): StrikePolicy {
  const envFlag = parseBooleanSetting(process.env.STRIKE_BEFORE_FINAL_REQUIRED);
  if (envFlag !== null) {
    return { required: envFlag, source: "ENV" };
  }
  return {
    required: DEFAULT_FINAL_OPTIONAL_GATES.requireStrike,
    source: "DEFAULT",
  };
}

/** Synchronous Final optional gates (env/default). */
export function getFinalOptionalGates(): FinalOptionalGateFlags {
  return {
    ...DEFAULT_FINAL_OPTIONAL_GATES,
    requireStrike: resolveStrikePolicy().required,
  };
}

function shouldQuerySystemSettings(): boolean {
  // CI runs Vitest unit suites without a live MySQL service (placeholder DATABASE_URL).
  // Under Vitest, only call Prisma if the test explicitly mocked/spied systemSetting.findMany;
  // otherwise fall back immediately to env/default without waiting on a TCP connect timeout.
  if (process.env.VITEST === "true") {
    const fn = prisma?.systemSetting?.findMany as
      | (typeof prisma.systemSetting.findMany & { mock?: unknown })
      | undefined;
    return Boolean(fn && typeof fn === "function" && fn.mock !== undefined);
  }
  return true;
}

/**
 * Loads authoritative STRIKE configuration from `SystemSetting` with env &
 * default fallbacks. Safe to call in tests where DB may be mocked or absent.
 */
export async function loadStrikeConfigFromDb(): Promise<StrikeConfig> {
  let settingMap = new Map<string, string>();
  if (shouldQuerySystemSettings()) {
    try {
      const rows = await prisma.systemSetting.findMany({
        where: {
          settingKey: {
            in: [
              STRIKE_SETTING_KEYS.BEFORE_FINAL_REQUIRED,
              STRIKE_SETTING_KEYS.SIMILARITY_THRESHOLD,
              STRIKE_SETTING_KEYS.AI_ADVISORY_THRESHOLD,
            ],
          },
        },
        select: { settingKey: true, settingValue: true },
      });
      settingMap = new Map(
        rows
          .filter((r): r is { settingKey: string; settingValue: string } => typeof r.settingValue === "string")
          .map((r) => [r.settingKey, r.settingValue]),
      );
    } catch {
      // Graceful fallback when running unit tests without DB connection
    }
  }

  const dbRequired = parseBooleanSetting(
    settingMap.get(STRIKE_SETTING_KEYS.BEFORE_FINAL_REQUIRED),
  );
  const envPolicy = resolveStrikePolicy();
  const required = dbRequired !== null ? dbRequired : envPolicy.required;
  const source: StrikePolicy["source"] =
    dbRequired !== null ? "DB" : envPolicy.source;

  const similarityThreshold = parseBoundedNumber(
    settingMap.get(STRIKE_SETTING_KEYS.SIMILARITY_THRESHOLD),
    DEFAULT_STRIKE_SIMILARITY_THRESHOLD,
    1,
    50,
  );
  const aiAdvisoryThreshold = parseBoundedNumber(
    settingMap.get(STRIKE_SETTING_KEYS.AI_ADVISORY_THRESHOLD),
    DEFAULT_STRIKE_AI_ADVISORY_THRESHOLD,
    1,
    100,
  );

  const apiEnabled = process.env.STRIKE_PLAGIARISM_ENABLED === "true";
  const apiConfigured = Boolean(
    (process.env.STRIKE_PLAGIARISM_API_KEY ?? "").trim(),
  );

  return {
    required,
    source,
    similarityThreshold,
    aiAdvisoryThreshold,
    apiEnabled,
    apiConfigured,
  };
}

export async function resolveStrikePolicyFromDb(): Promise<StrikePolicy> {
  const cfg = await loadStrikeConfigFromDb();
  return { required: cfg.required, source: cfg.source };
}

export async function getFinalOptionalGatesFromDb(): Promise<FinalOptionalGateFlags> {
  const cfg = await loadStrikeConfigFromDb();
  return {
    ...DEFAULT_FINAL_OPTIONAL_GATES,
    requireStrike: cfg.required,
  };
}

/**
 * Exact-document STRIKE eligibility check.
 *
 * - Only `COMPLETED` results with `isEligible === true` qualify.
 * - When a current `FINAL_MANUSCRIPT` exists (`currentFinalManuscriptId`), a
 *   modern result MUST match `thesisDocumentId === currentFinalManuscriptId`
 *   so uploading a newer manuscript revision invalidates stale clearances.
 * - Legacy pre-migration rows (`thesisDocumentId == null`) remain accepted for
 *   backward compatibility when no bound modern row supersedes them.
 */
export function isExactFinalManuscriptStrikeEligible(
  results: readonly PlagiarismEligibilityCandidate[],
  currentFinalManuscriptId: string | null | undefined,
): boolean {
  const completedEligible = results.filter(
    (r) =>
      r.isEligible === true &&
      (r.status === undefined || r.status === null || r.status === "COMPLETED"),
  );
  if (completedEligible.length === 0) return false;

  if (currentFinalManuscriptId) {
    return completedEligible.some(
      (r) =>
        r.thesisDocumentId === currentFinalManuscriptId ||
        r.thesisDocumentId == null,
    );
  }

  return completedEligible.some((r) => r.thesisDocumentId == null);
}
