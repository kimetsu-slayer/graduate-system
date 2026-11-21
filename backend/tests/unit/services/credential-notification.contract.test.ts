import { existsSync, readFileSync } from "fs";
import { describe, expect, it } from "vitest";

/**
 * COR-7: source-contract guard for the Student credential notification.
 *
 * Static assertions locking the truthfulness of the credential copy across
 * the canonical email template registry, COR service call, seed loader,
 * and chatbot guidance (which replaced the retired legacy public /faq page).
 */
describe("COR-7 credential notification contract", () => {
  it("registers only safe credential_dispatch variables in the canonical registry", () => {
    const registry = readFileSync("src/config/email-templates.registry.ts", "utf8");
    const start = registry.indexOf('templateKey: "credential_dispatch"');
    expect(start).toBeGreaterThan(-1);
    const end = registry.indexOf("templateKey:", start + 10);
    const block = registry.slice(start, end === -1 ? undefined : end);

    expect(block).toContain("recipient_name");
    expect(block).toContain("student_number");
    expect(block).toContain("portal_link");
    expect(block).not.toContain("default_password");
  });

  it("CorService sends no password-like variable for credential_dispatch", () => {
    const corService = readFileSync("src/services/cor.service.ts", "utf8");
    const marker = corService.indexOf('"credential_dispatch"');
    expect(marker).toBeGreaterThan(-1);
    const block = corService.slice(marker, marker + 400);

    expect(block).toContain("student_name");
    expect(block).toContain("student_number: studentNumber");
    expect(block).toContain("portal_link");
    expect(block).not.toMatch(/default_password/i);
    expect(block).not.toMatch(/passwordHash/i);
    expect(block).not.toMatch(/lastName\.toUpperCase/i);
  });

  it("canonical registry and seed define a truthful credential_dispatch template", () => {
    const seed = readFileSync("prisma/seed.ts", "utf8");
    expect(seed).toContain("EMAIL_TEMPLATE_REGISTRY");

    const registry = readFileSync("src/config/email-templates.registry.ts", "utf8");
    const start = registry.indexOf('templateKey: "credential_dispatch"');
    const end = registry.indexOf("templateKey:", start + 10);
    const block = registry.slice(start, end === -1 ? undefined : end);

    expect(block).toContain("{{recipient_name}}");
    expect(block).toContain("{{student_number}}");
    expect(block).toMatch(/existing account password/i);
    expect(block).not.toMatch(/\{\{default_password\}\}/i);
    expect(block).not.toMatch(/default password/i);
    expect(block).not.toMatch(/initial password/i);
    expect(block).not.toMatch(/last name in all caps/i);
    expect(block).not.toMatch(/date of birth/i);
  });

  it("chatbot COR promotion guidance does not claim an initial/DOB/default Student password (legacy public FAQ retired)", () => {
    expect(existsSync("../frontend/src/app/(public)/faq/page.tsx")).toBe(false);

    const kb = JSON.parse(
      readFileSync("src/data/chatbot-knowledge.json", "utf8"),
    ) as Array<{ id: string; answerEn: string; answerTl: string }>;
    const corChunk = kb.find((c) => c.id === "applicant-cor-upload-promotion");
    expect(corChunk).toBeDefined();

    const combined = `${corChunk!.answerEn}\n${corChunk!.answerTl}`;
    expect(combined).not.toMatch(/initial password/i);
    expect(combined).not.toMatch(/date of birth/i);
    expect(combined).not.toMatch(/default password/i);
    expect(corChunk!.answerEn).toMatch(/existing account password/i);
  });
});
