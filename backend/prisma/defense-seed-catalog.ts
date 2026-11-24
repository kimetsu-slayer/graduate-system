/**
 * Single Source of Truth for the EARIST GS-IS Capstone Defense Demo Seed
 * and Auto-Generated Printable Accounts & GoLogin Playbook PDF.
 *
 * Keeping all account metadata, GoLogin profile recommendations, reference
 * asset mappings, and Panelist Q&A quick-lookup entries in one module
 * guarantees 100% parity between the seeded database and the generated PDF.
 */

import path from "path";

export const DEFENSE_DEFAULT_PASSWORD = "password123";

const REPO_ROOT = path.resolve(__dirname, "../..");
const COR_SCANNED_DIR = path.join(
  REPO_ROOT,
  "docs",
  "evaluation",
  "cor-test-dataset",
  "02-scanned-pdf",
);

export const DEFENSE_REFERENCE_PATHS = {
  corDir: COR_SCANNED_DIR,
  corMarkSantos: path.join(
    COR_SCANNED_DIR,
    "OCR-02-A_Scanned-PDF_MAT-Electrical.pdf",
  ),
  corElenaMendoza: path.join(COR_SCANNED_DIR, "OCR-02-B_Scanned-PDF_DPA.pdf"),
  corCarlosBautista: path.join(COR_SCANNED_DIR, "OCR-02-C_Scanned-PDF_MPA.pdf"),
  manuscriptSample:
    process.env.DEFENSE_MANUSCRIPT_SAMPLE_PATH?.trim() ||
    path.resolve(REPO_ROOT, "../../refactor/manuscript-sample/CAPSTONE-CH1-3.pdf"),
} as const;

export const DEFENSE_DISPLAY_PATHS = {
  corElenaMendoza:
    "docs/evaluation/cor-test-dataset/02-scanned-pdf/OCR-02-B_Scanned-PDF_DPA.pdf",
  corMarkSantos:
    "docs/evaluation/cor-test-dataset/02-scanned-pdf/OCR-02-A_Scanned-PDF_MAT-Electrical.pdf",
  corCarlosBautista:
    "docs/evaluation/cor-test-dataset/02-scanned-pdf/OCR-02-C_Scanned-PDF_MPA.pdf",
  manuscriptSample:
    "DEFENSE_MANUSCRIPT_SAMPLE_PATH (default: ../../refactor/manuscript-sample/CAPSTONE-CH1-3.pdf)",
} as const;

export interface DefenseAdminAccountSpec {
  email: string;
  title?: string;
  firstName: string;
  lastName: string;
  accessLevel: "FULL" | "RESTRICTED";
  capabilities: string[];
  gologinProfile: string;
  demoPurpose: string;
}

export interface DefenseFacultyAccountSpec {
  email: string;
  title: string;
  firstName: string;
  lastName: string;
  isExternal: boolean;
  isAvailableAsAdviser: boolean;
  canEvaluateEssays: boolean;
  officeAffiliation: string;
  specialization: string;
  gologinProfile: string;
  demoRoleSummary: string;
}

export interface DefenseApplicantAccountSpec {
  email: string;
  firstName: string;
  lastName: string;
  cellphone: string;
  pinnacleId: string;
  programLookup: { code: string; majorContains?: string };
  programLabel: string;
  stageTag: string;
  examState:
    | "UNBOOKED"
    | "READY_TO_TAKE"
    | "TAKEN_PENDING_ESSAY"
    | "PASSED_COR_PENDING"
    | "PASSED_COR_READY"
    | "FAILED"
    | "MISSED";
  referenceFileNote: string;
  demoNotes: string;
}

export interface DefenseStudentAccountSpec {
  email: string;
  firstName: string;
  lastName: string;
  studentNumber: string;
  cellphone: string;
  programLookup: { code: string; majorContains?: string };
  programLabel: string;
  stageTag: string;
  scenarioKey:
    | "VERIFIED_COR_COURSEWORK"
    | "WCE_ONE_FAILED"
    | "WCE_DISMISSED"
    | "TITLE_READY"
    | "TITLE_PENDING_REVIEW"
    | "TITLE_SCHEDULED_DOCTORAL"
    | "TITLE_PASSED_ADVISER_READY"
    | "ADVISER_PENDING_CONFORME"
    | "ADVISER_PENDING_DEAN"
    | "PROPOSAL_PENDING_ADVISER_REVIEW"
    | "PROPOSAL_LIVE_COLLABORATIVE"
    | "FINAL_STRIKE_CLEARED_DOCTORAL"
    | "FINAL_PASSED_DATABANK_PENDING";
  referenceFileNote: string;
  demoNotes: string;
}

export interface GoLoginProfileGuide {
  profileName: string;
  defaultEmail: string;
  displayName: string;
  roleBadge: string;
  openUrl: string;
  purpose: string;
}

export interface PanelistQaQuickJump {
  questionTopic: string;
  accountEmail: string;
  gologinProfile: string;
  targetRoute: string;
  actionSteps: string;
}

