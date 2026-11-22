import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import type { AnalyticsReportPayload } from "./admin-analytics.service";

const PAGE_WIDTH = 792; // US Letter Landscape (11 x 8.5 in)
const PAGE_HEIGHT = 612;
const MARGIN_X = 36;
const MARGIN_TOP = 36;
const MARGIN_BOTTOM = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

const EARIST_MAROON = rgb(139 / 255, 26 / 255, 26 / 255);
const DARK_TEXT = rgb(34 / 255, 34 / 255, 42 / 255);
const MUTED_TEXT = rgb(95 / 255, 102 / 255, 114 / 255);
const BORDER_GRAY = rgb(214 / 255, 219 / 255, 227 / 255);
const HEADER_FILL = rgb(245 / 255, 240 / 255, 240 / 255);
const STRIPE_FILL = rgb(250 / 255, 250 / 255, 252 / 255);
const WHITE = rgb(1, 1, 1);

/**
 * Convert arbitrary text into WinAnsi-safe ASCII/Latin-1 text so pdf-lib
 * StandardFonts (Helvetica) never throws encoding errors on Unicode dashes,
 * curly quotes, or non-Latin symbols.
 */
export function sanitizePdfText(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return "-";
  const str = String(raw)
    .replace(/\u2014/g, "-") // em-dash
    .replace(/\u2013/g, "-") // en-dash
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/\u2022/g, "*")
    .replace(/\u00B7/g, " | ")
    .replace(/\s+/g, " ")
    .trim();

  if (!str) return "-";

  // Strip characters outside printable Latin-1 / WinAnsi safe range
  let out = "";
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if ((code >= 32 && code <= 126) || (code >= 160 && code <= 255)) {
      out += str[i];
    } else {
      out += " ";
    }
  }
  return out.replace(/\s+/g, " ").trim() || "-";
}

function wrapTextToLines(
  text: string | number | null | undefined,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
  maxLines = 3,
): string[] {
  const safe = sanitizePdfText(text);
  const words = safe.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        // Hard-truncate overly long unbroken token
        let clipped = word;
        while (
          clipped.length > 3 &&
          font.widthOfTextAtSize(`${clipped}...`, fontSize) > maxWidth
        ) {
          clipped = clipped.slice(0, -1);
        }
        lines.push(`${clipped}...`);
        current = "";
      }
      if (lines.length >= maxLines) {
        return lines.slice(0, maxLines);
      }
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines.length > 0 ? lines : ["-"];
}

function computeColumnWidths(columns: AnalyticsReportPayload["columns"]): number[] {
  if (columns.length === 0) return [];
  const weights = columns.map((col) => {
    const key = col.key.toLowerCase();
    if (key.includes("title") || key.includes("blocker") || key.includes("remarks")) {
      return 2.4;
    }
    if (key.includes("program") || key.includes("fullname") || key.includes("facultyname")) {
      return 1.8;
    }
    if (key.includes("adviser") || key.includes("status") || key.includes("verdict")) {
      return 1.4;
    }
    return 1.0;
  });

  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  return weights.map((w) => (w / totalWeight) * CONTENT_WIDTH);
}

function formatManilaTimestamp(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return sanitizePdfText(iso);
  return sanitizePdfText(
    d.toLocaleString("en-US", {
      timeZone: "Asia/Manila",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }) + " (PHT)",
  );
}

/**
 * Render an official institutional tabular PDF report for any of the 11
 * Graduate School Academic Analytics reports.
 */
