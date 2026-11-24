import fsp from "fs/promises";
import path from "path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import {
  DEFENSE_ADMIN_ACCOUNTS,
  DEFENSE_APPLICANT_ACCOUNTS,
  DEFENSE_DEFAULT_PASSWORD,
  DEFENSE_DISPLAY_PATHS,
  DEFENSE_FACULTY_ACCOUNTS,
  DEFENSE_STUDENT_ACCOUNTS,
  GOLOGIN_PROFILES,
  PANELIST_QA_MATRIX,
  PUBLISHED_REPOSITORY_SEEDS,
} from "./defense-seed-catalog";

const PAGE_W = 792; // US Letter Landscape width
const PAGE_H = 612; // US Letter Landscape height
const MARGIN_X = 34;
const MARGIN_TOP = 32;
const MARGIN_BOTTOM = 38;
const CONTENT_W = PAGE_W - MARGIN_X * 2;

const MAROON = rgb(0.54, 0.08, 0.12);
const MAROON_DARK = rgb(0.38, 0.05, 0.08);
const CHARCOAL = rgb(0.14, 0.16, 0.2);
const MUTED = rgb(0.42, 0.45, 0.5);
const BORDER = rgb(0.84, 0.86, 0.9);
const ZEBRA = rgb(0.975, 0.978, 0.985);
const TINT = rgb(0.985, 0.955, 0.955);
const BADGE_BG = rgb(0.93, 0.95, 0.98);
const WHITE = rgb(1, 1, 1);

/** Replace non-WinAnsi characters so pdf-lib standard fonts never throw. */
function safePdfText(input: string): string {
  return String(input ?? "")
    .replace(/\u2192/g, "->")
    .replace(/\u2014/g, "-")
    .replace(/\u2013/g, "-")
    .replace(/\u2022/g, "*")
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u00A7/g, "Sec. ")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, " ");
}

