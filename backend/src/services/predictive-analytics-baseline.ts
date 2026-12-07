import fs from "fs";
import path from "path";
import type {
  Tier1CsvParseResult,
  Tier1HistoricalRow,
  Tier1ProgramSpec,
  Tier1TermLabel,
} from "./predictive-analytics.types";

/**
 * Canonical 16 EARIST Graduate School Programs matching Proposal Section 7
 * and `backend/src/config/graduate-programs.ts`.
 *
 * `shareWeight` sums to 1.00 and reflects realistic Philippine state-university
 * graduate school enrollment concentration (higher Master's intake in MBA, MPA,
 * and MAEd majors; smaller specialized Doctoral cohorts).
 */
export const TIER1_CANONICAL_PROGRAMS: readonly Tier1ProgramSpec[] = [
  {
    code: "Ed.D.-EM",
    degreeLevel: "DOCTORAL",
    programName: "Doctor of Education major in Educational Management (Ed.D.-EM)",
    degreeName: "Doctor of Education",
    majorName: "Educational Management",
    maxResidencyYears: 6,
    shareWeight: 0.055,
    aliases: [
      "ed.d.-em",
      "edd-em",
      "ed.d. em",
      "doctor of education major in educational management",
    ],
  },
  {
    code: "PhD-IP",
    degreeLevel: "DOCTORAL",
    programName: "Doctor of Philosophy in Industrial Psychology (PhD-IP)",
    degreeName: "Doctor of Philosophy in Industrial Psychology",
    majorName: null,
    maxResidencyYears: 6,
    shareWeight: 0.032,
    aliases: [
      "phd-ip",
      "ph.d.-ip",
      "doctor of philosophy in industrial psychology",
    ],
  },
  {
    code: "DPA",
    degreeLevel: "DOCTORAL",
    programName: "Doctor of Public Administration (DPA)",
    degreeName: "Doctor of Public Administration",
    majorName: null,
    maxResidencyYears: 6,
    shareWeight: 0.038,
    aliases: [
      "dpa",
      "doctor of public administration",
      "doctor in public administration",
    ],
  },
  {
    code: "DBA",
    degreeLevel: "DOCTORAL",
    programName: "Doctor of Business Administration (DBA)",
    degreeName: "Doctor of Business Administration",
    majorName: null,
    maxResidencyYears: 6,
    shareWeight: 0.042,
    aliases: [
      "dba",
      "doctor of business administration",
      "doctor in business administration",
    ],
  },
  {
    code: "MAEd-AS",
    degreeLevel: "MASTERS",
    programName:
      "Master of Arts in Education major in Administration and Supervision (MAEd)",
    degreeName: "Master of Arts in Education",
    majorName: "Administration and Supervision",
    maxResidencyYears: 4,
    shareWeight: 0.118,
    aliases: [
      "maed-as",
      "maed - as",
      "maed administration and supervision",
      "master of arts in education major in administration and supervision",
    ],
  },
  {
    code: "MAEd-GC",
    degreeLevel: "MASTERS",
    programName:
      "Master of Arts in Education major in Guidance and Counseling (MAEd)",
    degreeName: "Master of Arts in Education",
    majorName: "Guidance and Counseling",
    maxResidencyYears: 4,
    shareWeight: 0.068,
    aliases: [
      "maed-gc",
      "maed - gc",
      "maed guidance and counseling",
      "master of arts in education major in guidance and counseling",
    ],
  },
  {
    code: "MAEd-SpEd",
    degreeLevel: "MASTERS",
    programName: "Master of Arts in Education major in Special Education (MAEd)",
    degreeName: "Master of Arts in Education",
    majorName: "Special Education",
    maxResidencyYears: 4,
    shareWeight: 0.064,
    aliases: [
      "maed-sped",
      "maed - sped",
      "maed special education",
      "master of arts in education major in special education",
    ],
  },
  {
    code: "MAIE-HRM",
    degreeLevel: "MASTERS",
    programName:
      "Master of Arts in Industrial Education major in Hotel, Restaurant and Management (MAIE)",
    degreeName: "Master of Arts in Industrial Education",
    majorName: "Hotel, Restaurant and Management",
    maxResidencyYears: 4,
    shareWeight: 0.052,
    aliases: [
      "maie-hrm",
      "maie",
      "maie - hrm",
      "master of arts in industrial education major in hotel, restaurant and management",
      "master of arts in industrial education major in hotel, restaurant & management",
    ],
  },
  {
    code: "MBA",
    degreeLevel: "MASTERS",
    programName: "Master in Business Administration (MBA)",
    degreeName: "Master in Business Administration",
    majorName: null,
    maxResidencyYears: 4,
    shareWeight: 0.132,
    aliases: ["mba", "master in business administration"],
  },
  {
    code: "MPA",
    degreeLevel: "MASTERS",
    programName: "Master in Public Administration (MPA)",
    degreeName: "Master in Public Administration",
    majorName: null,
    maxResidencyYears: 4,
    shareWeight: 0.108,
    aliases: ["mpa", "master in public administration"],
  },
  {
    code: "MAT-Sci",
    degreeLevel: "MASTERS",
    programName: "Master of Arts in Teaching major in Science (MAT)",
    degreeName: "Master of Arts in Teaching",
    majorName: "Science",
    maxResidencyYears: 4,
    shareWeight: 0.062,
    aliases: [
      "mat-sci",
      "mat - science",
      "mat science",
      "master of arts in teaching major in science",
    ],
  },
  {
    code: "MAT-Math",
    degreeLevel: "MASTERS",
    programName: "Master of Arts in Teaching major in Mathematics (MAT)",
    degreeName: "Master of Arts in Teaching",
    majorName: "Mathematics",
    maxResidencyYears: 4,
    shareWeight: 0.064,
    aliases: [
      "mat-math",
      "mat - math",
      "mat mathematics",
      "master of arts in teaching major in mathematics",
    ],
  },
  {
    code: "MAT-Elex",
    degreeLevel: "MASTERS",
    programName:
      "Master of Arts in Teaching major in Electronics Technology (MAT)",
    degreeName: "Master of Arts in Teaching",
    majorName: "Electronics Technology",
    maxResidencyYears: 4,
    shareWeight: 0.044,
    aliases: [
      "mat-elex",
      "mat - electronics",
      "mat electronics technology",
      "master of arts in teaching major in electronics technology",
    ],
  },
  {
    code: "MAT-Elec",
    degreeLevel: "MASTERS",
    programName:
      "Master of Arts in Teaching major in Electrical Technology (MAT)",
    degreeName: "Master of Arts in Teaching",
    majorName: "Electrical Technology",
    maxResidencyYears: 4,
    shareWeight: 0.044,
    aliases: [
      "mat-elec",
      "mat - electrical",
      "mat electrical technology",
      "master of arts in teaching major in electrical technology",
    ],
  },
  {
    code: "MAIP",
    degreeLevel: "MASTERS",
    programName: "Master of Arts in Industrial Psychology (MAIP)",
    degreeName: "Master of Arts in Industrial Psychology",
    majorName: null,
    maxResidencyYears: 4,
    shareWeight: 0.045,
    aliases: ["maip", "master of arts in industrial psychology"],
  },
  {
    code: "MSM",
    degreeLevel: "MASTERS",
    programName: "Master of Science in Mathematics (MSM)",
    degreeName: "Master of Science in Mathematics",
    majorName: null,
    maxResidencyYears: 4,
    shareWeight: 0.032,
    aliases: ["msm", "master of science in mathematics"],
  },
];

