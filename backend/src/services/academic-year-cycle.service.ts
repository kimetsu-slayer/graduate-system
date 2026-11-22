import prisma from "../config/database";
import { AppError } from "../utils/AppError";
import {
  ACADEMIC_YEAR_CYCLE_SETTING_KEY,
  describeCurrentAcademicPeriod,
  parseStoredAcademicYearCycle,
  validateAcademicYearCycleInput,
  type AcademicYearCycleConfig,
} from "./academic-year-cycle.rules";

export interface AcademicYearCycleResponse {
  startMonth: number | null;
  startDay: number | null;
  isConfigured: boolean;
  updatedAt: string | null;
  currentPeriod: {
    value: string;
    label: string;
    rangeLabel: string;
    startDateIso: string;
    endDateIso: string;
  };
}

export async function loadAcademicYearCycleConfig(): Promise<{
  config: AcademicYearCycleConfig;
  updatedAt: Date | null;
}> {
  const row = await prisma.systemSetting.findUnique({
    where: { settingKey: ACADEMIC_YEAR_CYCLE_SETTING_KEY },
    select: { settingValue: true, updatedAt: true },
  });

  const config = parseStoredAcademicYearCycle(row?.settingValue);
  return {
    config,
    updatedAt: row?.updatedAt ?? null,
  };
}

export async function getAcademicYearCycleState(
  now: Date = new Date(),
): Promise<AcademicYearCycleResponse> {
  const { config, updatedAt } = await loadAcademicYearCycleConfig();
  const current = describeCurrentAcademicPeriod(config, now);
  return {
    startMonth: config.startMonth,
    startDay: config.startDay,
    isConfigured: config.isConfigured,
    updatedAt: updatedAt ? updatedAt.toISOString() : null,
    currentPeriod: {
      value: current.value,
      label: current.label,
      rangeLabel: current.rangeLabel,
      startDateIso: current.startDateIso,
      endDateIso: current.endDateIso,
    },
  };
}

export async function updateAcademicYearCycleConfig(
  input: {
    startMonth?: number | string | null;
    startDay?: number | string | null;
  },
  actorUserId: string,
  now: Date = new Date(),
): Promise<AcademicYearCycleResponse> {
  const validated = validateAcademicYearCycleInput(input);
  if (!validated.ok) {
    throw new AppError(validated.error, 400);
  }

  const nextConfig = validated.config;
  const serialized = JSON.stringify({
    startMonth: nextConfig.startMonth,
    startDay: nextConfig.startDay,
  });

  const previous = await loadAcademicYearCycleConfig();

  const saved = await prisma.$transaction(async (tx) => {
    const upserted = await tx.systemSetting.upsert({
      where: { settingKey: ACADEMIC_YEAR_CYCLE_SETTING_KEY },
      create: {
        settingKey: ACADEMIC_YEAR_CYCLE_SETTING_KEY,
        settingValue: serialized,
        settingType: "JSON",
        label: "Recurring Academic Year Cycle",
        description:
          "Recurring start month and day used to automatically compute Academic Year periods in Analytics & Reports.",
        isEditableByAdmin: true,
        lastModifiedById: actorUserId,
      },
      update: {
        settingValue: serialized,
        lastModifiedById: actorUserId,
      },
      select: { updatedAt: true },
    });

    await tx.auditLog.create({
      data: {
        actorId: actorUserId,
        actionType: "ACADEMIC_YEAR_CYCLE_UPDATED",
        targetTable: "system_settings",
        targetId: ACADEMIC_YEAR_CYCLE_SETTING_KEY,
        oldValue: JSON.stringify({
          startMonth: previous.config.startMonth,
          startDay: previous.config.startDay,
        }),
        newValue: serialized,
      },
    });

    return upserted;
  });

  const current = describeCurrentAcademicPeriod(nextConfig, now);
  return {
    startMonth: nextConfig.startMonth,
    startDay: nextConfig.startDay,
    isConfigured: nextConfig.isConfigured,
    updatedAt: saved.updatedAt.toISOString(),
    currentPeriod: {
      value: current.value,
      label: current.label,
      rangeLabel: current.rangeLabel,
      startDateIso: current.startDateIso,
      endDateIso: current.endDateIso,
    },
  };
}
