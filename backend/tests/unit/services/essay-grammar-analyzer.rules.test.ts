import { describe, expect, it } from "vitest";
import {
  analyzeEssayDeterministically,
  computeEssayMetrics,
  detectDeterministicIssues,
  extractSentenceSpans,
  mergeAndDeduplicateIssues,
} from "../../../src/services/essay-grammar-analyzer.rules";

const SAMPLE_PROMPT =
  "Discuss how graduate research and advanced academic training will strengthen your professional leadership and contribution to your field.";

describe("essay-grammar-analyzer.rules (Phase 1 deterministic linguistic engine)", () => {
  it("reports zero false positives on a clean, well-written graduate essay with academic abbreviations", () => {
    const cleanEssay = [
      "Graduate research has reshaped how I approach complex institutional challenges. Rather than relying on habit alone, I frame workplace problems as verifiable questions, gather empirical evidence, and test my assumptions before recommending policy action.",
      "Engaging with peer-reviewed literature (e.g., studies by Dr. Santos and Prof. Reyes from a university in Manila) taught me to separate rigorous data from anecdotal claims. Earning an MBA or an Ed.D. requires at least an hour of focused critical reading each day, which strengthens both leadership and ethical decision-making.",
      "Ultimately, I aim to contribute evidence-based frameworks that improve organizational effectiveness and sustainable community development.",
    ].join("\n\n");

    const result = analyzeEssayDeterministically(SAMPLE_PROMPT, cleanEssay);

    expect(result.issues).toEqual([]);
    expect(result.metrics.mechanicsScore).toBe(100);
    expect(result.metrics.paragraphCount).toBe(3);
    expect(result.metrics.sentenceCount).toBe(5);
    expect(result.metrics.wordCount).toBeGreaterThan(80);
    expect(result.insight.grammarSummary).toContain("no rule-based grammar");
    expect(result.insight.coherenceAndRelevance).toContain("research");
  });

  it("handles blank or empty essay responses safely without crashing", () => {
    const result = analyzeEssayDeterministically(SAMPLE_PROMPT, "   \n\n  ");
    expect(result.issues).toEqual([]);
    expect(result.metrics.wordCount).toBe(0);
    expect(result.metrics.sentenceCount).toBe(0);
    expect(result.metrics.mechanicsScore).toBe(0);
    expect(result.insight.grammarSummary).toContain("No written essay response");
  });

  it("detects subject-verb agreement, modal/auxiliary verb forms, articles, determiners, and confused words", () => {
    const essay =
      "Many students is eager to pursue a academic career, and this research are vital. She has went to an university because it's impact is more better then before. Graduate programs will improves leadership when their is challenges.";

    const issues = detectDeterministicIssues(essay);
    const rules = new Set(issues.map((i) => i.ruleId));

    expect(rules.has("SUBJECT_VERB_AGREEMENT")).toBe(true);
    expect(rules.has("ARTICLE_USAGE")).toBe(true);
    expect(rules.has("PERFECT_PARTICIPLE")).toBe(true);
    expect(rules.has("CONFUSED_WORD_ITS")).toBe(true);
    expect(rules.has("DOUBLE_COMPARATIVE")).toBe(true);
    expect(rules.has("CONFUSED_WORD_THAN_THEN")).toBe(true);
    expect(rules.has("MODAL_VERB_FORM")).toBe(true);
    expect(rules.has("CONFUSED_WORD_THERE_THEIR")).toBe(true);

    // Every reported issue offset must match the exact substring in the verbatim text
    for (const issue of issues) {
      expect(essay.slice(issue.offset, issue.offset + issue.length)).toBe(
        issue.originalText,
      );
    }
  });

  it("handles phonetic article exceptions correctly (a university, an hour, an MBA, a unique)", () => {
    const essay =
      "Completing an MBA at a university requires a unique perspective and an honest commitment of at least an hour every evening.";
    const issues = detectDeterministicIssues(essay);
    expect(issues.filter((i) => i.ruleId === "ARTICLE_USAGE")).toEqual([]);
  });

  it("detects academic spelling errors, fused words, and repeated consecutive words while preserving casing", () => {
    const essay =
      "Reserch is very importnat for the the developement of proffesional competancy. Alot of studnets acheive thier goals trough dedication.";
    const issues = detectDeterministicIssues(essay);

    const byOriginal = new Map(issues.map((i) => [i.originalText, i]));
    expect(byOriginal.get("Reserch")?.suggestion).toBe("Research");
    expect(byOriginal.get("importnat")?.suggestion).toBe("important");
    expect(byOriginal.get("the the")?.suggestion).toBe("the");
    expect(byOriginal.get("developement")?.suggestion).toBe("development");
    expect(byOriginal.get("proffesional")?.suggestion).toBe("professional");
    expect(byOriginal.get("Alot")?.suggestion).toBe("A lot");
    expect(byOriginal.get("studnets")?.suggestion).toBe("students");
    expect(byOriginal.get("acheive")?.suggestion).toBe("achieve");
    expect(byOriginal.get("thier")?.suggestion).toBe("their");
    expect(byOriginal.get("trough")?.suggestion).toBe("through");

    expect(issues.every((i) => i.category === "SPELLING")).toBe(true);
  });

  it("detects punctuation and capitalization mechanics errors cleanly", () => {
    const essay =
      "graduate study helps me grow ,and i believe it strengthens leadership.this commitment guides my career path";
    const issues = detectDeterministicIssues(essay);
    const rules = new Set(issues.map((i) => i.ruleId));

    expect(rules.has("SENTENCE_CAPITALIZATION")).toBe(true);
    expect(rules.has("SPACE_BEFORE_PUNCTUATION")).toBe(true);
    expect(rules.has("MISSING_SPACE_AFTER_PUNCTUATION")).toBe(true);
    expect(rules.has("LOWERCASE_PRONOUN_I")).toBe(true);
    expect(rules.has("MISSING_TERMINAL_PUNCTUATION")).toBe(true);
  });

  it("detects informal slang and overly long run-on sentences under STYLE", () => {
    const longSentence =
      "Graduate leadership is gonna transform how institutions evaluate organizational effectiveness across departments while simultaneously coordinating strategic planning initiatives, mentoring emerging educators, integrating evidence-based assessment frameworks, engaging external stakeholders, improving curriculum delivery, strengthening ethical governance practices, expanding community outreach programs, and ensuring long-term academic sustainability throughout every semester without pause.";
    const issues = detectDeterministicIssues(longSentence);

    expect(issues.some((i) => i.ruleId === "INFORMAL_LANGUAGE")).toBe(true);
    expect(issues.some((i) => i.ruleId === "LONG_SENTENCE")).toBe(true);
  });

  it("merges and deduplicates overlapping spans cleanly in offset order", () => {
    const merged = mergeAndDeduplicateIssues([
      {
        category: "STYLE",
        severity: "INFO",
        ruleId: "STYLE_HINT",
        originalText: "students is",
        suggestion: "students are",
        explanation: "Style hint",
        offset: 8,
        length: 11,
        source: "llm",
      },
      {
        category: "GRAMMAR",
        severity: "ERROR",
        ruleId: "SUBJECT_VERB_AGREEMENT",
        originalText: "students is",
        suggestion: "students are",
        explanation: "Grammar error",
        offset: 8,
        length: 11,
        source: "rule",
      },
      {
        category: "SPELLING",
        severity: "ERROR",
        ruleId: "SPELLING_LEXICON",
        originalText: "reserch",
        suggestion: "research",
        explanation: "Spelling error",
        offset: 0,
        length: 7,
        source: "rule",
      },
    ]);

    expect(merged).toHaveLength(2);
    expect(merged[0].offset).toBe(0);
    expect(merged[1].offset).toBe(8);
    expect(merged[1].ruleId).toBe("SUBJECT_VERB_AGREEMENT");
  });

  it("extracts sentences accurately without splitting decimal numbers or standard abbreviations", () => {
    const text =
      "Dr. Cruz achieved a 3.85 GWA at EARIST. Meanwhile, Prof. Lim published two studies (e.g., on leadership).";
    const spans = extractSentenceSpans(text);
    expect(spans).toHaveLength(2);

    const metrics = computeEssayMetrics(text, []);
    expect(metrics.sentenceCount).toBe(2);
    expect(metrics.mechanicsScore).toBe(100);
  });

  it("handles numbered multi-part responses to the official 4-item EARIST essay prompt without false positives", () => {
    const officialPrompt = [
      "Discuss the following comprehensively:",
      "",
      "1. Reasons in pursuing graduate studies?",
      "2. Reasons in choosing your field of specialization?",
      '3. Explain the phrase: “Your philosophy of education is your window to the world and the compass in life.”',
      "4. Why is teaching a vocation, mission, and profession?",
    ].join("\n");

    const numberedEssay = [
      "1. I am pursuing graduate studies to strengthen my research competencies and expand my capacity for institutional leadership.",
      "2. I chose educational management because public schools require evidence-based planning and ethical supervision.",
      "3. A personal philosophy of education shapes how educators interpret society and guides every decision they make with learners.",
      "4. Teaching is a vocation rooted in service, a mission focused on human transformation, and a profession grounded in specialized expertise.",
    ].join("\n\n");

    const result = analyzeEssayDeterministically(officialPrompt, numberedEssay);
    expect(result.issues).toEqual([]);
    expect(result.metrics.sentenceCount).toBe(4);
    expect(result.metrics.paragraphCount).toBe(4);
    expect(result.metrics.mechanicsScore).toBe(100);
  });
});
