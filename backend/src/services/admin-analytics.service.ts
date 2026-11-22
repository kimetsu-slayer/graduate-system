import prisma from "../config/database";
import { AppError } from "../utils/AppError";
import {
  buildAvailablePeriodOptions,
  describeCurrentAcademicPeriod,
  isDateWithinWindow,
  resolveAnalyticsDateWindow,
  toManilaMonthBucket,
  type AcademicPeriodOption,
  type AcademicYearCycleConfig,
  type ResolvedDateWindow,
} from "./academic-year-cycle.rules";
import { loadAcademicYearCycleConfig } from "./academic-year-cycle.service";
import { hasEffectiveExamPass } from "./exam-effective-result.rules";
import {
  averageNumbers,
  computeResidencyRisk,
  detectThesisPendingBlocker,
  extractDynamicExamScorePercentages,
  formatDefenseOutcomeLabel,
  formatThesisStageLabel,
  formatThesisStatusLabel,
  isValidReportKey,
  resolveStudentCompExamOutcome,
  resolveThesisProgressBucket,
  round1,
  safePercent,
  type AnalyticsDegreeLevel,
  type AnalyticsReportKey,
} from "./admin-analytics.rules";

export interface AnalyticsQueryFilters {
  period?: string;
  dateFrom?: string;
  dateTo?: string;
  degreeLevel?: string;
  programId?: string;
}

export interface AnalyticsProgramRef {
  id: string;
  programCode: string;
  programName: string;
  degreeLevel: AnalyticsDegreeLevel;
}

export interface AnalyticsKpiItem {
  id: string;
  label: string;
  value: string;
  sublabel: string;
}

export interface EntranceProgramPerformance {
  programId: string;
  programCode: string;
  programName: string;
  degreeLevel: AnalyticsDegreeLevel;
  applicants: number;
  examinees: number;
  passed: number;
  passedReconsidered: number;
  failed: number;
  pendingEvaluation: number;
  missed: number;
  enrolled: number;
  passRate: number;
  avgMcqPercent: number | null;
  avgEssayPercent: number | null;
  avgTotalPercent: number | null;
}

export interface CompExamProgramSummary {
  programId: string;
  programCode: string;
  programName: string;
  degreeLevel: AnalyticsDegreeLevel;
  examinees: number;
  passed: number;
  failed: number;
  dismissed: number;
  pending: number;
  passRate: number;
}

export interface DefenseStageSuccessRow {
  stage: "TITLE" | "PROPOSAL" | "FINAL";
  stageLabel: string;
  totalConcluded: number;
  passed: number;
  redefenseRequired: number;
  revisionOrFailed: number;
  passRate: number;
}

export interface AnalyticsDashboardPayload {
  meta: {
    cycleConfig: AcademicYearCycleConfig;
    activeAcademicYearLabel: string;
    activeAcademicYearRange: string;
    availablePeriods: AcademicPeriodOption[];
    programs: AnalyticsProgramRef[];
    appliedFilters: {
      period: string;
      periodLabel: string;
      dateFrom: string | null;
      dateTo: string | null;
      degreeLevel: "ALL" | AnalyticsDegreeLevel;
      programId: string;
      programLabel: string;
    };
    generatedAt: string;
  };
  kpis: AnalyticsKpiItem[];
  entranceEvaluation: {
    summary: {
      totalApplicants: number;
      totalExaminees: number;
      scoredExaminees: number;
      passed: number;
      passedReconsidered: number;
      failed: number;
      pendingEvaluation: number;
      missed: number;
      promotedToEnrolled: number;
      passRate: number;
      averageScorePercent: number | null;
      averageMcqPercent: number | null;
      averageEssayPercent: number | null;
      highestPassingProgram: {
        programCode: string;
        programName: string;
        passRate: number;
        scoredExaminees: number;
      } | null;
    };
    monthlyTrend: Array<{
      monthKey: string;
      label: string;
      applicants: number;
      examinees: number;
      enrolled: number;
    }>;
    passFailBreakdown: {
      passed: number;
      passedReconsidered: number;
      failed: number;
      pendingEvaluation: number;
      missed: number;
    };
    programPerformance: EntranceProgramPerformance[];
  };
  comprehensiveExam: {
    summary: {
      totalExaminees: number;
      totalAttempts: number;
      passed: number;
      failedRetakeEligible: number;
      dismissedThirdAttempt: number;
      pending: number;
      passRate: number;
    };
    byProgram: CompExamProgramSummary[];
    historicalTrend: Array<{
      monthKey: string;
      label: string;
      attempts: number;
      passed: number;
      failed: number;
    }>;
    attemptBreakdown: Array<{
      attemptNumber: number;
      label: string;
      total: number;
      passed: number;
      failed: number;
      pending: number;
    }>;
  };
  thesisProgress: {
    stageCounts: {
      title: number;
      proposal: number;
      final: number;
      completed: number;
    };
    defenseSuccessRates: DefenseStageSuccessRow[];
    operationalMetrics: {
      activeStudents: number;
      completedCount: number;
      averageCompletionDays: number | null;
      delayedStudentsCount: number;
      approachingLimitCount: number;
      overstayingCount: number;
      pendingRequirementsCount: number;
    };
  };
}

export interface AnalyticsReportColumn {
  key: string;
  label: string;
}

export interface AnalyticsReportPayload {
  reportKey: AnalyticsReportKey;
  title: string;
  description: string;
  generatedAt: string;
  appliedFilters: AnalyticsDashboardPayload["meta"]["appliedFilters"];
  columns: AnalyticsReportColumn[];
  rows: Array<Record<string, string | number | null>>;
  totalRows: number;
}

function formatFullName(user: {
  firstName: string;
  lastName: string;
}): string {
  return [user.firstName, user.lastName]
    .map((p) => (p ?? "").trim())
    .filter(Boolean)
    .join(" ");
}

