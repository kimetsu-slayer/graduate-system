import prisma from "../config/database";
import { defaultMaxResidencyYears } from "../config/graduate-programs";
import {
  detectThesisPendingBlocker,
  resolveStudentCompExamOutcome,
  resolveThesisProgressBucket,
  round1,
  type AnalyticsDegreeLevel,
} from "./admin-analytics.rules";
import { hasEffectiveExamPass } from "./exam-effective-result.rules";
import {
  getTier1ProgramSpec,
  loadActiveTier1Dataset,
  resetToCalibratedTier1Baseline,
  resolveTier1ProgramCode,
  saveCustomTier1Csv,
  serializeTier1Csv,
} from "./predictive-analytics-baseline";
import {
  aggregateTier1Series,
  buildMetricForecastBundle,
  buildPeriodMeta,
  buildProgramGrowthOutlook,
  computeStudentResidencyRiskProjection,
} from "./predictive-analytics.rules";
import type {
  PredictiveAnalyticsPayload,
  PredictiveMetricKey,
  ProgramResidencyRiskAggregateRow,
  StageResidencyRiskAggregateRow,
  StudentResidencyRiskRow,
  Tier1CsvParseResult,
  Tier1HistoricalRow,
  Tier1TermLabel,
} from "./predictive-analytics.types";

export interface PredictiveAnalyticsFilters {
  degreeLevel?: string;
  programId?: string;
  horizon?: number;
}

/**
 * Converts a JS Date in Asia/Manila into its EARIST Academic Year + Term bucket
 * (1st Semester: Aug-Dec, 2nd Semester: Jan-Jul).
 */
function toAcademicYearAndTerm(date: Date): {
  academicYear: string;
  term: Tier1TermLabel;
} {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "numeric",
  }).formatToParts(date);
  const year = Number(
    parts.find((p) => p.type === "year")?.value ?? date.getFullYear(),
  );
  const month = Number(
    parts.find((p) => p.type === "month")?.value ?? date.getMonth() + 1,
  );

  if (month >= 8) {
    return { academicYear: `${year}-${year + 1}`, term: "1st Semester" };
  }
  return { academicYear: `${year - 1}-${year}`, term: "2nd Semester" };
}