export const DEFENSE_ADMIN_ACCOUNTS: DefenseAdminAccountSpec[] = [
  {
    email: "admin@earist.edu.ph",
    firstName: "Graduate School",
    lastName: "Administrator",
    accessLevel: "FULL",
    capabilities: [],
    gologinProfile: "Profile 1 — Full Admin",
    demoPurpose:
      "Full system oversight: Analytics & AI Assistant, Exam Slots, COR Verification, WCE, Defense Scheduling, GS-020 Dean Approval, Databank/Repository, Storage Health, Officials & Settings.",
  },
  {
    email: "clarisse.mendoza@earist.edu.ph",
    title: "Ms.",
    firstName: "Clarisse",
    lastName: "Mendoza",
    accessLevel: "RESTRICTED",
    capabilities: [
      "applicants.manage",
      "students.manage",
      "exam.schedules.manage",
      "exam.records.manage",
      "cor.verify",
    ],
    gologinProfile: "Profile 2 — Restricted Admin (RBAC)",
    demoPurpose:
      "Admissions & Exam Staff with restricted capabilities — demonstrates RBAC menu scoping (no Thesis Scheduling, Settings, Analytics, or Storage access).",
  },
];

export const DEFENSE_FACULTY_ACCOUNTS: DefenseFacultyAccountSpec[] = [
  {
    email: "mateo.soriano@earist.edu.ph",
    title: "Dr.",
    firstName: "Mateo",
    lastName: "Soriano",
    isExternal: false,
    isAvailableAsAdviser: true,
    canEvaluateEssays: true,
    officeAffiliation: "EARIST Graduate School",
    specialization: "Educational Management",
    gologinProfile: "Profile 3 — Chairman & Essay Grader",
    demoRoleSummary:
      "Defense Chairman (scoring, GS-011 review, conclusion, RAP e-sign) + Entrance Exam Essay Evaluator.",
  },
  {
    email: "william.marcial@earist.edu.ph",
    title: "Dr.",
    firstName: "William",
    lastName: "Marcial",
    isExternal: false,
    isAvailableAsAdviser: true,
    canEvaluateEssays: false,
    officeAffiliation: "EARIST Graduate School",
    specialization: "Business Administration",
    gologinProfile: "Profile 4 — Adviser & Panelist",
    demoRoleSummary:
      "Thesis Adviser (GS-020 CONFORME, GS-017 Proposal/Final Manuscript Certification) + Panelist Evaluator.",
  },
  {
    email: "danilo.cruz@earist.edu.ph",
    title: "Prof.",
    firstName: "Danilo",
    lastName: "Cruz",
    isExternal: false,
    isAvailableAsAdviser: true,
    canEvaluateEssays: false,
    officeAffiliation: "EARIST Graduate School",
    specialization: "Science Education",
    gologinProfile: "Profile 5 — Rapporteur",
    demoRoleSummary:
      "Defense Rapporteur (collaborative minutes/notes editor & irreversible notes finalization).",
  },
  {
    email: "ana.reyes@earist.edu.ph",
    title: "Dr.",
    firstName: "Ana",
    lastName: "Reyes",
    isExternal: false,
    isAvailableAsAdviser: true,
    canEvaluateEssays: true,
    officeAffiliation: "EARIST Graduate School",
    specialization: "Industrial Psychology",
    gologinProfile: "On-demand",
    demoRoleSummary: "Internal Panelist, Essay Evaluator, and Doctoral Adviser.",
  },
  {
    email: "benjamin.santos@earist.edu.ph",
    title: "Dr.",
    firstName: "Benjamin",
    lastName: "Santos",
    isExternal: false,
    isAvailableAsAdviser: true,
    canEvaluateEssays: false,
    officeAffiliation: "EARIST Graduate School",
    specialization: "Mathematics Education",
    gologinProfile: "On-demand",
    demoRoleSummary: "Internal Panelist (Master's & Doctoral committees).",
  },
  {
    email: "elise.torres@earist.edu.ph",
    title: "Dr.",
    firstName: "Elise",
    lastName: "Torres",
    isExternal: false,
    isAvailableAsAdviser: true,
    canEvaluateEssays: true,
    officeAffiliation: "EARIST Graduate School",
    specialization: "Special Education",
    gologinProfile: "On-demand",
    demoRoleSummary: "Internal Panelist (Doctoral evaluator) + Essay Evaluator.",
  },
  {
    email: "cara.lim@earist.edu.ph",
    title: "Prof.",
    firstName: "Cara",
    lastName: "Lim",
    isExternal: false,
    isAvailableAsAdviser: true,
    canEvaluateEssays: false,
    officeAffiliation: "EARIST Graduate School",
    specialization: "Guidance and Counseling",
    gologinProfile: "On-demand",
    demoRoleSummary: "Defense Facilitator across Master's & Doctoral sessions.",
  },
  {
    email: "hanna.perdido@earist.edu.ph",
    title: "Prof.",
    firstName: "Hanna Mae",
    lastName: "Perdido",
    isExternal: true,
    isAvailableAsAdviser: false,
    canEvaluateEssays: false,
    officeAffiliation: "External / Partner University",
    specialization: "Public Administration",
    gologinProfile: "On-demand",
    demoRoleSummary:
      "External Panelist (scores & signs RAP; automatically excluded from GS-020 Adviser candidates).",
  },
  {
    email: "fernando.navarro@earist.edu.ph",
    title: "Dr.",
    firstName: "Fernando",
    lastName: "Navarro",
    isExternal: true,
    isAvailableAsAdviser: false,
    canEvaluateEssays: false,
    officeAffiliation: "External / Industry & SUC Partner",
    specialization: "Electronics Technology",
    gologinProfile: "On-demand",
    demoRoleSummary: "External Doctoral Panelist (6th evaluator seat for Doctoral defenses).",
  },
];

