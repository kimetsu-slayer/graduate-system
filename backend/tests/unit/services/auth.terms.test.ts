import { beforeEach, describe, expect, it, vi } from "vitest";

const repo = vi.hoisted(() => ({
  findUserByEmail: vi.fn(),
  findStudentByApplicantId: vi.fn(),
  findStudentByStudentNumber: vi.fn(),
  findUserById: vi.fn(),
  registerApplicant: vi.fn(),
  updatePassword: vi.fn(),
  acceptTerms: vi.fn(),
  findProgramById: vi.fn(),
  findProgramByName: vi.fn(),
}));

vi.mock("../../../src/repositories/auth.repository", () => ({
  AuthRepository: class {
    findUserByEmail = repo.findUserByEmail;
    findStudentByApplicantId = repo.findStudentByApplicantId;
    findStudentByStudentNumber = repo.findStudentByStudentNumber;
    findUserById = repo.findUserById;
    registerApplicant = repo.registerApplicant;
    updatePassword = repo.updatePassword;
    acceptTerms = repo.acceptTerms;
    findProgramById = repo.findProgramById;
    findProgramByName = repo.findProgramByName;
  },
}));

const bcryptMock = vi.hoisted(() => ({
  compare: vi.fn(async () => true),
  hash: vi.fn(),
  genSalt: vi.fn(),
}));
vi.mock("bcryptjs", () => ({ default: bcryptMock }));

const jwtMock = vi.hoisted(() => ({ sign: vi.fn(() => "synthetic-token") }));
vi.mock("jsonwebtoken", () => ({ default: { sign: jwtMock.sign } }));

import { CURRENT_TERMS_VERSION } from "../../../src/config/terms.config";
import { AuthService } from "../../../src/services/auth.service";

process.env.JWT_SECRET = "terms-unit-test-secret";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("AuthService Terms & Data Privacy acceptance and version tracking", () => {
  it("records acceptance with CURRENT_TERMS_VERSION for an active user", async () => {
    const acceptedAt = new Date("2026-11-23T05:30:00.000Z");
    repo.findUserById.mockResolvedValue({
      id: "user-1",
      email: "user@example.com",
      role: "STUDENT",
      isActive: true,
    });
    repo.acceptTerms.mockResolvedValue({
      id: "user-1",
      hasAcceptedTerms: true,
      termsVersion: CURRENT_TERMS_VERSION,
      termsAcceptedAt: acceptedAt,
    });

    const result = await new AuthService().acceptTerms(
      "user-1",
      CURRENT_TERMS_VERSION,
    );

    expect(repo.acceptTerms).toHaveBeenCalledWith(
      "user-1",
      CURRENT_TERMS_VERSION,
    );
    expect(result).toEqual({
      success: true,
      hasAcceptedTerms: true,
      termsVersion: CURRENT_TERMS_VERSION,
      termsAcceptedAt: acceptedAt,
    });
  });

  it("rejects acceptTerms when submitted version does not match CURRENT_TERMS_VERSION", async () => {
    await expect(
      new AuthService().acceptTerms("user-1", "0.5"),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(repo.acceptTerms).not.toHaveBeenCalled();
  });

  it("rejects acceptTerms for missing or deactivated accounts", async () => {
    repo.findUserById.mockResolvedValue({
      id: "user-1",
      isActive: false,
    });

    await expect(new AuthService().acceptTerms("user-1")).rejects.toMatchObject(
      { statusCode: 404 },
    );
    expect(repo.acceptTerms).not.toHaveBeenCalled();
  });

  it("marks hasAcceptedTerms false on login when user accepted an older termsVersion", async () => {
    repo.findUserByEmail.mockResolvedValue({
      id: "admin-1",
      email: "admin@earist.edu.ph",
      role: "ADMIN",
      isActive: true,
      mustChangePassword: false,
      passwordHash: "hash",
      hasAcceptedTerms: true,
      termsVersion: "0.9",
      termsAcceptedAt: new Date("2026-01-01T00:00:00.000Z"),
    });

    const result = await new AuthService().login({
      role: "admin",
      email: "admin@earist.edu.ph",
      password: "pw",
    });

    expect(result.user.hasAcceptedTerms).toBe(false);
    expect(result.user.termsVersion).toBe("0.9");
  });

  it("marks hasAcceptedTerms true on login when user accepted CURRENT_TERMS_VERSION", async () => {
    repo.findUserByEmail.mockResolvedValue({
      id: "admin-1",
      email: "admin@earist.edu.ph",
      role: "ADMIN",
      isActive: true,
      mustChangePassword: false,
      passwordHash: "hash",
      hasAcceptedTerms: true,
      termsVersion: CURRENT_TERMS_VERSION,
      termsAcceptedAt: new Date("2026-11-23T00:00:00.000Z"),
    });

    const result = await new AuthService().login({
      role: "admin",
      email: "admin@earist.edu.ph",
      password: "pw",
    });

    expect(result.user.hasAcceptedTerms).toBe(true);
    expect(result.user.termsVersion).toBe(CURRENT_TERMS_VERSION);
  });
});