function formatShortDate(date: Date | null | undefined): string {
  if (!date || !(date instanceof Date) || !Number.isFinite(date.getTime())) {
    return "—";
  }
  return date.toLocaleDateString("en-US", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function normalizeDegreeLevelFilter(
  raw: string | undefined,
): "ALL" | AnalyticsDegreeLevel {
  const upper = String(raw ?? "ALL").trim().toUpperCase();
  if (upper === "MASTERS" || upper === "DOCTORAL") return upper;
  return "ALL";
}

function shortProgramCode(program: {
  programCode: string | null;
  majorName?: string | null;
  programName: string;
}): string {
  const code = (program.programCode ?? "").trim();
  if (code) return code;
  return program.programName.length > 18
    ? `${program.programName.slice(0, 16)}…`
    : program.programName;
}

/**
 * Build a distinct, readable short chart label for every active program.
 * When multiple active programs share the same `programCode` (e.g. MAEd, MAT,
 * or future multi-major programs), automatically appends the `majorName` from DB
 * so every program renders distinctly without hardcoding any program list.
 */
function buildDistinctProgramLabels(
  programs: Array<{
    id: string;
    programCode: string | null;
    majorName: string | null;
    programName: string;
  }>,
): Map<string, string> {
  const codeCounts = new Map<string, number>();
  for (const p of programs) {
    const code = shortProgramCode(p).toLowerCase();
    codeCounts.set(code, (codeCounts.get(code) ?? 0) + 1);
  }

  const labels = new Map<string, string>();
  for (const p of programs) {
    const baseCode = shortProgramCode(p);
    const isShared = (codeCounts.get(baseCode.toLowerCase()) ?? 0) > 1;
    const major = (p.majorName ?? "").trim();

    if (isShared && major) {
      const compactMajor = major
        .replace(/\band\b/gi, "&")
        .replace(/Technology/gi, "Tech")
        .replace(/Administration/gi, "Admin")
        .replace(/\s+/g, " ")
        .trim();
      const combined = `${baseCode} - ${compactMajor}`;
      labels.set(
        p.id,
        combined.length > 32 ? `${combined.slice(0, 30)}…` : combined,
      );
    } else {
      labels.set(p.id, baseCode);
    }
  }
  return labels;
}

export class AdminAnalyticsService {
  private async loadSharedSnapshot(rawFilters: AnalyticsQueryFilters) {
    const [{ config: cycleConfig }, allPrograms, allStudents, allExamApps, allCompRecords, allThesisRecords, allConclusions, allPanelists] =
      await Promise.all([
        loadAcademicYearCycleConfig(),
        prisma.program.findMany({
          where: { isActive: true },
          orderBy: [{ programType: "asc" }, { programName: "asc" }],
          select: {
            id: true,
            programCode: true,
            majorName: true,
            programName: true,
            programType: true,
            maxResidencyYears: true,
            examMcqTotal: true,
            examEssayTotal: true,
          },
        }),
        prisma.student.findMany({
          include: {
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                isActive: true,
              },
            },
            program: {
              select: {
                id: true,
                programCode: true,
                programName: true,
                programType: true,
                maxResidencyYears: true,
                examMcqTotal: true,
                examEssayTotal: true,
              },
            },
            residencyTracking: true,
            adviserAssignments: {
              where: { isActive: true },
              include: {
                adviser: {
                  select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                  },
                },
              },
              orderBy: { assignedDate: "desc" },
            },
            adviserRequests: {
              where: {
                status: "PENDING",
              },
              select: { id: true, status: true },
            },
          },
        }),
        prisma.entranceExamApplication.findMany({
          include: {
            student: {
              include: {
                user: {
                  select: {
                    firstName: true,
                    lastName: true,
                  },
                },
              },
            },
            program: {
              select: {
                id: true,
                programCode: true,
                programName: true,
                programType: true,
                examMcqTotal: true,
                examEssayTotal: true,
              },
            },
            score: true,
            resultDecision: true,
          },
          orderBy: [{ createdAt: "desc" }],
        }),
        prisma.compExamRecord.findMany({
          include: {
            student: {
              include: {
                user: {
                  select: {
                    firstName: true,
                    lastName: true,
                  },
                },
                program: {
                  select: {
                    id: true,
                    programCode: true,
                    programName: true,
                    programType: true,
                  },
                },
              },
            },
          },
          orderBy: [{ createdAt: "desc" }],
        }),
        prisma.thesisRecord.findMany({
          include: {
            student: {
              include: {
                user: {
                  select: {
                    firstName: true,
                    lastName: true,
                  },
                },
                program: {
                  select: {
                    id: true,
                    programCode: true,
                    programName: true,
                    programType: true,
                  },
                },
              },
            },
            thesisTitles: {
              orderBy: [{ isSelected: "desc" }, { createdAt: "desc" }],
            },
            assignment: {
              include: {
                adviser: {
                  select: {
                    firstName: true,
                    lastName: true,
                  },
                },
              },
            },
            defenseSchedules: {
              include: { conclusion: true },
              orderBy: { createdAt: "desc" },
            },
            defenseConclusions: {
              include: {
                schedule: { select: { defenseType: true, defenseDate: true } },
              },
              orderBy: { concludedAt: "desc" },
            },
          },
        }),
        prisma.defenseConclusion.findMany({
          include: {
            schedule: {
              select: {
                defenseType: true,
                defenseDate: true,
              },
            },
            thesis: {
              include: {
                student: {
                  include: {
                    program: {
                      select: {
                        id: true,
                        programType: true,
                      },
                    },
                  },
                },
              },
            },
          },
        }),
        prisma.panelist.findMany({
          where: { isActive: true, isExternal: false },
          include: {
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                isActive: true,
                adviserAssignments: {
                  where: { isActive: true },
                  include: {
                    student: {
                      include: {
                        user: {
                          select: {
                            firstName: true,
                            lastName: true,
                          },
                        },
                        program: {
                          select: {
                            id: true,
                            programCode: true,
                            programName: true,
                            programType: true,
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          orderBy: { user: { lastName: "asc" } },
        }),
      ]);

    const windowRes = resolveAnalyticsDateWindow(
      {
        period: rawFilters.period,
        dateFrom: rawFilters.dateFrom,
        dateTo: rawFilters.dateTo,
      },
      cycleConfig,
    );
    if (!windowRes.ok) {
      throw new AppError(windowRes.error, 400);
    }
    const dateWindow: ResolvedDateWindow = windowRes.window;

    const degreeLevel = normalizeDegreeLevelFilter(rawFilters.degreeLevel);
    const requestedProgramId = String(rawFilters.programId ?? "ALL").trim() || "ALL";
    const selectedProgram =
      requestedProgramId === "ALL"
        ? null
        : allPrograms.find((p) => p.id === requestedProgramId) ?? null;

    if (requestedProgramId !== "ALL" && !selectedProgram) {
      throw new AppError("Selected program was not found.", 404);
    }

    const matchesProgramScope = (program: {
      id: string;
      programType: AnalyticsDegreeLevel;
    }): boolean => {
      if (degreeLevel !== "ALL" && program.programType !== degreeLevel) {
        return false;
      }
      if (selectedProgram && program.id !== selectedProgram.id) {
        return false;
      }
      return true;
    };

    // Collect all real record dates for dynamic period options
    const allRecordDates: Date[] = [];
    for (const s of allStudents) allRecordDates.push(s.createdAt);
    for (const a of allExamApps) allRecordDates.push(a.examDate ?? a.createdAt);
    for (const c of allCompRecords) allRecordDates.push(c.examDate ?? c.createdAt);
    for (const t of allThesisRecords) allRecordDates.push(t.createdAt);
    for (const con of allConclusions) allRecordDates.push(con.concludedAt);

    const now = new Date();
    const availablePeriods = buildAvailablePeriodOptions(allRecordDates, cycleConfig, now);
    const currentPeriod = describeCurrentAcademicPeriod(cycleConfig, now);

    const programLabelById = buildDistinctProgramLabels(allPrograms);

    const programs: AnalyticsProgramRef[] = allPrograms.map((p) => ({
      id: p.id,
      programCode: programLabelById.get(p.id) ?? shortProgramCode(p),
      programName: p.programName,
      degreeLevel: p.programType,
    }));

    const appliedFilters: AnalyticsDashboardPayload["meta"]["appliedFilters"] = {
      period: dateWindow.periodValue,
      periodLabel: dateWindow.periodLabel,
      dateFrom: dateWindow.startDateIso,
      dateTo: dateWindow.endDateIso,
      degreeLevel,
      programId: selectedProgram ? selectedProgram.id : "ALL",
      programLabel: selectedProgram
        ? selectedProgram.programName
        : degreeLevel === "ALL"
          ? "All Graduate Programs"
          : degreeLevel === "MASTERS"
            ? "All Master's Programs"
            : "All Doctoral Programs",
    };

    // Scope students, exam apps, comp exam records, thesis records, conclusions
    const scopedPrograms = allPrograms.filter((p) => matchesProgramScope(p));
    const scopedStudents = allStudents.filter((s) => matchesProgramScope(s.program));

    // Latest non-cancelled/non-rescheduled exam application per student (within scope & window)
    const activeStatuses = new Set([
      "PENDING",
      "APPROVED",
      "TAKEN",
      "PASSED",
      "FAILED",
      "DISQUALIFIED",
      "APPEALED",
      "MISSED",
    ]);

    const scopedExamAppsInWindow = allExamApps.filter((app) => {
      if (!matchesProgramScope(app.program)) return false;
      if (!activeStatuses.has(app.status)) return false;
      const anchor = app.examDate ?? app.createdAt;
      return isDateWithinWindow(anchor, dateWindow);
    });

    // Deduplicate to latest active application per student for applicant-level metrics
    const latestExamAppByStudent = new Map<string, (typeof scopedExamAppsInWindow)[number]>();
    for (const app of scopedExamAppsInWindow) {
      const existing = latestExamAppByStudent.get(app.studentId);
      if (!existing || app.createdAt.getTime() > existing.createdAt.getTime()) {
        latestExamAppByStudent.set(app.studentId, app);
      }
    }

    // Applicants in scope: students who entered through the applicant/exam path
    // (either currently APPLICANT, have a pinnacleApplicantId, or have an exam application)
    const examStudentIds = new Set(allExamApps.map((a) => a.studentId));
    const scopedApplicantsInWindow = scopedStudents.filter((s) => {
      const isApplicantOrigin =
        s.admissionStatus === "APPLICANT" ||
        Boolean(s.pinnacleApplicantId) ||
        examStudentIds.has(s.id);
      if (!isApplicantOrigin) return false;
      const latestApp = latestExamAppByStudent.get(s.id);
      const anchor = latestApp ? latestApp.examDate ?? latestApp.createdAt : s.createdAt;
      return isDateWithinWindow(anchor, dateWindow);
    });

    // Comp exam records in scope & window
    const scopedCompRecordsInWindow = allCompRecords.filter((rec) => {
      if (!matchesProgramScope(rec.student.program)) return false;
      const anchor = rec.examDate ?? rec.createdAt;
      return isDateWithinWindow(anchor, dateWindow);
    });

    // Group latest thesis record per student (preserving buildThesisPipeline semantics)
    const latestThesisByStudent = new Map<string, (typeof allThesisRecords)[number]>();
    for (const rec of allThesisRecords) {
      if (!matchesProgramScope(rec.student.program)) continue;
      const current = latestThesisByStudent.get(rec.studentId);
      if (
        !current ||
        rec.createdAt.getTime() > current.createdAt.getTime() ||
        (rec.createdAt.getTime() === current.createdAt.getTime() && rec.id > current.id)
      ) {
        latestThesisByStudent.set(rec.studentId, rec);
      }
    }

    const scopedLatestThesisInWindow = Array.from(latestThesisByStudent.values()).filter(
      (rec) => {
        const latestConcluded = rec.defenseConclusions[0]?.concludedAt ?? null;
        const anchor = latestConcluded ?? rec.createdAt;
        return (
          isDateWithinWindow(rec.createdAt, dateWindow) ||
          (latestConcluded !== null && isDateWithinWindow(anchor, dateWindow))
        );
      },
    );

    const scopedConclusionsInWindow = allConclusions.filter((con) => {
      if (!matchesProgramScope(con.thesis.student.program)) return false;
      return isDateWithinWindow(con.concludedAt, dateWindow);
    });

    return {
      now,
      cycleConfig,
      currentPeriod,
      availablePeriods,
      programs,
      programLabelById,
      scopedPrograms,
      appliedFilters,
      dateWindow,
      scopedStudents,
      scopedApplicantsInWindow,
      latestExamAppByStudent,
      scopedExamAppsInWindow,
      scopedCompRecordsInWindow,
      scopedLatestThesisInWindow,
      scopedConclusionsInWindow,
      allPanelists,
      matchesProgramScope,
    };
  }

  async getAnalytics(
    rawFilters: AnalyticsQueryFilters = {},
  ): Promise<AnalyticsDashboardPayload> {
    const snap = await this.loadSharedSnapshot(rawFilters);

    // ── 1. Entrance Evaluation Analytics ───────────────────────────────────
    const studentById = new Map(snap.scopedStudents.map((s) => [s.id, s]));

    let passed = 0;
    let passedReconsidered = 0;
    let failed = 0;
    let pendingEvaluation = 0;
    let missed = 0;
    let totalExaminees = 0;
    let promotedToEnrolled = 0;

    const allTotalPercents: number[] = [];
    const allMcqPercents: number[] = [];
    const allEssayPercents: number[] = [];

    const monthlyEntranceMap = new Map<
      string,
      { monthKey: string; label: string; applicants: number; examinees: number; enrolled: number }
    >();

    const programPerfMap = new Map<
      string,
      {
        programId: string;
        programCode: string;
        programName: string;
        degreeLevel: AnalyticsDegreeLevel;
        applicants: number;
        examinees: number;
        passed: number;
        passedReconsidered: number;
        failed: number;
        pendingEvaluation: number;
        missed: number;
        enrolled: number;
        mcqPercents: number[];
        essayPercents: number[];
        totalPercents: number[];
      }
    >();

    for (const p of snap.scopedPrograms) {
      programPerfMap.set(p.id, {
        programId: p.id,
        programCode: snap.programLabelById.get(p.id) ?? shortProgramCode(p),
        programName: p.programName,
        degreeLevel: p.programType,
        applicants: 0,
        examinees: 0,
        passed: 0,
        passedReconsidered: 0,
        failed: 0,
        pendingEvaluation: 0,
        missed: 0,
        enrolled: 0,
        mcqPercents: [],
        essayPercents: [],
        totalPercents: [],
      });
    }

    const ensureMonthBucket = (date: Date) => {
      const b = toManilaMonthBucket(date);
      let row = monthlyEntranceMap.get(b.monthKey);
      if (!row) {
        row = { monthKey: b.monthKey, label: b.label, applicants: 0, examinees: 0, enrolled: 0 };
        monthlyEntranceMap.set(b.monthKey, row);
      }
      return row;
    };

    for (const applicant of snap.scopedApplicantsInWindow) {
      const latestApp = snap.latestExamAppByStudent.get(applicant.id);
      const anchorDate = latestApp ? latestApp.examDate ?? latestApp.createdAt : applicant.createdAt;
      const monthRow = ensureMonthBucket(anchorDate);
      monthRow.applicants += 1;

      const isPromoted =
        applicant.admissionStatus === "ENROLLED" ||
        applicant.admissionStatus === "GRADUATED";
      if (isPromoted) {
        promotedToEnrolled += 1;
        monthRow.enrolled += 1;
      }

      const progRow = programPerfMap.get(applicant.programId);
      if (progRow) {
        progRow.applicants += 1;
        if (isPromoted) progRow.enrolled += 1;
      }
    }

    for (const app of snap.latestExamAppByStudent.values()) {
      const anchorDate = app.examDate ?? app.createdAt;
      const monthRow = ensureMonthBucket(anchorDate);
      const progRow = programPerfMap.get(app.programId);

      const tookExam =
        app.status === "TAKEN" ||
        app.status === "PASSED" ||
        app.status === "FAILED" ||
        Boolean(app.finalizedAt) ||
        Boolean(app.score);

      if (tookExam) {
        totalExaminees += 1;
        monthRow.examinees += 1;
        if (progRow) progRow.examinees += 1;
      }

      if (app.status === "MISSED") {
        missed += 1;
        if (progRow) progRow.missed += 1;
      } else if (app.status === "PASSED") {
        passed += 1;
        if (progRow) progRow.passed += 1;
      } else if (app.status === "FAILED") {
        const reconsidered = hasEffectiveExamPass(app);
        if (reconsidered) {
          passedReconsidered += 1;
          if (progRow) progRow.passedReconsidered += 1;
        } else {
          failed += 1;
          if (progRow) progRow.failed += 1;
        }
      } else if (app.status === "TAKEN" || app.score?.status === "PENDING") {
        pendingEvaluation += 1;
        if (progRow) progRow.pendingEvaluation += 1;
      }

      if (app.score) {
        const pct = extractDynamicExamScorePercentages({
          scoringBasis: app.score.scoringBasis,
          multipleChoiceScore: app.score.multipleChoiceScore,
          essayScore: app.score.essayScore,
          totalScore: app.score.totalScore,
          programMcqTotal: app.program.examMcqTotal,
          programEssayTotal: app.program.examEssayTotal,
        });
        if (pct.mcqPercent !== null) {
          allMcqPercents.push(pct.mcqPercent);
          progRow?.mcqPercents.push(pct.mcqPercent);
        }
        if (pct.essayPercent !== null) {
          allEssayPercents.push(pct.essayPercent);
          progRow?.essayPercents.push(pct.essayPercent);
        }
        if (pct.totalPercent !== null) {
          allTotalPercents.push(pct.totalPercent);
          progRow?.totalPercents.push(pct.totalPercent);
        }
      }
    }

    const effectivePassed = passed + passedReconsidered;
    const scoredExaminees = effectivePassed + failed;
    const entrancePassRate = safePercent(effectivePassed, scoredExaminees);

    const programPerformance: EntranceProgramPerformance[] = Array.from(
      programPerfMap.values(),
    )
      .map((r) => {
        const scored = r.passed + r.passedReconsidered + r.failed;
        return {
          programId: r.programId,
          programCode: r.programCode,
          programName: r.programName,
          degreeLevel: r.degreeLevel,
          applicants: r.applicants,
          examinees: r.examinees,
          passed: r.passed,
          passedReconsidered: r.passedReconsidered,
          failed: r.failed,
          pendingEvaluation: r.pendingEvaluation,
          missed: r.missed,
          enrolled: r.enrolled,
          passRate: safePercent(r.passed + r.passedReconsidered, scored),
          avgMcqPercent: averageNumbers(r.mcqPercents),
          avgEssayPercent: averageNumbers(r.essayPercents),
          avgTotalPercent: averageNumbers(r.totalPercents),
        };
      })
      .sort((a, b) => b.applicants - a.applicants || a.programName.localeCompare(b.programName));

    const highestPassingCandidate = [...programPerformance]
      .filter((p) => p.passed + p.passedReconsidered + p.failed > 0)
      .sort(
        (a, b) =>
          b.passRate - a.passRate ||
          b.passed + b.passedReconsidered - (a.passed + a.passedReconsidered),
      )[0];

    const highestPassingProgram = highestPassingCandidate
      ? {
          programCode: highestPassingCandidate.programCode,
          programName: highestPassingCandidate.programName,
          passRate: highestPassingCandidate.passRate,
          scoredExaminees:
            highestPassingCandidate.passed +
            highestPassingCandidate.passedReconsidered +
            highestPassingCandidate.failed,
        }
      : null;

    const monthlyTrend = Array.from(monthlyEntranceMap.values()).sort((a, b) =>
      a.monthKey.localeCompare(b.monthKey),
    );

    // ── 2. Comprehensive Examination Analytics ─────────────────────────────
    const compAttemptsByStudent = new Map<
      string,
      typeof snap.scopedCompRecordsInWindow
    >();
    const compTrendMap = new Map<
      string,
      { monthKey: string; label: string; attempts: number; passed: number; failed: number }
    >();
    const attemptBuckets: Record<
      number,
      { total: number; passed: number; failed: number; pending: number }
    > = {
      1: { total: 0, passed: 0, failed: 0, pending: 0 },
      2: { total: 0, passed: 0, failed: 0, pending: 0 },
      3: { total: 0, passed: 0, failed: 0, pending: 0 },
    };

    for (const rec of snap.scopedCompRecordsInWindow) {
      const list = compAttemptsByStudent.get(rec.studentId) ?? [];
      list.push(rec);
      compAttemptsByStudent.set(rec.studentId, list);

      const b = toManilaMonthBucket(rec.examDate ?? rec.createdAt);
      let tRow = compTrendMap.get(b.monthKey);
      if (!tRow) {
        tRow = { monthKey: b.monthKey, label: b.label, attempts: 0, passed: 0, failed: 0 };
        compTrendMap.set(b.monthKey, tRow);
      }
      tRow.attempts += 1;
      if (rec.status === "PASSED") tRow.passed += 1;
      if (rec.status === "FAILED") tRow.failed += 1;

      const clampedAttempt = Math.min(3, Math.max(1, rec.attemptNumber));
      const aBucket = attemptBuckets[clampedAttempt];
      aBucket.total += 1;
      if (rec.status === "PASSED") aBucket.passed += 1;
      else if (rec.status === "FAILED") aBucket.failed += 1;
      else aBucket.pending += 1;
    }

    let compPassed = 0;
    let compFailedRetake = 0;
    let compDismissed = 0;
    let compPending = 0;

    const compProgramMap = new Map<string, CompExamProgramSummary>();
    for (const p of snap.scopedPrograms) {
      compProgramMap.set(p.id, {
        programId: p.id,
        programCode: snap.programLabelById.get(p.id) ?? shortProgramCode(p),
        programName: p.programName,
        degreeLevel: p.programType,
        examinees: 0,
        passed: 0,
        failed: 0,
        dismissed: 0,
        pending: 0,
        passRate: 0,
      });
    }

    for (const [studentId, attempts] of compAttemptsByStudent.entries()) {
      const resolved = resolveStudentCompExamOutcome(attempts);
      if (!resolved) continue;
      const program = attempts[0].student.program;
      let pRow = compProgramMap.get(program.id);
      if (!pRow) {
        pRow = {
          programId: program.id,
          programCode: snap.programLabelById.get(program.id) ?? shortProgramCode(program),
          programName: program.programName,
          degreeLevel: program.programType,
          examinees: 0,
          passed: 0,
          failed: 0,
          dismissed: 0,
          pending: 0,
          passRate: 0,
        };
        compProgramMap.set(program.id, pRow);
      }

      pRow.examinees += 1;
      if (resolved.category === "PASSED") {
        compPassed += 1;
        pRow.passed += 1;
      } else if (resolved.category === "DISMISSED_THIRD_ATTEMPT") {
        compDismissed += 1;
        pRow.dismissed += 1;
      } else if (resolved.category === "FAILED_RETAKE_ELIGIBLE") {
        compFailedRetake += 1;
        pRow.failed += 1;
      } else {
        compPending += 1;
        pRow.pending += 1;
      }
      void studentId;
    }

    const compByProgram = Array.from(compProgramMap.values())
      .map((p) => {
        const decided = p.passed + p.failed + p.dismissed;
        return {
          ...p,
          passRate: safePercent(p.passed, decided),
        };
      })
      .sort((a, b) => b.passRate - a.passRate || b.examinees - a.examinees);

    const compTotalExaminees = compAttemptsByStudent.size;
    const compDecided = compPassed + compFailedRetake + compDismissed;
    const compPassRate = safePercent(compPassed, compDecided);

    const historicalTrend = Array.from(compTrendMap.values()).sort((a, b) =>
      a.monthKey.localeCompare(b.monthKey),
    );

    const attemptBreakdown = [1, 2, 3].map((n) => ({
      attemptNumber: n,
      label: n === 1 ? "1st Attempt" : n === 2 ? "2nd Attempt" : "3rd Attempt",
      ...attemptBuckets[n],
    }));

    // ── 3. Thesis & Dissertation Progress Analytics ────────────────────────
    const stageCounts = { title: 0, proposal: 0, final: 0, completed: 0 };
    const completionDaysList: number[] = [];
    let pendingRequirementsCount = 0;

    for (const rec of snap.scopedLatestThesisInWindow) {
      const studentMeta = studentById.get(rec.studentId);
      const concludedFinalPass = rec.defenseConclusions.find(
        (c) =>
          c.schedule.defenseType === "FINAL_DEFENSE" && c.outcome === "PASSED",
      );

      const bucket = resolveThesisProgressBucket({
        stage: rec.stage,
        status: rec.status,
        admissionStatus: rec.student.admissionStatus,
        hasConcludedFinalPass: Boolean(concludedFinalPass),
      });

      if (bucket === "TITLE") stageCounts.title += 1;
      else if (bucket === "PROPOSAL") stageCounts.proposal += 1;
      else if (bucket === "FINAL") stageCounts.final += 1;
      else if (bucket === "COMPLETED") {
        stageCounts.completed += 1;
        if (concludedFinalPass) {
          const days = Math.max(
            0,
            (concludedFinalPass.concludedAt.getTime() - rec.createdAt.getTime()) /
              (24 * 60 * 60 * 1000),
          );
          completionDaysList.push(days);
        }
      }

      const stageDefenseType =
        rec.stage === "FINAL"
          ? "FINAL_DEFENSE"
          : rec.stage === "PROPOSAL"
            ? "PROPOSAL_DEFENSE"
            : "TITLE_DEFENSE";
      const hasScheduledForStage = rec.defenseSchedules.some(
        (ds) =>
          ds.defenseType === stageDefenseType &&
          (ds.sessionStatus === "SCHEDULED" ||
            ds.sessionStatus === "IN_PROGRESS" ||
            ds.sessionStatus === "AWAITING_CONCLUSION"),
      );

      const blocker = detectThesisPendingBlocker({
        bucket,
        stage: rec.stage,
        status: rec.status,
        hasActiveAdviser: Boolean(
          rec.assignmentId || (studentMeta?.adviserAssignments.length ?? 0) > 0,
        ),
        hasPendingAdviserRequest:
          (studentMeta?.adviserRequests.length ?? 0) > 0,
        hasScheduledDefenseForStage: hasScheduledForStage,
      });
      if (blocker) pendingRequirementsCount += 1;
    }

    // Defense success rates by stage (DefenseConclusion)
    const stageSuccessMap: Record<
      "TITLE" | "PROPOSAL" | "FINAL",
      { totalConcluded: number; passed: number; redefenseRequired: number; revisionOrFailed: number }
    > = {
      TITLE: { totalConcluded: 0, passed: 0, redefenseRequired: 0, revisionOrFailed: 0 },
      PROPOSAL: { totalConcluded: 0, passed: 0, redefenseRequired: 0, revisionOrFailed: 0 },
      FINAL: { totalConcluded: 0, passed: 0, redefenseRequired: 0, revisionOrFailed: 0 },
    };

    for (const con of snap.scopedConclusionsInWindow) {
      const stageKey =
        con.schedule.defenseType === "FINAL_DEFENSE"
          ? "FINAL"
          : con.schedule.defenseType === "PROPOSAL_DEFENSE"
            ? "PROPOSAL"
            : "TITLE";
      const row = stageSuccessMap[stageKey];
      row.totalConcluded += 1;
      if (con.outcome === "PASSED") row.passed += 1;
      else if (con.outcome === "REDEFENSE_REQUIRED") row.redefenseRequired += 1;
      else row.revisionOrFailed += 1;
    }

    const defenseSuccessRates: DefenseStageSuccessRow[] = (
      ["TITLE", "PROPOSAL", "FINAL"] as const
    ).map((stage) => {
      const row = stageSuccessMap[stage];
      return {
        stage,
        stageLabel: formatThesisStageLabel(stage),
        totalConcluded: row.totalConcluded,
        passed: row.passed,
        redefenseRequired: row.redefenseRequired,
        revisionOrFailed: row.revisionOrFailed,
        passRate: safePercent(row.passed, row.totalConcluded),
      };
    });

    // Delayed students (Max Residency risk among active enrolled students in scope)
    let approachingLimitCount = 0;
    let overstayingCount = 0;

    for (const s of snap.scopedStudents) {
      if (s.admissionStatus !== "ENROLLED") continue;
      const startDate =
        s.residencyTracking?.startDate ?? s.residencyStartDate ?? s.enrollmentDate;
      const risk = computeResidencyRisk({
        startDate,
        maxResidencyYears:
          s.residencyTracking?.maxYears ?? s.program.maxResidencyYears,
        degreeLevel: s.program.programType,
        now: snap.now,
      });
      if (!risk) continue;
      if (risk.status === "OVERSTAYING") overstayingCount += 1;
      else if (risk.status === "APPROACHING_LIMIT") approachingLimitCount += 1;
    }

    const delayedStudentsCount = approachingLimitCount + overstayingCount;
    const activeThesisStudents =
      stageCounts.title + stageCounts.proposal + stageCounts.final;

    // ── 4. Top 4 Truthful KPIs ─────────────────────────────────────────────
    const kpis: AnalyticsKpiItem[] = [
      {
        id: "total-applicants",
        label: "Total Applicants",
        value: String(snap.scopedApplicantsInWindow.length),
        sublabel: `${totalExaminees} examinees · ${promotedToEnrolled} enrolled`,
      },
      {
        id: "entrance-pass-rate",
        label: "Entrance Exam Pass Rate",
        value: scoredExaminees > 0 ? `${entrancePassRate.toFixed(1)}%` : "—",
        sublabel:
          scoredExaminees > 0
            ? `${effectivePassed} passed of ${scoredExaminees} scored`
            : "No scored examinees in period",
      },
      {
        id: "comp-exam-pass-rate",
        label: "Comprehensive Exam Pass Rate",
        value: compDecided > 0 ? `${compPassRate.toFixed(1)}%` : "—",
        sublabel:
          compDecided > 0
            ? `${compPassed} passed of ${compDecided} evaluated`
            : "No evaluated examinees in period",
      },
      {
        id: "thesis-progress",
        label: "Thesis & Dissertation Progress",
        value: String(activeThesisStudents + stageCounts.completed),
        sublabel: `${activeThesisStudents} active · ${stageCounts.completed} completed`,
      },
    ];

    return {
      meta: {
        cycleConfig: snap.cycleConfig,
        activeAcademicYearLabel: snap.currentPeriod.label,
        activeAcademicYearRange: snap.currentPeriod.rangeLabel,
        availablePeriods: snap.availablePeriods,
        programs: snap.programs,
        appliedFilters: snap.appliedFilters,
        generatedAt: snap.now.toISOString(),
      },
      kpis,
      entranceEvaluation: {
        summary: {
          totalApplicants: snap.scopedApplicantsInWindow.length,
          totalExaminees,
          scoredExaminees,
          passed,
          passedReconsidered,
          failed,
          pendingEvaluation,
          missed,
          promotedToEnrolled,
          passRate: entrancePassRate,
          averageScorePercent: averageNumbers(allTotalPercents),
          averageMcqPercent: averageNumbers(allMcqPercents),
          averageEssayPercent: averageNumbers(allEssayPercents),
          highestPassingProgram,
        },
        monthlyTrend,
        passFailBreakdown: {
          passed,
          passedReconsidered,
          failed,
          pendingEvaluation,
          missed,
        },
        programPerformance,
      },
      comprehensiveExam: {
        summary: {
          totalExaminees: compTotalExaminees,
          totalAttempts: snap.scopedCompRecordsInWindow.length,
          passed: compPassed,
          failedRetakeEligible: compFailedRetake,
          dismissedThirdAttempt: compDismissed,
          pending: compPending,
          passRate: compPassRate,
        },
        byProgram: compByProgram,
        historicalTrend,
        attemptBreakdown,
      },
      thesisProgress: {
        stageCounts,
        defenseSuccessRates,
        operationalMetrics: {
          activeStudents: activeThesisStudents,
          completedCount: stageCounts.completed,
          averageCompletionDays: averageNumbers(completionDaysList),
          delayedStudentsCount,
          approachingLimitCount,
          overstayingCount,
          pendingRequirementsCount,
        },
      },
    };
  }

  async getReport(
    reportKeyRaw: string,
    rawFilters: AnalyticsQueryFilters = {},
    searchRaw?: string,
  ): Promise<AnalyticsReportPayload> {
    const reportKey = String(reportKeyRaw ?? "").trim();
    if (!isValidReportKey(reportKey)) {
      throw new AppError(`Unknown analytics report "${reportKey}".`, 400);
    }

    const snap = await this.loadSharedSnapshot(rawFilters);
    const analytics = await this.getAnalytics(rawFilters);
    const studentById = new Map(snap.scopedStudents.map((s) => [s.id, s]));

    let title = "";
    let description = "";
    let columns: AnalyticsReportColumn[] = [];
    let rows: Array<Record<string, string | number | null>> = [];

    if (reportKey === "entrance-passers") {
      title = "Entrance Examination Passers";
      description =
        "Applicants who passed the entrance examination (including reconsidered passes) within the selected scope.";
      columns = [
        { key: "applicantId", label: "Applicant ID" },
        { key: "fullName", label: "Full Name" },
        { key: "program", label: "Program" },
        { key: "examDate", label: "Exam Date" },
        { key: "mcqPercent", label: "MCQ %" },
        { key: "essayPercent", label: "Essay %" },
        { key: "totalPercent", label: "Total %" },
        { key: "resultStatus", label: "Result" },
        { key: "enrollmentStatus", label: "Enrollment Status" },
      ];

      for (const app of snap.latestExamAppByStudent.values()) {
        const effectivePass = hasEffectiveExamPass(app);
        if (!effectivePass) continue;
        const pct = app.score
          ? extractDynamicExamScorePercentages({
              scoringBasis: app.score.scoringBasis,
              multipleChoiceScore: app.score.multipleChoiceScore,
              essayScore: app.score.essayScore,
              totalScore: app.score.totalScore,
              programMcqTotal: app.program.examMcqTotal,
              programEssayTotal: app.program.examEssayTotal,
            })
          : null;
        const student = studentById.get(app.studentId);
        const enrollmentStatus =
          student?.admissionStatus === "ENROLLED" ||
          student?.admissionStatus === "GRADUATED"
            ? "Promoted to Enrolled"
            : "Pending COR Verification";

        rows.push({
          applicantId: app.student.pinnacleApplicantId ?? "—",
          fullName: formatFullName(app.student.user),
          program: app.program.programName,
          examDate: formatShortDate(app.examDate ?? app.createdAt),
          mcqPercent: pct?.mcqPercent !== null && pct?.mcqPercent !== undefined ? `${pct.mcqPercent.toFixed(1)}%` : "—",
          essayPercent: pct?.essayPercent !== null && pct?.essayPercent !== undefined ? `${pct.essayPercent.toFixed(1)}%` : "—",
          totalPercent: pct?.totalPercent !== null && pct?.totalPercent !== undefined ? `${pct.totalPercent.toFixed(1)}%` : "—",
          resultStatus: app.status === "PASSED" ? "Passed" : "Passed (Reconsidered)",
          enrollmentStatus,
        });
      }
    } else if (reportKey === "entrance-non-passers") {
      title = "Entrance Examination Non-Passers, Pending & Missed";
      description =
        "Applicants who did not pass, are awaiting essay evaluation, or missed their scheduled examination.";
      columns = [
        { key: "applicantId", label: "Applicant ID" },
        { key: "fullName", label: "Full Name" },
        { key: "program", label: "Program" },
        { key: "examDate", label: "Exam Date" },
        { key: "totalPercent", label: "Total %" },
        { key: "resultStatus", label: "Status" },
      ];

      for (const app of snap.latestExamAppByStudent.values()) {
        if (hasEffectiveExamPass(app)) continue;
        const pct = app.score
          ? extractDynamicExamScorePercentages({
              scoringBasis: app.score.scoringBasis,
              multipleChoiceScore: app.score.multipleChoiceScore,
              essayScore: app.score.essayScore,
              totalScore: app.score.totalScore,
              programMcqTotal: app.program.examMcqTotal,
              programEssayTotal: app.program.examEssayTotal,
            })
          : null;

        let statusLabel = "Scheduled";
        if (app.status === "FAILED") statusLabel = "Did Not Pass";
        else if (app.status === "MISSED") statusLabel = "Missed Schedule";
        else if (app.status === "TAKEN" || app.score?.status === "PENDING")
          statusLabel = "Pending Essay Evaluation";
        else if (app.status === "APPEALED") statusLabel = "Missed Appeal Pending";

        rows.push({
          applicantId: app.student.pinnacleApplicantId ?? "—",
          fullName: formatFullName(app.student.user),
          program: app.program.programName,
          examDate: formatShortDate(app.examDate ?? app.createdAt),
          totalPercent: pct?.totalPercent !== null && pct?.totalPercent !== undefined ? `${pct.totalPercent.toFixed(1)}%` : "—",
          resultStatus: statusLabel,
        });
      }
    } else if (reportKey === "entrance-program-summary") {
      title = "Entrance Evaluation Program Summary";
      description =
        "Aggregated applicant counts, examination pass rates, and score averages by graduate program.";
      columns = [
        { key: "program", label: "Program" },
        { key: "degreeLevel", label: "Level" },
        { key: "applicants", label: "Applicants" },
        { key: "examinees", label: "Examinees" },
        { key: "passed", label: "Passed" },
        { key: "failed", label: "Failed" },
        { key: "pending", label: "Pending" },
        { key: "enrolled", label: "Enrolled" },
        { key: "passRate", label: "Pass Rate" },
        { key: "avgScore", label: "Avg Score" },
      ];

      rows = analytics.entranceEvaluation.programPerformance.map((p) => ({
        program: p.programName,
        degreeLevel: p.degreeLevel === "DOCTORAL" ? "Doctoral" : "Master's",
        applicants: p.applicants,
        examinees: p.examinees,
        passed: p.passed + p.passedReconsidered,
        failed: p.failed,
        pending: p.pendingEvaluation,
        enrolled: p.enrolled,
        passRate: `${p.passRate.toFixed(1)}%`,
        avgScore: p.avgTotalPercent !== null ? `${p.avgTotalPercent.toFixed(1)}%` : "—",
      }));
    } else if (reportKey === "comp-exam-passers" || reportKey === "comp-exam-non-passers") {
      const onlyPassers = reportKey === "comp-exam-passers";
      title = onlyPassers
        ? "Comprehensive Examination Passers"
        : "Comprehensive Examination Non-Passers & Dismissals";
      description = onlyPassers
        ? "Students who passed the Written Comprehensive Examination and unlocked Title Defense."
        : "Students whose latest Written Comprehensive Examination attempt did not pass or resulted in 3rd-attempt dismissal.";

      columns = [
        { key: "studentNumber", label: "Student Number" },
        { key: "fullName", label: "Full Name" },
        { key: "program", label: "Program" },
        { key: "attemptNumber", label: "Attempt #" },
        { key: "examDate", label: "Exam Date" },
        { key: "status", label: "Status" },
        { key: "remarks", label: "Remarks" },
      ];

      const attemptsByStudent = new Map<string, typeof snap.scopedCompRecordsInWindow>();
      for (const rec of snap.scopedCompRecordsInWindow) {
        const list = attemptsByStudent.get(rec.studentId) ?? [];
        list.push(rec);
        attemptsByStudent.set(rec.studentId, list);
      }

      for (const [, attempts] of attemptsByStudent.entries()) {
        const resolved = resolveStudentCompExamOutcome(attempts);
        if (!resolved) continue;
        const isPassed = resolved.category === "PASSED";
        if (onlyPassers && !isPassed) continue;
        if (!onlyPassers && (isPassed || resolved.category === "PENDING")) continue;

        const s = attempts[0].student;
        rows.push({
          studentNumber: s.studentNumber ?? "—",
          fullName: formatFullName(s.user),
          program: s.program.programName,
          attemptNumber: `Attempt ${resolved.latestAttemptNumber}`,
          examDate: formatShortDate(resolved.latestExamDate),
          status:
            resolved.category === "PASSED"
              ? "Passed"
              : resolved.category === "DISMISSED_THIRD_ATTEMPT"
                ? "Dismissed (3rd Failed Attempt)"
                : "Did Not Pass (Retake Eligible)",
          remarks: resolved.latestRemarks?.trim() || "—",
        });
      }
    } else if (reportKey === "comp-exam-program-summary") {
      title = "Comprehensive Examination Program Summary";
      description = "Written Comprehensive Examination outcomes aggregated by graduate program.";
      columns = [
        { key: "program", label: "Program" },
        { key: "degreeLevel", label: "Level" },
        { key: "examinees", label: "Examinees" },
        { key: "passed", label: "Passed" },
        { key: "failed", label: "Failed (Retake)" },
        { key: "dismissed", label: "Dismissed (3rd)" },
        { key: "pending", label: "Pending" },
        { key: "passRate", label: "Pass Rate" },
      ];
      rows = analytics.comprehensiveExam.byProgram.map((p) => ({
        program: p.programName,
        degreeLevel: p.degreeLevel === "DOCTORAL" ? "Doctoral" : "Master's",
        examinees: p.examinees,
        passed: p.passed,
        failed: p.failed,
        dismissed: p.dismissed,
        pending: p.pending,
        passRate: `${p.passRate.toFixed(1)}%`,
      }));
    } else if (reportKey === "thesis-masterlist" || reportKey === "thesis-completed") {
      const onlyCompleted = reportKey === "thesis-completed";
      title = onlyCompleted
        ? "Completed Theses & Dissertations"
        : "Thesis & Dissertation Progress Masterlist";
      description = onlyCompleted
        ? "Students who have successfully passed their Final Defense or completed graduation."
        : "Current research stage, active adviser, and latest defense verdict per student.";

      columns = onlyCompleted
        ? [
            { key: "studentNumber", label: "Student Number" },
            { key: "fullName", label: "Full Name" },
            { key: "program", label: "Program" },
            { key: "title", label: "Research Title" },
            { key: "adviser", label: "Adviser" },
            { key: "finalDefenseDate", label: "Final Defense Date" },
            { key: "duration", label: "Completion Duration" },
          ]
        : [
            { key: "studentNumber", label: "Student Number" },
            { key: "fullName", label: "Full Name" },
            { key: "program", label: "Program" },
            { key: "title", label: "Research Title" },
            { key: "adviser", label: "Adviser" },
            { key: "stage", label: "Current Stage" },
            { key: "stageStatus", label: "Status" },
            { key: "latestVerdict", label: "Latest Verdict" },
          ];

      for (const rec of snap.scopedLatestThesisInWindow) {
        const concludedFinalPass = rec.defenseConclusions.find(
          (c) =>
            c.schedule.defenseType === "FINAL_DEFENSE" && c.outcome === "PASSED",
        );
        const bucket = resolveThesisProgressBucket({
          stage: rec.stage,
          status: rec.status,
          admissionStatus: rec.student.admissionStatus,
          hasConcludedFinalPass: Boolean(concludedFinalPass),
        });
        if (onlyCompleted && bucket !== "COMPLETED") continue;

        const studentMeta = studentById.get(rec.studentId);
        const adviserUser =
          rec.assignment?.adviser ??
          studentMeta?.adviserAssignments[0]?.adviser ??
          null;
        const activeTitle = rec.thesisTitles[0]?.titleText?.trim() || "Untitled Research";

        if (onlyCompleted) {
          const days = concludedFinalPass
            ? Math.round(
                Math.max(
                  0,
                  (concludedFinalPass.concludedAt.getTime() - rec.createdAt.getTime()) /
                    (24 * 60 * 60 * 1000),
                ),
              )
            : null;
          rows.push({
            studentNumber: rec.student.studentNumber ?? "—",
            fullName: formatFullName(rec.student.user),
            program: rec.student.program.programName,
            title: activeTitle,
            adviser: adviserUser ? formatFullName(adviserUser) : "Not Assigned",
            finalDefenseDate: formatShortDate(
              concludedFinalPass?.schedule.defenseDate ?? concludedFinalPass?.concludedAt,
            ),
            duration: days !== null ? `${days} days` : "—",
          });
        } else {
          rows.push({
            studentNumber: rec.student.studentNumber ?? "—",
            fullName: formatFullName(rec.student.user),
            program: rec.student.program.programName,
            title: activeTitle,
            adviser: adviserUser ? formatFullName(adviserUser) : "Not Assigned",
            stage: formatThesisStageLabel(bucket === "COMPLETED" ? "COMPLETED" : rec.stage),
            stageStatus:
              bucket === "COMPLETED"
                ? "Completed"
                : formatThesisStatusLabel(rec.status),
            latestVerdict: formatDefenseOutcomeLabel(rec.defenseConclusions[0]?.outcome),
          });
        }
      }
    } else if (reportKey === "thesis-delayed") {
      title = "Delayed / Residency Risk Students";
      description =
        "Enrolled students approaching or exceeding maximum residency limits (4 years Master's / 6 years Doctoral).";
      columns = [
        { key: "studentNumber", label: "Student Number" },
        { key: "fullName", label: "Full Name" },
        { key: "program", label: "Program" },
        { key: "degreeLevel", label: "Level" },
        { key: "residencyStart", label: "Residency Start" },
        { key: "elapsed", label: "Elapsed / Limit" },
        { key: "remaining", label: "Remaining" },
        { key: "riskStatus", label: "Risk Status" },
      ];

      for (const s of snap.scopedStudents) {
        if (s.admissionStatus !== "ENROLLED") continue;
        const startDate =
          s.residencyTracking?.startDate ?? s.residencyStartDate ?? s.enrollmentDate;
        const risk = computeResidencyRisk({
          startDate,
          maxResidencyYears:
            s.residencyTracking?.maxYears ?? s.program.maxResidencyYears,
          degreeLevel: s.program.programType,
          now: snap.now,
        });
        if (!risk || risk.status === "NORMAL") continue;

        rows.push({
          studentNumber: s.studentNumber ?? "—",
          fullName: formatFullName(s.user),
          program: s.program.programName,
          degreeLevel: s.program.programType === "DOCTORAL" ? "Doctoral" : "Master's",
          residencyStart: formatShortDate(startDate),
          elapsed: `${risk.elapsedYears.toFixed(1)} / ${risk.maxResidencyYears} yrs`,
          remaining:
            risk.remainingMonths < 0
              ? `${Math.abs(risk.remainingMonths)} mos overdue`
              : `${risk.remainingMonths} mos left`,
          riskStatus:
            risk.status === "OVERSTAYING" ? "Overstaying" : "Approaching Limit",
        });
      }
    } else if (reportKey === "thesis-pending-requirements") {
      title = "Students with Pending Thesis Requirements";
      description =
        "Active thesis/dissertation students currently waiting on adviser assignment, application review, resubmission, or defense scheduling.";
      columns = [
        { key: "studentNumber", label: "Student Number" },
        { key: "fullName", label: "Full Name" },
        { key: "program", label: "Program" },
        { key: "stage", label: "Current Stage" },
        { key: "blocker", label: "Pending Requirement" },
        { key: "submittedDate", label: "Record Date" },
      ];

      for (const rec of snap.scopedLatestThesisInWindow) {
        const studentMeta = studentById.get(rec.studentId);
        const concludedFinalPass = rec.defenseConclusions.find(
          (c) =>
            c.schedule.defenseType === "FINAL_DEFENSE" && c.outcome === "PASSED",
        );
        const bucket = resolveThesisProgressBucket({
          stage: rec.stage,
          status: rec.status,
          admissionStatus: rec.student.admissionStatus,
          hasConcludedFinalPass: Boolean(concludedFinalPass),
        });
        const stageDefenseType =
          rec.stage === "FINAL"
            ? "FINAL_DEFENSE"
            : rec.stage === "PROPOSAL"
              ? "PROPOSAL_DEFENSE"
              : "TITLE_DEFENSE";
        const hasScheduledForStage = rec.defenseSchedules.some(
          (ds) =>
            ds.defenseType === stageDefenseType &&
            (ds.sessionStatus === "SCHEDULED" ||
              ds.sessionStatus === "IN_PROGRESS" ||
              ds.sessionStatus === "AWAITING_CONCLUSION"),
        );

        const blocker = detectThesisPendingBlocker({
          bucket,
          stage: rec.stage,
          status: rec.status,
          hasActiveAdviser: Boolean(
            rec.assignmentId || (studentMeta?.adviserAssignments.length ?? 0) > 0,
          ),
          hasPendingAdviserRequest:
            (studentMeta?.adviserRequests.length ?? 0) > 0,
          hasScheduledDefenseForStage: hasScheduledForStage,
        });
        if (!blocker) continue;

        rows.push({
          studentNumber: rec.student.studentNumber ?? "—",
          fullName: formatFullName(rec.student.user),
          program: rec.student.program.programName,
          stage: formatThesisStageLabel(rec.stage),
          blocker,
          submittedDate: formatShortDate(rec.createdAt),
        });
      }
    } else if (reportKey === "faculty-adviser-load") {
      title = "Faculty Adviser Load Summary";
      description =
        "Active internal faculty members, adviser availability status, and current advisee count within the selected program scope.";
      columns = [
        { key: "facultyName", label: "Faculty Name" },
        { key: "specialization", label: "Specialization" },
        { key: "availability", label: "Available as Adviser" },
        { key: "activeAdvisees", label: "Active Advisees" },
        { key: "programs", label: "Advisee Programs" },
      ];

      for (const panelist of snap.allPanelists) {
        if (!panelist.user.isActive) continue;
        const scopedAdvisees = panelist.user.adviserAssignments.filter((a) =>
          snap.matchesProgramScope(a.student.program),
        );
        const programCodes = Array.from(
          new Set(scopedAdvisees.map((a) => shortProgramCode(a.student.program))),
        );

        rows.push({
          facultyName: formatFullName(panelist.user),
          specialization: panelist.specialization?.trim() || "—",
          availability: panelist.isAvailableAsAdviser ? "Available" : "Unavailable",
          activeAdvisees: scopedAdvisees.length,
          programs: programCodes.length > 0 ? programCodes.join(", ") : "—",
        });
      }

      rows.sort(
        (a, b) => Number(b.activeAdvisees ?? 0) - Number(a.activeAdvisees ?? 0),
      );
    }

    const search = String(searchRaw ?? "").trim().toLowerCase();
    const filteredRows = search
      ? rows.filter((row) =>
          Object.values(row).some((val) =>
            String(val ?? "").toLowerCase().includes(search),
          ),
        )
      : rows;

    return {
      reportKey,
      title,
      description,
      generatedAt: snap.now.toISOString(),
      appliedFilters: snap.appliedFilters,
      columns,
      rows: filteredRows,
      totalRows: filteredRows.length,
    };
  }
}

export { round1 };