export const DEFENSE_APPLICANT_ACCOUNTS: DefenseApplicantAccountSpec[] = [
  {
    email: "mark.santos@earist.edu.ph",
    firstName: "Mark Anthony",
    lastName: "Santos",
    cellphone: "+639171010101",
    pinnacleId: "PIN-2026-101",
    programLookup: { code: "MAT", majorContains: "Electrical" },
    programLabel: "MAT - Electrical Technology",
    stageTag: "COR PENDING VERIFICATION",
    examState: "PASSED_COR_PENDING",
    referenceFileNote: "OCR-02-A_Scanned-PDF_MAT-Electrical.pdf (pre-uploaded + OCR extracted)",
    demoNotes:
      "Passed EGAT (82/100). Real scanned COR already uploaded & OCR-extracted. Open Admin /admin/exam/cor to inspect suggestions and Verify & Promote to Student.",
  },
  {
    email: "elena.mendoza@earist.edu.ph",
    firstName: "Elena Gomez",
    lastName: "Mendoza",
    cellphone: "+639171010102",
    pinnacleId: "PIN-2026-102",
    programLookup: { code: "DPA" },
    programLabel: "Doctor of Public Administration (DPA)",
    stageTag: "READY FOR LIVE COR UPLOAD",
    examState: "PASSED_COR_READY",
    referenceFileNote: "Upload live: OCR-02-B_Scanned-PDF_DPA.pdf",
    demoNotes:
      "Passed EGAT (86/100). No COR uploaded yet. Keep logged into Profile 6 to demonstrate live scanned COR upload + real-time OCR extraction.",
  },
  {
    email: "paolo.villanueva@earist.edu.ph",
    firstName: "Paolo",
    lastName: "Villanueva",
    cellphone: "+639171010103",
    pinnacleId: "PIN-2026-103",
    programLookup: { code: "MBA" },
    programLabel: "Master in Business Administration (MBA)",
    stageTag: "READY TO BOOK EXAM SLOT",
    examState: "UNBOOKED",
    referenceFileNote: "None",
    demoNotes:
      "Fresh registered applicant (Terms & Privacy unaccepted + no exam slot booked). Use to demo live Terms & Privacy Gate modal + real-time slot selection on /applicant/schedule.",
  },
  {
    email: "sofia.aquino@earist.edu.ph",
    firstName: "Sofia",
    lastName: "Aquino",
    cellphone: "+639171010104",
    pinnacleId: "PIN-2026-104",
    programLookup: { code: "MAEd", majorContains: "Administration" },
    programLabel: "MAEd - Administration & Supervision",
    stageTag: "AUTHORIZED TO TAKE EXAM LIVE",
    examState: "READY_TO_TAKE",
    referenceFileNote: "Published OLSAT 1-72 MCQ + Essay #73 revision",
    demoNotes:
      "Exam slot scheduled & Admin-authorized to start. Open /applicant/exam to show live online MCQ + Essay exam interface and timer.",
  },
  {
    email: "isabel.fernandez@earist.edu.ph",
    firstName: "Isabel",
    lastName: "Fernandez",
    cellphone: "+639171010105",
    pinnacleId: "PIN-2026-105",
    programLookup: { code: "MAIE" },
    programLabel: "MAIE - Hotel & Restaurant Mgmt.",
    stageTag: "PENDING ESSAY GRADING",
    examState: "TAKEN_PENDING_ESSAY",
    referenceFileNote: "MCQ auto-scored (52/70) + Essay response saved",
    demoNotes:
      "Completed online exam; MCQ auto-graded, essay awaiting faculty scoring. Open Profile 3 (Dr. Mateo Soriano) -> /panelist/essay-evaluations to grade live.",
  },
  {
    email: "ricardo.castro@earist.edu.ph",
    firstName: "Ricardo",
    lastName: "Castro",
    cellphone: "+639171010106",
    pinnacleId: "PIN-2026-106",
    programLookup: { code: "MAIP" },
    programLabel: "MA in Industrial Psychology (MAIP)",
    stageTag: "EXAM FAILED (RECONSIDERATION)",
    examState: "FAILED",
    referenceFileNote: "Scored 42/100 (MCQ 30 + Essay 12)",
    demoNotes:
      "Shows Failed entrance exam view on Applicant portal and Admin Reconsideration (PASSED_RECONSIDERED) workflow on /admin/exam/scores.",
  },
  {
    email: "andres.ramos@earist.edu.ph",
    firstName: "Andres",
    lastName: "Ramos",
    cellphone: "+639171010107",
    pinnacleId: "PIN-2026-107",
    programLookup: { code: "MSM" },
    programLabel: "MS in Mathematics (MSM)",
    stageTag: "EXAM MISSED (APPEAL FLOW)",
    examState: "MISSED",
    referenceFileNote: "Past slot missed",
    demoNotes:
      "Shows Missed Exam status + Missed Appeal / Admin Reschedule Amendment lifecycle.",
  },
];

