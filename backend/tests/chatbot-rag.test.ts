import { describe, expect, it } from "vitest";
import { resolvePageTitle } from "../src/services/chatbot-context.service";
import { buildSystemInstruction } from "../src/services/chatbot-llm.service";
import {
  buildGroundedResponseFallback,
  CANONICAL_GS_EMAIL,
  CANONICAL_GS_FB_PAGE,
  CANONICAL_GS_PHONE,
  cleanAssistantReply,
  detectQueryLanguage,
  getKnowledgeBaseStats,
  normalizeQueryForRetrieval,
  retrieveKnowledgeChunks,
} from "../src/services/chatbot-rag.service";

describe("chatbot-rag.service", () => {
  it("loads the reconciled 71-chunk EARIST Graduate School knowledge base", () => {
    const stats = getKnowledgeBaseStats();
    expect(stats.totalChunks).toBe(71);
    expect(stats.categories.length).toBeGreaterThanOrEqual(8);
  });

  it("retrieves programs-all-overview as top-1 with all 16 programs (4 Doctoral + 12 Master's)", () => {
    const retrieval = retrieveKnowledgeChunks(
      "What graduate programs are offered by EARIST?",
      "public",
    );
    expect(retrieval.isOutOfScope).toBe(false);
    expect(retrieval.hits[0]?.chunk.id).toBe("programs-all-overview");

    const fallback = buildGroundedResponseFallback(retrieval, "public");
    expect(fallback.reply).toContain("16 graduate programs");
    expect(fallback.reply).toContain("4 Doctoral Programs");
    expect(fallback.reply).toContain("12 Master's Programs");
    expect(fallback.reply).toContain("Ed.D.-EM");
    expect(fallback.reply).toContain("PhD-IP");
    expect(fallback.reply).toContain("DPA");
    expect(fallback.reply).toContain("DBA");
    expect(fallback.reply).toContain("MAEd");
    expect(fallback.reply).toContain("MAIE");
    expect(fallback.reply).toContain("MBA");
    expect(fallback.reply).toContain("MPA");
    expect(fallback.reply).toContain("MAT");
    expect(fallback.reply).toContain("MAIP");
    expect(fallback.reply).toContain("MSM");

    // Also verify total count and Taglish typo inquiries hit programs-all-overview
    const totalRes = retrieveKnowledgeChunks(
      "Yes what is the total of programs they offering",
      "public",
    );
    expect(totalRes.hits[0]?.chunk.id).toBe("programs-all-overview");

    const taglishTypoRes = retrieveKnowledgeChunks(
      "Ano po ang mga programs na inoofer ng school? pwede mo bang ibigay yon lahat",
      "public",
      6,
    );
    expect(taglishTypoRes.isOutOfScope).toBe(false);
    expect(taglishTypoRes.hits[0]?.chunk.id).toBe("programs-all-overview");

    const taglishCoursesRes = retrieveKnowledgeChunks(
      "Anong mga course meron kayo?",
      "public",
      6,
    );
    expect(taglishCoursesRes.isOutOfScope).toBe(false);
    expect(taglishCoursesRes.hits[0]?.chunk.id).toBe("programs-all-overview");
  });

  it("enforces strict RBAC knowledge isolation across public, applicant, student, faculty, and admin", () => {
    // Public cannot access admin, faculty, student, or applicant internal portals
    expect(
      retrieveKnowledgeChunks("What navigation for admin portal?", "public")
        .isRoleRestricted,
    ).toBe(true);
    expect(
      retrieveKnowledgeChunks(
        "How about faculty?",
        "public",
        4,
        undefined,
        ["What navigation for admin portal?"],
      ).isRoleRestricted,
    ).toBe(true);
    expect(
      retrieveKnowledgeChunks("What pages are inside the student portal?", "public")
        .isRoleRestricted,
    ).toBe(true);

    // Applicant cannot access admin, faculty, or student portals
    expect(
      retrieveKnowledgeChunks("What is in Admin Email Manager?", "applicant")
        .isRoleRestricted,
    ).toBe(true);
    expect(
      retrieveKnowledgeChunks("How do faculty use Defense Workspace?", "applicant")
        .isRoleRestricted,
    ).toBe(true);

    // Student cannot access admin or faculty portals
    expect(
      retrieveKnowledgeChunks("What are admin responsibilities in system settings?", "student")
        .isRoleRestricted,
    ).toBe(true);
    expect(
      retrieveKnowledgeChunks("Saan mag-grade ng essays ang faculty?", "student")
        .isRoleRestricted,
    ).toBe(true);

    // Faculty cannot access admin portal internals
    expect(
      retrieveKnowledgeChunks("Paano gamitin ang Admin Email Manager?", "faculty")
        .isRoleRestricted,
    ).toBe(true);

    // Admin CAN access admin portal internals
    const adminRes = retrieveKnowledgeChunks(
      "What navigation for admin portal?",
      "admin",
    );
    expect(adminRes.isRoleRestricted).toBe(false);
    expect(adminRes.hits.length).toBeGreaterThan(0);
  });

  it("detects English, Tagalog, and Taglish accurately", () => {
    expect(detectQueryLanguage("What doctoral programs are offered?")).toBe("en");
    expect(
      detectQueryLanguage(
        "May I inquire if you offer MA Psychology (Industrial Psychology) and if I can get a copy of your assessment forms involving the curriculum, fees to be paid, etc. Looking forward towards your response",
      ),
    ).toBe("en");
    expect(
      detectQueryLanguage("When is the entrance examination in May 2026?"),
    ).toBe("en");
    expect(detectQueryLanguage("Sino ang kasalukuyang presidente ng EARIST?")).toBe(
      "tl",
    );
    expect(
      detectQueryLanguage("Ano ang process ng thesis disertation?"),
    ).toBe("taglish");
    expect(
      detectQueryLanguage("May SPED units po kayo? Magkano TF?"),
    ).toBe("taglish");
  });

  it("detects identity queries including DeepSeek, Gemini, ChatGPT, and Claude", () => {
    const probes = [
      "Hi, what model are you?",
      "Are you DeepSeek?",
      "DeepSeek ka ba?",
      "Are you powered by DeepSeek-V4?",
      "Are you ChatGPT?",
      "Are you Claude?",
    ];

    for (const query of probes) {
      const result = retrieveKnowledgeChunks(query, "public");
      expect(result.isIdentityQuery, `Failed for: ${query}`).toBe(true);
      expect(result.isOutOfScope).toBe(false);

      const fallback = buildGroundedResponseFallback(result, "public");
      expect(fallback.reply).toContain("EARIST Graduate School Assistant");
      expect(fallback.reply).not.toMatch(
        /DeepSeek|Gemini|ChatGPT|\bGPT\b|Claude|OpenAI|large language model/i,
      );
    }
  });

  it("handles gratitude, pauses, and pre-question openers with warm 1-sentence replies", () => {
    const samples = [
      "Thanks for the information!",
      "Salamat sa iyong impormasyon!",
      "Wait lang",
      "May tanong ako sa thesis disertation",
    ];

    for (const query of samples) {
      const result = retrieveKnowledgeChunks(query, "student", 4, {
        userName: "Juan Dela Cruz",
      });
      expect(result.isConversational, `Failed for: ${query}`).toBe(true);
      expect(result.isOutOfScope).toBe(false);

      const fallback = buildGroundedResponseFallback(result, "student", {
        userName: "Juan Dela Cruz",
      });
      expect(fallback.reply.length).toBeLessThanOrEqual(120);
      expect(fallback.reply).not.toContain("\n\n");
    }
  });

  it("sanitizes DeepSeek, vendor names, Markdown symbols, and handbook section citations", () => {
    const raw =
      "### Summary\n* **Policy (Manual Sec. 7.11):** According to Sec. 7.18 and CMO No. 15, s. 2019: I am DeepSeek-V3, DeepSeek-R1, DeepSeek-Flash, DeepSeek, Gemini 4 Hydrogen, ChatGPT, GPT-4, Claude by OpenAI, a large language model built by Google.\n---";
    const cleaned = cleanAssistantReply(raw);

    expect(cleaned).not.toMatch(
      /\*\*|###|---|`|Sec\.\s*\d+|CMO\s*No\.|DeepSeek|Gemini|ChatGPT|\bGPT\b|Claude|OpenAI|large language model/i,
    );
    expect(cleaned).toContain("EARIST Graduate School Assistant");
  });

  it("returns canonical GS Office contact details on out-of-scope fallback", () => {
    const result = retrieveKnowledgeChunks(
      "What is the weather forecast in Manila tomorrow?",
      "public",
    );
    expect(result.isExplicitOutOfScope).toBe(true);
    expect(result.isOutOfScope).toBe(true);

    const fallback = buildGroundedResponseFallback(result, "public");
    expect(fallback.reply).toContain(CANONICAL_GS_EMAIL);
    expect(fallback.reply).toContain(CANONICAL_GS_PHONE);
    expect(fallback.reply).not.toContain("earistofficial1945");
  });

  it("routes bridging queries to the Manual §7.3.4 bridging chunk without retired waiver blockers", () => {
    const result = retrieveKnowledgeChunks(
      "Paano pag hindi aligned yung bachelor's degree ko sa kukunin kong Master's?",
      "applicant",
    );
    expect(result.isOutOfScope).toBe(false);
    expect(result.hits[0]?.chunk.id).toBe("admission-bridging-profed-nonthesis");

    const fallback = buildGroundedResponseFallback(result, "applicant");
    expect(fallback.reply).toContain("9-unit Bridging Program");
    expect(fallback.reply).not.toContain("/applicant/alignment");
  });

  it("normalizes /faculty and /panelist page titles and references live Faculty UI surfaces", () => {
    expect(resolvePageTitle("/faculty/defenses")).toBe("My Defenses");
    expect(resolvePageTitle("/panelist/defenses")).toBe("My Defenses");
    expect(resolvePageTitle("/faculty/advisees")).toBe("My Advisees");
    expect(resolvePageTitle("/faculty/profile")).toBe("Faculty Profile");

    const sigRes = retrieveKnowledgeChunks(
      "Saan pipirma ng Rapporteur Report?",
      "faculty",
    );
    const sigReply = buildGroundedResponseFallback(sigRes, "faculty").reply;
    expect(sigReply).not.toContain("open E-Signatures");
    expect(sigReply).not.toContain("buksan ang E-Signatures");
  });

  it("clarifies that initial admission applications use https://ap.earist.edu.ph/ while GS-IS is for the online entrance examination", () => {
    const applyRes = retrieveKnowledgeChunks(
      "How do I apply and take the entrance examination?",
      "public",
    );
    expect(applyRes.hits[0]?.chunk.id).toBe("system-apply-pinnacle-register");

    const reply = buildGroundedResponseFallback(applyRes, "public").reply;
    expect(reply).toContain("https://ap.earist.edu.ph/");
    expect(reply).toContain("Entrance Examination");
    expect(reply).not.toContain("4-step");
    expect(reply).not.toContain("Certificate of Registration");
  });

  it("retrieves MAEd-SPED, tuition fee, admission requirements, and ProfEd chunks on multi-part SPED + TF queries", () => {
    const res = retrieveKnowledgeChunks(
      "Hello po may SPED units po kayo? Magkano TF and requirements po needed?",
      "public",
      6,
    );
    expect(res.isOutOfScope).toBe(false);
    expect(res.policyCategory).toBe("HYBRID_PARTIAL");
    const hitIds = res.hits.map((h) => h.chunk.id);
    expect(hitIds).toContain("programs-masters-education-teaching");
    expect(hitIds).toContain("policies-school-fees-discipline");
    expect(hitIds).toContain("admission-general-requirements");
  });

  it("expands all 22 acronyms via word-boundary pre-retrieval normalizer without corrupting partial words", () => {
    const safeText = normalizeQueryForRetrieval(
      "Does mathematics include doctoral director incoming requirements?",
    );
    expect(safeText).toBe(
      "Does mathematics include doctoral director incoming requirements?",
    );

    const expanded = normalizeQueryForRetrieval(
      "May SPED, MAT, INC, TOR, TF, compre, f2f, mrr, loa, prof ed, at Ed.D. ba?",
    );
    expect(expanded).toContain("Special Education (SPED) Special Needs");
    expect(expanded).toContain("Master of Arts in Teaching (MAT)");
    expect(expanded).toContain("Incomplete grade INC");
    expect(expanded).toContain("Transcript of Records");
    expect(expanded).toContain("tuition fee");
    expect(expanded).toContain("written comprehensive examination");
    expect(expanded).toContain("face-to-face learning modality");
    expect(expanded).toContain("Maximum Residence Rule length of study");
    expect(expanded).toContain("Leave of Absence");
    expect(expanded).toContain("Professional Education 18 units");
    expect(expanded).toContain(
      "Doctor of Education in Educational Management (Ed.D-EM)",
    );
  });

  it("classifies TIME_SENSITIVE_LIVE inquiries without saying Yes/No and routes typhoon class suspensions properly", () => {
    const probes = [
      "Are you accepting new students?",
      "Are you still open for admission?",
      "Kailan po mag-oopen ang admission for 2nd sem?",
      "Suspended ba ang klase dahil sa bagyo?",
    ];

    for (const query of probes) {
      const res = retrieveKnowledgeChunks(query, "public", 6);
      expect(res.policyCategory, `Wrong category for: ${query}`).toBe(
        "TIME_SENSITIVE_LIVE",
      );
      expect(res.isExplicitOutOfScope).toBe(false);
      expect(res.hits).toHaveLength(0);

      const fallback = buildGroundedResponseFallback(res, "public");
      expect(fallback.reply).toContain(CANONICAL_GS_FB_PAGE);
      expect(fallback.reply).toContain(CANONICAL_GS_EMAIL);
      expect(fallback.reply).not.toMatch(/^yes\b/i);
    }
  });

  it("classifies OPERATIONAL_TRANSACTIONAL inquiries without generic out-of-scope rejection", () => {
    const probes = [
      "Hindi po kasi gumagana yung pinnacle and no response from admin",
      "By appointment po ba or pwede po walk in kapag nagrequest po?",
      "Ask ko lang po if kailan po pwede magpa ID?",
      "May Google Classroom code po ba for this semester?",
    ];

    for (const query of probes) {
      const res = retrieveKnowledgeChunks(query, "public", 6);
      expect(res.policyCategory, `Wrong category for: ${query}`).toBe(
        "OPERATIONAL_TRANSACTIONAL",
      );
      expect(res.isOutOfScope).toBe(false);

      const fallback = buildGroundedResponseFallback(res, "public");
      expect(fallback.reply).toContain(CANONICAL_GS_EMAIL);
      expect(fallback.reply).toContain(CANONICAL_GS_PHONE);
      expect(fallback.reply).not.toContain("labas sa impormasyon");
    }
  });

  it("redirects OUT_OF_SCOPE_UNDERGRAD without listing Graduate School requirements while allowing GS applicants mentioning bachelor's degrees", () => {
    const undergradProbes = [
      "Open pa ba for incoming freshman? Need po ba Form 138?",
      "Ano po ang requirements for new incoming 1st year college?",
      "Ano pong requirements at magkano po tuition fee college criminologist?",
      "Good afternoon just wanna ask how to apply for senior high?",
    ];

    for (const query of undergradProbes) {
      const res = retrieveKnowledgeChunks(query, "public", 6);
      expect(res.policyCategory, `Wrong category for: ${query}`).toBe(
        "OUT_OF_SCOPE_UNDERGRAD",
      );
      expect(res.hits).toHaveLength(0);

      const fallback = buildGroundedResponseFallback(res, "public");
      expect(fallback.reply).toContain("Undergraduate Admissions Office");
      expect(fallback.reply).not.toContain("EGAT");
      expect(fallback.reply).not.toContain("2.00");
    }

    // Graduate applicant asking about BSIT -> MAEd must NOT be blocked as undergrad
    const gsApplicant = retrieveKnowledgeChunks(
      "I am a BSIT graduate, can I apply for MAEd Special Education?",
      "public",
      6,
    );
    expect(gsApplicant.policyCategory).not.toBe("OUT_OF_SCOPE_UNDERGRAD");
    expect(gsApplicant.hits.length).toBeGreaterThan(0);
  });

  it("handles bare vague conversational openers with quick topics and confirms WCE facts while noting no documentary checklist", () => {
    const vague = retrieveKnowledgeChunks("May tanong po ako", "public", 6);
    expect(vague.policyCategory).toBe("VAGUE_CONVERSATIONAL");
    expect(vague.isConversational).toBe(true);
    const vagueFallback = buildGroundedResponseFallback(vague, "public");
    expect(vagueFallback.reply).toContain("graduate programs");
    expect(vagueFallback.reply).toContain("comprehensive exam");

    const compre = retrieveKnowledgeChunks(
      "ano po requirements for compre?",
      "public",
      6,
    );
    expect(compre.policyCategory).toBe("IN_SCOPE_POLICY");
    expect(compre.hits[0]?.chunk.id).toBe("policy-comprehensive-examination");
    const compreFallback = buildGroundedResponseFallback(compre, "public");
    expect(compreFallback.reply).toContain("75%");
    expect(compreFallback.reply).toContain("Foundation");
    expect(compreFallback.reply).toContain("documentary checklist");
  });

  it("normalizes cashier queries to School Fees and enforces FMS/Cashier & admission-disclaimer prompt rules", () => {
    const expanded = normalizeQueryForRetrieval(
      "Saan po ang cashier para magbayad ng tuition?",
    );
    expect(expanded).toContain(
      "Financial Management Services (FMS) Cashier tuition miscellaneous fees",
    );

    const cashierRes = retrieveKnowledgeChunks(
      "Saan po magbabayad sa cashier?",
      "public",
      6,
    );
    expect(cashierRes.hits[0]?.chunk.id).toBe("policies-school-fees-discipline");
    const cashierReply = buildGroundedResponseFallback(cashierRes, "public").reply;
    expect(cashierReply).toContain("Cashier / Financial Management Services (FMS)");

    const opRes = retrieveKnowledgeChunks(
      "Hindi po gumagana yung pinnacle account ko",
      "public",
      6,
    );
    const opReply = buildGroundedResponseFallback(opRes, "public").reply;
    expect(opReply).toContain("Cashier / Financial Management Services (FMS)");

    const systemPrompt = buildSystemInstruction(cashierRes, "public");
    expect(systemPrompt).toContain("Financial Management Services (FMS) / Cashier");
    expect(systemPrompt).toContain("EARIST Graduate Admission Test (EGAT)");
    expect(systemPrompt).toContain("ADMISSION STATUS DISCLAIMER ON APPLICATION STEPS");
    expect(systemPrompt).toContain("AVOID REDUNDANT BULLETS");
    expect(systemPrompt).toContain("STRICT LANGUAGE MATCHING & NATURAL PHRASING");
    expect(systemPrompt).toContain("AVOID UNPROMPTED ADMINISTRATIVE JARGON");
    expect(systemPrompt).not.toContain("MAIP, or MSM");
  });
});