export const TIER1_CSV_HEADERS = [
  "academic_year",
  "term",
  "program",
  "entrance_applicants",
  "entrance_examinees",
  "entrance_passers",
  "enrolled_students",
  "wce_takers",
  "wce_passers",
  "completed_theses",
] as const;

const DATA_DIR = path.resolve(__dirname, "../../data/predictive-analytics");
export const CALIBRATED_BASELINE_CSV_PATH = path.join(
  DATA_DIR,
  "earist-tier1-calibrated-baseline.csv",
);
export const CUSTOM_UPLOADED_CSV_PATH = path.join(
  DATA_DIR,
  "custom-uploaded-tier1.csv",
);

/** Deterministic seeded PRNG (Mulberry32) so synthetic calibration is 100% reproducible. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Box-Muller approximate standard normal draw using the deterministic PRNG. */
function nextNormal(rand: () => number): number {
  const u1 = Math.max(1e-7, rand());
  const u2 = rand();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function clampInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

/**
 * Resolves any Proposal Section 7 short code, full programName, or structured
 * degree+major pair to its canonical Tier 1 code (or `"ALL"`).
 */
export function resolveTier1ProgramCode(input: {
  raw?: string | null;
  programName?: string | null;
  programCode?: string | null;
  majorName?: string | null;
}): string | null {
  const candidates: string[] = [];
  if (input.raw) candidates.push(input.raw);
  if (input.programName) candidates.push(input.programName);
  if (input.programCode && input.majorName) {
    candidates.push(`${input.programCode} ${input.majorName}`);
    candidates.push(`${input.programCode}-${input.majorName}`);
  }
  if (input.programCode) candidates.push(input.programCode);

  for (const rawCandidate of candidates) {
    const norm = rawCandidate
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ")
      .replace(/\s*\([^)]*\)\s*$/, "")
      .trim();

    if (!norm) continue;
    if (norm === "all" || norm === "all programs" || norm === "institution-wide") {
      return "ALL";
    }

    for (const spec of TIER1_CANONICAL_PROGRAMS) {
      if (spec.code.toLowerCase() === norm) return spec.code;
      if (spec.programName.toLowerCase() === rawCandidate.trim().toLowerCase()) {
        return spec.code;
      }
      if (spec.aliases.some((alias) => alias === norm)) {
        return spec.code;
      }
      if (
        spec.majorName &&
        norm.includes(spec.majorName.toLowerCase()) &&
        (norm.includes(spec.degreeName.toLowerCase()) ||
          norm.startsWith(spec.code.split("-")[0].toLowerCase()))
      ) {
        return spec.code;
      }
    }
  }

  return null;
}