export const DEFENSE_STUDENT_ACCOUNTS: DefenseStudentAccountSpec[] = [
  {
    email: "carlos.bautista@earist.edu.ph",
    firstName: "Carlos Miguel",
    lastName: "Bautista",
    studentNumber: "241-16204M",
    cellphone: "+639172010101",
    programLookup: { code: "MPA" },
    programLabel: "Master in Public Administration (MPA)",
    stageTag: "VERIFIED COR + COURSEWORK",
    scenarioKey: "VERIFIED_COR_COURSEWORK",
    referenceFileNote: "OCR-02-C_Scanned-PDF_MPA.pdf (VERIFIED CorUpload + CorRecord)",
    demoNotes:
      "Promoted via Admin-verified COR (Reg No. 2526221890). Shows Student Profile, Verified COR history, Curriculum Checklist progress, and 4-yr Residency Tracking.",
  },
  {
    email: "miguel.dizon@earist.edu.ph",
    firstName: "Miguel",
    lastName: "Dizon",
    studentNumber: "2026-1002",
    cellphone: "+639172010102",
    programLookup: { code: "MBA" },
    programLabel: "Master in Business Administration (MBA)",
    stageTag: "WCE BLOCKED (1 FAILED)",
    scenarioKey: "WCE_ONE_FAILED",
    referenceFileNote: "None",
    demoNotes:
      "1 failed Comprehensive Exam attempt. Demonstrates WCE gate blocking Title Defense until WCE is passed.",
  },
  {
    email: "pedro.alcantara@earist.edu.ph",
    firstName: "Pedro",
    lastName: "Alcantara",
    studentNumber: "2026-1003",
    cellphone: "+639172010103",
    programLookup: { code: "MPA" },
    programLabel: "Master in Public Administration (MPA)",
    stageTag: "DISMISSED (3 WCE FAILS)",
    scenarioKey: "WCE_DISMISSED",
    referenceFileNote: "None (Handbook §7.15.4)",
    demoNotes:
      "3 failed WCE attempts -> automatically marked DISMISSED per EARIST Manual §7.15.4. Visible in Admin Student Directory.",
  },
  {
    email: "rafael.santos@earist.edu.ph",
    firstName: "Rafael",
    lastName: "Santos",
    studentNumber: "2026-1004",
    cellphone: "+639172010104",
    programLookup: { code: "MBA" },
    programLabel: "Master in Business Administration (MBA)",
    stageTag: "TITLE: READY TO APPLY",
    scenarioKey: "TITLE_READY",
    referenceFileNote: "Upload live: COR + Receipt + 3 titles",
    demoNotes:
      "WCE Passed (with Cert No.) & Curriculum complete. Use to demonstrate live Title Defense application submission (/student/thesis/title-defense).",
  },
  {
    email: "camille.reyes@earist.edu.ph",
    firstName: "Camille",
    lastName: "Reyes",
    studentNumber: "2026-1005",
    cellphone: "+639172010105",
    programLookup: { code: "MAEd", majorContains: "Administration" },
    programLabel: "MAEd - Administration & Supervision",
    stageTag: "TITLE: PENDING ADMIN SCHEDULING",
    scenarioKey: "TITLE_PENDING_REVIEW",
    referenceFileNote: "3 Proposed Titles + COR + O.R. OR-2026-1005T",
    demoNotes:
      "Title Defense application submitted. Open Admin /admin/thesis/applications & /admin/thesis/scheduling to review, approve, and assign panel live.",
  },
  {
    email: "maricel.valdez@earist.edu.ph",
    firstName: "Maricel",
    lastName: "Valdez",
    studentNumber: "2026-2001",
    cellphone: "+639172010201",
    programLookup: { code: "Ed.D.-EM" },
    programLabel: "Doctor of Education - Educ. Mgmt. (Ed.D.-EM)",
    stageTag: "DOCTORAL TITLE: SCHEDULED (8 SEATS)",
    scenarioKey: "TITLE_SCHEDULED_DOCTORAL",
    referenceFileNote: "3 Titles + COR + O.R. OR-2026-2001T",
    demoNotes:
      "Upcoming Doctoral Title Defense (6 panelists incl. 2 external + Facilitator + Rapporteur). Demonstrates GS-006/007 Defense Application PDF & Manage Schedule/Committee correction.",
  },
  {
    email: "jerome.villanueva@earist.edu.ph",
    firstName: "Jerome",
    lastName: "Villanueva",
    studentNumber: "2026-1006",
    cellphone: "+639172010106",
    programLookup: { code: "MAT", majorContains: "Mathematics" },
    programLabel: "MAT - Mathematics",
    stageTag: "ADVISER REQUEST: READY TO SUBMIT",
    scenarioKey: "TITLE_PASSED_ADVISER_READY",
    referenceFileNote: "Passed Title Defense + Finalized Title RAP",
    demoNotes:
      "Title Defense passed & RAP finalized. Open /student/thesis/adviser-request to show ODP candidate filtering (external/facilitator/rapporteur excluded) & Student e-sign for GS-020.",
  },
  {
    email: "andrea.bautista@earist.edu.ph",
    firstName: "Andrea",
    lastName: "Bautista",
    studentNumber: "2026-1007",
    cellphone: "+639172010107",
    programLookup: { code: "MAEd", majorContains: "Guidance" },
    programLabel: "MAEd - Guidance & Counseling",
    stageTag: "GS-020: PENDING ADVISER CONFORME",
    scenarioKey: "ADVISER_PENDING_CONFORME",
    referenceFileNote: "Signed GS-020 sent to Dr. William Marcial",
    demoNotes:
      "Student already signed & submitted GS-020 to Dr. William Marcial. Open Profile 4 (/panelist/adviser-requests) to click CONFORME live.",
  },
  {
    email: "marco.delarosa@earist.edu.ph",
    firstName: "Marco",
    lastName: "Dela Rosa",
    studentNumber: "2026-1008",
    cellphone: "+639172010108",
    programLookup: { code: "MBA" },
    programLabel: "Master in Business Administration (MBA)",
    stageTag: "GS-020: PENDING DEAN APPROVAL",
    scenarioKey: "ADVISER_PENDING_DEAN",
    referenceFileNote: "Student-signed + Dr. William Marcial CONFORMED",
    demoNotes:
      "Adviser already CONFORMED. Open Profile 1 Admin (/admin/thesis/advisers) -> Approve -> atomically activates Adviser & unlocks Official Finalized GS-020 PDF.",
  },
  {
    email: "patricia.gomez@earist.edu.ph",
    firstName: "Patricia",
    lastName: "Gomez",
    studentNumber: "2026-1009",
    cellphone: "+639172010109",
    programLookup: { code: "MPA" },
    programLabel: "Master in Public Administration (MPA)",
    stageTag: "PROPOSAL: PENDING ADVISER REVIEW (GS-017)",
    scenarioKey: "PROPOSAL_PENDING_ADVISER_REVIEW",
    referenceFileNote: "CAPSTONE-CH1-3.pdf (91-page Proposal Manuscript)",
    demoNotes:
      "Active Adviser (Dr. William Marcial) assigned; student uploaded 91-page manuscript. Open Profile 4 (/panelist/adviser-reviews) to view PDF & click Certify & E-Sign GS-017 live.",
  },
  {
    email: "daniel.ramos@earist.edu.ph",
    firstName: "Daniel",
    lastName: "Ramos",
    studentNumber: "2026-1010",
    cellphone: "+639172010110",
    programLookup: { code: "MBA" },
    programLabel: "Master in Business Administration (MBA)",
    stageTag: "PROPOSAL: LIVE DEFENSE WORKSPACE",
    scenarioKey: "PROPOSAL_LIVE_COLLABORATIVE",
    referenceFileNote: "CAPSTONE-CH1-3.pdf (91-page certified GS-017 manuscript)",
    demoNotes:
      "MAIN DEFENSE DEMO (Profile 7)! Session IN_PROGRESS (exact 7-seat Master's panel): 2 of 4 evaluators already FINALIZED (V2 matrix); Chairman (Profile 3) & Panelist (Profile 4) can score live, Rapporteur (Profile 5) can finalize notes -> triggers GS-011 Summary, Conclusion, & Official Committee Report PDF! Also has finalized GS-020 & GS-017 PDFs.",
  },
  {
    email: "lorenzo.torres@earist.edu.ph",
    firstName: "Lorenzo",
    lastName: "Torres",
    studentNumber: "2026-2002",
    cellphone: "+639172010202",
    programLookup: { code: "PhD-IP" },
    programLabel: "PhD in Industrial Psychology (PhD-IP)",
    stageTag: "FINAL: STRIKE CLEARED (8.4%) — READY",
    scenarioKey: "FINAL_STRIKE_CLEARED_DOCTORAL",
    referenceFileNote: "CAPSTONE-CH1-3.pdf + STRIKE Similarity Report (8.4%, AI 6.2%)",
    demoNotes:
      "Proposal Passed + Final Manuscript cleared STRIKE (<20%) + Final GS-017 Certified. Demonstrates STRIKE Plagiarism & AI detection report + Final Defense readiness.",
  },
  {
    email: "clarissa.magbanua@earist.edu.ph",
    firstName: "Clarissa",
    lastName: "Magbanua",
    studentNumber: "2026-1012",
    cellphone: "+639172010112",
    programLookup: { code: "MBA" },
    programLabel: "Master in Business Administration (MBA)",
    stageTag: "FINAL PASSED -> DATABANK PENDING",
    scenarioKey: "FINAL_PASSED_DATABANK_PENDING",
    referenceFileNote: "CAPSTONE-CH1-3.pdf + Full GS-011/GS-017/GS-020/RAP history",
    demoNotes:
      "Completed entire thesis pipeline (Title -> Proposal -> STRIKE -> Final Passed + Final RAP Finalized) and submitted to Research Databank (PENDING_REVIEW). Open Profile 1 Admin /admin/repository to Approve & Publish live!",
  },
];

