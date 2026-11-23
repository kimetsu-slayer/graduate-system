import { publicSiteContent } from "@/content/public-site-content";

export const CURRENT_TERMS_VERSION = "1.0";

export interface TermsSection {
  title: string;
  body: string;
}

export interface TermsContent {
  version: string;
  lastUpdated: string;
  sections: TermsSection[];
}

export const termsAndConditionsContent: TermsContent = {
  version: CURRENT_TERMS_VERSION,
  lastUpdated: "November 2026",
  sections: [
    {
      title: "1. Acceptance of Terms and Institutional Scope",
      body: 'By creating an account, signing in, or using the EARIST Graduate School Information System (GS-IS), you acknowledge that you have read, understood, and agreed to these Terms and Conditions, Data Privacy Notice, and all applicable policies under the Graduate School Manual of Eulogio "Amang" Rodriguez Institute of Science and Technology (EARIST). These terms apply to all Applicants, Graduate Students, Faculty Members, Advisers, Defense Panelists, and Administrators.',
    },
    {
      title: "2. Data Privacy Notice (Republic Act No. 10173)",
      body: "In compliance with the Philippine Data Privacy Act of 2012 (RA 10173) and its Implementing Rules and Regulations, EARIST Graduate School collects and processes personal and academic information strictly for legitimate educational administration, admission assessment, enrollment verification, thesis/dissertation defense workflows, institutional reporting, and research archiving. Data processed in this system include your Applicant ID or Student Number, full name, Gmail address, Philippine mobile number, graduate program details, Entrance Examination responses and essays, uploaded Certificates of Registration (COR), Curriculum Checklist and Comprehensive Examination records, thesis/dissertation manuscripts, research instruments, reusable e-signature images, and security/audit activity logs.",
    },
    {
      title: "3. Automated Processing and Authorized Academic Tools",
      body: "To support academic quality assurance and timely verification, documents and entries submitted through GS-IS may undergo automated processing or be transmitted to institutionally authorized academic tools. This includes similarity and plagiarism screening of submitted manuscripts through the authorized STRIKE Plagiarism integration, automated optical character recognition (OCR) for Certificate of Registration verification, automated grammar and writing analysis to assist Entrance Examination essay review, and policy guidance via the Graduate School Assistant chatbot. Automated outputs serve as decision-support tools only; final academic decisions remain under authorized EARIST faculty and administrators.",
    },
    {
      title: "4. Account Security and User Responsibility",
      body: "You are solely responsible for maintaining the confidentiality of your login credentials (Applicant ID, Student Number, email address, and password) and your saved e-signature. You must not share your account or credentials with any third party and must immediately notify the Graduate School Administrator of any unauthorized access or suspected compromise. All submissions, evaluations, approvals, and actions recorded under your authenticated session are presumed to be your official acts and are subject to institutional audit logging.",
    },
    {
      title: "5. Academic Integrity and Research Ethics",
      body: "All Entrance Examination responses, Comprehensive Examination records, Adviser Requests, Title/Proposal/Final Defense submissions, and manuscripts must uphold the highest standards of academic honesty. Cheating, plagiarism, falsification of Certificates of Registration or certifications (such as statistician, grammarian, or ethics clearances), ghostwriting, or unauthorized use of generative AI tools are strictly prohibited and may result in exam disqualification, manuscript rejection, invalidation of defense proceedings, or disciplinary action under EARIST Graduate School policies.",
    },
    {
      title: "6. Digital Signatures, E-Signature Vault, and Official E-Conformé (RA 8792)",
      body: "Electronic signatures stored in your reusable E-Signature Vault and digital conformés or approvals executed within GS-IS—including Adviser Appointment conformés, Defense Applications, Pre-Defense Endorsements, Oral Examination Score Sheets, and Committee Defense Reports (RAP)—carry the authority of official institutional certifications under the Electronic Commerce Act of 2000 (RA 8792). Forging, copying, or applying another person's electronic signature without authority is strictly prohibited.",
    },
    {
      title: "7. Research Repository and Access Governance",
      body: "Upon Final Defense completion and Administrative validation, approved thesis and dissertation entries are archived in the EARIST Graduate School Research Repository. Bibliographic metadata, titles, abstracts, and citation records of published entries are publicly searchable. Full-text Approved Manuscripts and Research Instruments require authenticated EARIST institutional sign-in for preview or download. Raw participant or respondent datasets remain restricted and are not publicly exposed.",
    },
    {
      title: "8. Data Subject Rights, Retention, and Privacy Inquiries",
      body: `Under RA 10173, you have the right to be informed, to access your personal records, to request correction of inaccurate information, and to raise privacy concerns, subject to statutory obligations and EARIST institutional academic record retention policies. For data privacy inquiries, correction requests, or security reports, contact the EARIST Graduate School Office at ${publicSiteContent.contact.address}, email ${publicSiteContent.contact.email}, or call ${publicSiteContent.contact.phone}.`,
    },
    {
      title: "9. Modifications and Versioned Re-Acceptance",
      body: "EARIST Graduate School reserves the right to update these Terms and Conditions and Data Privacy Notice to reflect institutional policy changes, regulatory updates, or new system capabilities. When material updates are published under a new policy version, users will be prompted to review and accept the revised terms upon their subsequent sign-in.",
    },
  ],
};