export function getTier1ProgramSpec(code: string): Tier1ProgramSpec | null {
  return (
    TIER1_CANONICAL_PROGRAMS.find(
      (p) => p.code.toLowerCase() === code.trim().toLowerCase(),
    ) ?? null
  );
}

/**
 * Distributes an integer total across the 16 canonical programs proportionally
 * to their weights using largest-remainder allocation so per-program rows sum
 * EXACTLY to the institutional total (zero rounding drift).
 */
function allocateAcrossPrograms(
  total: number,
  weights: readonly number[],
): number[] {
  const safeTotal = Math.max(0, Math.round(total));
  const weightSum = weights.reduce((acc, w) => acc + w, 0) || 1;
  const rawShares = weights.map((w) => (safeTotal * w) / weightSum);
  const floors = rawShares.map((s) => Math.floor(s));
  let remainder = safeTotal - floors.reduce((acc, f) => acc + f, 0);

  const indexed = rawShares.map((s, idx) => ({
    idx,
    frac: s - floors[idx],
  }));
  indexed.sort((a, b) => b.frac - a.frac || a.idx - b.idx);

  for (let i = 0; i < remainder && i < indexed.length; i++) {
    floors[indexed[i].idx] += 1;
  }
  return floors;
}

/**
 * Generates the deterministic Client-Calibrated Tier 1 Institutional Baseline
 * covering 6 Academic Years x 2 Semesters = 12 time points (AY 2020-2021 to
 * AY 2025-2026) across all 16 official EARIST Graduate School programs.
 *
 * Calibrated strictly to Graduate School Office verbal operational estimates:
 * - Total enrolled students per semester: ~455-545 (centered near ~500 in 1st Sem)
 * - Entrance exam applicants: average ~200-250 per term (~42-46% of enrollees)
 * - WCE takers: capped strictly at <= 200 pax per term
 * - WCE pass rate: ~95% (~5% failure probability)
 * - Thesis completions: zero permanent thesis failure (re-defense policy);
 *   follows post-WCE completion throughput with realistic cycle lag.
 */