export const GOLOGIN_PROFILES: GoLoginProfileGuide[] = [
  {
    profileName: "Profile 1 — Full Admin",
    defaultEmail: "admin@earist.edu.ph",
    displayName: "Graduate School Administrator",
    roleBadge: "ADMIN (FULL)",
    openUrl: "/admin/dashboard",
    purpose:
      "Main control tower: Analytics + AI Assistant, COR Verification, WCE, Scheduling, GS-020 Dean Approval, Databank/Repository, Storage Health, Officials.",
  },
  {
    profileName: "Profile 2 — Restricted Admin",
    defaultEmail: "clarisse.mendoza@earist.edu.ph",
    displayName: "Ms. Clarisse Mendoza",
    roleBadge: "ADMIN (RESTRICTED)",
    openUrl: "/admin/dashboard",
    purpose:
      "Instant RBAC demo — shows restricted navigation & permissions (Admissions/Exam/COR only).",
  },
  {
    profileName: "Profile 3 — Faculty Chairman",
    defaultEmail: "mateo.soriano@earist.edu.ph",
    displayName: "Dr. Mateo Soriano",
    roleBadge: "FACULTY / CHAIRMAN",
    openUrl: "/panelist/dashboard",
    purpose:
      "Live Defense Chairman (Daniel Ramos workspace: scoring, GS-011 summary, conclusion, RAP e-sign) + Entrance Exam Essay Grading (Isabel Fernandez).",
  },
  {
    profileName: "Profile 4 — Faculty Adviser",
    defaultEmail: "william.marcial@earist.edu.ph",
    displayName: "Dr. William Marcial",
    roleBadge: "FACULTY / ADVISER",
    openUrl: "/panelist/advisees",
    purpose:
      "GS-020 Adviser CONFORME (Andrea Bautista), GS-017 Manuscript Certification (Patricia Gomez), Panelist Scoring & RAP E-Sign (Daniel Ramos).",
  },
  {
    profileName: "Profile 5 — Faculty Rapporteur",
    defaultEmail: "danilo.cruz@earist.edu.ph",
    displayName: "Prof. Danilo Cruz",
    roleBadge: "FACULTY / RAPPORTEUR",
    openUrl: "/panelist/defense-workspace",
    purpose:
      "Collaborative Defense Workspace Rapporteur Notes & Irreversible Note Finalization (Daniel Ramos).",
  },
  {
    profileName: "Profile 6 — Applicant Window",
    defaultEmail: "PIN-2026-102",
    displayName: "Elena Gomez Mendoza (elena.mendoza@earist.edu.ph)",
    roleBadge: "APPLICANT",
    openUrl: "/applicant/cor-upload",
    purpose:
      "Login via Applicant tab using Applicant ID: PIN-2026-102. Pre-logged in for live Scanned COR upload (OCR-02-B_Scanned-PDF_DPA.pdf). Switch to PIN-2026-103 (Paolo) or PIN-2026-104 (Sofia) if asked.",
  },
  {
    profileName: "Profile 7 — Student Window",
    defaultEmail: "2026-1010",
    displayName: "Daniel Ramos (daniel.ramos@earist.edu.ph)",
    roleBadge: "STUDENT",
    openUrl: "/student/journey",
    purpose:
      "Login via Student tab using Student No.: 2026-1010. Main Proposal Defense journey (91-page CAPSTONE-CH1-3.pdf, GS-020, GS-017, GS-006/007). Switch to 2026-1004 / 2026-1006 / 2026-2002 / 2026-1012 on demand.",
  },
];

