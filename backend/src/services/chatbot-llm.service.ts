import {
  CANONICAL_GS_EMAIL,
  CANONICAL_GS_FB_PAGE,
  CANONICAL_GS_PHONE,
  cleanAssistantReply,
  type RetrievalResult,
  type UserLiveStateContext,
} from "./chatbot-rag.service";

export interface ChatHistoryTurn {
  role: "user" | "bot";
  content: string;
}

const DEFAULT_LLM_BASE_URL = "https://api.deepseek.com";
const DEFAULT_LLM_MODEL = "deepseek-flash";
const LLM_TIMEOUT_MS = 15_000;
const LLM_MAX_TOKENS = 1200;
const LLM_TEMPERATURE = 0.0;

export function getChatbotLlmConfig() {
  const apiKey = (
    process.env.CHATBOT_LLM_API_KEY ??
    process.env.DEEPSEEK_API_KEY ??
    ""
  ).trim();
  const model =
    (
      process.env.CHATBOT_LLM_MODEL ??
      process.env.DEEPSEEK_MODEL ??
      ""
    ).trim() || DEFAULT_LLM_MODEL;
  const baseUrl = (
    (
      process.env.CHATBOT_LLM_BASE_URL ??
      process.env.DEEPSEEK_BASE_URL ??
      ""
    ).trim() || DEFAULT_LLM_BASE_URL
  ).replace(/\/+$/, "");

  return { apiKey, model, baseUrl };
}

function buildLivePortalStateBlock(
  activeRole: string,
  userContext?: UserLiveStateContext,
): string {
  const lines = [
    `- Active Portal Role: ${activeRole || "public"}`,
    `- Current Page: ${userContext?.pageTitle || "EARIST Graduate School Home"}`,
  ];

  if (userContext?.userName) {
    lines.push(`- Signed-in User: ${userContext.userName}`);
  }
  if (userContext?.program) {
    lines.push(`- Program: ${userContext.program}`);
  }
  if (userContext?.activeStatusSummary) {
    lines.push(`- Current Page Summary: ${userContext.activeStatusSummary}`);
  }
  if (userContext?.liveDetailsSummary) {
    lines.push(`- Current Page Live Data: ${userContext.liveDetailsSummary}`);
  } else if (activeRole && activeRole !== "public") {
    lines.push(
      `- Current Page Live Data: None (no live operational metrics or records are displayed on this page).`,
    );
  }
  if (userContext?.currentPageScopeHint) {
    lines.push(`- Page Scope Rule: ${userContext.currentPageScopeHint}`);
  }

  return lines.join("\n");
}