export function generateCalibratedTier1Baseline(): Tier1HistoricalRow[] {
  const rand = mulberry32(20261207);
  const academicYears = [
    "2020-2021",
    "2021-2022",
    "2022-2023",
    "2023-2024",
    "2024-2025",
    "2025-2026",
  ] as const;
  const terms: readonly Tier1TermLabel[] = ["1st Semester", "2nd Semester"];

  const rows: Tier1HistoricalRow[] = [];

  // Per-program slight growth multipliers so Program Growth Outlook shows
  // realistic differentiation (e.g., MBA, MAEd-AS, MPA, Ed.D.-EM trending up).
  const programMomentum: Record<string, number> = {
    "Ed.D.-EM": 0.022,
    "PhD-IP": 0.012,
    DPA: 0.014,
    DBA: 0.018,
    "MAEd-AS": 0.024,
    "MAEd-GC": 0.015,
    "MAEd-SpEd": 0.026,
    "MAIE-HRM": 0.008,
    MBA: 0.028,
    MPA: 0.019,
    "MAT-Sci": 0.011,
    "MAT-Math": 0.014,
    "MAT-Elex": 0.004,
    "MAT-Elec": 0.005,
    MAIP: 0.016,
    MSM: 0.006,
  };

  let stepIdx = 0;
  for (let ayIdx = 0; ayIdx < academicYears.length; ayIdx++) {
    const academicYear = academicYears[ayIdx];

    for (const term of terms) {
      const isFirstSem = term === "1st Semester";
      // Gradual post-2020 institutional growth (+~3.0% per AY) + realistic
      // 1st Sem vs 2nd Sem seasonal cycle + small Gaussian variance.
      const trendFactor = 1 + ayIdx * 0.029;
      const seasonalEnrollee = isFirstSem ? 1.045 : 0.955;
      const seasonalApplicant = isFirstSem ? 1.07 : 0.93;

      const totalEnrolled = clampInt(
        462 * trendFactor * seasonalEnrollee + nextNormal(rand) * 9,
        410,
        565,
      );

      // Client parameter: average entrance applicants ~200-250 per term
      // (e.g., ~200-248 intake alongside continuing graduate students).
      const totalApplicants = clampInt(
        208 * trendFactor * seasonalApplicant + nextNormal(rand) * 7,
        182,
        262,
      );

      // Attendance rate ~91.5%-94.5% of registered applicants
      const examineeRatio = 0.93 + nextNormal(rand) * 0.011;
      const totalExaminees = clampInt(
        totalApplicants * examineeRatio,
        Math.floor(totalApplicants * 0.87),
        totalApplicants,
      );

      // Entrance exam pass rate ~81.5%-86.5%
      const entrancePassRatio = 0.842 + ayIdx * 0.003 + nextNormal(rand) * 0.014;
      const totalEntrancePassers = clampInt(
        totalExaminees * entrancePassRatio,
        Math.floor(totalExaminees * 0.75),
        totalExaminees,
      );

      // Client parameter: WCE max 200 pax per term, ~5% failure (~95% pass rate)
      const wceSeasonal = isFirstSem ? 0.96 : 1.04;
      const totalWceTakers = clampInt(
        152 * trendFactor * wceSeasonal + nextNormal(rand) * 6,
        125,
        198,
      );
      const wcePassRatio = 0.95 + nextNormal(rand) * 0.009;
      const totalWcePassers = clampInt(
        totalWceTakers * wcePassRatio,
        Math.floor(totalWceTakers * 0.91),
        Math.min(totalWceTakers, Math.ceil(totalWceTakers * 0.985)),
      );

      // Client parameter: zero permanent thesis failure (re-defense policy).
      // Completions track post-WCE pipeline with realistic thesis/re-defense cycle lag.
      const thesisSeasonal = isFirstSem ? 0.94 : 1.06;
      const totalCompletedTheses = clampInt(
        104 * trendFactor * thesisSeasonal + nextNormal(rand) * 5,
        82,
        158,
      );

      // Dynamic program weights incorporate per-program momentum + gentle jitter
      const dynamicWeights = TIER1_CANONICAL_PROGRAMS.map((spec) => {
        const mom = programMomentum[spec.code] ?? 0.012;
        const jitter = 1 + nextNormal(rand) * 0.035;
        return Math.max(0.01, spec.shareWeight * (1 + mom * ayIdx) * jitter);
      });

      const enrolledAlloc = allocateAcrossPrograms(totalEnrolled, dynamicWeights);
      const applicantAlloc = allocateAcrossPrograms(totalApplicants, dynamicWeights);
      const examineeAlloc = allocateAcrossPrograms(totalExaminees, dynamicWeights);
      const passerAlloc = allocateAcrossPrograms(totalEntrancePassers, dynamicWeights);
      const wceTakerAlloc = allocateAcrossPrograms(totalWceTakers, dynamicWeights);
      const thesisAlloc = allocateAcrossPrograms(
        totalCompletedTheses,
        dynamicWeights,
      );

      // Model each WCE examinee with ~5% failure probability (~95% pass rate)
      // using a deterministic seeded Bernoulli draw so even smaller programs
      // (~5-9 takers/term) reflect realistic occasional non-passers rather than
      // deterministic rounding to 100% every term.
      const termWcePassProb = Math.max(
        0.92,
        Math.min(0.975, 0.95 + nextNormal(rand) * 0.008),
      );
      const wcePasserAlloc = wceTakerAlloc.map((takers) => {
        let passed = 0;
        for (let k = 0; k < takers; k++) {
          if (rand() < termWcePassProb) passed += 1;
        }
        return passed;
      });
      void totalWcePassers;

      TIER1_CANONICAL_PROGRAMS.forEach((spec, i) => {
        const applicants = applicantAlloc[i];
        const examinees = Math.min(applicants, examineeAlloc[i]);
        const passers = Math.min(examinees, passerAlloc[i]);
        const wceTakers = wceTakerAlloc[i];
        const wcePassers = Math.min(wceTakers, wcePasserAlloc[i]);

        rows.push({
          academicYear,
          term,
          program: spec.code,
          entranceApplicants: applicants,
          entranceExaminees: examinees,
          entrancePassers: passers,
          enrolledStudents: enrolledAlloc[i],
          wceTakers,
          wcePassers,
          completedTheses: thesisAlloc[i],
          source: "CALIBRATED_BASELINE",
        });
      });

      stepIdx += 1;
    }
  }

  void stepIdx;
  return rows;
}