export const PANELIST_QA_MATRIX: PanelistQaQuickJump[] = [
  {
    questionTopic: "COR OCR Extraction (Already Uploaded -> Admin Verify)",
    accountEmail: "admin@earist.edu.ph",
    gologinProfile: "Profile 1",
    targetRoute: "/admin/exam/cor",
    actionSteps:
      "Open Mark Anthony Santos (PIN-2026-101, MAT-Electrical) -> inspect scanned OCR-02-A PDF + OCR extracted suggestions -> Verify & Promote to Student.",
  },
  {
    questionTopic: "Live COR Upload + Real-Time OCR Demo",
    accountEmail: "PIN-2026-102 (Elena Mendoza)",
    gologinProfile: "Profile 6",
    targetRoute: "/applicant/cor-upload",
    actionSteps:
      "Login Applicant ID PIN-2026-102 -> upload docs/evaluation/cor-test-dataset/02-scanned-pdf/OCR-02-B_Scanned-PDF_DPA.pdf -> switch to Profile 1 (/admin/exam/cor) to see extracted data.",
  },
  {
    questionTopic: "Online Entrance Exam (MCQ + Essay) & Faculty Essay Grading",
    accountEmail: "PIN-2026-104 (Sofia) -> mateo.soriano@earist.edu.ph",
    gologinProfile: "Profile 6 -> Profile 3",
    targetRoute: "/applicant/exam & /panelist/essay-evaluations",
    actionSteps:
      "Login Applicant ID PIN-2026-104 (Sofia Aquino) to show live exam UI; switch to Profile 3 (Dr. Soriano) to grade Isabel Fernandez (PIN-2026-105) pending essay.",
  },
  {
    questionTopic: "Role-Based Access Control (RBAC / Restricted Admin)",
    accountEmail: "clarisse.mendoza@earist.edu.ph",
    gologinProfile: "Profile 2",
    targetRoute: "/admin/dashboard",
    actionSteps:
      "Compare sidebar & restricted actions against Profile 1 Full Admin (no Settings, Analytics, Thesis Scheduling, or Storage access).",
  },
  {
    questionTopic: "Student Profile, Verified COR, Curriculum & Residency",
    accountEmail: "241-16204M (Carlos Bautista)",
    gologinProfile: "Profile 7 (or Profile 1)",
    targetRoute: "/student/curriculum & /student/profile",
    actionSteps:
      "Login Student No. 241-16204M -> show verified COR (OCR-02-C), completed/in-progress curriculum units, and 4-year residency tracker.",
  },
  {
    questionTopic: "WCE Gate & 3-Strike Dismissal Policy (Manual §7.15.4)",
    accountEmail: "2026-1002 (Miguel) / 2026-1003 (Pedro)",
    gologinProfile: "Profile 1 (or Profile 7)",
    targetRoute: "/admin/users/students",
    actionSteps:
      "Show Miguel Dizon (Student No. 2026-1002: 1 failed attempt, Title blocked) and Pedro Alcantara (2026-1003: 3 failed attempts, DISMISSED status).",
  },
  {
    questionTopic: "Title Defense Scheduling & Doctoral 8-Seat Panel + GS-006/007",
    accountEmail: "admin@earist.edu.ph",
    gologinProfile: "Profile 1",
    targetRoute: "/admin/thesis/scheduling",
    actionSteps:
      "Schedule Camille Reyes (2026-1005) pending Title app, or open Maricel Valdez (2026-2001, Ed.D.-EM) to show 8-seat Doctoral panel, Manage Schedule & Committee, and GS-006/007 PDF.",
  },
  {
    questionTopic: "Adviser Request GS-020 (Sign -> Adviser CONFORME -> Dean Approve)",
    accountEmail: "2026-1006 -> william.marcial@ -> admin@",
    gologinProfile: "Profile 7 -> 4 -> 1",
    targetRoute: "/student/thesis/adviser-request | /panelist/adviser-requests | /admin/thesis/advisers",
    actionSteps:
      "Login Student No. 2026-1006 (Jerome) to submit & sign; Dr. Marcial clicks CONFORME on Andrea Bautista (2026-1007); Admin approves Marco Dela Rosa (2026-1008) -> downloads official GS-020 PDF.",
  },
  {
    questionTopic: "Proposal Manuscript Review & GS-017 Adviser Certification",
    accountEmail: "william.marcial@earist.edu.ph",
    gologinProfile: "Profile 4",
    targetRoute: "/panelist/adviser-reviews",
    actionSteps:
      "Open Patricia Gomez (2026-1009) -> inspect real 91-page CAPSTONE-CH1-3.pdf -> Certify & E-Sign GS-017 (or Request Changes).",
  },
  {
    questionTopic: "Live Defense Workspace: Scoring, GS-011 Summary, Conclusion & RAP E-Sign",
    accountEmail: "mateo.soriano@ + william.marcial@ + danilo.cruz@",
    gologinProfile: "Profiles 3 + 4 + 5",
    targetRoute: "/panelist/defense-workspace (Daniel Ramos - 2026-1010)",
    actionSteps:
      "View 91-page manuscript + live annotations; Profile 3 & 4 finalize V2 matrix scores -> Profile 5 finalizes Rapporteur notes -> Profile 3 reviews GS-011 Summary & concludes -> e-sign & download Official Committee Report PDF!",
  },
  {
    questionTopic: "STRIKE Plagiarism & AI Content Detection (<20% Gate)",
    accountEmail: "2026-2002 (Lorenzo Torres)",
    gologinProfile: "Profile 7 (or Profile 1)",
    targetRoute: "/student/thesis/strike & /admin/thesis/strike",
    actionSteps:
      "Login Student No. 2026-2002 (Lorenzo Torres, PhD-IP): 8.4% similarity, 6.2% AI indicator, cleared for Final Defense + downloadable STRIKE report PDF.",
  },
  {
    questionTopic: "Research Databank Review -> Published Research Repository",
    accountEmail: "admin@earist.edu.ph",
    gologinProfile: "Profile 1",
    targetRoute: "/admin/repository & /repository",
    actionSteps:
      "Approve & Publish Clarissa Magbanua's (2026-1012) pending Databank entry -> verify it appears in public/student Research Repository alongside 5 seeded ETDs (real 91-page PDF).",
  },
  {
    questionTopic: "Academic Analytics, AI Analytics Assistant, Chatbot & Storage Health",
    accountEmail: "admin@earist.edu.ph",
    gologinProfile: "Profile 1",
    targetRoute: "/admin/analytics & /admin/settings/storage",
    actionSteps:
      "Show live program/exam/thesis charts + ask AI Analytics Assistant; open /admin/settings/storage to show healthy SHA-256 verified document storage.",
  },
];

