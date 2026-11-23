import prisma from "../config/database";

/**
 * DL-11: read-only DB access for storage health and integrity diagnostics.
 *
 * Every method here is a read. This repository intentionally exposes NO create,
 * update, or delete operations — reconciliation/backfill belongs to DL-12 or an
 * explicitly reviewed maintenance operation, never to a health check.
 */

export interface ReferenceCounts {
  managedCorUploads: number;
  managedThesisDocuments: number;
  managedExamMedia: number;
  legacyCorUploads: number;
  legacyThesisDocuments: number;
}

export interface ManagedCorReference {
  id: string;
  storageKey: string | null;
  storageProvider: string | null;
  sizeBytes: number | null;
  checksum: string | null;
  checksumAlgorithm: string | null;
}

export interface ManagedThesisReference extends ManagedCorReference {
  docType: string;
  defenseStage: string | null;
}

export interface LegacyCorReference {
  id: string;
  filePath: string | null;
}

export interface LegacyThesisReference extends LegacyCorReference {
  docType: string;
  defenseStage: string | null;
}

const MANAGED_SELECT = {
  id: true,
  storageKey: true,
  storageProvider: true,
  sizeBytes: true,
  checksum: true,
  checksumAlgorithm: true,
} as const;

export class StorageHealthRepository {
  async getReferenceCounts(): Promise<ReferenceCounts> {
    const [
      managedCorUploads,
      legacyCorUploads,
      managedThesisDocuments,
      legacyThesisDocuments,
      managedExamMedia,
    ] = await Promise.all([
      prisma.corUpload.count({ where: { storageKey: { not: null } } }),
      prisma.corUpload.count({ where: { storageKey: { equals: null } } }),
      prisma.thesisDocument.count({ where: { storageKey: { not: null } } }),
      prisma.thesisDocument.count({ where: { storageKey: { equals: null } } }),
      prisma.examMedia.count(),
    ]);

    return {
      managedCorUploads,
      managedThesisDocuments,
      legacyCorUploads,
      legacyThesisDocuments,
      managedExamMedia,
    };
  }

  async listManagedCorUploads(): Promise<ManagedCorReference[]> {
    return prisma.corUpload.findMany({
      where: { storageKey: { not: null } },
      select: MANAGED_SELECT,
    });
  }

  async listManagedThesisDocuments(): Promise<ManagedThesisReference[]> {
    return prisma.thesisDocument.findMany({
      where: { storageKey: { not: null } },
      select: {
        ...MANAGED_SELECT,
        docType: true,
        defenseStage: true,
      },
    });
  }

  async listManagedExamMedia(): Promise<ManagedCorReference[]> {
    return prisma.examMedia.findMany({ select: MANAGED_SELECT });
  }

  async listManagedMemoAttachments(): Promise<ManagedCorReference[]> {
    const rows = await prisma.memoAttachment.findMany({
      where: { storageKey: { not: null } },
      select: {
        id: true,
        storageKey: true,
        storageProvider: true,
        sizeBytes: true,
      },
    });
    return rows.map((r) => ({
      ...r,
      checksum: null,
      checksumAlgorithm: null,
    }));
  }

  async listManagedRepositoryFiles(): Promise<ManagedCorReference[]> {
    const rows = await prisma.eLibrary.findMany({
      where: {
        OR: [
          { manuscriptStorageKey: { not: null } },
          { instrumentStorageKey: { not: null } },
          { certificationStorageKey: { not: null } },
          { respondentDataStorageKey: { not: null } },
        ],
      },
      select: {
        id: true,
        manuscriptStorageKey: true,
        manuscriptSizeBytes: true,
        instrumentStorageKey: true,
        instrumentSizeBytes: true,
        certificationStorageKey: true,
        certificationSizeBytes: true,
        respondentDataStorageKey: true,
        respondentDataSizeBytes: true,
      },
    });

    const refs: ManagedCorReference[] = [];
    for (const r of rows) {
      if (r.manuscriptStorageKey) {
        refs.push({
          id: `${r.id}:manuscript`,
          storageKey: r.manuscriptStorageKey,
          storageProvider: "local",
          sizeBytes: r.manuscriptSizeBytes ?? null,
          checksum: null,
          checksumAlgorithm: null,
        });
      }
      if (r.instrumentStorageKey) {
        refs.push({
          id: `${r.id}:instrument`,
          storageKey: r.instrumentStorageKey,
          storageProvider: "local",
          sizeBytes: r.instrumentSizeBytes ?? null,
          checksum: null,
          checksumAlgorithm: null,
        });
      }
      if (r.certificationStorageKey) {
        refs.push({
          id: `${r.id}:certification`,
          storageKey: r.certificationStorageKey,
          storageProvider: "local",
          sizeBytes: r.certificationSizeBytes ?? null,
          checksum: null,
          checksumAlgorithm: null,
        });
      }
      if (r.respondentDataStorageKey) {
        refs.push({
          id: `${r.id}:respondentData`,
          storageKey: r.respondentDataStorageKey,
          storageProvider: "local",
          sizeBytes: r.respondentDataSizeBytes ?? null,
          checksum: null,
          checksumAlgorithm: null,
        });
      }
    }
    return refs;
  }

  async listLegacyCorUploads(): Promise<LegacyCorReference[]> {
    return prisma.corUpload.findMany({
      where: { storageKey: { equals: null }, filePath: { not: "" } },
      select: { id: true, filePath: true },
    });
  }

  async listLegacyThesisDocuments(): Promise<LegacyThesisReference[]> {
    return prisma.thesisDocument.findMany({
      where: { storageKey: { equals: null }, filePath: { not: "" } },
      select: {
        id: true,
        filePath: true,
        docType: true,
        defenseStage: true,
      },
    });
  }
}