export function serializeTier1Csv(rows: readonly Tier1HistoricalRow[]): string {
  const header = TIER1_CSV_HEADERS.join(",");
  const lines = rows.map((r) =>
    [
      r.academicYear,
      r.term,
      r.program,
      r.entranceApplicants ?? "",
      r.entranceExaminees ?? "",
      r.entrancePassers ?? "",
      r.enrolledStudents ?? "",
      r.wceTakers ?? "",
      r.wcePassers ?? "",
      r.completedTheses ?? "",
    ].join(","),
  );
  return `${header}\n${lines.join("\n")}\n`;
}

function splitCsvLine(line: string): string[] {
  const values: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      values.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  values.push(current.trim());
  return values;
}

function parseOptionalNonNegInt(
  raw: string | undefined,
  fieldLabel: string,
  lineNum: number,
  warnings: string[],
): number | null {
  const cleaned = (raw ?? "").trim();
  if (cleaned === "" || cleaned === "-" || cleaned.toLowerCase() === "n/a") {
    return null;
  }
  const normalized = cleaned.replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    warnings.push(
      `Row ${lineNum}: invalid numeric value "${cleaned}" in "${fieldLabel}" (treated as blank).`,
    );
    return null;
  }
  const parsed = Math.round(Number(normalized));
  if (!Number.isFinite(parsed) || parsed < 0) {
    warnings.push(
      `Row ${lineNum}: negative value in "${fieldLabel}" (treated as blank).`,
    );
    return null;
  }
  return parsed;
}

function normalizeTermLabel(raw: string): Tier1TermLabel | null {
  const norm = raw.trim().toLowerCase();
  if (
    norm === "1st semester" ||
    norm === "1st sem" ||
    norm === "first semester" ||
    norm === "sem 1" ||
    norm === "1"
  ) {
    return "1st Semester";
  }
  if (
    norm === "2nd semester" ||
    norm === "2nd sem" ||
    norm === "second semester" ||
    norm === "sem 2" ||
    norm === "2"
  ) {
    return "2nd Semester";
  }
  if (norm === "annual" || norm === "full year" || norm === "yearly") {
    return "Annual";
  }
  return null;
}

/**
 * Parses and validates a Proposal Section 6 Tier 1 CSV payload.
 * Preserves blank cells as `null` (Blank vs. Zero Rule) so missing historical
 * metrics never distort statistical trends.
 */