export const PUBLISHED_REPOSITORY_SEEDS = [
  {
    title:
      "Graduate School System Enhanced with AI for Entrance Evaluation, Thesis/Dissertation Monitoring, and Academic Analytics",
    authorName: "Clarisse Anne Villanueva",
    adviserName: "Dr. Mateo Soriano",
    programLookup: { code: "MBA" },
    academicYear: "2025-2026",
    defenseYear: 2026,
    abstract:
      "This study designs and evaluates an AI-enhanced Graduate School Information System integrating automated entrance evaluation, OCR-assisted Certificate of Registration verification, collaborative oral defense monitoring, STRIKE plagiarism screening, and academic analytics for EARIST Graduate School.",
    keywords:
      "Graduate School Information System, Academic Analytics, OCR, RAG Chatbot, Plagiarism Detection, Thesis Monitoring",
    instrumentTitle: "ISO/IEC 25010 Software Quality Evaluation Questionnaire",
    instrumentType: "SURVEY_QUESTIONNAIRE" as const,
  },
  {
    title:
      "Instructional Leadership Agility and Digital Transformation Readiness Among State University Academic Deans",
    authorName: "Ramoncito Mendoza",
    adviserName: "Dr. Ana Reyes",
    programLookup: { code: "Ed.D.-EM" },
    academicYear: "2025-2026",
    defenseYear: 2026,
    abstract:
      "An empirical investigation into instructional leadership competencies, digital governance maturity, and organizational agility across public higher education institutions in the National Capital Region.",
    keywords:
      "Instructional Leadership, Digital Transformation, State Universities, Educational Management, Higher Education",
    instrumentTitle: "Digital Leadership Maturity Assessment Scale",
    instrumentType: "ASSESSMENT_TOOL" as const,
  },
  {
    title:
      "Participatory E-Governance and Citizen Satisfaction in Local Public Service Delivery Systems",
    authorName: "Teresa Marie Ocampo",
    adviserName: "Dr. William Marcial",
    programLookup: { code: "DPA" },
    academicYear: "2024-2025",
    defenseYear: 2025,
    abstract:
      "Examines the relationship between digital transparency portals, participatory budgeting feedback loops, and citizen trust indicators across selected metropolitan local government units.",
    keywords:
      "E-Governance, Public Administration, Citizen Satisfaction, Service Delivery, Local Government",
    instrumentTitle: "Public Service Delivery Stakeholder Interview Guide",
    instrumentType: "INTERVIEW_GUIDE" as const,
  },
  {
    title:
      "Adaptive Problem-Based Learning Modules and Mathematical Reasoning Performance of Senior High School Learners",
    authorName: "Jonathan Cruz",
    adviserName: "Dr. Benjamin Santos",
    programLookup: { code: "MAT", majorContains: "Mathematics" },
    academicYear: "2025-2026",
    defenseYear: 2026,
    abstract:
      "Evaluates the effectiveness of scaffolded problem-based digital learning modules on conceptual fluency, algorithmic reasoning, and retention in general mathematics.",
    keywords:
      "Problem-Based Learning, Mathematics Education, Conceptual Fluency, Instructional Modules",
    instrumentTitle: "Mathematical Reasoning Diagnostic Rubric",
    instrumentType: "EVALUATION_RUBRIC" as const,
  },
  {
    title:
      "Work-Life Integration, Psychological Safety, and Retention Intentions Among Hybrid-Work Knowledge Professionals",
    authorName: "Beatriz Angela Morales",
    adviserName: "Dr. Ana Reyes",
    programLookup: { code: "PhD-IP" },
    academicYear: "2024-2025",
    defenseYear: 2025,
    abstract:
      "Analyzes structural pathways linking perceived organizational support, team psychological safety, burnout mitigation, and turnover intention in Philippine hybrid workplaces.",
    keywords:
      "Industrial Psychology, Psychological Safety, Hybrid Work, Employee Retention, Organizational Behavior",
    instrumentTitle: "Workplace Psychological Safety & Retention Survey",
    instrumentType: "SURVEY_QUESTIONNAIRE" as const,
  },
];