export async function renderAnalyticsReportPdf(
  report: AnalyticsReportPayload,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(sanitizePdfText(`EARIST Graduate School - ${report.title}`));
  doc.setAuthor("EARIST Graduate School Information System");
  doc.setCreator("EARIST GS-IS Academic Analytics");

  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const colWidths = computeColumnWidths(report.columns);
  const cellFontSize = report.columns.length >= 9 ? 7.5 : 8.5;
  const headerFontSize = report.columns.length >= 9 ? 7.5 : 8.5;
  const lineHeight = cellFontSize + 2.5;
  const cellPadX = 5;
  const cellPadY = 5;

  const drawPageHeader = (page: ReturnType<PDFDocument["addPage"]>, isFirstPage: boolean) => {
    let y = PAGE_HEIGHT - MARGIN_TOP;

    page.drawText("REPUBLIC OF THE PHILIPPINES", {
      x: MARGIN_X,
      y,
      size: 7.5,
      font: fontBold,
      color: MUTED_TEXT,
    });
    y -= 12;

    page.drawText(
      'EULOGIO "AMANG" RODRIGUEZ INSTITUTE OF SCIENCE AND TECHNOLOGY - GRADUATE SCHOOL',
      {
        x: MARGIN_X,
        y,
        size: 10.5,
        font: fontBold,
        color: EARIST_MAROON,
      },
    );
    y -= 6;

    page.drawLine({
      start: { x: MARGIN_X, y },
      end: { x: PAGE_WIDTH - MARGIN_X, y },
      thickness: 1.5,
      color: EARIST_MAROON,
    });
    y -= 16;

    page.drawText(sanitizePdfText(report.title), {
      x: MARGIN_X,
      y,
      size: isFirstPage ? 13 : 11,
      font: fontBold,
      color: DARK_TEXT,
    });
    y -= 13;

    if (isFirstPage && report.description) {
      const descLines = wrapTextToLines(
        report.description,
        fontRegular,
        8.5,
        CONTENT_WIDTH,
        2,
      );
      for (const line of descLines) {
        page.drawText(line, {
          x: MARGIN_X,
          y,
          size: 8.5,
          font: fontRegular,
          color: MUTED_TEXT,
        });
        y -= 11;
      }
      y -= 2;
    }

    const scopeLine = sanitizePdfText(
      `Period: ${report.appliedFilters.periodLabel}  |  Program Scope: ${report.appliedFilters.programLabel}  |  Total Records: ${report.totalRows}  |  Generated: ${formatManilaTimestamp(report.generatedAt)}`,
    );
    page.drawText(scopeLine, {
      x: MARGIN_X,
      y,
      size: 8,
      font: fontRegular,
      color: MUTED_TEXT,
    });
    y -= 14;

    return y;
  };

  const drawTableHeader = (page: ReturnType<PDFDocument["addPage"]>, startY: number) => {
    const headerHeight = 22;
    const bottomY = startY - headerHeight;

    page.drawRectangle({
      x: MARGIN_X,
      y: bottomY,
      width: CONTENT_WIDTH,
      height: headerHeight,
      color: HEADER_FILL,
      borderColor: BORDER_GRAY,
      borderWidth: 0.75,
    });

    let x = MARGIN_X;
    for (let i = 0; i < report.columns.length; i++) {
      const col = report.columns[i];
      const w = colWidths[i];
      const lines = wrapTextToLines(
        col.label,
        fontBold,
        headerFontSize,
        Math.max(20, w - cellPadX * 2),
        2,
      );
      const textStartY =
        lines.length === 1
          ? bottomY + (headerHeight - headerFontSize) / 2 + 1
          : bottomY + headerHeight - headerFontSize - 3;

      lines.forEach((line, lineIdx) => {
        page.drawText(line, {
          x: x + cellPadX,
          y: textStartY - lineIdx * (headerFontSize + 1.5),
          size: headerFontSize,
          font: fontBold,
          color: EARIST_MAROON,
        });
      });

      if (i > 0) {
        page.drawLine({
          start: { x, y: bottomY },
          end: { x, y: startY },
          thickness: 0.5,
          color: BORDER_GRAY,
        });
      }
      x += w;
    }

    return bottomY;
  };

  let page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let cursorY = drawPageHeader(page, true);
  cursorY = drawTableHeader(page, cursorY);

  if (report.rows.length === 0) {
    const emptyHeight = 32;
    page.drawRectangle({
      x: MARGIN_X,
      y: cursorY - emptyHeight,
      width: CONTENT_WIDTH,
      height: emptyHeight,
      color: WHITE,
      borderColor: BORDER_GRAY,
      borderWidth: 0.75,
    });
    page.drawText(
      "No records matched the selected institutional report and filter scope.",
      {
        x: MARGIN_X + 12,
        y: cursorY - 20,
        size: 9,
        font: fontRegular,
        color: MUTED_TEXT,
      },
    );
  } else {
    for (let rowIdx = 0; rowIdx < report.rows.length; rowIdx++) {
      const row = report.rows[rowIdx];
      const wrappedCells = report.columns.map((col, colIdx) =>
        wrapTextToLines(
          row[col.key],
          fontRegular,
          cellFontSize,
          Math.max(20, colWidths[colIdx] - cellPadX * 2),
          3,
        ),
      );
      const maxLineCount = Math.max(1, ...wrappedCells.map((c) => c.length));
      const rowHeight = Math.max(19, maxLineCount * lineHeight + cellPadY * 2);

      if (cursorY - rowHeight < MARGIN_BOTTOM) {
        page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
        cursorY = drawPageHeader(page, false);
        cursorY = drawTableHeader(page, cursorY);
      }

      const bottomY = cursorY - rowHeight;
      page.drawRectangle({
        x: MARGIN_X,
        y: bottomY,
        width: CONTENT_WIDTH,
        height: rowHeight,
        color: rowIdx % 2 === 1 ? STRIPE_FILL : WHITE,
        borderColor: BORDER_GRAY,
        borderWidth: 0.5,
      });

      let x = MARGIN_X;
      for (let colIdx = 0; colIdx < report.columns.length; colIdx++) {
        const w = colWidths[colIdx];
        const lines = wrappedCells[colIdx];
        const firstLineY = cursorY - cellPadY - cellFontSize;

        lines.forEach((line, lineIdx) => {
          page.drawText(line, {
            x: x + cellPadX,
            y: firstLineY - lineIdx * lineHeight,
            size: cellFontSize,
            font: fontRegular,
            color: DARK_TEXT,
          });
        });

        if (colIdx > 0) {
          page.drawLine({
            start: { x, y: bottomY },
            end: { x, y: cursorY },
            thickness: 0.4,
            color: BORDER_GRAY,
          });
        }
        x += w;
      }

      cursorY = bottomY;
    }
  }

  // Stamp consistent page footers across all pages
  const pages = doc.getPages();
  const totalPages = pages.length;
  pages.forEach((p, idx) => {
    const footerY = 20;
    p.drawLine({
      start: { x: MARGIN_X, y: footerY + 10 },
      end: { x: PAGE_WIDTH - MARGIN_X, y: footerY + 10 },
      thickness: 0.5,
      color: BORDER_GRAY,
    });
    p.drawText("EARIST Graduate School Information System - Official Analytics Report", {
      x: MARGIN_X,
      y: footerY,
      size: 7.5,
      font: fontRegular,
      color: MUTED_TEXT,
    });
    const pageLabel = `Page ${idx + 1} of ${totalPages}`;
    const labelWidth = fontRegular.widthOfTextAtSize(pageLabel, 7.5);
    p.drawText(pageLabel, {
      x: PAGE_WIDTH - MARGIN_X - labelWidth,
      y: footerY,
      size: 7.5,
      font: fontRegular,
      color: MUTED_TEXT,
    });
  });

  return doc.save();
}