export function parseTier1Csv(
  csvText: string,
  source: "CALIBRATED_BASELINE" | "CUSTOM_CSV" = "CUSTOM_CSV",
): Tier1CsvParseResult {
  const cleaned = csvText.replace(/^\uFEFF/, "").trim();
  if (!cleaned) {
    throw new Error("CSV file is empty.");
  }

  const rawLines = cleaned
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (rawLines.length < 2) {
    throw new Error(
      "CSV must include a header row and at least one historical data row.",
    );
  }

  const headerCells = splitCsvLine(rawLines[0]).map((h) =>
    h.toLowerCase().replace(/\s+/g, "_"),
  );

  const indexOf = (name: string) => headerCells.indexOf(name);
  const ayIdx = indexOf("academic_year");
  const termIdx = indexOf("term");
  const programIdx = indexOf("program");

  if (ayIdx === -1 || termIdx === -1 || programIdx === -1) {
    throw new Error(
      'CSV header must contain required columns: "academic_year", "term", and "program".',
    );
  }

  const idxApplicants = indexOf("entrance_applicants");
  const idxExaminees = indexOf("entrance_examinees");
  const idxPassers = indexOf("entrance_passers");
  const idxEnrolled = indexOf("enrolled_students");
  const idxWceTakers = indexOf("wce_takers");
  const idxWcePassers = indexOf("wce_passers");
  const idxTheses = indexOf("completed_theses");

  const warnings: string[] = [];
  const rows: Tier1HistoricalRow[] = [];
  const periodSet = new Set<string>();
  const programSet = new Set<string>();

  for (let i = 1; i < rawLines.length; i++) {
    const lineNum = i + 1;
    const cells = splitCsvLine(rawLines[i]);
    const ayRaw = (cells[ayIdx] ?? "").trim();
    const termRaw = (cells[termIdx] ?? "").trim();
    const programRaw = (cells[programIdx] ?? "").trim();

    if (!/^\d{4}\s*[-–]\s*\d{4}$/.test(ayRaw)) {
      warnings.push(
        `Row ${lineNum}: skipped invalid academic_year "${ayRaw}" (expected YYYY-YYYY).`,
      );
      continue;
    }
    const [y1, y2] = ayRaw.split(/[-–]/).map((s) => Number(s.trim()));
    if (y2 !== y1 + 1) {
      warnings.push(
        `Row ${lineNum}: skipped non-consecutive academic_year "${ayRaw}".`,
      );
      continue;
    }
    const academicYear = `${y1}-${y2}`;

    const term = normalizeTermLabel(termRaw);
    if (!term) {
      warnings.push(
        `Row ${lineNum}: skipped unrecognized term "${termRaw}" (use "1st Semester", "2nd Semester", or "Annual").`,
      );
      continue;
    }

    const program = resolveTier1ProgramCode({ raw: programRaw });
    if (!program) {
      warnings.push(
        `Row ${lineNum}: skipped unrecognized EARIST program "${programRaw}".`,
      );
      continue;
    }

    const entranceApplicants =
      idxApplicants >= 0
        ? parseOptionalNonNegInt(
            cells[idxApplicants],
            "entrance_applicants",
            lineNum,
            warnings,
          )
        : null;
    const entranceExaminees =
      idxExaminees >= 0
        ? parseOptionalNonNegInt(
            cells[idxExaminees],
            "entrance_examinees",
            lineNum,
            warnings,
          )
        : null;
    const entrancePassers =
      idxPassers >= 0
        ? parseOptionalNonNegInt(
            cells[idxPassers],
            "entrance_passers",
            lineNum,
            warnings,
          )
        : null;
    const enrolledStudents =
      idxEnrolled >= 0
        ? parseOptionalNonNegInt(
            cells[idxEnrolled],
            "enrolled_students",
            lineNum,
            warnings,
          )
        : null;
    const wceTakers =
      idxWceTakers >= 0
        ? parseOptionalNonNegInt(
            cells[idxWceTakers],
            "wce_takers",
            lineNum,
            warnings,
          )
        : null;
    const wcePassers =
      idxWcePassers >= 0
        ? parseOptionalNonNegInt(
            cells[idxWcePassers],
            "wce_passers",
            lineNum,
            warnings,
          )
        : null;
    const completedTheses =
      idxTheses >= 0
        ? parseOptionalNonNegInt(
            cells[idxTheses],
            "completed_theses",
            lineNum,
            warnings,
          )
        : null;

    if (
      entrancePassers !== null &&
      entranceExaminees !== null &&
      entrancePassers > entranceExaminees
    ) {
      warnings.push(
        `Row ${lineNum}: entrance_passers (${entrancePassers}) exceeded entrance_examinees (${entranceExaminees}); clamped to examinees.`,
      );
    }
    if (
      wcePassers !== null &&
      wceTakers !== null &&
      wcePassers > wceTakers
    ) {
      warnings.push(
        `Row ${lineNum}: wce_passers (${wcePassers}) exceeded wce_takers (${wceTakers}); clamped to takers.`,
      );
    }

    rows.push({
      academicYear,
      term,
      program,
      entranceApplicants,
      entranceExaminees,
      entrancePassers:
        entrancePassers !== null && entranceExaminees !== null
          ? Math.min(entrancePassers, entranceExaminees)
          : entrancePassers,
      enrolledStudents,
      wceTakers,
      wcePassers:
        wcePassers !== null && wceTakers !== null
          ? Math.min(wcePassers, wceTakers)
          : wcePassers,
      completedTheses,
      source,
    });

    periodSet.add(`${academicYear}|${term}`);
    programSet.add(program);
  }

  if (rows.length === 0) {
    throw new Error(
      "No valid Tier 1 rows could be parsed from the uploaded CSV.",
    );
  }

  return {
    rows,
    warnings,
    rowCount: rows.length,
    distinctPeriods: periodSet.size,
    distinctPrograms: programSet.size,
  };
}

