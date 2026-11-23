import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";
import type {
  CanonicalBlockNode,
  CanonicalInlineNode,
  ReportAlignment,
  ReportMark,
} from "../../../services/report-body.rules";
import { institutionalHeader } from "../shared/institutional-header";
import { A4, drawContainedImage, rule } from "../shared/pdf-layout";
import type {
  CommitteeReportRenderInput,
  CommitteeReportSignatoryInput,
} from "./committee-report.types";

const MARGIN_LEFT = 56;
const MARGIN_RIGHT = 56;
const CONTENT_WIDTH = A4.width - MARGIN_LEFT - MARGIN_RIGHT;
const FOOTER_TOP = A4.height - 46;
const PAGE_BODY_BOTTOM = FOOTER_TOP - 22;
const CONTINUATION_BODY_TOP = 78;

const COLOR_TEXT = rgb(0.12, 0.12, 0.12);
const COLOR_MUTED = rgb(0.38, 0.38, 0.4);
const COLOR_ACCENT = rgb(0.545, 0.102, 0.102); // EARIST crimson (#8b1a1a)
const COLOR_BORDER = rgb(0.76, 0.78, 0.8);
const COLOR_HEADER_FILL = rgb(0.965, 0.965, 0.97);

interface FontSet {
  readonly roman: PDFFont;
  readonly bold: PDFFont;
  readonly italic: PDFFont;
  readonly boldItalic: PDFFont;
}

interface StyledRun {
  readonly text: string;
  readonly bold: boolean;
  readonly italic: boolean;
  readonly underline: boolean;
}

interface StyledToken {
  readonly text: string;
  readonly isSpace: boolean;
  readonly bold: boolean;
  readonly italic: boolean;
  readonly underline: boolean;
}

interface StyledLine {
  readonly tokens: StyledToken[];
  readonly width: number;
  readonly isLastInParagraph: boolean;
}

/**
 * Normalize Unicode text to WinAnsi-safe characters supported by pdf-lib
 * StandardFonts so Rapporteur-authored punctuation or pasted symbols never
 * fail PDF generation.
 */
export function sanitizeWinAnsiText(raw: string): string {
  return String(raw ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u2018\u2019\u201A\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[\u00A0\u2000-\u200B\u202F\u205F\u3000]/g, " ")
    .replace(/\u2022/g, "-")
    .replace(/\u20B1/g, "PHP ")
    .replace(/[\uFEFF\u200C\u200D\u00AD]/g, "")
    .replace(/[^\x09\x0A\x20-\x7E\xA1-\xFF]/gu, "?");
}

function selectFont(fonts: FontSet, bold: boolean, italic: boolean): PDFFont {
  if (bold && italic) return fonts.boldItalic;
  if (bold) return fonts.bold;
  if (italic) return fonts.italic;
  return fonts.roman;
}