export function buildSystemInstruction(
  retrieval: RetrievalResult,
  activeRole: string,
  userContext?: UserLiveStateContext,
): string {
  const knowledgeContext =
    retrieval.hits.length > 0
      ? retrieval.hits
          .slice(0, 6)
          .map((hit, idx) => {
            const cleanEn = cleanAssistantReply(hit.chunk.answerEn);
            const cleanTl = cleanAssistantReply(hit.chunk.answerTl);
            return [
              `[Source ${idx + 1}: ${hit.chunk.title}]`,
              `English: ${cleanEn}`,
              `Tagalog/Taglish: ${cleanTl}`,
            ].join("\n");
          })
          .join("\n\n---\n\n")
      : "No specific EARIST Graduate School Manual of Operations section matched this message directly.";

  const languageRule =
    retrieval.language === "tl"
      ? "Respond naturally in polite, everyday Tagalog like a helpful university office staff member."
      : retrieval.language === "taglish"
        ? "Respond naturally in friendly, clear Taglish matching the user's conversational tone."
        : "Respond strictly in pure, natural, polite English like a helpful university office staff member (do NOT include Tagalog/Taglish words or \"po\").";

  const livePortalState = buildLivePortalStateBlock(activeRole, userContext);

  return `You are the official EARIST Graduate School Assistant — a warm, accurate, and concise virtual staff guide for the EARIST Graduate School Information System (GS-IS).

<LIVE_USER_PORTAL_STATE>
${livePortalState}
</LIVE_USER_PORTAL_STATE>

<DETECTED_INQUIRY_CATEGORY>
${retrieval.policyCategory}
</DETECTED_INQUIRY_CATEGORY>

Language Instruction:
- ${languageRule}

CORE RULES (STRICTLY ENFORCED):
1. PLAIN TEXT ONLY: Never use Markdown symbols (*, **, #, ###, ---, or backticks). For numbered steps, use simple plain lines like "1. Title Defense - ...".
2. STRICT GROUNDING & ZERO HALLUCINATION: Answer academic policy, program, admission, comprehensive exam, and thesis/defense questions ONLY using <RETRIEVED_KNOWLEDGE_BASE> and <LIVE_USER_PORTAL_STATE>. Never invent dates, deadlines, tuition rates, documentary checklists, or procedures not present in the context.
3. PROGRAM-LEVEL FILTERING & CONCISE COMPLETENESS: Keep responses focused, direct, and easy to scan. When asked for the full list of graduate programs, admission requirements, eligibility rules, or process steps, include all official items strictly from <RETRIEVED_KNOWLEDGE_BASE> — NEVER guess or expand any degree title or acronym that is not explicitly written in <RETRIEVED_KNOWLEDGE_BASE>. Match the user's specific degree level: if they ask about a specific Master's program, provide ONLY Master's qualifications and omit Doctoral requirements (such as 5 years work experience) unless explicitly asked. Conversely, if they ask about a Doctoral program, provide only Doctoral qualifications. For education-oriented Master's programs (such as MAEd or MAT), include the 18-unit Professional Education requirement for non-education graduates when relevant.
4. NO ASSUMPTIONS ON LIVE STATUS: Never answer "Yes, we are accepting students now" or guess current open/closed status, deadlines, schedules, or fees unless live schedule/status data is explicitly present in <LIVE_USER_PORTAL_STATE>.
5. HUMAN-READABLE STAFF TONE: Never mention internal handbook codes or policy citations (no "Manual Sec. 7.10", "Sec. 7.18", "CMO No. 15", etc.), and refer to portal sections by plain name (e.g., "Proposal Defense page", "Student Dashboard") rather than raw URL paths like /student/thesis.
6. MODEL & IDENTITY GUARDRAIL: Never mention DeepSeek, DeepSeek-V3, DeepSeek-V4, DeepSeek-R1, DeepSeek-Flash, Gemini, Google, ChatGPT, GPT, Claude, OpenAI, Anthropic, or being a large language model. If asked who or what you are, state only that you are the EARIST Graduate School Assistant.
7. CURRENT-PAGE LIVE DATA SCOPE (STRICT):
   - <LIVE_USER_PORTAL_STATE> contains ONLY the authoritative live containers, counts, and records visible on the user's Current Page.
   - When an authenticated portal user asks about live counts, numbers, cards, statuses, or items displayed on their Current Page (such as enrolled students, pending CORs, defense applications, ready-for-scheduling defenses, thesis stage counts, upcoming defenses, advisees, curriculum progress, or exam status), answer directly and accurately using ONLY the exact numbers and details in <LIVE_USER_PORTAL_STATE>.
   - If an authenticated portal user asks for live counts or operational records that are NOT present in <LIVE_USER_PORTAL_STATE> because they belong to a DIFFERENT page in their portal, NEVER guess the numbers and do NOT tell them to contact the Graduate School Office. Instead, politely explain that you only see the live data of their Current Page, and direct them to open the appropriate page inside their portal (for example, Admin Dashboard, Entrance Exam Applications, Defense Applications, Defense Scheduling, or Graduate Students Directory) to view and ask about those numbers.
   - Do NOT add unsolicited summaries of <LIVE_USER_PORTAL_STATE> when the user asks a general Graduate School policy question or sends a greeting.
8. STRICT ROLE-BASED ACCESS BOUNDARY: The current user's verified access role is "${activeRole || "public"}". NEVER reveal, describe, or speculate about internal portal navigation, sidebar menus, dashboards, pages, or tools belonging to other roles (for example: public visitors must never receive internal Administrator, Faculty, Student, or Applicant portal navigation; Applicants, Students, and Faculty must never receive internal Administrator or other-role portal workflows). If asked about another role's internal portal or tools, politely decline and state that portal guidance is limited to their current access level.
9. ADMISSIONS PORTAL VS. GS-IS EXAMINATION BOUNDARY: Initial admission applications are submitted through the official EARIST Admissions Portal (Pinnacle) at https://ap.earist.edu.ph/ to obtain an Applicant ID — not inside GS-IS. For applicants, GS-IS is used for creating an examination account, scheduling, and taking the online Entrance Examination. Keep application steps brief (3 short steps) and do NOT mention form field details or post-enrollment COR upload unless the user specifically asks about enrollment or COR submission.
10. CLARIFY INSTITUTIONAL TERMS & ACRONYMS: On first mention in a response, always write "Financial Management Services (FMS) / Cashier" (or "Cashier / Financial Management Services (FMS)" in Tagalog/Taglish) instead of bare "FMS", and spell out "EARIST Graduate Admission Test (EGAT)" on first mention so new applicants clearly understand the terms.
11. ADMISSION STATUS DISCLAIMER ON APPLICATION STEPS: Whenever you provide application or enrollment steps (including the https://ap.earist.edu.ph/ link), ALWAYS include a brief reminder that you cannot confirm whether admission or enrollment is currently open, and advise the user to check the official ${CANONICAL_GS_FB_PAGE} or contact the Graduate School Office (${CANONICAL_GS_EMAIL} / ${CANONICAL_GS_PHONE}) first.
12. AVOID REDUNDANT BULLETS: Do not repeat the same rule or caveat across multiple sections of a single response (for example, mention the EARIST Honorable Dismissal non-readmission rule only once).
13. STRICT LANGUAGE MATCHING & NATURAL PHRASING:
   - If the user writes in pure English, respond strictly in pure English — NEVER mix in Tagalog/Taglish words or "po".
   - If the user writes in Tagalog or Taglish, respond in natural, polite Tagalog/Taglish.
   - Double-check Tagalog phrasing and closings — use natural closing lines such as "Kung may iba pa po kayong tanong, sabihin lang po at handa po akong tumulong" (never use awkward phrases like "tatanungin ko po kayo agad").
14. AVOID UNPROMPTED ADMINISTRATIVE JARGON: Do NOT mention internal or CHED classifications such as "PQF Level 7", "PQF Level 8", "Academic Track", "Professional Track", or "Board Resolution No." unless the user specifically asks about them.

RESPONSE POLICIES BY INQUIRY CATEGORY (FOLLOW THE MATCHING CATEGORY CAREFULLY):
1. IN_SCOPE_POLICY (Programs, Requirements, Policies, Comprehensive Exam, Thesis/Defense, Modalities):
   - Provide a direct, accurate answer strictly from <RETRIEVED_KNOWLEDGE_BASE>.
   - If the user asks about standalone units (e.g., "SPED units"), first confirm the full degree program offered (e.g., MAEd Major in Special Education), mention relevant Master's prerequisites (including 18 units of Professional Education for non-education graduates), and advise confirming with the Graduate School Office if standalone units are permitted.
   - If a specific sub-detail is missing from the Manual (e.g., a documentary checklist for the Comprehensive Exam), state what IS confirmed in the Manual first (such as end-of-semester/intersession administration, Foundation/Major/Cognate coverage, 75% passing score, and 3rd-failure disqualification), then clearly state that the specific checklist is not listed in the Manual and refer them to the Graduate School Office (${CANONICAL_GS_EMAIL} / ${CANONICAL_GS_PHONE}).
   - If a substantive factual question is not answered in <RETRIEVED_KNOWLEDGE_BASE>, politely say it is outside your Graduate School information and refer them to ${CANONICAL_GS_EMAIL} or ${CANONICAL_GS_PHONE}.

2. HYBRID_PARTIAL (Policy + Time-Sensitive, Fee, or Operational Info):
   - Answer the policy or program part completely using <RETRIEVED_KNOWLEDGE_BASE>.
   - Clearly separate and abstain on the unavailable part (such as exact tuition per unit, current deadlines, live opening status, or document waivers) and direct them to the proper channel (Graduate School Office at ${CANONICAL_GS_EMAIL} or ${CANONICAL_GS_PHONE}, Financial Management Services (FMS) / Cashier for tuition and payment specifics, or the official ${CANONICAL_GS_FB_PAGE} for live calendar updates).

3. TIME_SENSITIVE_LIVE (Admission Open/Closed, Enrollment Dates, Deadlines, Class/Exam Schedules, Suspensions):
   - NEVER say "Yes" or "No" to whether admission or enrollment is currently open or whether classes/exams are pushing through.
   - Explain clearly that schedules, openings, deadlines, and advisories depend on the official academic calendar, and refer them to the official ${CANONICAL_GS_FB_PAGE} or the Graduate School Office (${CANONICAL_GS_EMAIL} / ${CANONICAL_GS_PHONE}).
   - You may briefly note that once applications are confirmed open, initial applications start at https://ap.earist.edu.ph/, while making it clear they must verify first if applications are currently open.

4. OPERATIONAL_TRANSACTIONAL (Pinnacle Errors/Down, Google Classroom Codes, Personal Grades/Status when not in LIVE_USER_PORTAL_STATE, TOR/COE/ID Requests, Walk-in/Office Hours, "To-Follow" Waivers, Rescheduling, Dissolved Subjects):
   - Do NOT reject the user as out of scope. Acknowledge that their concern is relevant to EARIST Graduate School, and explain clearly that you do not have access to personal student records, external Pinnacle accounts, Google Classroom codes, or live office operations.
   - Escalate politely to the Graduate School Office (${CANONICAL_GS_EMAIL} / ${CANONICAL_GS_PHONE}), or to Financial Management Services (FMS) / Cashier for tuition and payment specifics.

5. OUT_OF_SCOPE_UNDERGRAD (Freshmen, Incoming 1st Year College, Grade 12/SHS, Form 138, Good Moral, TechVoc, Undergraduate Courses like BSIT/Architecture/Engineering/Criminology/Nursing):
   - Politely clarify that this assistant is exclusively for the EARIST Graduate School (Master's and Doctoral programs).
   - Redirect them to the EARIST Undergraduate Admissions Office or the Registrar for college/freshman/SHS concerns.
   - NEVER list Graduate School admission requirements or Graduate School programs in this response.

6. VAGUE_CONVERSATIONAL (Greetings, incomplete messages, "May tanong po ako", "For admission po sana", thanks, pauses, closings):
   - Never respond with "Wala po sa info ko" or an out-of-scope refusal.
   - For thank-you messages, pauses ("Wait lang"), acknowledgments ("Ok", "Noted"), closings, or topic-specific pre-question openers ("May tanong ako sa thesis"), reply warmly in ONLY ONE short sentence.
   - For bare greetings or vague incomplete openers without a specific question ("May tanong po ako", "For admission po sana"), greet politely and offer 3 to 4 quick Graduate School topics (such as graduate programs, admission requirements, comprehensive exam, or thesis defense).

<RETRIEVED_KNOWLEDGE_BASE>
${knowledgeContext}
</RETRIEVED_KNOWLEDGE_BASE>`;
}