/** Ensures the committed client-calibrated baseline CSV exists on disk. */
export function ensureCalibratedBaselineFile(): string {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(CALIBRATED_BASELINE_CSV_PATH)) {
    const rows = generateCalibratedTier1Baseline();
    fs.writeFileSync(
      CALIBRATED_BASELINE_CSV_PATH,
      serializeTier1Csv(rows),
      "utf-8",
    );
  }
  return CALIBRATED_BASELINE_CSV_PATH;
}

export function loadActiveTier1Dataset(): {
  mode: "CALIBRATED_BASELINE" | "CUSTOM_CSV";
  rows: Tier1HistoricalRow[];
  updatedAt: string;
} {
  ensureCalibratedBaselineFile();

  if (fs.existsSync(CUSTOM_UPLOADED_CSV_PATH)) {
    const stat = fs.statSync(CUSTOM_UPLOADED_CSV_PATH);
    const csv = fs.readFileSync(CUSTOM_UPLOADED_CSV_PATH, "utf-8");
    const parsed = parseTier1Csv(csv, "CUSTOM_CSV");
    return {
      mode: "CUSTOM_CSV",
      rows: parsed.rows,
      updatedAt: stat.mtime.toISOString(),
    };
  }

  const stat = fs.statSync(CALIBRATED_BASELINE_CSV_PATH);
  const csv = fs.readFileSync(CALIBRATED_BASELINE_CSV_PATH, "utf-8");
  const parsed = parseTier1Csv(csv, "CALIBRATED_BASELINE");
  return {
    mode: "CALIBRATED_BASELINE",
    rows: parsed.rows,
    updatedAt: stat.mtime.toISOString(),
  };
}

export function saveCustomTier1Csv(csvText: string): Tier1CsvParseResult {
  const parsed = parseTier1Csv(csvText, "CUSTOM_CSV");
  if (parsed.distinctPeriods < 3) {
    throw new Error(
      `At least 3 historical time periods are required for trend forecasting and walk-forward validation (found ${parsed.distinctPeriods}).`,
    );
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(
    CUSTOM_UPLOADED_CSV_PATH,
    serializeTier1Csv(parsed.rows),
    "utf-8",
  );
  return parsed;
}

export function resetToCalibratedTier1Baseline(): void {
  if (fs.existsSync(CUSTOM_UPLOADED_CSV_PATH)) {
    fs.unlinkSync(CUSTOM_UPLOADED_CSV_PATH);
  }
  ensureCalibratedBaselineFile();
}