export class PredictiveAnalyticsService {
  /**
   * Computes live MySQL Tier 1 aggregates strictly for periods AFTER the latest
   * historical baseline period so live operational data smoothly extends the
   * self-growing dataset without double-counting historical terms.
   */
  private async loadNewerLiveMysqlRows(
    latestBaselineSortIndex: number,
    baselineAvgEnrolled: number,
  ): Promise<{ rows: Tier1HistoricalRow[]; mergedPeriodsCount: number }> {
    const currentNowPeriod = toAcademicYearAndTerm(new Date());
    const currentPeriodSortIndex = buildPeriodMeta(
      currentNowPeriod.academicYear,
      currentNowPeriod.term,
    ).sortIndex;

    const [programs, students, examApps, compRecords, conclusions] =
      await Promise.all([
        prisma.program.findMany({
          select: {
            id: true,
            programName: true,
            programCode: true,
            majorName: true,
          },
        }),
        prisma.student.findMany({
          select: {
            id: true,
            programId: true,
            admissionStatus: true,
            enrollmentDate: true,
            createdAt: true,
          },
        }),
        prisma.entranceExamApplication.findMany({
          select: {
            id: true,
            programId: true,
            status: true,
            examDate: true,
            createdAt: true,
            resultDecision: { select: { decision: true } },
          },
        }),
        prisma.compExamRecord.findMany({
          select: {
            id: true,
            status: true,
            examDate: true,
            createdAt: true,
            student: { select: { programId: true } },
          },
        }),
        prisma.defenseConclusion.findMany({
          where: {
            outcome: "PASSED",
            schedule: { defenseType: "FINAL_DEFENSE" },
          },
          select: {
            concludedAt: true,
            thesis: {
              select: {
                student: { select: { programId: true } },
              },
            },
          },
        }),
      ]);

    const programCodeById = new Map<string, string>();
    for (const p of programs) {
      const code = resolveTier1ProgramCode({
        programName: p.programName,
        programCode: p.programCode,
        majorName: p.majorName,
      });
      if (code && code !== "ALL") {
        programCodeById.set(p.id, code);
      }
    }

    const bucketMap = new Map<string, Tier1HistoricalRow>();

    const getBucket = (
      date: Date,
      programId: string,
    ): Tier1HistoricalRow | null => {
      const code = programCodeById.get(programId);
      if (!code) return null;
      const { academicYear, term } = toAcademicYearAndTerm(date);
      const meta = buildPeriodMeta(academicYear, term);
      // Merge only COMPLETED institutional periods strictly after the baseline
      // (never merge an in-progress/future semester as a completed historical point).
      if (
        meta.sortIndex <= latestBaselineSortIndex ||
        meta.sortIndex >= currentPeriodSortIndex
      ) {
        return null;
      }

      const key = `${meta.periodKey}|${code}`;
      let bucket = bucketMap.get(key);
      if (!bucket) {
        bucket = {
          academicYear,
          term,
          program: code,
          entranceApplicants: 0,
          entranceExaminees: 0,
          entrancePassers: 0,
          enrolledStudents: 0,
          wceTakers: 0,
          wcePassers: 0,
          completedTheses: 0,
          source: "LIVE_MYSQL",
        };
        bucketMap.set(key, bucket);
      }
      return bucket;
    };

    for (const st of students) {
      if (
        st.admissionStatus === "ENROLLED" ||
        st.admissionStatus === "GRADUATED"
      ) {
        const b = getBucket(st.enrollmentDate ?? st.createdAt, st.programId);
        if (b && b.enrolledStudents !== null) b.enrolledStudents += 1;
      }
    }

    for (const app of examApps) {
      const b = getBucket(app.examDate ?? app.createdAt, app.programId);
      if (!b) continue;
      if (b.entranceApplicants !== null) b.entranceApplicants += 1;
      if (
        app.status === "TAKEN" ||
        app.status === "PASSED" ||
        app.status === "FAILED"
      ) {
        if (b.entranceExaminees !== null) b.entranceExaminees += 1;
      }
      const effectivePass = hasEffectiveExamPass({
        status: app.status,
        resultDecision: app.resultDecision,
      });
      if (effectivePass && b.entrancePassers !== null) {
        b.entrancePassers += 1;
      }
    }

    for (const rec of compRecords) {
      const b = getBucket(rec.examDate ?? rec.createdAt, rec.student.programId);
      if (!b) continue;
      if (b.wceTakers !== null) b.wceTakers += 1;
      if (rec.status === "PASSED" && b.wcePassers !== null) b.wcePassers += 1;
    }

    for (const conc of conclusions) {
      const programId = conc.thesis?.student?.programId;
      if (!programId) continue;
      const b = getBucket(conc.concludedAt, programId);
      if (b && b.completedTheses !== null) b.completedTheses += 1;
    }

    // Only merge completed periods with full institutional-scale enrollment
    // (>= 50% of baseline average enrolled) so sparse dev fixtures never pull
    // macro forecasts downward.
    const minQualifiedEnrolled = Math.max(100, Math.round(baselineAvgEnrolled * 0.5));
    const periodEnrolledTotals = new Map<string, number>();
    for (const row of bucketMap.values()) {
      const meta = buildPeriodMeta(row.academicYear, row.term);
      periodEnrolledTotals.set(
        meta.periodKey,
        (periodEnrolledTotals.get(meta.periodKey) ?? 0) +
          (row.enrolledStudents ?? 0),
      );
    }

    const qualifiedPeriods = new Set<string>(
      [...periodEnrolledTotals.entries()]
        .filter(([, totalEnrolled]) => totalEnrolled >= minQualifiedEnrolled)
        .map(([pk]) => pk),
    );

    const qualifiedRows = [...bucketMap.values()].filter((row) =>
      qualifiedPeriods.has(buildPeriodMeta(row.academicYear, row.term).periodKey),
    );

    return {
      rows: qualifiedRows,
      mergedPeriodsCount: qualifiedPeriods.size,
    };
  }