function wrapText(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string[] {
  const cleaned = safePdfText(text).replace(/\s+/g, " ").trim();
  if (!cleaned) return [""];

  const words = cleaned.split(" ");
  const lines: string[] = [];
  let current = "";

  const pushWord = (word: string) => {
    if (font.widthOfTextAtSize(word, size) <= maxWidth) {
      if (!current) {
        current = word;
      } else if (font.widthOfTextAtSize(`${current} ${word}`, size) <= maxWidth) {
        current = `${current} ${word}`;
      } else {
        lines.push(current);
        current = word;
      }
      return;
    }

    // Hard-wrap long tokens (e.g., long paths/emails)
    if (current) {
      lines.push(current);
      current = "";
    }
    let chunk = "";
    for (const ch of word) {
      if (font.widthOfTextAtSize(chunk + ch, size) <= maxWidth) {
        chunk += ch;
      } else {
        if (chunk) lines.push(chunk);
        chunk = ch;
      }
    }
    current = chunk;
  };

  for (const w of words) pushWord(w);
  if (current) lines.push(current);
  return lines;
}

interface TableColumn {
  header: string;
  width: number;
  bold?: boolean;
  mono?: boolean;
}

class PlaybookBuilder {
  private doc!: PDFDocument;
  private fontRegular!: PDFFont;
  private fontBold!: PDFFont;
  private fontMono!: PDFFont;
  private pages: PDFPage[] = [];
  private page!: PDFPage;
  private y = PAGE_H - MARGIN_TOP;

  async init() {
    this.doc = await PDFDocument.create();
    this.doc.setTitle("EARIST GS-IS Capstone Defense Accounts & GoLogin Playbook");
    this.doc.setAuthor("EARIST Graduate School Information System");
    this.doc.setSubject("Seeded Defense Demo Accounts, Reference Assets & Panelist Q&A Guide");
    this.fontRegular = await this.doc.embedFont(StandardFonts.Helvetica);
    this.fontBold = await this.doc.embedFont(StandardFonts.HelveticaBold);
    this.fontMono = await this.doc.embedFont(StandardFonts.Courier);
    this.newPage();
  }

  newPage() {
    this.page = this.doc.addPage([PAGE_W, PAGE_H]);
    this.pages.push(this.page);
    this.y = PAGE_H - MARGIN_TOP;
  }

  private ensureSpace(requiredHeight: number) {
    if (this.y - requiredHeight < MARGIN_BOTTOM) {
      this.newPage();
    }
  }

  drawTopBanner(generatedAtLabel: string) {
    const h = 64;
    this.page.drawRectangle({
      x: MARGIN_X,
      y: this.y - h,
      width: CONTENT_W,
      height: h,
      color: MAROON,
    });
    this.page.drawRectangle({
      x: MARGIN_X,
      y: this.y - h,
      width: 8,
      height: h,
      color: MAROON_DARK,
    });

    this.page.drawText(
      safePdfText("EARIST GRADUATE SCHOOL INFORMATION SYSTEM (GS-IS)"),
      {
        x: MARGIN_X + 18,
        y: this.y - 21,
        size: 13,
        font: this.fontBold,
        color: WHITE,
      },
    );
    this.page.drawText(
      safePdfText(
        "Capstone Defense Seeded Accounts Directory, GoLogin Setup & Panelist Q&A Playbook",
      ),
      {
        x: MARGIN_X + 18,
        y: this.y - 38,
        size: 10,
        font: this.fontRegular,
        color: rgb(0.97, 0.9, 0.9),
      },
    );
    this.page.drawText(
      safePdfText(
        `Password: ${DEFENSE_DEFAULT_PASSWORD}  |  Login Rule: Admin/Faculty = Email | Applicant = Applicant ID (PIN-...) | Student = Student No.  |  Generated: ${generatedAtLabel}`,
      ),
      {
        x: MARGIN_X + 18,
        y: this.y - 54,
        size: 8,
        font: this.fontBold,
        color: rgb(1, 0.95, 0.78),
      },
    );

    this.y -= h + 14;
  }

  drawInfoCallout(title: string, lines: string[]) {
    const lineHeight = 11.5;
    const fontSize = 7.6;
    const wrappedLines: string[] = [];
    for (const line of lines) {
      const parts = wrapText(line, this.fontRegular, fontSize, CONTENT_W - 22);
      wrappedLines.push(...parts);
    }
    const h = 22 + wrappedLines.length * lineHeight + 6;
    this.ensureSpace(h + 8);

    this.page.drawRectangle({
      x: MARGIN_X,
      y: this.y - h,
      width: CONTENT_W,
      height: h,
      color: TINT,
      borderColor: MAROON,
      borderWidth: 0.8,
    });

    this.page.drawText(safePdfText(title), {
      x: MARGIN_X + 10,
      y: this.y - 15,
      size: 9,
      font: this.fontBold,
      color: MAROON,
    });

    let lineY = this.y - 29;
    for (const line of wrappedLines) {
      this.page.drawText(line, {
        x: MARGIN_X + 10,
        y: lineY,
        size: fontSize,
        font: this.fontRegular,
        color: CHARCOAL,
      });
      lineY -= lineHeight;
    }

    this.y -= h + 10;
  }

  drawSectionHeader(title: string, subtitle?: string) {
    const needed = subtitle ? 36 : 24;
    this.ensureSpace(needed + 40);

    this.page.drawRectangle({
      x: MARGIN_X,
      y: this.y - 18,
      width: 4,
      height: 15,
      color: MAROON,
    });
    this.page.drawText(safePdfText(title), {
      x: MARGIN_X + 10,
      y: this.y - 14,
      size: 11,
      font: this.fontBold,
      color: MAROON_DARK,
    });

    this.y -= 20;
    if (subtitle) {
      this.page.drawText(safePdfText(subtitle), {
        x: MARGIN_X + 10,
        y: this.y - 6,
        size: 8,
        font: this.fontRegular,
        color: MUTED,
      });
      this.y -= 13;
    } else {
      this.y -= 4;
    }
  }

  drawTable(columns: TableColumn[], rows: string[][], fontSize = 7.7) {
    const headerH = 20;
    const lineH = fontSize + 2.6;
    const padX = 5;
    const padY = 4;

    const drawHeaderRow = () => {
      this.page.drawRectangle({
        x: MARGIN_X,
        y: this.y - headerH,
        width: CONTENT_W,
        height: headerH,
        color: MAROON_DARK,
      });
      let x = MARGIN_X;
      for (const col of columns) {
        this.page.drawText(safePdfText(col.header), {
          x: x + padX,
          y: this.y - 13,
          size: 7.8,
          font: this.fontBold,
          color: WHITE,
        });
        x += col.width;
      }
      this.y -= headerH;
    };

    this.ensureSpace(headerH + 26);
    drawHeaderRow();

    rows.forEach((cells, rowIdx) => {
      const wrappedCells = columns.map((col, idx) => {
        const font = col.mono
          ? this.fontMono
          : col.bold
            ? this.fontBold
            : this.fontRegular;
        const size = col.mono ? fontSize - 0.3 : fontSize;
        return {
          lines: wrapText(cells[idx] ?? "", font, size, col.width - padX * 2),
          font,
          size,
        };
      });

      const maxLines = Math.max(1, ...wrappedCells.map((c) => c.lines.length));
      const rowH = maxLines * lineH + padY * 2;

      if (this.y - rowH < MARGIN_BOTTOM) {
        this.newPage();
        drawHeaderRow();
      }

      this.page.drawRectangle({
        x: MARGIN_X,
        y: this.y - rowH,
        width: CONTENT_W,
        height: rowH,
        color: rowIdx % 2 === 1 ? ZEBRA : WHITE,
        borderColor: BORDER,
        borderWidth: 0.4,
      });

      let x = MARGIN_X;
      for (let i = 0; i < columns.length; i++) {
        const cell = wrappedCells[i];
        let textY = this.y - padY - cell.size;
        for (const line of cell.lines) {
          this.page.drawText(line, {
            x: x + padX,
            y: textY,
            size: cell.size,
            font: cell.font,
            color: i === 0 && columns[i].mono ? MAROON_DARK : CHARCOAL,
          });
          textY -= lineH;
        }
        x += columns[i].width;
      }

      this.y -= rowH;
    });

    this.y -= 10;
  }

  async finalize(outputPath: string): Promise<string> {
    const total = this.pages.length;
    this.pages.forEach((p, idx) => {
      p.drawLine({
        start: { x: MARGIN_X, y: 26 },
        end: { x: PAGE_W - MARGIN_X, y: 26 },
        thickness: 0.6,
        color: BORDER,
      });
      p.drawText(
        safePdfText(
          `EARIST GS-IS Capstone Defense Accounts Playbook  |  Password for all accounts: ${DEFENSE_DEFAULT_PASSWORD}`,
        ),
        {
          x: MARGIN_X,
          y: 14,
          size: 7.5,
          font: this.fontRegular,
          color: MUTED,
        },
      );
      const pageLabel = `Page ${idx + 1} of ${total}`;
      const labelWidth = this.fontBold.widthOfTextAtSize(pageLabel, 7.5);
      p.drawText(pageLabel, {
        x: PAGE_W - MARGIN_X - labelWidth,
        y: 14,
        size: 7.5,
        font: this.fontBold,
        color: MAROON,
      });
    });

    await fsp.mkdir(path.dirname(outputPath), { recursive: true });
    const bytes = await this.doc.save();
    await fsp.writeFile(outputPath, bytes);
    return outputPath;
  }
}

export async function generateDefenseAccountsPlaybookPdf(
  outputPath = path.resolve(
    __dirname,
    "../../docs/defense/GSIS_Defense_Accounts_Playbook.pdf",
  ),
): Promise<string> {
  const builder = new PlaybookBuilder();
  await builder.init();

  const generatedLabel = new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC";

  // ── PAGE 1: Banner + GoLogin Setup + Admins ───────────────────────────────
  builder.drawTopBanner(generatedLabel);

  builder.drawSectionHeader(
    "1. Recommended GoLogin Profile Setup (Pre-Logged-In Windows)",
    "Keep these 7 GoLogin profiles logged in simultaneously before defense starts so you can switch roles with zero logout/login delay.",
  );
  builder.drawTable(
    [
      { header: "GoLogin Profile", width: 120, bold: true },
      { header: "Login Credential", width: 152, mono: true },
      { header: "Role Badge", width: 88, bold: true },
      { header: "Start Route", width: 134, mono: true },
      { header: "Live Defense Purpose", width: CONTENT_W - 494 },
    ],
    GOLOGIN_PROFILES.map((p) => [
      p.profileName,
      p.defaultEmail,
      p.roleBadge,
      p.openUrl,
      p.purpose,
    ]),
    7.1,
  );

  builder.drawSectionHeader(
    "2. Administrator Accounts (Full Admin vs. Restricted RBAC)",
    `Password for all accounts: ${DEFENSE_DEFAULT_PASSWORD}`,
  );
  builder.drawTable(
    [
      { header: "Email", width: 165, mono: true },
      { header: "Name", width: 135, bold: true },
      { header: "Access Level", width: 82, bold: true },
      { header: "GoLogin Profile", width: 120 },
      { header: "Demo Scope & RBAC Notes", width: CONTENT_W - 502 },
    ],
    DEFENSE_ADMIN_ACCOUNTS.map((a) => [
      a.email,
      [a.title, a.firstName, a.lastName].filter(Boolean).join(" "),
      a.accessLevel,
      a.gologinProfile,
      a.demoPurpose,
    ]),
    7.6,
  );

  // ── PAGE 2: Faculty / Panelists ───────────────────────────────────────────
  builder.newPage();
  builder.drawSectionHeader(
    "3. Graduate School Faculty & Panelist Accounts (9 Accounts — Master's & Doctoral Ready)",
    "All 9 faculty accounts include pre-saved E-Signatures in their Profile Vault for 1-click live signing (GS-017, Oral Evaluation, RAP Report).",
  );
  builder.drawTable(
    [
      { header: "Email", width: 162, mono: true },
      { header: "Name", width: 124, bold: true },
      { header: "Type", width: 64, bold: true },
      { header: "Flags", width: 92 },
      { header: "Specialization", width: 105 },
      { header: "Defense & Committee Role Summary", width: CONTENT_W - 547 },
    ],
    DEFENSE_FACULTY_ACCOUNTS.map((f) => [
      f.email,
      `${f.title} ${f.firstName} ${f.lastName}`,
      f.isExternal ? "EXTERNAL" : "INTERNAL",
      [
        f.isAvailableAsAdviser ? "Adviser: Yes" : "Adviser: No",
        f.canEvaluateEssays ? "Essays: Yes" : "Essays: No",
      ].join(" | "),
      f.specialization,
      `[${f.gologinProfile}] ${f.demoRoleSummary}`,
    ]),
    7.5,
  );

  // ── PAGE 3: Applicants + Local Reference Upload Paths ─────────────────────
  builder.newPage();
  builder.drawSectionHeader(
    "4. Applicant Accounts — Login via Applicant Tab Using Applicant ID (PIN-2026-10X)",
    `Login Credential = Applicant ID (Column 1) + Password: ${DEFENSE_DEFAULT_PASSWORD}. Covers slot booking, Terms modal, online exam, essay grading, and real Scanned COR OCR.`,
  );
  builder.drawTable(
    [
      { header: "Login ID (Applicant ID)", width: 96, mono: true },
      { header: "Name & Email", width: 148, bold: true },
      { header: "Program", width: 108 },
      { header: "Flow State", width: 108, bold: true },
      { header: "Reference Asset / Demo Action", width: CONTENT_W - 460 },
    ],
    DEFENSE_APPLICANT_ACCOUNTS.map((a) => [
      a.pinnacleId,
      `${a.firstName} ${a.lastName} (${a.email})`,
      a.programLabel,
      a.stageTag,
      `${a.demoNotes} [Ref: ${a.referenceFileNote}]`,
    ]),
    7.4,
  );

  builder.drawInfoCallout(
    "Local Reference Files Ready for Live Upload & Quick Defense Reset Commands",
    [
      `COR (Live Upload as Elena Mendoza - PIN-2026-102):  ${DEFENSE_DISPLAY_PATHS.corElenaMendoza}`,
      `COR (Pre-Uploaded for Mark Santos - PIN-2026-101):  ${DEFENSE_DISPLAY_PATHS.corMarkSantos}`,
      `COR (Verified for Carlos Bautista - 241-16204M):    ${DEFENSE_DISPLAY_PATHS.corCarlosBautista}`,
      `Real 91-Page Manuscript Sample (Ch. 1-3):           ${DEFENSE_DISPLAY_PATHS.manuscriptSample}`,
      `Additive Re-Seed (safe alongside dev QA):           cd backend && npx ts-node --transpile-only prisma/seed-defense.ts`,
      `Clean Defense Reset (wipes old QA users):           cd backend && npx ts-node --transpile-only prisma/seed-defense.ts --fresh`,
    ],
  );

  // ── PAGE 4: Enrolled Students ─────────────────────────────────────────────
  builder.newPage();
  builder.drawSectionHeader(
    "5. Enrolled Student Accounts — Login via Student Tab Using Student Number",
    `Login Credential = Student Number (Column 1) + Password: ${DEFENSE_DEFAULT_PASSWORD}. Uses the real 91-page CAPSTONE-CH1-3.pdf manuscript and real scanned EARIST COR PDFs.`,
  );
  builder.drawTable(
    [
      { header: "Login ID (Student No.)", width: 92, mono: true },
      { header: "Name & Email", width: 146, bold: true },
      { header: "Program", width: 104 },
      { header: "Stage / State", width: 112, bold: true },
      { header: "Demo Purpose & Linked Files", width: CONTENT_W - 454 },
    ],
    DEFENSE_STUDENT_ACCOUNTS.map((s) => [
      s.studentNumber,
      `${s.firstName} ${s.lastName} (${s.email})`,
      s.programLabel,
      s.stageTag,
      `${s.demoNotes}`,
    ]),
    7.3,
  );

  // ── PAGE 5: Panelist Q&A Quick-Jump ───────────────────────────────────────
  builder.newPage();
  builder.drawSectionHeader(
    "6. Panelist Q&A Instant Lookup Matrix",
    "When a panelist asks to see a specific feature, jump directly to the matching GoLogin profile, account, and route below.",
  );
  builder.drawTable(
    [
      { header: "If Panelist Asks About...", width: 146, bold: true },
      { header: "Profile / Account", width: 150, mono: true },
      { header: "Route", width: 142, mono: true },
      { header: "Exact Demo Steps", width: CONTENT_W - 438 },
    ],
    PANELIST_QA_MATRIX.map((q) => [
      q.questionTopic,
      `${q.gologinProfile}: ${q.accountEmail}`,
      q.targetRoute,
      q.actionSteps,
    ]),
    7.3,
  );

  return builder.finalize(outputPath);
}

if (require.main === module) {
  generateDefenseAccountsPlaybookPdf()
    .then((out) => {
      console.log(`Generated Defense Accounts Playbook PDF: ${out}`);
    })
    .catch((err) => {
      console.error("Failed to generate Defense Accounts Playbook PDF:", err);
      process.exit(1);
    });
}