function wrapPlainText(
  font: PDFFont,
  raw: string,
  size: number,
  maxWidth: number,
): string[] {
  const safe = sanitizeWinAnsiText(raw);
  const lines: string[] = [];
  for (const para of safe.split("\n")) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current) lines.push(current);
      if (font.widthOfTextAtSize(word, size) <= maxWidth) {
        current = word;
      } else {
        let chunk = "";
        for (const ch of word) {
          if (font.widthOfTextAtSize(chunk + ch, size) > maxWidth) {
            if (chunk) lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        current = chunk;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length > 0 ? lines : [""];
}

function inlineNodesToSegments(
  nodes: readonly CanonicalInlineNode[],
  defaultBold = false,
): StyledRun[][] {
  const segments: StyledRun[][] = [[]];
  for (const node of nodes) {
    if (node.type === "hardBreak") {
      segments.push([]);
      continue;
    }
    const marks: readonly ReportMark[] = Array.isArray(node.marks) ? node.marks : [];
    const bold = defaultBold || marks.includes("bold");
    const italic = marks.includes("italic");
    const underline = marks.includes("underline");
    const safe = sanitizeWinAnsiText(node.text ?? "");
    const parts = safe.split("\n");
    for (let i = 0; i < parts.length; i++) {
      if (i > 0) segments.push([]);
      if (parts[i].length > 0) {
        segments[segments.length - 1].push({
          text: parts[i],
          bold,
          italic,
          underline,
        });
      }
    }
  }
  return segments;
}

function tokenizeRuns(runs: readonly StyledRun[]): StyledToken[] {
  const tokens: StyledToken[] = [];
  for (const run of runs) {
    const pieces = run.text.split(/(\s+)/);
    for (const piece of pieces) {
      if (!piece) continue;
      const isSpace = /^\s+$/.test(piece);
      tokens.push({
        text: isSpace ? " " : piece,
        isSpace,
        bold: run.bold,
        italic: run.italic,
        underline: run.underline,
      });
    }
  }
  return tokens;
}

function measureToken(fonts: FontSet, token: StyledToken, size: number): number {
  const font = selectFont(fonts, token.bold, token.italic);
  return font.widthOfTextAtSize(token.text, size);
}

function wrapStyledSegment(
  fonts: FontSet,
  runs: readonly StyledRun[],
  size: number,
  maxWidth: number,
): StyledLine[] {
  const rawTokens = tokenizeRuns(runs);
  if (rawTokens.length === 0) {
    return [{ tokens: [], width: 0, isLastInParagraph: true }];
  }

  const lines: StyledLine[] = [];
  let current: StyledToken[] = [];
  let currentWidth = 0;

  const flushLine = (isLast: boolean) => {
    while (current.length > 0 && current[current.length - 1].isSpace) {
      const removed = current.pop()!;
      currentWidth -= measureToken(fonts, removed, size);
    }
    lines.push({
      tokens: current,
      width: Math.max(0, currentWidth),
      isLastInParagraph: isLast,
    });
    current = [];
    currentWidth = 0;
  };

  for (const token of rawTokens) {
    if (token.isSpace && current.length === 0) {
      continue;
    }
    const tokenWidth = measureToken(fonts, token, size);
    if (currentWidth + tokenWidth <= maxWidth || current.length === 0) {
      if (tokenWidth > maxWidth && !token.isSpace) {
        // Hard-break an unbroken long word/URL across lines.
        const font = selectFont(fonts, token.bold, token.italic);
        let chunk = "";
        for (const ch of token.text) {
          if (font.widthOfTextAtSize(chunk + ch, size) > maxWidth && chunk) {
            current.push({ ...token, text: chunk });
            currentWidth += font.widthOfTextAtSize(chunk, size);
            flushLine(false);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        if (chunk) {
          current.push({ ...token, text: chunk });
          currentWidth += font.widthOfTextAtSize(chunk, size);
        }
      } else {
        current.push(token);
        currentWidth += tokenWidth;
      }
    } else {
      flushLine(false);
      if (!token.isSpace) {
        const font = selectFont(fonts, token.bold, token.italic);
        if (tokenWidth > maxWidth) {
          let chunk = "";
          for (const ch of token.text) {
            if (font.widthOfTextAtSize(chunk + ch, size) > maxWidth && chunk) {
              current.push({ ...token, text: chunk });
              currentWidth += font.widthOfTextAtSize(chunk, size);
              flushLine(false);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          if (chunk) {
            current.push({ ...token, text: chunk });
            currentWidth += font.widthOfTextAtSize(chunk, size);
          }
        } else {
          current.push(token);
          currentWidth = tokenWidth;
        }
      }
    }
  }

  flushLine(true);
  return lines;
}

class CommitteeReportCursor {
  public page: PDFPage;
  public top: number;
  public readonly pages: PDFPage[] = [];

  constructor(
    private readonly doc: PDFDocument,
    private readonly fonts: FontSet,
    private readonly stageLabel: string,
  ) {
    this.page = this.doc.addPage([A4.width, A4.height]);
    this.pages.push(this.page);
    this.top = 0;
  }

  public addContinuationPage(): void {
    this.page = this.doc.addPage([A4.width, A4.height]);
    this.pages.push(this.page);

    const headerText = sanitizeWinAnsiText(
      `EARIST Graduate School — Committee Report (${this.stageLabel})`,
    );
    this.page.drawText(headerText, {
      x: MARGIN_LEFT,
      y: A4.height - 44,
      size: 9,
      font: this.fonts.italic,
      color: COLOR_MUTED,
    });
    rule(this.page, MARGIN_LEFT, 54, A4.width - MARGIN_RIGHT, 0.5);
    this.top = CONTINUATION_BODY_TOP;
  }

  public ensureSpace(neededHeight: number): void {
    if (this.top + neededHeight > PAGE_BODY_BOTTOM) {
      this.addContinuationPage();
    }
  }

  public drawStyledLine(
    line: StyledLine,
    x: number,
    maxWidth: number,
    size: number,
    align: ReportAlignment,
    leading: number,
  ): void {
    this.ensureSpace(leading);

    const baselineY = A4.height - this.top - size * 0.85;
    if (line.tokens.length === 0) {
      this.top += leading;
      return;
    }

    let cursorX = x;
    let extraSpace = 0;
    const spaceTokens = line.tokens.filter((t) => t.isSpace).length;

    if (align === "center") {
      cursorX = x + Math.max(0, (maxWidth - line.width) / 2);
    } else if (align === "right") {
      cursorX = x + Math.max(0, maxWidth - line.width);
    } else if (align === "justify" && !line.isLastInParagraph && spaceTokens > 0) {
      const gap = maxWidth - line.width;
      if (gap > 0 && gap < maxWidth * 0.35) {
        extraSpace = gap / spaceTokens;
      }
    }

    for (const token of line.tokens) {
      const font = selectFont(this.fonts, token.bold, token.italic);
      const tokenWidth = font.widthOfTextAtSize(token.text, size);
      if (!token.isSpace) {
        this.page.drawText(token.text, {
          x: cursorX,
          y: baselineY,
          size,
          font,
          color: COLOR_TEXT,
        });
        if (token.underline) {
          this.page.drawLine({
            start: { x: cursorX, y: baselineY - 1.5 },
            end: { x: cursorX + tokenWidth, y: baselineY - 1.5 },
            thickness: 0.6,
            color: COLOR_TEXT,
          });
        }
      }
      cursorX += tokenWidth + (token.isSpace ? extraSpace : 0);
    }

    this.top += leading;
  }
}

function drawMetadataSection(
  cursor: CommitteeReportCursor,
  fonts: FontSet,
  input: CommitteeReportRenderInput,
): void {
  const dateAndTime = input.defenseTime
    ? `${input.defenseDate} · ${input.defenseTime}`
    : input.defenseDate;

  const twoColRows: Array<[string, string, string, string]> = [
    ["Student", input.studentName || "—", "Student No.", input.studentNumber || "—"],
    ["Defense Stage", input.stageLabel || "—", "Defense Date", dateAndTime || "—"],
    [
      "Venue / Platform",
      input.venue || "—",
      input.formalResultLabel ? "Formal Result" : "Report Date",
      input.formalResultLabel ?? input.reportDate ?? "—",
    ],
  ];

  const fullWidthRows: Array<[string, string]> = [
    ["Program", input.programName || "—"],
  ];

  if (input.selectedTitle) {
    fullWidthRows.push(["Approved Research Title", input.selectedTitle]);
  }
  if (input.preparedByName) {
    fullWidthRows.push([
      "Prepared By (Rapporteur)",
      input.reportDate && input.formalResultLabel
        ? `${input.preparedByName}   |   Report Date: ${input.reportDate}`
        : input.preparedByName,
    ]);
  } else if (input.reportDate && input.formalResultLabel) {
    fullWidthRows.push(["Report Date", input.reportDate]);
  }

  const labelSize = 8.5;
  const valueSize = 9.8;
  const cellPadX = 7;
  const cellPadY = 5;
  const halfWidth = CONTENT_WIDTH / 2;

  const drawTwoColRow = (
    l1: string,
    v1: string,
    l2: string,
    v2: string,
  ) => {
    const maxValWidth = halfWidth - cellPadX * 2;
    const lines1 = wrapPlainText(fonts.roman, v1, valueSize, maxValWidth);
    const lines2 = wrapPlainText(fonts.roman, v2, valueSize, maxValWidth);
    const maxLines = Math.max(lines1.length, lines2.length);
    const rowHeight = cellPadY * 2 + 11 + maxLines * 12;

    cursor.ensureSpace(rowHeight);
    const yBottom = A4.height - cursor.top - rowHeight;

    cursor.page.drawRectangle({
      x: MARGIN_LEFT,
      y: yBottom,
      width: CONTENT_WIDTH,
      height: rowHeight,
      borderColor: COLOR_BORDER,
      borderWidth: 0.6,
    });
    cursor.page.drawLine({
      start: { x: MARGIN_LEFT + halfWidth, y: yBottom },
      end: { x: MARGIN_LEFT + halfWidth, y: yBottom + rowHeight },
      thickness: 0.6,
      color: COLOR_BORDER,
    });

    const labelBaseline = A4.height - cursor.top - cellPadY - 7;
    cursor.page.drawText(sanitizeWinAnsiText(l1.toUpperCase()), {
      x: MARGIN_LEFT + cellPadX,
      y: labelBaseline,
      size: labelSize,
      font: fonts.bold,
      color: COLOR_MUTED,
    });
    cursor.page.drawText(sanitizeWinAnsiText(l2.toUpperCase()), {
      x: MARGIN_LEFT + halfWidth + cellPadX,
      y: labelBaseline,
      size: labelSize,
      font: fonts.bold,
      color: COLOR_MUTED,
    });

    const firstValBaseline = labelBaseline - 12;
    lines1.forEach((line, idx) => {
      cursor.page.drawText(line, {
        x: MARGIN_LEFT + cellPadX,
        y: firstValBaseline - idx * 12,
        size: valueSize,
        font: fonts.roman,
        color: COLOR_TEXT,
      });
    });
    lines2.forEach((line, idx) => {
      cursor.page.drawText(line, {
        x: MARGIN_LEFT + halfWidth + cellPadX,
        y: firstValBaseline - idx * 12,
        size: valueSize,
        font: fonts.roman,
        color: COLOR_TEXT,
      });
    });

    cursor.top += rowHeight;
  };

  const drawFullWidthRow = (label: string, value: string) => {
    const maxValWidth = CONTENT_WIDTH - cellPadX * 2;
    const lines = wrapPlainText(fonts.roman, value, valueSize, maxValWidth);
    const rowHeight = cellPadY * 2 + 11 + lines.length * 12;

    cursor.ensureSpace(rowHeight);
    const yBottom = A4.height - cursor.top - rowHeight;

    cursor.page.drawRectangle({
      x: MARGIN_LEFT,
      y: yBottom,
      width: CONTENT_WIDTH,
      height: rowHeight,
      borderColor: COLOR_BORDER,
      borderWidth: 0.6,
    });

    const labelBaseline = A4.height - cursor.top - cellPadY - 7;
    cursor.page.drawText(sanitizeWinAnsiText(label.toUpperCase()), {
      x: MARGIN_LEFT + cellPadX,
      y: labelBaseline,
      size: labelSize,
      font: fonts.bold,
      color: COLOR_MUTED,
    });

    const firstValBaseline = labelBaseline - 12;
    lines.forEach((line, idx) => {
      cursor.page.drawText(line, {
        x: MARGIN_LEFT + cellPadX,
        y: firstValBaseline - idx * 12,
        size: valueSize,
        font: fonts.roman,
        color: COLOR_TEXT,
      });
    });

    cursor.top += rowHeight;
  };

  drawTwoColRow(...twoColRows[0]);
  drawFullWidthRow(...fullWidthRows[0]);
  drawTwoColRow(...twoColRows[1]);
  drawTwoColRow(...twoColRows[2]);
  for (let i = 1; i < fullWidthRows.length; i++) {
    drawFullWidthRow(...fullWidthRows[i]);
  }
}

function renderBlocks(
  cursor: CommitteeReportCursor,
  fonts: FontSet,
  blocks: readonly CanonicalBlockNode[],
  listDepth = 0,
): void {
  for (const block of blocks) {
    if (block.type === "heading") {
      const level = block.attrs?.level ?? 2;
      const size = level === 1 ? 13.5 : level === 2 ? 12 : 11;
      const leading = size * 1.35;
      const align: ReportAlignment = block.attrs?.textAlign ?? "left";
      const x = MARGIN_LEFT + listDepth * 18;
      const maxWidth = Math.max(120, CONTENT_WIDTH - listDepth * 18);

      cursor.top += 6;
      const segments = inlineNodesToSegments(block.content ?? [], true);
      for (const seg of segments) {
        const lines = wrapStyledSegment(fonts, seg, size, maxWidth);
        for (const line of lines) {
          cursor.drawStyledLine(line, x, maxWidth, size, align, leading);
        }
      }
      cursor.top += 4;
      continue;
    }

    if (block.type === "paragraph") {
      const size = block.attrs?.fontSizePt === 11 ? 11 : 11.5;
      const spacingMult = block.attrs?.lineSpacing ?? 1.25;
      const leading = size * Math.max(1.15, Math.min(2.4, spacingMult));
      const indentLevel = block.attrs?.indentLevel ?? 0;
      const align: ReportAlignment = block.attrs?.textAlign ?? "left";
      const indentPx = listDepth * 18 + indentLevel * 18;
      const x = MARGIN_LEFT + indentPx;
      const maxWidth = Math.max(120, CONTENT_WIDTH - indentPx);

      const segments = inlineNodesToSegments(block.content ?? [], false);
      const isAllEmpty = segments.every((s) => s.length === 0);
      if (isAllEmpty) {
        cursor.ensureSpace(leading * 0.6);
        cursor.top += leading * 0.6;
        continue;
      }

      for (const seg of segments) {
        const lines = wrapStyledSegment(fonts, seg, size, maxWidth);
        for (const line of lines) {
          cursor.drawStyledLine(line, x, maxWidth, size, align, leading);
        }
      }
      cursor.top += 5;
      continue;
    }

    if (block.type === "bulletList" || block.type === "orderedList") {
      const items = block.content ?? [];
      items.forEach((item, index) => {
        const marker = block.type === "orderedList" ? `${index + 1}.` : "-";
        const markerX = MARGIN_LEFT + listDepth * 18 + 6;
        const itemChildren = item.content ?? [];

        if (itemChildren.length === 0) {
          return;
        }

        const firstChild = itemChildren[0];
        if (firstChild.type === "paragraph") {
          const size = firstChild.attrs?.fontSizePt === 11 ? 11 : 11.5;
          const spacingMult = firstChild.attrs?.lineSpacing ?? 1.25;
          const leading = size * Math.max(1.15, Math.min(2.4, spacingMult));
          const align: ReportAlignment = firstChild.attrs?.textAlign ?? "left";
          const textX = MARGIN_LEFT + (listDepth + 1) * 18 + 4;
          const maxWidth = Math.max(120, CONTENT_WIDTH - (listDepth + 1) * 18 - 4);

          const segments = inlineNodesToSegments(firstChild.content ?? [], false);
          let markerDrawn = false;
          for (const seg of segments) {
            const lines = wrapStyledSegment(fonts, seg, size, maxWidth);
            for (const line of lines) {
              cursor.ensureSpace(leading);
              if (!markerDrawn) {
                cursor.page.drawText(marker, {
                  x: markerX,
                  y: A4.height - cursor.top - size * 0.85,
                  size,
                  font: fonts.bold,
                  color: COLOR_TEXT,
                });
                markerDrawn = true;
              }
              cursor.drawStyledLine(line, textX, maxWidth, size, align, leading);
            }
          }
          cursor.top += 3;
          if (itemChildren.length > 1) {
            renderBlocks(cursor, fonts, itemChildren.slice(1), listDepth + 1);
          }
        } else {
          cursor.ensureSpace(15);
          cursor.page.drawText(marker, {
            x: markerX,
            y: A4.height - cursor.top - 10,
            size: 11,
            font: fonts.bold,
            color: COLOR_TEXT,
          });
          renderBlocks(cursor, fonts, itemChildren, listDepth + 1);
        }
      });
      cursor.top += 4;
    }
  }
}

async function drawSignatoriesSection(
  doc: PDFDocument,
  cursor: CommitteeReportCursor,
  fonts: FontSet,
  signatories: readonly CommitteeReportSignatoryInput[],
  finalizedAtLabel: string | null,
): Promise<void> {
  cursor.top += 8;
  const headingHeight = 22;
  const cardHeight = 78;
  const gapX = 16;
  const gapY = 8;
  const colWidth = (CONTENT_WIDTH - gapX) / 2;

  // Keep the section header together with at least the first row of signatories.
  cursor.ensureSpace(headingHeight + (signatories.length > 0 ? cardHeight : 24));

  cursor.page.drawRectangle({
    x: MARGIN_LEFT,
    y: A4.height - cursor.top - 18,
    width: CONTENT_WIDTH,
    height: 18,
    color: COLOR_HEADER_FILL,
    borderColor: COLOR_BORDER,
    borderWidth: 0.5,
  });
  cursor.page.drawText("COMMITTEE SIGNATURES & ATTESTATION", {
    x: MARGIN_LEFT + 7,
    y: A4.height - cursor.top - 12.5,
    size: 9,
    font: fonts.bold,
    color: COLOR_ACCENT,
  });
  cursor.top += headingHeight;

  if (signatories.length === 0) {
    cursor.page.drawText("No committee signatures recorded.", {
      x: MARGIN_LEFT,
      y: A4.height - cursor.top - 10,
      size: 10,
      font: fonts.italic,
      color: COLOR_MUTED,
    });
    cursor.top += 18;
    return;
  }

  for (let i = 0; i < signatories.length; i += 2) {
    cursor.ensureSpace(cardHeight + gapY);
    const rowTop = cursor.top;
    const pair = signatories.slice(i, i + 2);

    for (let col = 0; col < pair.length; col++) {
      const signer = pair[col];
      const boxX = MARGIN_LEFT + col * (colWidth + gapX);
      const yBottom = A4.height - rowTop - cardHeight;

      cursor.page.drawRectangle({
        x: boxX,
        y: yBottom,
        width: colWidth,
        height: cardHeight,
        borderColor: COLOR_BORDER,
        borderWidth: 0.5,
      });

      // Signature image area
      if (signer.signature) {
        await drawContainedImage(doc, cursor.page, signer.signature, {
          x: boxX + 12,
          top: rowTop + 5,
          width: colWidth - 24,
          height: 30,
        });
      } else if (signer.signedAtLabel) {
        cursor.page.drawText("Signed electronically", {
          x: boxX + 12,
          y: A4.height - rowTop - 25,
          size: 8.5,
          font: fonts.italic,
          color: COLOR_MUTED,
        });
      }

      // Signature rule
      const lineTop = rowTop + 39;
      rule(cursor.page, boxX + 12, lineTop, boxX + colWidth - 12, 0.6);

      // Signer printed name (truncate/wrap neatly to 1 line)
      const safeName = sanitizeWinAnsiText(signer.name);
      const nameLines = wrapPlainText(fonts.bold, safeName, 9.2, colWidth - 16);
      const printedName = nameLines[0] ?? safeName;
      const nameWidth = fonts.bold.widthOfTextAtSize(printedName, 9.2);
      cursor.page.drawText(printedName, {
        x: boxX + Math.max(8, (colWidth - nameWidth) / 2),
        y: A4.height - lineTop - 11.5,
        size: 9.2,
        font: fonts.bold,
        color: COLOR_TEXT,
      });

      const safeRole = sanitizeWinAnsiText(signer.roleLabel);
      const roleWidth = fonts.roman.widthOfTextAtSize(safeRole, 8.5);
      cursor.page.drawText(safeRole, {
        x: boxX + Math.max(8, (colWidth - roleWidth) / 2),
        y: A4.height - lineTop - 22.5,
        size: 8.5,
        font: fonts.roman,
        color: COLOR_MUTED,
      });

      if (signer.signedAtLabel) {
        const signedCaption = sanitizeWinAnsiText(`Signed: ${signer.signedAtLabel}`);
        const capWidth = fonts.italic.widthOfTextAtSize(signedCaption, 7.6);
        cursor.page.drawText(signedCaption, {
          x: boxX + Math.max(8, (colWidth - capWidth) / 2),
          y: A4.height - lineTop - 33,
          size: 7.6,
          font: fonts.italic,
          color: COLOR_MUTED,
        });
      }
    }

    cursor.top += cardHeight + gapY;
  }

  if (finalizedAtLabel) {
    cursor.ensureSpace(16);
    cursor.page.drawText(
      sanitizeWinAnsiText(`Committee Report finalized on ${finalizedAtLabel}.`),
      {
        x: MARGIN_LEFT,
        y: A4.height - cursor.top - 8,
        size: 8.5,
        font: fonts.italic,
        color: COLOR_MUTED,
      },
    );
    cursor.top += 14;
  }
}

function drawPageFooters(pages: readonly PDFPage[], fonts: FontSet): void {
  const total = pages.length;
  pages.forEach((page, idx) => {
    rule(page, MARGIN_LEFT, FOOTER_TOP - 6, A4.width - MARGIN_RIGHT, 0.5);
    page.drawText(
      "EARIST Graduate School Information System - System-Generated Committee Report",
      {
        x: MARGIN_LEFT,
        y: A4.height - FOOTER_TOP - 8,
        size: 8,
        font: fonts.italic,
        color: COLOR_MUTED,
      },
    );
    const pageLabel = `Page ${idx + 1} of ${total}`;
    const width = fonts.roman.widthOfTextAtSize(pageLabel, 8.5);
    page.drawText(pageLabel, {
      x: A4.width - MARGIN_RIGHT - width,
      y: A4.height - FOOTER_TOP - 8,
      size: 8.5,
      font: fonts.roman,
      color: COLOR_MUTED,
    });
  });
}

/**
 * Pure Committee Report PDF renderer (interim institutional layout).
 * Produces a clean, multi-page A4 PDF with the shared EARIST two-logo header,
 * defense metadata, rich-text body, and embedded committee e-signatures.
 */
export async function renderCommitteeReport(
  input: CommitteeReportRenderInput,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fonts: FontSet = {
    roman: await doc.embedFont(StandardFonts.TimesRoman),
    bold: await doc.embedFont(StandardFonts.TimesRomanBold),
    italic: await doc.embedFont(StandardFonts.TimesRomanItalic),
    boldItalic: await doc.embedFont(StandardFonts.TimesRomanBoldItalic),
  };

  const cursor = new CommitteeReportCursor(doc, fonts, input.stageLabel);

  // Shared two-logo EARIST + Graduate School masthead
  await institutionalHeader(doc, cursor.page, input.logos, {
    roman: fonts.roman,
    italic: fonts.italic,
  });

  // Document Title Block
  const drawCentered = (text: string, top: number, size: number, font: PDFFont, color = COLOR_TEXT) => {
    const safe = sanitizeWinAnsiText(text);
    const w = font.widthOfTextAtSize(safe, size);
    cursor.page.drawText(safe, {
      x: (A4.width - w) / 2,
      y: A4.height - top - size * 0.85,
      size,
      font,
      color,
    });
  };

  drawCentered("GRADUATE SCHOOL", 136, 11.5, fonts.bold, COLOR_ACCENT);
  drawCentered("COMMITTEE REPORT", 154, 14, fonts.bold, COLOR_TEXT);
  drawCentered(input.stageLabel.toUpperCase(), 173, 10, fonts.italic, COLOR_MUTED);

  cursor.top = 194;

  // Defense Metadata Block
  drawMetadataSection(cursor, fonts, input);

  // Report Body Heading
  cursor.top += 14;
  cursor.ensureSpace(32);
  cursor.page.drawRectangle({
    x: MARGIN_LEFT,
    y: A4.height - cursor.top - 18,
    width: CONTENT_WIDTH,
    height: 18,
    color: COLOR_HEADER_FILL,
    borderColor: COLOR_BORDER,
    borderWidth: 0.5,
  });
  cursor.page.drawText("PROCEEDINGS, DECISIONS & RECOMMENDATIONS", {
    x: MARGIN_LEFT + 7,
    y: A4.height - cursor.top - 12.5,
    size: 9,
    font: fonts.bold,
    color: COLOR_ACCENT,
  });
  cursor.top += 26;

  // Report Body Content
  if (input.body && Array.isArray(input.body.content) && input.body.content.length > 0) {
    renderBlocks(cursor, fonts, input.body.content, 0);
  } else if (input.legacyText && input.legacyText.trim().length > 0) {
    const lines = wrapPlainText(fonts.roman, input.legacyText, 11, CONTENT_WIDTH);
    for (const line of lines) {
      cursor.ensureSpace(15);
      if (line.length > 0) {
        cursor.page.drawText(line, {
          x: MARGIN_LEFT,
          y: A4.height - cursor.top - 9.5,
          size: 11,
          font: fonts.roman,
          color: COLOR_TEXT,
        });
      }
      cursor.top += 15;
    }
  } else {
    cursor.ensureSpace(16);
    cursor.page.drawText("No narrative content recorded.", {
      x: MARGIN_LEFT,
      y: A4.height - cursor.top - 10,
      size: 10.5,
      font: fonts.italic,
      color: COLOR_MUTED,
    });
    cursor.top += 18;
  }

  // Committee Signatories Grid
  await drawSignatoriesSection(
    doc,
    cursor,
    fonts,
    input.signatories,
    input.finalizedAtLabel,
  );

  // Page Footers
  drawPageFooters(cursor.pages, fonts);

  return doc.save();
}