  /**
   * Component C: Evaluates live enrolled GS-IS students for residency delay
   * and overstaying risk (zero synthetic student records).
   */
  private async computeLiveStudentResidencyRisk(filter: {
    degreeLevel: "ALL" | AnalyticsDegreeLevel;
    programId: string;
  }): Promise<StudentResidencyRiskRow[]> {
    const students = await prisma.student.findMany({
      where: {
        admissionStatus: "ENROLLED",
        ...(filter.programId !== "ALL"
          ? { programId: filter.programId }
          : filter.degreeLevel !== "ALL"
            ? { program: { programType: filter.degreeLevel } }
            : {}),
      },
      include: {
        user: { select: { firstName: true, lastName: true } },
        program: {
          select: {
            id: true,
            programName: true,
            programCode: true,
            majorName: true,
            programType: true,
            maxResidencyYears: true,
          },
        },
        residencyTracking: {
          select: {
            startDate: true,
            maxYears: true,
          },
        },
        curriculumVersion: {
          select: {
            totalRequiredUnits: true,
            groups: {
              select: {
                requiredUnits: true,
                courses: { select: { id: true, units: true } },
              },
            },
          },
        },
        courseProgress: {
          where: { status: "PASSED" },
          select: { curriculumCourseId: true },
        },
        compExamRecords: {
          select: {
            attemptNumber: true,
            status: true,
            examDate: true,
            createdAt: true,
            remarks: true,
          },
          orderBy: [{ attemptNumber: "asc" }, { createdAt: "asc" }],
        },
        adviserAssignments: {
          where: { isActive: true },
          select: { id: true },
        },
        adviserRequests: {
          where: { status: "PENDING" },
          select: { id: true },
        },
        thesisRecords: {
          select: {
            id: true,
            stage: true,
            status: true,
            createdAt: true,
            defenseSchedules: {
              select: {
                defenseType: true,
                sessionStatus: true,
                conclusion: { select: { outcome: true } },
              },
            },
          },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    const nowMs = Date.now();
    const MS_PER_YEAR = 365.25 * 24 * 60 * 60 * 1000;

    const results: StudentResidencyRiskRow[] = [];

    for (const student of students) {
      const degreeLevel: AnalyticsDegreeLevel =
        student.program.programType === "DOCTORAL" ? "DOCTORAL" : "MASTERS";
      const maxResidencyYears =
        student.residencyTracking?.maxYears ??
        student.program.maxResidencyYears ??
        defaultMaxResidencyYears(degreeLevel);

      const startAnchor =
        student.residencyTracking?.startDate ??
        student.residencyStartDate ??
        student.enrollmentDate ??
        student.createdAt;
      const yearsElapsed = Math.max(
        0,
        (nowMs - startAnchor.getTime()) / MS_PER_YEAR,
      );

      // Coursework units completion from Curriculum Checklist (capped per group)
      const passedCourseIds = new Set(
        student.courseProgress.map((cp) => cp.curriculumCourseId),
      );
      let curriculumCompletedUnits = 0;
      let curriculumRequiredUnits: number | null = null;
      if (student.curriculumVersion) {
        curriculumRequiredUnits = student.curriculumVersion.totalRequiredUnits;
        for (const grp of student.curriculumVersion.groups) {
          const earnedInGroup = grp.courses
            .filter((c) => passedCourseIds.has(c.id))
            .reduce((acc, c) => acc + c.units, 0);
          curriculumCompletedUnits += Math.min(grp.requiredUnits, earnedInGroup);
        }
      }

      // WCE status
      const compOutcome = resolveStudentCompExamOutcome(
        student.compExamRecords.map((r) => ({
          attemptNumber: r.attemptNumber,
          status: r.status,
          examDate: r.examDate,
          createdAt: r.createdAt,
          remarks: r.remarks,
        })),
      );
      const wceAttempts = student.compExamRecords.length;
      const wcePassed = compOutcome?.category === "PASSED";
      const wceDismissed = compOutcome?.category === "DISMISSED_THIRD_ATTEMPT";

      // Thesis stage & re-defense count
      let redefenseCount = 0;
      let hasConcludedFinalPass = false;
      for (const tr of student.thesisRecords) {
        for (const ds of tr.defenseSchedules) {
          if (ds.conclusion?.outcome === "REDEFENSE_REQUIRED") {
            redefenseCount += 1;
          }
          if (
            ds.defenseType === "FINAL_DEFENSE" &&
            ds.conclusion?.outcome === "PASSED"
          ) {
            hasConcludedFinalPass = true;
          }
        }
      }

      const latestRecord =
        student.thesisRecords.length > 0
          ? student.thesisRecords[student.thesisRecords.length - 1]
          : null;

      let currentThesisStage:
        | "NOT_STARTED"
        | "TITLE"
        | "PROPOSAL"
        | "FINAL"
        | "COMPLETED" = "NOT_STARTED";
      let hasPendingBlocker = false;

      if (latestRecord) {
        const bucket = resolveThesisProgressBucket({
          stage: latestRecord.stage,
          status: latestRecord.status,
          admissionStatus: student.admissionStatus,
          hasConcludedFinalPass,
        });

        currentThesisStage =
          bucket === "COMPLETED"
            ? "COMPLETED"
            : bucket === "FINAL"
              ? "FINAL"
              : bucket === "PROPOSAL"
                ? "PROPOSAL"
                : bucket === "TITLE"
                  ? "TITLE"
                  : "NOT_STARTED";

        const stageDefenseType =
          bucket === "FINAL"
            ? "FINAL_DEFENSE"
            : bucket === "PROPOSAL"
              ? "PROPOSAL_DEFENSE"
              : "TITLE_DEFENSE";
        const hasScheduledDefenseForStage = latestRecord.defenseSchedules.some(
          (ds) =>
            ds.defenseType === stageDefenseType &&
            ds.sessionStatus !== "UNSCHEDULED",
        );

        const pendingBlocker = detectThesisPendingBlocker({
          bucket,
          stage: latestRecord.stage,
          status: latestRecord.status,
          hasActiveAdviser: student.adviserAssignments.length > 0,
          hasPendingAdviserRequest: student.adviserRequests.length > 0,
          hasScheduledDefenseForStage,
        });
        hasPendingBlocker = pendingBlocker !== null;
      }

      const resolvedCode =
        resolveTier1ProgramCode({
          programName: student.program.programName,
          programCode: student.program.programCode,
          majorName: student.program.majorName,
        }) ??
        student.program.programCode ??
        "GS";

      results.push(
        computeStudentResidencyRiskProjection({
          studentId: student.id,
          studentNumber: student.studentNumber ?? "Pending",
          studentName:
            `${student.user.firstName} ${student.user.lastName}`.trim(),
          programCode: resolvedCode,
          programName: student.program.programName,
          degreeLevel,
          yearsElapsed,
          maxResidencyYears,
          curriculumCompletedUnits,
          curriculumRequiredUnits,
          wceAttempts,
          wcePassed,
          wceDismissed,
          currentThesisStage,
          redefenseCount,
          hasPendingBlocker,
        }),
      );
    }

    return results.sort(
      (a, b) =>
        b.riskScore - a.riskScore ||
        b.projectedOverrunYears - a.projectedOverrunYears ||
        b.percentElapsed - a.percentElapsed,
    );
  }

  async getPredictiveAnalytics(
    filters: PredictiveAnalyticsFilters = {},
  ): Promise<PredictiveAnalyticsPayload> {
    const degreeLevel: "ALL" | AnalyticsDegreeLevel =
      filters.degreeLevel === "MASTERS" || filters.degreeLevel === "DOCTORAL"
        ? filters.degreeLevel
        : "ALL";
    const programId =
      filters.programId && filters.programId !== "ALL"
        ? filters.programId
        : "ALL";
    const horizon = Math.min(4, Math.max(1, Number(filters.horizon) || 2));

    let resolvedProgramCode = "ALL";
    let resolvedProgramLabel =
      degreeLevel === "DOCTORAL"
        ? "All Doctoral Programs"
        : degreeLevel === "MASTERS"
          ? "All Master's Programs"
          : "All Graduate School Programs";

    if (programId !== "ALL") {
      const dbProgram = await prisma.program.findUnique({
        where: { id: programId },
        select: {
          id: true,
          programName: true,
          programCode: true,
          majorName: true,
        },
      });
      if (dbProgram) {
        resolvedProgramCode =
          resolveTier1ProgramCode({
            programName: dbProgram.programName,
            programCode: dbProgram.programCode,
            majorName: dbProgram.majorName,
          }) ?? "ALL";
        resolvedProgramLabel = dbProgram.programName;
      } else {
        const directSpec = getTier1ProgramSpec(programId);
        if (directSpec) {
          resolvedProgramCode = directSpec.code;
          resolvedProgramLabel = directSpec.programName;
        }
      }
    }

    // Component A: Load active Tier 1 file-backed dataset + merge newer live MySQL terms
    const activeDataset = loadActiveTier1Dataset();
    const baselineAggregatedAll = aggregateTier1Series(activeDataset.rows);
    const latestBaselineSortIndex =
      baselineAggregatedAll.length > 0
        ? baselineAggregatedAll[baselineAggregatedAll.length - 1].sortIndex
        : 0;

    const baselineAvgEnrolled =
      baselineAggregatedAll.length > 0
        ? baselineAggregatedAll.reduce(
            (acc, p) => acc + (p.enrolledStudents ?? 0),
            0,
          ) / baselineAggregatedAll.length
        : 480;

    const liveMerge = await this.loadNewerLiveMysqlRows(
      latestBaselineSortIndex,
      baselineAvgEnrolled,
    );
    const mergedRows = [...activeDataset.rows, ...liveMerge.rows];

    const filteredPeriods = aggregateTier1Series(mergedRows, {
      degreeLevel,
      programCode: resolvedProgramCode,
    });

    // Component B: Run Statistical Time-Series Forecasting & Walk-Forward Backtesting
    const metricDefs: ReadonlyArray<{
      key: PredictiveMetricKey;
      label: string;
      unit: "count" | "percent";
    }> = [
      {
        key: "entranceApplicants",
        label: "Entrance Examination Applicants",
        unit: "count",
      },
      {
        key: "enrolledStudents",
        label: "Total Enrolled Graduate Students",
        unit: "count",
      },
      {
        key: "entrancePassRate",
        label: "Entrance Examination Pass Rate",
        unit: "percent",
      },
      {
        key: "wceTakers",
        label: "Comprehensive Exam (WCE) Takers",
        unit: "count",
      },
      {
        key: "wcePassRate",
        label: "Comprehensive Exam (WCE) Pass Rate",
        unit: "percent",
      },
      {
        key: "completedTheses",
        label: "Completed Theses & Dissertations",
        unit: "count",
      },
    ];

    const forecasts = {} as PredictiveAnalyticsPayload["forecasts"];
    for (const def of metricDefs) {
      forecasts[def.key] = buildMetricForecastBundle({
        metricKey: def.key,
        label: def.label,
        unit: def.unit,
        periods: filteredPeriods,
        horizon,
      });
    }

    const programOutlook = buildProgramGrowthOutlook(mergedRows, {
      degreeLevel,
      programCode: resolvedProgramCode,
    });

    // Component C: Live Student Residency Pace & Delay Risk Projection
    const students = await this.computeLiveStudentResidencyRisk({
      degreeLevel,
      programId,
    });

    const highRiskCount = students.filter((s) => s.riskLevel === "HIGH").length;
    const moderateRiskCount = students.filter(
      (s) => s.riskLevel === "MODERATE",
    ).length;
    const lowRiskCount = students.filter((s) => s.riskLevel === "LOW").length;
    const earlyWarningCount = students.filter(
      (s) =>
        (s.riskLevel === "HIGH" || s.riskLevel === "MODERATE") &&
        s.percentElapsed < 80,
    ).length;
    const averageRiskScore =
      students.length > 0
        ? round1(
            students.reduce((acc, s) => acc + s.riskScore, 0) / students.length,
          )
        : 0;

    // Aggregate Component C into privacy-safe numbers only (byProgram & byStage — zero student names)
    const programMap = new Map<string, StudentResidencyRiskRow[]>();
    for (const s of students) {
      const list = programMap.get(s.programCode) ?? [];
      list.push(s);
      programMap.set(s.programCode, list);
    }

    const byProgram: ProgramResidencyRiskAggregateRow[] = [...programMap.entries()]
      .map(([, group]) => {
        const first = group[0];
        const count = group.length;
        const factorFreq = new Map<string, number>();
        for (const st of group) {
          for (const f of st.factors) {
            if (
              f === "On track within Maximum Residence Rule" ||
              f === "Final Defense completed"
            ) {
              continue;
            }
            const normalizedDriver = f.replace(/\d+(\.\d+)?/g, "N");
            factorFreq.set(
              f,
              (factorFreq.get(f) ?? 0) + (normalizedDriver ? 1 : 0),
            );
          }
        }
        const topRiskDrivers = [...factorFreq.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 2)
          .map(([driver]) => driver);

        return {
          programCode: first.programCode,
          programName: first.programName,
          degreeLevel: first.degreeLevel,
          maxResidencyYears: first.maxResidencyYears,
          evaluatedCount: count,
          highRiskCount: group.filter((s) => s.riskLevel === "HIGH").length,
          moderateRiskCount: group.filter((s) => s.riskLevel === "MODERATE")
            .length,
          lowRiskCount: group.filter((s) => s.riskLevel === "LOW").length,
          earlyWarningCount: group.filter(
            (s) =>
              (s.riskLevel === "HIGH" || s.riskLevel === "MODERATE") &&
              s.percentElapsed < 80,
          ).length,
          avgYearsElapsed: round1(
            group.reduce((acc, s) => acc + s.yearsElapsed, 0) / count,
          ),
          avgProjectedTotalYears: round1(
            group.reduce((acc, s) => acc + s.projectedTotalYears, 0) / count,
          ),
          avgRiskScore: round1(
            group.reduce((acc, s) => acc + s.riskScore, 0) / count,
          ),
          topRiskDrivers:
            topRiskDrivers.length > 0
              ? topRiskDrivers
              : ["All active students currently on track within MRR"],
        };
      })
      .sort(
        (a, b) =>
          b.highRiskCount - a.highRiskCount ||
          b.moderateRiskCount - a.moderateRiskCount ||
          b.avgRiskScore - a.avgRiskScore ||
          b.evaluatedCount - a.evaluatedCount,
      );

    const stageOrder = [
      "Coursework / Pre-Title",
      "Title Defense",
      "Proposal Defense",
      "Final Defense",
      "Completed",
    ];
    const stageMap = new Map<string, StudentResidencyRiskRow[]>();
    for (const s of students) {
      const list = stageMap.get(s.currentThesisStage) ?? [];
      list.push(s);
      stageMap.set(s.currentThesisStage, list);
    }

    const byStage: StageResidencyRiskAggregateRow[] = stageOrder
      .filter((stage) => stageMap.has(stage))
      .map((stage) => {
        const group = stageMap.get(stage)!;
        const count = group.length;
        return {
          stage,
          evaluatedCount: count,
          highRiskCount: group.filter((s) => s.riskLevel === "HIGH").length,
          moderateRiskCount: group.filter((s) => s.riskLevel === "MODERATE")
            .length,
          lowRiskCount: group.filter((s) => s.riskLevel === "LOW").length,
          earlyWarningCount: group.filter(
            (s) =>
              (s.riskLevel === "HIGH" || s.riskLevel === "MODERATE") &&
              s.percentElapsed < 80,
          ).length,
          avgYearsElapsed: round1(
            group.reduce((acc, s) => acc + s.yearsElapsed, 0) / count,
          ),
          avgProjectedTotalYears: round1(
            group.reduce((acc, s) => acc + s.projectedTotalYears, 0) / count,
          ),
          avgRiskScore: round1(
            group.reduce((acc, s) => acc + s.riskScore, 0) / count,
          ),
        };
      });

    return {
      meta: {
        datasetMode: activeDataset.mode,
        datasetLabel:
          activeDataset.mode === "CUSTOM_CSV"
            ? "Uploaded Historical CSV Dataset"
            : "Historical Baseline Dataset (AY 2020–2021 to AY 2025–2026)",
        datasetNotice:
          activeDataset.mode === "CUSTOM_CSV"
            ? "Macro forecasts are computed from the active uploaded Tier 1 historical CSV dataset. Residency risk aggregates are derived live from GS-IS MySQL records."
            : "Macro forecasts are trained on the 6-year Tier 1 historical summary dataset (12 semesters across 16 EARIST Graduate School programs). Upload an updated historical CSV anytime to recompute forecasts immediately.",
        liveMergedPeriodsCount: liveMerge.mergedPeriodsCount,
        historicalPeriodsCount: filteredPeriods.length,
        forecastHorizonTerms: horizon,
        totalBaselineRows: activeDataset.rows.length,
        lastDatasetUpdatedAt: activeDataset.updatedAt,
        calibrationParameters: {
          enrolleesPerSemesterTarget: "~500 enrolled students / semester",
          entranceApplicantsTarget: "200–250 average applicants / term",
          wceMaxTakersCap: 200,
          wceExpectedPassRatePercent: 95,
          thesisPolicyNote:
            "Zero permanent thesis failure (re-defense policy reflected in residency delay risk)",
        },
        appliedFilters: {
          degreeLevel,
          programId,
          programCode: resolvedProgramCode,
          programLabel: resolvedProgramLabel,
        },
        generatedAt: new Date().toISOString(),
      },
      forecasts,
      programOutlook,
      residencyRisk: {
        totalActiveStudentsEvaluated: students.length,
        highRiskCount,
        moderateRiskCount,
        lowRiskCount,
        earlyWarningCount,
        averageRiskScore,
        byProgram,
        byStage,
      },
    };
  }

  importCustomCsv(csvText: string): Tier1CsvParseResult {
    return saveCustomTier1Csv(csvText);
  }

  resetBaseline(): void {
    resetToCalibratedTier1Baseline();
  }

  exportActiveBaselineCsv(): { csv: string; filename: string } {
    const active = loadActiveTier1Dataset();
    return {
      csv: serializeTier1Csv(active.rows),
      filename:
        active.mode === "CUSTOM_CSV"
          ? "EARIST_GS_Tier1_Active_Uploaded_Dataset.csv"
          : "EARIST_GS_Tier1_Calibrated_Baseline.csv",
    };
  }
}