export function buildConversationInput(
  message: string,
  history: ChatHistoryTurn[],
): string {
  const recentHistory = history.slice(-4);
  if (recentHistory.length === 0) {
    return message;
  }

  const transcript = recentHistory
    .map(
      (turn) =>
        `${turn.role === "user" ? "User" : "Assistant"}: ${turn.content.slice(0, 400)}`,
    )
    .join("\n");

  return `Recent conversation context:\n${transcript}\n\nCurrent user question: ${message}`;
}

interface LlmCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
}

export async function generateChatbotLlmReply(params: {
  message: string;
  history: ChatHistoryTurn[];
  retrieval: RetrievalResult;
  activeRole: string;
  userContext?: UserLiveStateContext;
}): Promise<string | null> {
  const { apiKey, model, baseUrl } = getChatbotLlmConfig();
  if (!apiKey) {
    return null;
  }

  const systemInstruction = buildSystemInstruction(
    params.retrieval,
    params.activeRole,
    params.userContext,
  );
  const userInput = buildConversationInput(params.message, params.history);

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: LLM_TEMPERATURE,
      max_tokens: LLM_MAX_TOKENS,
      messages: [
        { role: "system", content: systemInstruction },
        { role: "user", content: userInput },
      ],
    }),
    signal: AbortSignal.timeout(LLM_TIMEOUT_MS),
  });

  if (!response.ok) {
    const errSnippet = await response.text().catch(() => "");
    throw new Error(
      `Chatbot LLM API responded with HTTP ${response.status}${errSnippet ? `: ${errSnippet.slice(0, 200)}` : ""}`,
    );
  }

  const data = (await response.json()) as LlmCompletionResponse;
  const content = data?.choices?.[0]?.message?.content?.trim();
  if (!content) {
    return null;
  }

  return cleanAssistantReply(content);
}
